/**
 * The AI harness (ADR-0008): every AI call in rebuilt code goes through here.
 *
 *   resolve model by purpose → circuit breaker + retry → call → log
 *
 * - Model: `AIModelRegistry` (config/aiModels, code defaults, CreationMode
 *   override for creation.text only).
 * - Reliability: `withProviderReliability` from src/lib/ai-circuit-breaker.server.ts
 *   (shared Firestore-backed breaker per provider + jittered retry of
 *   transient errors from src/lib/ai-retry.ts).
 * - Logging: one `aiFlowLogs` entry per call (via src/lib/ai-flow-logger.ts),
 *   always, tagged with the job / Book / Manuscript / Story (trace-context.ts).
 *
 * Flow code built on it only builds prompts and parses output.
 */
import { currentTraceContext, type TraceContext } from './trace-context';
import type { MessageData, Part } from 'genkit';
import type { z } from 'zod';
import {
  PROVIDER_ELEVENLABS_TTS,
  PROVIDER_GEMINI_IMAGE,
  PROVIDER_VIDEO,
  PROVIDER_GEMINI_TEXT,
  withProviderReliability,
  type ProviderReliabilityOptions,
} from '@/lib/ai-circuit-breaker.server';
import { isRetryable } from '@/lib/ai-retry';
import { defaultProviderAlertMonitor, type ProviderAlertMonitor } from './provider-alert';
import {
  AI_PURPOSE_KIND,
  aiModelRegistry,
  type AIModelRegistry,
  type AIPurpose,
  type AIPurposeKind,
  type ResolvedModel,
} from './model-registry';

// ---------------------------------------------------------------------------
// Dependencies (structural, so tests can inject fakes)
// ---------------------------------------------------------------------------

export type GenerateRequest = {
  model: string;
  prompt?: string | Part[];
  system?: string;
  messages?: MessageData[];
  output?: { schema: z.ZodTypeAny };
  config?: Record<string, unknown>;
};

export type GenerateResult = {
  text: string;
  output?: unknown;
  media?: { url: string; contentType?: string } | null;
  usage?: unknown;
  finishReason?: string;
};

export type GenerateFn = (request: GenerateRequest) => Promise<GenerateResult>;

export type ReliabilityFn = <T>(
  providerKey: string,
  fn: () => Promise<T>,
  options?: ProviderReliabilityOptions
) => Promise<T>;

export type AICallLogEntry = {
  flowName: string;
  purpose: AIPurpose;
  /** Job, Book, Manuscript, Story the call worked for (trace-context.ts). */
  trace: TraceContext;
  model: string;
  /** What the call made, and how much of it, so /admin/ai-costs can price it (./pricing.ts). */
  kind: AIPurposeKind;
  units?: AICallUnits;
  ownerUid: string | null;
  prompt: string;
  /** The conversation sent with the prompt (multi-turn flows), as text. */
  messages?: AILogMessage[];
  /** Generation settings the flow chose (temperature, maxOutputTokens, …). */
  config?: Record<string, unknown>;
  startTime: number;
  attempts: number;
  response?: unknown;
  error?: unknown;
};

export type AICallLogger = (entry: AICallLogEntry) => Promise<void>;

/** Billable units a call produced that its token usage does not show. */
export type AICallUnits = { images?: number; characters?: number; clips?: number };

/**
 * Units for a call of `kind`: one picture or clip when it succeeded, the characters read for
 * speech (the logged prompt is the text narrated). Text calls are priced from token usage.
 */
export function callUnits(kind: AIPurposeKind, succeeded: boolean, prompt: string): AICallUnits | undefined {
  switch (kind) {
    case 'image':
      return { images: succeeded ? 1 : 0 };
    case 'video':
      return { clips: succeeded ? 1 : 0 };
    case 'tts':
      return { characters: succeeded ? prompt.length : 0 };
    default:
      return undefined;
  }
}

/** One conversation message as logged: its role and its text (media as `[media]`). */
export type AILogMessage = { role: string; content: string };

export type AIHarnessDeps = {
  registry?: Pick<AIModelRegistry, 'resolve'>;
  generate?: GenerateFn;
  reliability?: ReliabilityFn;
  log?: AICallLogger;
  /**
   * Told of every failed call; alerts the maintenance users when the provider
   * itself is failing (./provider-alert.ts). Defaults to the process-wide
   * monitor, or to none when `generate` is injected (tests).
   */
  alerts?: Pick<ProviderAlertMonitor, 'onFailure'> | null;
};

const PROVIDER_FOR_KIND: Record<AIPurposeKind, string> = {
  text: PROVIDER_GEMINI_TEXT,
  image: PROVIDER_GEMINI_IMAGE,
  tts: PROVIDER_ELEVENLABS_TTS,
  video: PROVIDER_VIDEO,
};

const defaultGenerate: GenerateFn = async (request) => {
  const { ai } = await import('@/ai/genkit');
  // The structural request maps 1:1 onto Genkit's GenerateOptions.
  return (await ai.generate(request as Parameters<typeof ai.generate>[0])) as unknown as GenerateResult;
};

const defaultLogger: AICallLogger = async (entry) => {
  const { logAIFlow } = await import('@/lib/ai-flow-logger');
  await logAIFlow({
    flowName: entry.flowName,
    parentId: entry.ownerUid,
    prompt: entry.prompt,
    messages: entry.messages,
    generationConfig: entry.config,
    response: entry.response,
    error: entry.error,
    startTime: entry.startTime,
    modelName: entry.model,
    kind: entry.kind,
    units: entry.units ?? null,
    attemptNumber: entry.attempts,
    purpose: entry.purpose,
    storyId: entry.trace.storyId ?? null,
    bookId: entry.trace.bookId ?? null,
    manuscriptId: entry.trace.manuscriptId ?? null,
    jobId: entry.trace.jobId ?? null,
    jobKind: entry.trace.jobKind ?? null,
  });
};

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

export type AICallOptions = {
  purpose: AIPurpose;
  /** Name recorded in logs (e.g. `manuscript.paginate`). */
  flowName: string;
  /** Owner of the work, for logs. */
  ownerUid?: string | null;
  /** CreationMode override; only valid with `creation.text`. */
  creationModeModel?: string | null;
};

export type AICallResult<T> = { result: T; model: ResolvedModel; attempts: number };

/** Thrown when an image call returns no image; retried like a transient error. */
/**
 * Gemini 3 thinks at length unless told otherwise, and thinking tokens count
 * against maxOutputTokens: a 50-token title call could spend them all thinking.
 * Every text purpose here is either a child waiting or a short summary, so text
 * calls default to a low thinking level; a caller can still pass its own.
 */
export function withThinkingDefault(model: string, config: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!/(^|\/)gemini-3/.test(model) || config?.thinkingConfig) return config;
  return { ...config, thinkingConfig: { thinkingLevel: 'LOW' } };
}

export class NoImageReturnedError extends Error {
  readonly code = 'NO_IMAGE_RETURNED';
  constructor(textPreview: string) {
    super(`Model returned no image (text: "${textPreview.slice(0, 200)}")`);
    this.name = 'NoImageReturnedError';
  }
}

function promptToLogText(prompt: string | Part[] | undefined, system?: string): string {
  const parts: string[] = [];
  if (system) parts.push(`[system] ${system}`);
  if (typeof prompt === 'string') parts.push(prompt);
  else if (Array.isArray(prompt)) {
    for (const part of prompt) {
      if (part.text) parts.push(part.text);
      else if (part.media) parts.push('[media]');
    }
  }
  return parts.join('\n');
}

/** Longest text kept for one logged message (a Firestore document holds 1 MiB). */
const MAX_LOG_MESSAGE_CHARS = 20_000;

/** Conversation messages as log text, so the whole prompt a flow sent can be read back. */
export function messagesToLog(messages: MessageData[] | undefined): AILogMessage[] | undefined {
  if (!messages || messages.length === 0) return undefined;
  return messages.map((message) => {
    const text = (message.content ?? [])
      .map((part) => (part.text !== undefined ? part.text : part.media ? '[media]' : ''))
      .filter((t) => t.length > 0)
      .join('\n');
    return { role: message.role, content: text.length > MAX_LOG_MESSAGE_CHARS ? `${text.slice(0, MAX_LOG_MESSAGE_CHARS)}…[truncated]` : text };
  });
}

export class AIHarness {
  private readonly registry: Pick<AIModelRegistry, 'resolve'>;
  private readonly generateFn: GenerateFn;
  private readonly reliability: ReliabilityFn;
  private readonly log: AICallLogger;
  private readonly alerts: Pick<ProviderAlertMonitor, 'onFailure'> | null;

  constructor(deps: AIHarnessDeps = {}) {
    this.registry = deps.registry ?? aiModelRegistry;
    this.generateFn = deps.generate ?? defaultGenerate;
    this.reliability = deps.reliability ?? withProviderReliability;
    this.log = deps.log ?? defaultLogger;
    this.alerts = deps.alerts !== undefined ? deps.alerts : deps.generate ? null : defaultProviderAlertMonitor();
  }

  /**
   * The generic call: resolve the model, run `fn(model)` under the purpose's
   * circuit breaker and retry policy, log the outcome. Text and image variants
   * below are built on it; narration (ElevenLabs) uses it directly.
   */
  async call<T>(
    options: AICallOptions & {
      run: (model: ResolvedModel) => Promise<T>;
      /** Prompt text for the log entry. */
      logPrompt?: string;
      /** Conversation and generation settings for the log entry. */
      logMessages?: AILogMessage[];
      logConfig?: Record<string, unknown>;
      /** Extra retry condition on top of transient errors. */
      retryAlso?: (error: unknown) => boolean;
    }
  ): Promise<AICallResult<T>> {
    const model = await this.registry.resolve(options.purpose, { creationModeModel: options.creationModeModel });
    const startTime = Date.now();
    let attempts = 0;
    let result: T | undefined;
    let failure: unknown;
    try {
      result = await this.reliability(
        PROVIDER_FOR_KIND[model.kind],
        async () => {
          attempts += 1;
          return options.run(model);
        },
        {
          shouldRetry: (error) => isRetryable(error) || (options.retryAlso?.(error) ?? false),
          onRetry: ({ attempt, delayMs, error }) =>
            console.warn(
              `[ai] ${options.flowName} (${options.purpose}) retry ${attempt} in ${delayMs}ms:`,
              (error as Error)?.message ?? error
            ),
        }
      );
    } catch (error) {
      failure = error;
    }

    await this.writeLog({
      flowName: options.flowName,
      purpose: options.purpose,
      trace: currentTraceContext(),
      model: model.model,
      kind: model.kind,
      units: callUnits(model.kind, failure === undefined, options.logPrompt ?? ''),
      ownerUid: options.ownerUid ?? null,
      prompt: options.logPrompt ?? '',
      ...(options.logMessages ? { messages: options.logMessages } : {}),
      ...(options.logConfig && Object.keys(options.logConfig).length > 0 ? { config: options.logConfig } : {}),
      startTime,
      attempts,
      response: failure === undefined ? result : undefined,
      error: failure,
    });

    if (failure !== undefined) {
      await this.alerts?.onFailure(failure, {
        provider: model.model.startsWith('googleai/') ? 'Gemini' : PROVIDER_FOR_KIND[model.kind],
        model: model.model,
        purpose: options.purpose,
        flowName: options.flowName,
      });
      throw failure;
    }
    return { result: result as T, model, attempts };
  }

  /** Text generation, optionally with structured output parsed by a zod schema. */
  async generateText<O = unknown>(
    options: AICallOptions & {
      prompt?: string | Part[];
      system?: string;
      messages?: MessageData[];
      output?: { schema: z.ZodType<O> };
      config?: Record<string, unknown>;
    }
  ): Promise<{ text: string; output: O | null; model: ResolvedModel; usage: unknown; attempts: number }> {
    this.assertKind(options.purpose, 'text');
    const { result, model, attempts } = await this.call({
      ...options,
      logPrompt: promptToLogText(options.prompt, options.system),
      logMessages: messagesToLog(options.messages),
      logConfig: options.config,
      run: (resolved) =>
        this.generateFn({
          model: resolved.model,
          prompt: options.prompt,
          system: options.system,
          messages: options.messages,
          output: options.output,
          config: withThinkingDefault(resolved.model, options.config),
        }),
    });
    return {
      text: result.text,
      output: (result.output ?? null) as O | null,
      model,
      usage: result.usage,
      attempts,
    };
  }

  /** Image generation. Returns the generated image as a (data) URL. */
  async generateImage(
    options: AICallOptions & {
      prompt: string | Part[];
      config?: Record<string, unknown>;
    }
  ): Promise<{ mediaUrl: string; text: string; model: ResolvedModel; attempts: number }> {
    this.assertKind(options.purpose, 'image');
    const { result, model, attempts } = await this.call({
      ...options,
      logPrompt: promptToLogText(options.prompt),
      retryAlso: (error) => error instanceof NoImageReturnedError,
      run: async (resolved) => {
        const response = await this.generateFn({
          model: resolved.model,
          prompt: options.prompt,
          config: { responseModalities: ['TEXT', 'IMAGE'], ...options.config },
        });
        if (!response.media?.url) throw new NoImageReturnedError(response.text ?? '');
        return response;
      },
    });
    return { mediaUrl: result.media!.url, text: result.text ?? '', model, attempts };
  }

  private assertKind(purpose: AIPurpose, kind: AIPurposeKind): void {
    if (AI_PURPOSE_KIND[purpose] !== kind) {
      throw new Error(`Purpose ${purpose} is a ${AI_PURPOSE_KIND[purpose]} purpose, not ${kind}`);
    }
  }

  /**
   * Every call through the harness is logged, whatever the diagnostics switch
   * (which still governs the legacy flows): the Book and Story traces
   * (/admin/trace) are built from these entries.
   */
  private async writeLog(entry: AICallLogEntry): Promise<void> {
    try {
      await this.log(entry);
    } catch (error) {
      console.warn('[ai] Failed to write AI call log', (error as Error)?.message ?? error);
    }
  }
}

let defaultHarness: AIHarness | null = null;

/** The process-wide harness over the shared Genkit instance. */
export function getAIHarness(): AIHarness {
  defaultHarness ??= new AIHarness();
  return defaultHarness;
}

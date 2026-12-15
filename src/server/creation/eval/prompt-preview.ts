/**
 * What the storyteller is actually told: the exact prompt the adventure engine
 * builds from a story type at one arc step (or at the endings), for one test
 * child, so a writer can see what each field does and what the engine adds
 * around it (the child's profile, reading level, safety rules, the ledger,
 * output format).
 *
 * The engine runs for real (`startEval` / `stepEval` on the live adventure
 * configuration) with a stand-in model: earlier beats get placeholder
 * paragraphs, and the call at the requested point is captured instead of
 * sent. No AI call is made and nothing is stored.
 */
import { z } from 'zod';
import { BadRequestError } from '../../errors';
import { personaSchema } from './personas';
import { startEval, stepEval, type EvalDeps, type EvalSession } from './session';

export const previewStoryTypePromptSchema = z
  .object({
    /** A saved story type (any status). */
    storyTypeId: z.string().min(1).max(64).optional(),
    /** Or a draft in the authored shape. */
    storyType: z.record(z.unknown()).optional(),
    /** A preset test child (list_test_children); default leo-5. */
    personaId: z.string().min(1).max(40).optional(),
    persona: personaSchema.optional(),
    /** Which prompt: an arc step (1 = the first beat) or the endings. */
    at: z.union([z.number().int().min(1).max(12), z.literal('endings')]).default(1),
  })
  .strict()
  .refine((b) => !!b.storyTypeId !== !!b.storyType, { message: 'Give storyTypeId or storyType, not both' })
  .refine((b) => !(b.personaId && b.persona), { message: 'Give personaId or persona, not both' });
export type PreviewStoryTypePromptInput = z.input<typeof previewStoryTypePromptSchema>;

export type StoryTypePromptPreview = {
  at: number | 'endings';
  flow: string;
  /** The system instructions, or the whole prompt when the call has no conversation. */
  system: string;
  /** The conversation sent with it (earlier beats as the model, the child's answers as the user). */
  messages: Array<{ role: string; text: string }>;
  temperature: number | null;
  maxOutputTokens: number | null;
  note: string;
};

const PLACEHOLDER = (n: number) => `[Placeholder for the paragraph the storyteller wrote at step ${n}.]`;
const DEFAULT_PERSONA = 'leo-5';

class Captured extends Error {}

type Options = Parameters<EvalDeps['ai']['generateText']>[0];

function messagesOf(options: Options): Array<{ role: string; text: string }> {
  return (options.messages ?? []).map((m) => ({
    role: m.role,
    text: m.content.map((part) => ('text' in part && typeof part.text === 'string' ? part.text : '')).join(''),
  }));
}

/** Runs the engine to the requested point with a stand-in model and returns the prompt it would send there. */
export async function previewStoryTypePrompt(deps: EvalDeps, input: PreviewStoryTypePromptInput): Promise<StoryTypePromptPreview> {
  const args = previewStoryTypePromptSchema.parse(input);
  const target = args.at;
  const box: { call: Options | null; beats: number; pastLastStep: boolean } = { call: null, beats: 0, pastLastStep: false };

  const generateText = (async (options: Options) => {
    if (options.flowName === 'adventure.beat') {
      box.beats += 1;
      if (target === box.beats) {
        box.call = options;
        throw new Captured();
      }
      return {
        text: '',
        output: {
          storyContinuation: PLACEHOLDER(box.beats),
          scene: { presentActors: [] },
          options: [
            { id: 'A', text: 'Keep going' },
            { id: 'B', text: 'Look around' },
            { id: 'C', text: 'Ask for help' },
          ],
        },
      };
    }
    if (options.flowName === 'adventure.ledger') return { text: '', output: { characters: [], things: [], threads: [] } };
    if (options.flowName === 'adventure.endings') {
      if (target === 'endings') box.call = options;
      else box.pastLastStep = true;
      throw new Captured();
    }
    throw new Error(`Prompt preview did not expect ${options.flowName}`);
  }) as EvalDeps['ai']['generateText'];
  const previewDeps: EvalDeps = { ...deps, ai: { generateText }, testMode: () => false };

  const persona = args.persona ? { persona: args.persona } : { personaId: args.personaId ?? DEFAULT_PERSONA };
  const story = args.storyType ? { storyType: args.storyType } : { storyTypeId: args.storyTypeId! };
  const stopped = () => box.call !== null || box.pastLastStep;

  let session: EvalSession | null = null;
  try {
    session = (await startEval(previewDeps, { modeId: 'adventure', config: 'live', ...persona, ...story })).session;
  } catch (error) {
    if (!(stopped() && isCaptured(error))) throw error;
  }
  // Every beat is a choice of A; at most 12 steps and the endings.
  for (let guard = 0; session && !stopped() && session.status !== 'done' && guard < 14; guard += 1) {
    const result = await stepEval(previewDeps, { session, input: { kind: 'choice', optionId: 'A' } });
    if (stopped()) break;
    if (!result.accepted) throw new BadRequestError(`The engine refused a step: ${result.rejection?.message ?? 'unknown'}`, { code: 'PREVIEW_FAILED' });
    session = result.session;
  }
  const call = box.call;
  if (!call) {
    throw new BadRequestError(`This story type has ${box.beats} arc steps; ask for a step from 1 to ${box.beats}, or "endings"`, {
      code: 'NO_SUCH_STEP',
      details: { arcSteps: box.beats },
    });
  }
  const config = (call.config ?? {}) as { temperature?: number; maxOutputTokens?: number };
  return {
    at: target,
    flow: call.flowName,
    system: call.system ?? (typeof call.prompt === 'string' ? call.prompt : ''),
    messages: messagesOf(call),
    temperature: config.temperature ?? null,
    maxOutputTokens: config.maxOutputTokens ?? null,
    note:
      'Exactly what the storyteller would be sent here, built by the live engine. Earlier paragraphs are placeholders and every earlier choice was A, so the ledger is empty; in a real story it lists the characters, things and open threads so far. Everything not from the story type (child profile, reading level, safety rules, ledger rules, output format) is added by the engine for every story type.',
  };
}

function isCaptured(error: unknown): boolean {
  // The engine wraps model failures; the capture is the cause.
  for (let e: unknown = error; e; e = (e as { cause?: unknown }).cause) if (e instanceof Captured) return true;
  return false;
}


'use server';

import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { LEGAL } from '@/lib/legal';
import { getServerFirestore } from '@/lib/server-firestore';

type LogAIFlowParams = {
  flowName: string;
  sessionId?: string | null;
  parentId?: string | null;
  prompt: string;
  /** Conversation messages passed to the AI (for multi-turn flows) */
  messages?: Array<{ role: string; content: string }>;
  /** Generation settings the flow chose (temperature, maxOutputTokens, …) */
  generationConfig?: Record<string, unknown> | null;
  response?: any;
  error?: any;
  startTime?: number;
  modelName?: string;
  /** What the call made (text, image, tts, video) and its billable units; priced by src/server/ai/pricing.ts. */
  kind?: string | null;
  units?: { images?: number; characters?: number; clips?: number } | null;
  /** Retry attempt number (1-based). If > 1, indicates this is a retry. */
  attemptNumber?: number;
  /** Total number of attempts that will be made */
  maxAttempts?: number;
  /** Reason for retry (if this is a retry attempt) */
  retryReason?: string;
  /** URL of the generated image (for image generation flows) */
  imageUrl?: string | null;
  /** Explicitly mark this as a failure (e.g., model returned response but no image) */
  isFailure?: boolean;
  /** Reason for failure when isFailure=true but no error object */
  failureReason?: string;
  /** Story ID for storybook-related flows */
  storyId?: string | null;
  /** AI harness purpose (src/server/ai/model-registry.ts), e.g. `book.pageArt` */
  purpose?: string | null;
  /** Book / Manuscript the call worked for (set by the job runner's trace context) */
  bookId?: string | null;
  manuscriptId?: string | null;
  /** Job the call ran in, and its kind */
  jobId?: string | null;
  jobKind?: string | null;
  /** Storybook ID for storybook-related flows */
  storybookId?: string | null;
};

export async function logAIFlow({
  flowName,
  sessionId,
  parentId,
  prompt,
  messages,
  generationConfig,
  response,
  error,
  startTime,
  modelName,
  kind,
  units,
  attemptNumber,
  maxAttempts,
  retryReason,
  imageUrl,
  isFailure,
  failureReason,
  storyId,
  storybookId,
  purpose,
  bookId,
  manuscriptId,
  jobId,
  jobKind,
}: LogAIFlowParams) {
  try {
    const firestore = await getServerFirestore();
    const logData: any = {
      flowName,
      sessionId: sessionId || null,
      parentId: parentId || null,
      prompt,
      createdAt: FieldValue.serverTimestamp(),
      // Firestore TTL deletes the log after this time (policy on aiFlowLogs.expireAt).
      expireAt: Timestamp.fromMillis(Date.now() + LEGAL.aiLogRetentionDays * 24 * 60 * 60 * 1000),
    };

    // Add storybook context if provided (for storybook-related flows)
    if (storyId) {
      logData.storyId = storyId;
    }
    for (const [field, value] of Object.entries({ purpose, bookId, manuscriptId, jobId, jobKind, kind })) {
      if (value) logData[field] = value;
    }
    if (storybookId) {
      logData.storybookId = storybookId;
    }

    // Include conversation messages if provided (for multi-turn flows)
    if (messages && messages.length > 0) {
      logData.messages = messages;
    }
    if (generationConfig && Object.keys(generationConfig).length > 0) {
      logData.generationConfig = generationConfig;
    }

    if (units && Object.keys(units).length > 0) {
      logData.units = units;
    }

    // Add retry information if this is a retry attempt
    if (attemptNumber !== undefined && attemptNumber > 1) {
      logData.retry = {
        attemptNumber,
        maxAttempts: maxAttempts || null,
        reason: retryReason || null,
      };
    } else if (attemptNumber !== undefined) {
      // First attempt - just note the attempt number for context
      logData.attemptNumber = attemptNumber;
      if (maxAttempts) {
        logData.maxAttempts = maxAttempts;
      }
    }

    // Calculate latency if startTime was provided
    if (startTime) {
      logData.latencyMs = Date.now() - startTime;
    }

    // Extract model version - prefer explicit modelName, then check response locations
    const modelVersion = modelName
      || response?.model
      || response?.custom?.candidates?.[0]?.modelVersion
      || response?.raw?.candidates?.[0]?.modelVersion
      || null;

    // Always store the model name at the top level if available
    if (modelVersion) {
      logData.modelName = modelVersion;
    }

    // Extract usage/token information from Genkit response
    // Genkit normalizes to response.usage, but raw Gemini data is in response.custom.usageMetadata
    const usage = response?.usage;
    const rawUsageMetadata = response?.custom?.usageMetadata || response?.raw?.usageMetadata;

    // Check if usage has any actual data (not just an empty object)
    const hasUsageData = usage && (
      usage.inputTokens !== undefined ||
      usage.outputTokens !== undefined ||
      usage.totalTokens !== undefined
    );

    // Always include response metadata if available (even for errors/failures)
    if (response) {
      logData.response = {
        text: response?.text?.substring(0, 500) ?? null, // Truncate for storage
        finishReason: response?.finishReason ?? null,
        finishMessage: response?.finishMessage ?? null,
        model: modelVersion,
      };
    }

    // Always include usage data if available (even for errors/failures)
    if (hasUsageData) {
      logData.usage = {
        inputTokens: usage.inputTokens ?? null,
        outputTokens: usage.outputTokens ?? null,
        totalTokens: usage.totalTokens ?? null,
        thoughtsTokens: usage.thoughtsTokens ?? null,
        cachedContentTokens: usage.cachedContentTokens ?? null,
      };
    } else if (rawUsageMetadata) {
      // Fallback to raw Gemini usageMetadata if Genkit didn't normalize it
      logData.usage = {
        inputTokens: rawUsageMetadata.promptTokenCount ?? null,
        outputTokens: rawUsageMetadata.candidatesTokenCount ?? null,
        totalTokens: rawUsageMetadata.totalTokenCount ?? null,
        thoughtsTokens: rawUsageMetadata.thoughtsTokenCount ?? null,
        cachedContentTokens: rawUsageMetadata.cachedContentTokenCount ?? null,
      };
    }

    // Set status based on error/failure/success
    if (error) {
      logData.status = 'error';
      logData.errorMessage = error.message || JSON.stringify(error);
    } else if (isFailure) {
      // Explicit failure without an error object (e.g., model returned response but no image)
      logData.status = 'failure';
      logData.failureReason = failureReason || 'Unknown failure';
    } else {
      logData.status = 'success';
    }

    // Add image URL for image generation flows
    if (imageUrl) {
      logData.imageUrl = imageUrl;
    }

    await firestore.collection('aiFlowLogs').add(logData);

  } catch (logError: any) {
    console.warn('[ai-flow-logger] Failed to write AI flow log', {
      originalFlow: flowName,
      logError: logError.message,
    });
  }
}

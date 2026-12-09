/**
 * Dependencies for the creation evaluation.
 *
 * Production: the shared AI harness (model registry, circuit breaker, one
 * `aiFlowLogs` entry per call, owner `creation-eval`), the config service and
 * Admin SDK Firestore for `live` configuration.
 *
 * `CREATION_EVAL_DIRECT_AI=1` (local runs without Firebase credentials): the
 * harness resolves models from the code defaults (a run's `model` override
 * still applies), skips the Firestore-backed breaker and logs nothing. Only
 * `config: 'defaults'` works there, since `live` reads Firestore.
 */
import { AIHarness } from '../../ai/harness';
import { DEFAULT_AI_MODELS, AI_PURPOSE_KIND, type AIPurpose } from '../../ai/model-registry';
import type { ConfigDefinition } from '../../config/config-service';
import { BadRequestError } from '../../errors';
import type { EvalDeps } from './session';

export function directAIHarness(): AIHarness {
  return new AIHarness({
    registry: {
      resolve: async (purpose: AIPurpose, options?: { creationModeModel?: string | null }) => {
        const override = purpose === 'creation.text' ? options?.creationModeModel : null;
        return { purpose, model: override || DEFAULT_AI_MODELS[purpose], kind: AI_PURPOSE_KIND[purpose], source: override ? 'creationMode' : 'default' };
      },
    },
    reliability: async (_provider, fn) => fn(),
    log: async () => undefined,
  });
}

export async function defaultEvalDeps(env: Record<string, string | undefined> = process.env): Promise<EvalDeps> {
  const { isTestMode } = await import('@/lib/test-mode');
  if (env.CREATION_EVAL_DIRECT_AI === '1') {
    return {
      ai: directAIHarness(),
      testMode: () => isTestMode(),
      db: async () => {
        throw new BadRequestError('This server runs evaluations on engine defaults only (no Firestore): pass config "defaults"', { code: 'EVAL_LIVE_UNAVAILABLE' });
      },
      config: { get: async <S extends ConfigDefinition>(definition: S) => definition.defaults } as EvalDeps['config'],
      now: () => new Date(),
    };
  }
  const [{ getAIHarness }, { configService }, { getDb }] = await Promise.all([
    import('../../ai/harness'),
    import('../../config/config-service'),
    import('../../data/db'),
  ]);
  return { ai: getAIHarness(), testMode: () => isTestMode(), db: () => getDb(), config: configService, now: () => new Date() };
}

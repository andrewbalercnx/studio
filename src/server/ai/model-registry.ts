/**
 * AI model registry by purpose (ADR-0008).
 *
 * `config/aiModels` maps each purpose to a model id; anything not set there
 * falls back to the code defaults below, which match the models today's flows
 * use for the same work. A CreationMode may override `creation.text` only;
 * nothing else picks a model.
 */
import { z } from 'zod';
import { configService, defineConfig, type ConfigService } from '../config/config-service';
import { currentModelId } from '../../lib/retired-models';

export const AI_PURPOSES = [
  'creation.text',
  'story.finish',
  'manuscript.text',
  'likeness.describe',
  'likeness.portrait',
  'likeness.avatar',
  'likeness.animate',
  'character.avatar',
  'book.castSheet',
  'book.pageArt',
  'book.printArt',
  'personalStyle.check',
  'personalStyle.describe',
  'personalStyle.sample',
  'narration',
  'voice.clone',
] as const;
export type AIPurpose = (typeof AI_PURPOSES)[number];

export type AIPurposeKind = 'text' | 'image' | 'tts' | 'video';

/** What each purpose produces; the harness uses it to pick the call shape and circuit breaker. */
export const AI_PURPOSE_KIND: Record<AIPurpose, AIPurposeKind> = {
  'creation.text': 'text',
  'story.finish': 'text',
  'manuscript.text': 'text',
  'likeness.describe': 'text',
  'likeness.portrait': 'image',
  'likeness.avatar': 'image',
  'likeness.animate': 'video',
  'character.avatar': 'image',
  'book.castSheet': 'image',
  'book.pageArt': 'image',
  'book.printArt': 'image',
  'personalStyle.check': 'text',
  'personalStyle.describe': 'text',
  'personalStyle.sample': 'image',
  narration: 'tts',
  // ElevenLabs instant voice cloning: logged and behind the ElevenLabs breaker; no characters read.
  'voice.clone': 'tts',
};

/**
 * Code defaults, taken from the flows doing this work today:
 * - creation.text: gemini-3.8-flash (wizard, gemini3/4, friends, ending)
 * - story.finish: gemini-3.8-flash (title and synopsis; the former story-title/synopsis flows)
 * - manuscript.text: gemini-3.8-flash (the former story-pagination-flow)
 * - likeness.describe: gemini-3.8-flash (the former image-description-flow)
 * - image purposes (likeness.portrait, character.avatar, book.*): gemini-3.1-flash-image
 *   (DEFAULT_AI_MODELS_CONFIG.imageGenerationModel)
 * - likeness.avatar: gemini-3.1-flash-image (the former avatar-flow and character-avatar-flow; `character.avatar` is its
 *   former name, kept so a configured model still applies)
 * - likeness.animate: fal.ai Kling 1.6 pro image-to-video (the former avatar-animation-flow); a `veo-…` model id
 *   uses Veo through the Gemini API instead
 * - narration: ElevenLabs eleven_v3; also the pronunciation test and voice previews (src/server/speech)
 * - voice.clone: ElevenLabs instant voice cloning (the model id only names it in the logs)
 */
export const DEFAULT_AI_MODELS: Record<AIPurpose, string> = {
  'creation.text': 'googleai/gemini-3.8-flash',
  'story.finish': 'googleai/gemini-3.8-flash',
  'manuscript.text': 'googleai/gemini-3.8-flash',
  'likeness.describe': 'googleai/gemini-3.8-flash',
  'likeness.portrait': 'googleai/gemini-3.1-flash-image',
  'likeness.avatar': 'googleai/gemini-3.1-flash-image',
  'likeness.animate': 'fal-ai/kling-video/v1.6/pro/image-to-video',
  'character.avatar': 'googleai/gemini-3.1-flash-image',
  'book.castSheet': 'googleai/gemini-3.1-flash-image',
  'book.pageArt': 'googleai/gemini-3.1-flash-image',
  'book.printArt': 'googleai/gemini-3.1-flash-image',
  // Personal Styles (docs/sprints/personal-styles/PLAN.md): a vision check of each upload, a
  // description of the look, and a sample picture.
  'personalStyle.check': 'googleai/gemini-3.8-flash',
  'personalStyle.describe': 'googleai/gemini-3.8-flash',
  'personalStyle.sample': 'googleai/gemini-3.1-flash-image',
  narration: 'elevenlabs/eleven_v3',
  'voice.clone': 'elevenlabs/voice-clone',
};

const purposeModelsSchema = z
  .object(
    Object.fromEntries(AI_PURPOSES.map((purpose) => [purpose, z.string().min(1)])) as Record<
      AIPurpose,
      z.ZodString
    >
  )
  .partial();

/** `config/aiModels`: `{ purposes: { 'creation.text': 'googleai/…', … } }`. */
export const aiModelsConfig = defineConfig({
  path: 'config/aiModels',
  schema: z.object({ purposes: purposeModelsSchema.default({}) }),
  defaults: { purposes: {} },
  ttlMs: 30_000,
});

export type ResolvedModel = {
  purpose: AIPurpose;
  model: string;
  kind: AIPurposeKind;
  source: 'creationMode' | 'config' | 'default';
};

export type ResolveOptions = {
  /** The CreationMode's model override; honoured for `creation.text` only. */
  creationModeModel?: string | null;
};

export class AIModelRegistry {
  constructor(private readonly config: Pick<ConfigService, 'get'> = configService) {}

  async resolve(purpose: AIPurpose, options: ResolveOptions = {}): Promise<ResolvedModel> {
    if (!AI_PURPOSES.includes(purpose)) {
      throw new Error(`Unknown AI purpose "${purpose}"`);
    }
    const kind = AI_PURPOSE_KIND[purpose];
    if (options.creationModeModel) {
      if (purpose !== 'creation.text') {
        throw new Error(`A CreationMode may override creation.text only, not ${purpose}`);
      }
      return { purpose, model: currentModelId(options.creationModeModel), kind, source: 'creationMode' };
    }
    const configured = (await this.config.get(aiModelsConfig)).purposes[purpose];
    if (configured) {
      return { purpose, model: currentModelId(configured), kind, source: 'config' };
    }
    return { purpose, model: DEFAULT_AI_MODELS[purpose], kind, source: 'default' };
  }
}

export const aiModelRegistry = new AIModelRegistry();

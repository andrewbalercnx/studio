/**
 * Speech a parent asks for on the spot (phase 1c-3): the pronunciation test (`POST /api/tts`), a voice
 * preview (`POST /api/voices/preview`) and cloning a family voice (`POST /api/voices/clone`).
 *
 * Every ElevenLabs call goes through the AI harness, so it is logged, priced on /admin/ai-costs and
 * behind the ElevenLabs circuit breaker, and uses the `narration` model the Books use (`config/aiModels`),
 * so a preview sounds like the narration. Each is metered first (AI credits; src/server/entitlements/ai-meter.ts).
 */
import type { Firestore } from 'firebase-admin/firestore';
import { DEFAULT_TTS_VOICE, ELEVENLABS_TTS_VOICES } from '@/lib/tts-config';
import type { AIHarness } from '../ai/harness';
import { BadRequestError, ServiceUnavailableError } from '../errors';
import { withMeter, type AIMeterDeps } from '../entitlements/ai-meter';
import { spokenText } from './spoken';

export { spokenText };

export type SpeechDeps = AIMeterDeps & {
  ai: Pick<AIHarness, 'call'>;
  /** Text to speech: MP3 bytes. */
  tts: (input: { text: string; voiceId: string; modelId: string }) => Promise<Buffer>;
};

/** Longest text the pronunciation test reads (about 30 seconds of speech). */
export const MAX_SPEAK_CHARS = 1000;

/** What a voice preview reads. */
export const PREVIEW_TEXT = 'Once upon a time, in a magical forest filled with wonder, there lived a brave little adventurer who loved to explore.';

const PRESET_VOICE_IDS: readonly string[] = ELEVENLABS_TTS_VOICES.map((v) => v.id);

async function isFamilyVoice(db: Firestore, ownerUid: string, voiceId: string): Promise<boolean> {
  return (await db.collection('users').doc(ownerUid).collection('voices').doc(voiceId).get()).exists;
}

async function narrate(deps: SpeechDeps, ownerUid: string, flowName: string, text: string, voiceId: string): Promise<Buffer> {
  const { result } = await deps.ai.call({
    purpose: 'narration',
    flowName,
    ownerUid,
    logPrompt: text,
    run: (resolved) => {
      const modelId = resolved.model.replace(/^elevenlabs\//, '');
      return deps.tts({ text: spokenText(modelId, text), voiceId, modelId });
    },
  });
  return result;
}

export type SpeechResult = { audioData: string; mimeType: 'audio/mpeg'; voiceId: string };

/**
 * Read `text` aloud (the pronunciation test). A preset voice, or one of the family's cloned voices;
 * any other voice id falls back to the default voice. Metered as read-aloud by its length.
 */
export async function speak(deps: SpeechDeps, ownerUid: string, body: { text?: unknown; voiceId?: unknown }): Promise<SpeechResult> {
  if (typeof body.text !== 'string' || !body.text.trim()) throw new BadRequestError('Missing text', { code: 'INVALID_BODY' });
  const text = body.text;
  if (text.length > MAX_SPEAK_CHARS) throw new BadRequestError(`Text too long (max ${MAX_SPEAK_CHARS} characters)`, { code: 'TEXT_TOO_LONG' });
  let voiceId = typeof body.voiceId === 'string' && body.voiceId ? body.voiceId : DEFAULT_TTS_VOICE;
  if (!PRESET_VOICE_IDS.includes(voiceId) && !(await isFamilyVoice(deps.db, ownerUid, voiceId))) voiceId = DEFAULT_TTS_VOICE;
  const audio = await withMeter(deps, ownerUid, 'read_aloud', () => narrate(deps, ownerUid, 'speech.speak', text, voiceId), { characters: text.length });
  return { audioData: audio.toString('base64'), mimeType: 'audio/mpeg', voiceId };
}

/** A short sample of a preset voice or one of the family's cloned voices. Metered as read-aloud. */
export async function previewVoice(deps: SpeechDeps, ownerUid: string, voiceId: unknown): Promise<SpeechResult> {
  if (typeof voiceId !== 'string' || !voiceId) throw new BadRequestError('Missing voiceName', { code: 'INVALID_BODY' });
  if (!PRESET_VOICE_IDS.includes(voiceId) && !(await isFamilyVoice(deps.db, ownerUid, voiceId))) {
    throw new BadRequestError(`Invalid voice: ${voiceId}`, { code: 'VOICE_NOT_FOUND' });
  }
  const audio = await withMeter(deps, ownerUid, 'read_aloud', () => narrate(deps, ownerUid, 'voice.preview', PREVIEW_TEXT, voiceId), {
    characters: PREVIEW_TEXT.length,
  });
  return { audioData: audio.toString('base64'), mimeType: 'audio/mpeg', voiceId };
}

/** Make an ElevenLabs instant voice clone; answers its voice id. */
export type CloneVoice = (input: { name: string; audio: Buffer; contentType: string; description: string }) => Promise<string>;

/** Clone a family voice from a recording, through the harness (`voice.clone`), metered as `voice_clone`. */
export async function cloneVoice(
  deps: AIMeterDeps & { ai: Pick<AIHarness, 'call'>; clone: CloneVoice },
  ownerUid: string,
  input: { name: string; audio: Buffer; contentType: string; description: string }
): Promise<string> {
  return withMeter(deps, ownerUid, 'voice_clone', async () => {
    const { result } = await deps.ai.call({ purpose: 'voice.clone', flowName: 'voice.clone', ownerUid, logPrompt: '', run: () => deps.clone(input) });
    return result;
  });
}

function elevenLabsKey(): string {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new ServiceUnavailableError('The voice service is not configured. Please contact support.', { code: 'TTS_NOT_CONFIGURED' });
  return apiKey;
}

/** ElevenLabs instant voice cloning. */
export const elevenLabsClone: CloneVoice = async ({ name, audio, contentType, description }) => {
  const { ElevenLabsClient } = await import('@elevenlabs/elevenlabs-js');
  const client = new ElevenLabsClient({ apiKey: elevenLabsKey() });
  const response = await client.voices.ivc.create(
    { name, files: [new Blob([new Uint8Array(audio)], { type: contentType })], removeBackgroundNoise: true, description },
    { timeoutInSeconds: 90, maxRetries: 0 }
  );
  return response.voiceId;
};

/** Production dependencies: the shared harness, ElevenLabs and the `purchasing` flag. */
export async function getSpeechDeps(): Promise<SpeechDeps & { clone: CloneVoice }> {
  const [{ getDb }, { getAIHarness }, { elevenLabsTextToSpeech }, { getFeatureFlag }] = await Promise.all([
    import('../data/db'),
    import('../ai/harness'),
    import('../books/deps'),
    import('@/lib/feature-flags.server'),
  ]);
  return {
    db: await getDb(),
    ai: getAIHarness(),
    tts: async (input) => {
      elevenLabsKey();
      return elevenLabsTextToSpeech(input);
    },
    clone: elevenLabsClone,
    purchasingOn: (ownerUid) => getFeatureFlag('purchasing', { uid: ownerUid }),
  };
}

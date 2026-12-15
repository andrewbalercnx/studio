import { getModelCapabilities } from '@/lib/tts-config';
import { stripAudioTags } from '../books/cast';

/**
 * The words as ElevenLabs `modelId` should be given them: eleven_v3 renders [directions] (and reads in a
 * British accent when told to); older models would read the brackets aloud, so they are stripped. One
 * rule for Book narration and the parent's on-the-spot speech.
 */
export function spokenText(modelId: string, text: string): string {
  return getModelCapabilities(modelId).supportsAudioTags ? `[British accent] ${text}` : stripAudioTags(text).trim();
}

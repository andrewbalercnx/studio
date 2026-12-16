import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/server-auth';
import { getSpeechDeps, previewVoice } from '@/server/speech';
import { speechError } from '@/server/speech/http';

/**
 * POST /api/voices/preview — a short sample of a voice. Body `{ voiceName }`: a preset ElevenLabs voice
 * or one of the parent's cloned voices. Through the AI harness with the `narration` model; while
 * `purchasing` is on, spends AI credits for read-aloud.
 *
 * Response `{ ok: true, audioData (base64 MP3), mimeType }`. Errors `{ ok: false, errorMessage, code? }`:
 * 400 `INVALID_BODY` / `VOICE_NOT_FOUND`, 402 `ENTITLEMENT_LIMIT`, 429 `AI_SAFETY_CAP`, 503 `TTS_NOT_CONFIGURED`.
 */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const body = (await request.json().catch(() => ({}))) as { voiceName?: unknown };
    const { audioData, mimeType } = await previewVoice(await getSpeechDeps(), user.uid, body.voiceName);
    return NextResponse.json({ ok: true, audioData, mimeType });
  } catch (e) {
    return speechError(e, '[api/voices/preview]');
  }
}

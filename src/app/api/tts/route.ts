import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/server-auth';
import { getSpeechDeps, speak } from '@/server/speech';
import { speechError } from '@/server/speech/http';

/**
 * POST /api/tts — read `text` aloud now (the parent's pronunciation test).
 *
 * Body `{ text, voiceId? }`: a preset voice or one of the family's cloned voices (anything else uses
 * the default voice). Runs through the AI harness with the `narration` model (src/server/speech) and,
 * while `purchasing` is on, spends AI credits for read-aloud (per 1,000 characters).
 *
 * Response `{ ok: true, audioData (base64 MP3), mimeType, voiceId }`. Errors `{ ok: false, errorMessage, code? }`:
 * 400 `INVALID_BODY` / `TEXT_TOO_LONG`, 402 `ENTITLEMENT_LIMIT` (no AI credits), 429 `AI_SAFETY_CAP`,
 * 503 `TTS_NOT_CONFIGURED`.
 */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const body = (await request.json().catch(() => ({}))) as { text?: unknown; voiceId?: unknown };
    const result = await speak(await getSpeechDeps(), user.uid, body);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return speechError(e, '[api/tts]');
  }
}


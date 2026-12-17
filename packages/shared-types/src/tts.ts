// ============================================================================
// TTS
// ============================================================================

/** Response from `POST /api/tts`: the audio itself, base64. */
export type TTSResponse = {
  ok: boolean;
  audioData?: string;
  mimeType?: string;
  voiceId?: string;
  errorMessage?: string;
};

/** Request body for `POST /api/tts`: a preset voice or one of the family's cloned voices. */
export type TTSRequest = {
  text: string;
  voiceId?: string;
};

/**
 * The animated ("dancing") avatar providers, ported from the former
 * `avatar-animation-flow` (slice 5.7).
 *
 * A render takes minutes (Kling 1.6 Pro: about five), longer than one job
 * request may run (300 s). So a render is two steps, each a short request:
 * `submit` starts it and returns a handle; `check` looks once and says
 * pending, done (with the video) or failed. The `likeness.animate` job submits
 * through the AI harness (`call`, purpose `likeness.animate`: circuit breaker,
 * retries, logging); `likeness.animate.check` jobs check the handle on a timer.
 * A still-rendering video is never a timeout, so it never retries a paid
 * render or trips the breaker.
 *
 * The model id picks the provider:
 * - `fal-ai/…` (default `fal-ai/kling-video/v1.6/pro/image-to-video`): fal.ai
 *   queue API with `FAL_KEY`; the same image as head and tail frame loops it.
 * - `veo-…` or `googleai/veo-…`: Veo through the Gemini API long-running
 *   `predictLongRunning`, with `GEMINI_API_KEY`.
 */
import { JobFailure } from '../jobs/registry';

export type VideoResult = { bytes: Buffer; contentType: string; generatedWith: string };
export type FetchLike = typeof fetch;

export type VideoHandle =
  | { provider: 'fal'; model: string; statusUrl: string; responseUrl: string }
  | { provider: 'veo'; model: string; operation: string };

export type VideoCheck = { state: 'pending' } | { state: 'done'; video: VideoResult } | { state: 'failed'; message: string };

export type VideoProvider = {
  /** Start a render of the avatar. `image` is only read by providers that need the bytes (Veo). */
  submit(input: { model: string; imageUrl: string; image: () => Promise<{ bytes: Buffer; contentType: string }> }): Promise<VideoHandle>;
  /** Look once; never waits for the render. */
  check(handle: VideoHandle): Promise<VideoCheck>;
};

export const ANIMATION_PROMPT =
  'A cute cartoon character dancing joyfully. The character sways side to side, waves their arms, and bobs gently up and down in a happy dance. They stay in place. Smooth looping motion appropriate for young children.';

/** The still "dance pose" drawn when no video can be made (the former flow's fallback). */
export const DANCE_POSE_PROMPT = `Generate a new image based on this avatar. Create a fun dancing pose variation:
- Arms raised or moving in a dance gesture
- A happy, energetic expression
- The same art style and character appearance
- A slight bounce or movement feel to the pose
- Keep the same background style

Output the generated image directly. Do not describe what you would create - actually generate and output the image.`;

const VEO_BASE = 'https://generativelanguage.googleapis.com/v1beta';

async function json<T>(response: Response, what: string): Promise<T> {
  if (!response.ok) throw new Error(`${what} failed: ${response.status} ${(await response.text()).slice(0, 200)}`);
  return (await response.json()) as T;
}

export function isVeoModel(model: string): boolean {
  return /(^|\/)veo-/.test(model);
}

/** Providers keyed from the environment; `fetchImpl` is injectable for tests. */
export function videoProvider(env: { falKey?: string; geminiKey?: string }, fetchImpl: FetchLike = fetch): VideoProvider {
  const falHeaders = () => {
    if (!env.falKey) throw new JobFailure('ANIMATION_NOT_CONFIGURED', 'FAL_KEY is not set', { retryable: false });
    return { Authorization: `Key ${env.falKey}`, 'Content-Type': 'application/json' };
  };
  const geminiKey = () => {
    if (!env.geminiKey) throw new JobFailure('ANIMATION_NOT_CONFIGURED', 'GEMINI_API_KEY is not set', { retryable: false });
    return env.geminiKey;
  };

  return {
    async submit({ model, imageUrl, image }) {
      if (isVeoModel(model)) {
        const key = geminiKey();
        const veoModel = model.replace(/^googleai\//, '');
        const { bytes, contentType } = await image();
        const started = await json<{ name?: string }>(
          await fetchImpl(`${VEO_BASE}/models/${veoModel}:predictLongRunning?key=${key}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              instances: [{ prompt: ANIMATION_PROMPT, image: { bytesBase64Encoded: bytes.toString('base64'), mimeType: contentType } }],
              parameters: { aspectRatio: '1:1', sampleCount: 1, durationSeconds: 5 },
            }),
          }),
          'Veo start'
        );
        if (!started.name) throw new Error('Veo start returned no operation name');
        return { provider: 'veo', model: veoModel, operation: started.name };
      }
      const submitted = await json<{ status_url?: string; response_url?: string }>(
        await fetchImpl(`https://queue.fal.run/${model}`, {
          method: 'POST',
          headers: falHeaders(),
          body: JSON.stringify({ image_url: imageUrl, tail_image_url: imageUrl, prompt: ANIMATION_PROMPT, duration: '5', aspect_ratio: '1:1' }),
        }),
        'fal.ai submit'
      );
      if (!submitted.status_url || !submitted.response_url) throw new Error('fal.ai submit response missing status_url/response_url');
      return { provider: 'fal', model, statusUrl: submitted.status_url, responseUrl: submitted.response_url };
    },

    async check(handle) {
      if (handle.provider === 'fal') {
        const headers = falHeaders();
        const status = await json<{ status?: string; error?: unknown }>(await fetchImpl(handle.statusUrl, { headers }), 'fal.ai status');
        if (status.status === 'FAILED' || status.error) {
          return { state: 'failed', message: `fal.ai job failed: ${JSON.stringify(status.error ?? 'unknown').slice(0, 200)}` };
        }
        if (status.status !== 'COMPLETED') return { state: 'pending' };
        const result = await json<{ video?: { url?: string } }>(await fetchImpl(handle.responseUrl, { headers }), 'fal.ai result');
        const videoUrl = result.video?.url;
        if (!videoUrl) return { state: 'failed', message: 'fal.ai completed without a video URL' };
        const video = await fetchImpl(videoUrl);
        if (!video.ok) throw new Error(`fal.ai video download failed: ${video.status}`);
        return { state: 'done', video: { bytes: Buffer.from(await video.arrayBuffer()), contentType: 'video/mp4', generatedWith: handle.model } };
      }

      const key = geminiKey();
      type Sample = { video?: { bytesBase64Encoded?: string; uri?: string } };
      type Op = { done?: boolean; error?: { message?: string }; response?: { generatedSamples?: Sample[]; generateVideoResponse?: { generatedSamples?: Sample[] } } };
      const op = await json<Op>(await fetchImpl(`${VEO_BASE}/${handle.operation}?key=${key}`), 'Veo poll');
      if (op.error) return { state: 'failed', message: `Veo operation error: ${op.error.message ?? 'unknown'}` };
      if (!op.done) return { state: 'pending' };
      const response = op.response ?? {};
      const video = (response.generatedSamples ?? response.generateVideoResponse?.generatedSamples)?.[0]?.video;
      if (video?.bytesBase64Encoded) {
        return { state: 'done', video: { bytes: Buffer.from(video.bytesBase64Encoded, 'base64'), contentType: 'video/mp4', generatedWith: handle.model } };
      }
      if (video?.uri) {
        const url = video.uri.startsWith('https://') ? video.uri : `${VEO_BASE}/files/${video.uri.split('/').pop()}?key=${key}`;
        const downloaded = await fetchImpl(url);
        if (!downloaded.ok) throw new Error(`Veo video download failed: ${downloaded.status}`);
        return { state: 'done', video: { bytes: Buffer.from(await downloaded.arrayBuffer()), contentType: 'video/mp4', generatedWith: handle.model } };
      }
      return { state: 'failed', message: 'Veo completed without a video' };
    },
  };
}

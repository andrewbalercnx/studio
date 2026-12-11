import { describe, expect, it, vi } from 'vitest';
import { videoProvider, type FetchLike } from '../animation';

function fakeFetch(routes: Record<string, () => Response>) {
  return vi.fn(async (url: string | URL | Request) => {
    const key = Object.keys(routes).find((k) => String(url).startsWith(k));
    if (!key) throw new Error(`unexpected fetch ${String(url)}`);
    return routes[key]();
  }) as unknown as FetchLike & ReturnType<typeof vi.fn>;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const image = async () => ({ bytes: Buffer.from('png'), contentType: 'image/png' });

describe('fal.ai video provider', () => {
  const handle = { provider: 'fal' as const, model: 'fal-ai/kling', statusUrl: 'https://queue.fal.run/s', responseUrl: 'https://queue.fal.run/r' };

  it('submits once and returns a handle without waiting', async () => {
    const f = fakeFetch({ 'https://queue.fal.run/fal-ai/kling': () => json({ status_url: handle.statusUrl, response_url: handle.responseUrl }) });
    const result = await videoProvider({ falKey: 'k' }, f).submit({ model: 'fal-ai/kling', imageUrl: 'https://img/a.png', image });
    expect(result).toEqual(handle);
    expect(f).toHaveBeenCalledTimes(1);
    const body = JSON.parse((f.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toMatchObject({ image_url: 'https://img/a.png', tail_image_url: 'https://img/a.png', duration: '5' });
  });

  it('reports a render still in the queue as pending', async () => {
    const f = fakeFetch({ [handle.statusUrl]: () => json({ status: 'IN_PROGRESS' }) });
    expect(await videoProvider({ falKey: 'k' }, f).check(handle)).toEqual({ state: 'pending' });
  });

  it('downloads the video once the render is done', async () => {
    const f = fakeFetch({
      [handle.statusUrl]: () => json({ status: 'COMPLETED' }),
      [handle.responseUrl]: () => json({ video: { url: 'https://v.fal.media/x.mp4' } }),
      'https://v.fal.media/x.mp4': () => new Response('mp4bytes'),
    });
    const result = await videoProvider({ falKey: 'k' }, f).check(handle);
    expect(result).toMatchObject({ state: 'done', video: { contentType: 'video/mp4', generatedWith: 'fal-ai/kling' } });
    expect(result.state === 'done' && result.video.bytes.toString()).toBe('mp4bytes');
  });

  it('reports a failed render', async () => {
    const f = fakeFetch({ [handle.statusUrl]: () => json({ status: 'FAILED', error: 'bad image' }) });
    expect(await videoProvider({ falKey: 'k' }, f).check(handle)).toMatchObject({ state: 'failed', message: expect.stringContaining('bad image') });
  });

  it('fails without retry when FAL_KEY is not set', async () => {
    await expect(videoProvider({}, fakeFetch({})).submit({ model: 'fal-ai/kling', imageUrl: 'x', image })).rejects.toMatchObject({ code: 'ANIMATION_NOT_CONFIGURED', retryable: false });
  });
});

describe('Veo video provider', () => {
  const base = 'https://generativelanguage.googleapis.com/v1beta';

  it('starts an operation with the image bytes', async () => {
    const f = fakeFetch({ [`${base}/models/veo-3:predictLongRunning`]: () => json({ name: 'operations/abc' }) });
    expect(await videoProvider({ geminiKey: 'g' }, f).submit({ model: 'googleai/veo-3', imageUrl: 'x', image })).toEqual({ provider: 'veo', model: 'veo-3', operation: 'operations/abc' });
  });

  it('is pending until done, then returns the inline video', async () => {
    const handle = { provider: 'veo' as const, model: 'veo-3', operation: 'operations/abc' };
    let done = false;
    const f = fakeFetch({
      [`${base}/operations/abc`]: () =>
        json(done ? { done: true, response: { generateVideoResponse: { generatedSamples: [{ video: { bytesBase64Encoded: Buffer.from('v').toString('base64') } }] } } } : { done: false }),
    });
    const provider = videoProvider({ geminiKey: 'g' }, f);
    expect(await provider.check(handle)).toEqual({ state: 'pending' });
    done = true;
    expect(await provider.check(handle)).toMatchObject({ state: 'done', video: { contentType: 'video/mp4' } });
  });
});

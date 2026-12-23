/**
 * The storyteller's voice and pictures for a prompt turn (issue #181): what a child who cannot read
 * needs to make a story.
 *
 * `dressTurn` runs after the engine replied and before the turn is committed, so the turn is stored
 * whole and every client (the web reads `turns` with listeners, mobile reads the API) gets it at once:
 *
 *   - each option's picture (turn-pictures.ts);
 *   - while the parent has turned on spoken story choices (`children.spokenTurns`, default off), the prompt and each
 *     option read aloud in the child's narrator voice, made in parallel, stored as MP3s under
 *     `stories/{storyId}/turns/{index}/`, and their URLs written on the turn (`turn.narration`).
 *
 * Narration here spends no AI credits (owner decision, 2026-12-22): it is part of making a story, and a
 * metered voice could fall silent mid-story when credits run out, which is when a pre-reader needs it.
 * It still counts toward the family's safety cap through the turn's own `story_turn` meter.
 *
 * Nothing here can fail a turn: a clip that errors or takes longer than `CLIP_DEADLINE_MS` is null, and
 * the client then reads the words with the device's own voice.
 */
import { randomUUID } from 'node:crypto';
import type { AIHarness } from '../ai/harness';
import type { BlobStore } from '../books/media';
import type { TextToSpeech } from '../books/deps';
import type { TurnNarration, TurnOptionPicture } from '../data/schemas/story';
import { spokenText } from '../speech/spoken';
import type { StoryContext } from './context';
import { renderCastTokens } from './tokens';
import { pictureFor } from './turn-pictures';

export type TurnVoiceDeps = {
  ai: Pick<AIHarness, 'call'>;
  tts: TextToSpeech;
  blobs: BlobStore;
  /** TEST_MODE seam: a fixed clip instead of a TTS call. */
  testMode: () => boolean;
  /** The clip TEST_MODE stores. */
  testClipUrl?: string;
};

/** How long a turn waits for one clip before going on without it. */
export const CLIP_DEADLINE_MS = 12_000;

type Option = { id: string; text: string; display: string; preselected?: boolean };
type Reply = { index: number; kind: string; prompt?: string | null; options?: Option[] | null };

/** Stored text → what the narrator says: names as pronounced, no cast tokens. */
export function narrationTextOf(ctx: Pick<StoryContext, 'roster'>, text: string): string {
  return renderCastTokens(text, (id) => {
    const person = ctx.roster.find((p) => p.castId === id);
    return person ? person.namePronunciation || person.displayName : null;
  })
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function withDeadline<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

async function clip(deps: TurnVoiceDeps, ctx: StoryContext, reply: Reply, part: string, text: string, voiceId: string): Promise<string | null> {
  if (!text) return null;
  if (deps.testMode()) return deps.testClipUrl ?? null;
  const work = (async () => {
    const { result: audio, model } = await deps.ai.call({
      purpose: 'narration',
      flowName: 'story.turnVoice',
      ownerUid: ctx.ownerUid,
      logPrompt: text,
      run: (resolved) => {
        const modelId = resolved.model.replace(/^elevenlabs\//, '');
        return deps.tts({ text: spokenText(modelId, text), voiceId, modelId });
      },
    });
    const stored = await deps.blobs.save(`stories/${ctx.storyId}/turns/${reply.index}/${part}-${randomUUID()}.mp3`, audio, 'audio/mpeg', {
      storyId: ctx.storyId,
      turn: String(reply.index),
      part,
      voiceId,
      model: model.model,
    });
    return stored.url;
  })();
  try {
    return await withDeadline(work, CLIP_DEADLINE_MS);
  } catch (error) {
    console.warn('[creation] Turn narration clip failed', ctx.storyId, reply.index, part, (error as Error)?.message ?? error);
    return null;
  } finally {
    // A clip that missed the deadline may still fail later; keep that off the unhandled-rejection path.
    work.catch(() => undefined);
  }
}

/** The turn's narration, or null when read-aloud is off for this child or the turn is not a prompt. */
async function narrate(deps: TurnVoiceDeps, ctx: StoryContext, reply: Reply): Promise<TurnNarration | null> {
  if (reply.kind !== 'prompt' || !ctx.readAloud?.on) return null;
  const voiceId = ctx.readAloud.voiceId;
  const options = reply.options ?? [];
  const [promptUrl, ...optionClips] = await Promise.all([
    clip(deps, ctx, reply, 'prompt', narrationTextOf(ctx, reply.prompt ?? ''), voiceId),
    ...options.map((o) => clip(deps, ctx, reply, `option-${o.id}`, narrationTextOf(ctx, o.text), voiceId)),
  ]);
  return { voiceId, promptUrl, optionUrls: Object.fromEntries(options.map((o, i) => [o.id, optionClips[i] ?? null])) };
}

type Dressed<R extends Reply> = Omit<R, 'options'> & {
  options: R['options'] extends Array<infer O> | null | undefined ? Array<O & { picture: TurnOptionPicture | null }> | Extract<R['options'], null | undefined> : never;
  narration?: TurnNarration | null;
};

/** The reply turn with its option pictures and, while read-aloud is on, its narration. */
export async function dressTurn<R extends Reply>(
  deps: TurnVoiceDeps | undefined,
  ctx: StoryContext,
  reply: R
): Promise<Dressed<R>> {
  if (reply.kind !== 'prompt') return reply as unknown as Dressed<R>;
  const avatarOf = (castId: string) => ctx.roster.find((p) => p.castId === castId)?.avatarUrl ?? null;
  const options = reply.options?.map((o) => ({ ...o, picture: pictureFor(o, ctx.hero.castId, avatarOf) })) ?? reply.options;
  const dressed = { ...reply, options } as unknown as Dressed<R>;
  if (!deps) return dressed;
  return { ...dressed, narration: await narrate(deps, ctx, reply) };
}

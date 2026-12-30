/**
 * The cast check: every character who takes part in a finished story joins its
 * cast, so the book can draw them.
 *
 * Storytellers name characters in their prose without introducing them through
 * an option: a story type's own coach and bandmates, a teacher, a shopkeeper.
 * They were never cast, so the book's page art, which draws exactly the page's
 * cast and "no other people or figures" (books/art-prompts.ts), left them out.
 * Andrew's 2026-12-30 dance story: the text was full of the other dancers and
 * the tiger dance master, and every picture showed only the child until the
 * last page, where the family (who were cast) appeared.
 *
 * One call (`creation.castCheck`) reads the finished story and lists who takes
 * part but is not cast. Each becomes a story character (`origin: 'story'`,
 * avatar job, as an option's newcomer does). A named one is put into the text
 * as a token; an unnamed one ("the tiger dance master") keeps the story's words
 * and joins the cast without a token (`Done.castWithoutToken`), with a
 * description the pagination reads to find them. Crowds and people only spoken
 * of stay out. A failed call leaves the story as it was.
 */
import { z } from 'zod';
import { castReference, displayText, type StoryContext } from '../context';
import type { Done, EngineDeps, NewCastMember } from '../engine';
import { castToken, tokenizeNames } from '../tokens';
import { generate, introduceCharacter } from './shared';

/** At most this many characters join a story from the check: a picture holds only so many. */
export const MAX_CAST_CHECK_NEWCOMERS = 4;

export const castCheckSchema = z.object({
  characters: z
    .array(z.object({ name: z.string().nullish(), called: z.string().min(1), look: z.string().min(1), type: z.string().nullish() }))
    .nullish(),
});
export type CastCheck = z.infer<typeof castCheckSchema>;

export function castCheckPrompt(ctx: StoryContext, text: string): string {
  return `Read this finished children's story and list every character who takes part in it but is not in WHO IS WHO below.

A character takes part if they do or say something, or are with the main child in a scene: a teacher, a coach, a bandmate, a shopkeeper, a dragon, a talking toy.

Leave out:
- everyone in WHO IS WHO, and anyone written as a token such as ${castToken('abc123')};
- crowds and groups where nobody is singled out (the audience, the crowd, everyone at the party);
- anyone only spoken of who is never there (a famous dancer she admires, a grandma far away).

For each character give:
- name: their name exactly as the story writes it ("Odo", "Coach Otto"), or null if the story never names them;
- called: the words the story first uses for them ("the tiger dance master", "her bandmate Odo");
- look: who they are and what they look like, from what the story says: kind of person or animal, size, colours, clothes. Where the story says nothing about their look, give a plain look that fits who they are;
- type: one of Family, Friend, Pet, Toy, Other.

The most important character first. Return an empty list if everyone is already in WHO IS WHO.

**WHO IS WHO:**
${castReference(ctx, text)}

**STORY:**
${text}

Respond with a single JSON object: {"characters": [{"name": "Coach Otto", "called": "Coach Otto, the tiger dance teacher", "look": "a friendly orange tiger with black stripes and a huge toothy grin who teaches dance", "type": "Other"}]}`;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "the tiger dance master" → "Tiger dance master": what an unnamed character is called outside the text. */
export function nameForUnnamed(called: string): string {
  const bare = called.trim().replace(/^(?:the|a|an|her|his|their)\s+/i, '');
  return bare.charAt(0).toUpperCase() + bare.slice(1);
}

export async function castCheckDone(deps: EngineDeps, ctx: StoryContext, done: Done): Promise<Done> {
  let check: CastCheck;
  try {
    check = await generate(deps, ctx, {
      flowName: 'creation.castCheck',
      prompt: castCheckPrompt(ctx, done.text),
      schema: castCheckSchema,
      temperature: 0.2,
      maxOutputTokens: 3000,
      fixture: () => ({ characters: [] }),
    });
  } catch (error) {
    console.warn('[creation] creation.castCheck left the cast as it was', (error as Error)?.message ?? error);
    return done;
  }

  const shown = displayText(ctx, done.text);
  const known = ctx.roster.map((p) => p.displayName);
  let text = done.text;
  const added: NewCastMember[] = [];
  const withoutToken: string[] = [];
  for (const found of check.characters ?? []) {
    if (added.length >= MAX_CAST_CHECK_NEWCOMERS) break;
    // A name the story does not use is the model's invention; a roster name is already someone.
    const name = found.name?.trim();
    const named = name && shown.includes(name) ? name : null;
    const displayName = named ?? nameForUnnamed(found.called);
    if (known.some((k) => sameName(k, displayName)) || added.some((a) => a.kind === 'new' && sameName(a.character.displayName, displayName))) continue;
    const member = await introduceCharacter(deps, ctx, {
      name: displayName,
      // An unnamed one is found by the pagination from their description: it says what the story calls them.
      label: named ? found.look : `${found.called}: ${found.look}`,
      type: found.type,
      storyContext: shown.slice(0, 600),
    });
    added.push(member);
    if (named) text = tokenizeNames(text, [{ castId: member.castId, displayName: named }]);
    else withoutToken.push(member.castId);
  }
  if (added.length === 0) return done;
  return {
    ...done,
    text,
    addCast: [...(done.addCast ?? []), ...added],
    castWithoutToken: [...(done.castWithoutToken ?? []), ...withoutToken],
  };
}

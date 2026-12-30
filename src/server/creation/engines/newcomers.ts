/**
 * The cast is the only way into a story.
 *
 * Who is in a story was kept twice: in the text, which a storyteller writes
 * freely, and in the cast, which grew only when the child picked an option
 * flagged as bringing someone in. The Book draws exactly the cast
 * (books/art-prompts.ts: "no other people or figures"), so anyone written in
 * outside it was never drawn. On 2026-12-30 a dance story's text was full of
 * bandmates and a tiger dance master the story type itself asked for, and
 * every picture showed only the child until the family on the last page.
 *
 * Now every call that writes story text says who it brings in
 * (`newCharacters`, with `NEW_CHARACTERS_RULE` in its prompt), and
 * `castNewcomers` casts them on that turn: a story character with a profile and
 * an avatar, a token in the text from the first mention, introduced to the
 * child before the prompt that names them. A story type's own characters
 * (`characters` on the story type) are cast when the story starts
 * (`castStoryTypeCharacters`).
 *
 * The same call holds the line without a model: a name from the story's list
 * of made-up names (names.ts) that the text uses but nobody in the cast has is
 * someone made up and not declared, and is cast too, described from the
 * sentences that name them; a family member named without a token joins the
 * cast. Every finished story passes through it last (`withSimplify`), so a
 * rewrite cannot leave anyone outside.
 */
import { z } from 'zod';
import type { StoryTypeCharacter } from '@/lib/story-type-schema';
import { displayText, madeUpNames, type StoryContext } from '../context';
import type { EngineDeps, NewCastMember } from '../engine';
import { castToken, tokenizeNames } from '../tokens';
import { addExistingToCast, introduceCharacter } from './shared';

/** The field every story-writing call returns. */
export const newCharactersSchema = z
  .array(
    z.object({
      name: z.string().describe('Their name as the text writes it: one of the names in the story rules, or the name the child gave.'),
      label: z.string().describe('Who they are and how they look, e.g. "a big friendly tiger with orange fur who teaches dance".'),
      type: z.string().nullish().describe('One of: Family, Friend, Pet, Toy, Other.'),
    })
  )
  .nullish()
  .describe('Everyone this text brings into the story for the first time. Empty when nobody new appears.');

export type DeclaredNewcomer = { name: string; label: string; type?: string | null };

/** In every prompt whose output has `newCharacters`. */
export const NEW_CHARACTERS_RULE =
  'NEW CHARACTERS: everyone who takes part in the story is drawn in its pictures, so each is a character. The first time you bring someone in who is not in the story yet (a teacher, a coach, a bandmate, a talking animal), give them a name from the story rules (or the name the child gave), call them by that name in the text, and list them in "newCharacters" with who they are and how they look. Crowds and background people who do nothing that matters (the audience, other shoppers) stay unnamed and unlisted.';

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const hasWord = (name: string, word: string) => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).includes(word.toLowerCase());

/** Uses of `name` as a whole word, capitalised, not at the start of a sentence (where "Sunny" or "Plum" may be just a word). */
function namedMidSentence(text: string, name: string): boolean {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, 'gu');
  for (const match of text.matchAll(pattern)) {
    const before = text.slice(0, match.index).trimEnd();
    if (before.length > 0 && !/[.!?"“”'‘’:\n]$/.test(before)) return true;
  }
  return false;
}

/** The sentences that name someone: what an undeclared character is described from. */
function sentencesNaming(text: string, name: string): string {
  const sentences = text.match(/[^.!?\n]+[.!?]*/g) ?? [];
  return sentences.filter((s) => s.includes(name)).join(' ').trim().slice(0, 600);
}

/**
 * Cast everyone `texts` brings in: the declared newcomers, any name from the story's list the text
 * uses that nobody in the cast has, and family members named without a token. Returns the texts with
 * their names as tokens and the cast changes for the turn.
 */
export async function castNewcomers(
  deps: EngineDeps,
  ctx: StoryContext,
  texts: string[],
  declared: DeclaredNewcomer[] | null | undefined
): Promise<{ texts: string[]; addCast: NewCastMember[]; tokenize: (text: string) => string }> {
  const pool = madeUpNames(ctx);
  const shown = texts.map((t) => displayText(ctx, t)).join('\n');
  const addCast: NewCastMember[] = [];
  const tokenized: Array<{ castId: string; displayName: string }> = [];

  const join = (castId: string, displayName: string) => {
    const existing = addExistingToCast(ctx, castId, 'ai');
    if (existing) addCast.push(existing);
    tokenized.push({ castId, displayName });
  };

  for (const entry of declared ?? []) {
    const name = entry.name?.trim();
    if (!name || !shown.includes(name)) continue;
    const known = ctx.roster.find((p) => same(p.displayName, name));
    if (known) {
      if (!known.isHero) join(known.castId, known.displayName);
      continue;
    }
    const member = await introduceCharacter(deps, ctx, { name, label: entry.label, type: entry.type, storyContext: sentencesNaming(shown, name) || shown.slice(0, 600) });
    addCast.push(member);
    tokenized.push({ castId: member.castId, displayName: name });
  }

  // Made up and not declared: a name from the story's list that nobody has (as their name, or in it: "Coach Percy").
  for (const name of pool) {
    if (ctx.roster.some((p) => hasWord(p.displayName, name)) || !namedMidSentence(shown, name)) continue;
    const member = await introduceCharacter(deps, ctx, { name, label: name, storyContext: sentencesNaming(shown, name) });
    addCast.push(member);
    tokenized.push({ castId: member.castId, displayName: name });
  }

  // Family members the text names without a token.
  for (const person of ctx.roster) {
    if (person.isHero || ctx.cast.some((p) => p.castId === person.castId) || person.displayName.trim().length < 2) continue;
    if (texts.some((t) => namedMidSentence(t, person.displayName))) join(person.castId, person.displayName);
  }

  const tokenize = (text: string) => (tokenized.length === 0 ? text : tokenizeNames(text, tokenized));
  return { texts: texts.map(tokenize), addCast, tokenize };
}

/** Which cast member plays each of the story type's parts (`modeState.storyTypeCast`). */
export type StoryTypeCast = Array<{ role: string; castId: string; look: string }>;

/**
 * A story type's own characters join the cast when the story starts, each with the name the story
 * type gives or the next free name from the story's list, and their look kept word for word.
 */
export async function castStoryTypeCharacters(
  deps: EngineDeps,
  ctx: StoryContext,
  characters: StoryTypeCharacter[]
): Promise<{ addCast: NewCastMember[]; parts: StoryTypeCast }> {
  const addCast: NewCastMember[] = [];
  const parts: StoryTypeCast = [];
  for (const character of characters) {
    const name = character.name?.trim() || madeUpNames(ctx)[0];
    if (!name) continue;
    const member = await introduceCharacter(deps, ctx, {
      name,
      label: `${character.role}: ${character.look}`,
      type: character.type,
      look: `${character.role}: ${character.look}`,
      storyContext: `${name} is ${character.role} in this story.`,
    });
    addCast.push(member);
    parts.push({ role: character.role, castId: member.castId, look: character.look });
  }
  return { addCast, parts };
}

/** The story type's characters as the storyteller reads them: who plays each part. */
export function storyTypeCastSection(ctx: StoryContext, parts: StoryTypeCast | undefined): string {
  const lines = (parts ?? [])
    .map((part) => {
      const person = ctx.roster.find((p) => p.castId === part.castId);
      return person ? `- ${part.role}: ${castToken(part.castId)} (${person.displayName}). ${part.look}` : null;
    })
    .filter(Boolean);
  if (lines.length === 0) return '';
  return `=== THIS STORY'S OWN CHARACTERS ===
These characters belong to this kind of story and are in it from the start. Wherever the instructions name one of these parts, it is played by this character: call them by their token, and keep their look exactly as written.
${lines.join('\n')}`;
}

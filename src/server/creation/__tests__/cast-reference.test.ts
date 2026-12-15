import { describe, expect, it } from 'vitest';
import { castReference, formatStoryContext, SIBLINGS_RULE, type CastPerson } from '../context';

function person(castId: string, over: Partial<CastPerson>): CastPerson {
  return {
    castId,
    ref: { kind: 'character', id: castId },
    displayName: castId,
    pronouns: null,
    description: null,
    likes: [],
    dislikes: [],
    characterType: null,
    relationship: null,
    age: null,
    dateOfBirth: null,
    appearance: null,
    isHero: false,
    scopedChildId: null,
    origin: 'parent',
    usageCount: 0,
    lastUsedMs: 0,
    ...over,
  };
}

const sam = person('sam', { ref: { kind: 'child', id: 'sam' }, displayName: 'Sam', age: 11, pronouns: 'he/him', isHero: true });
const maya = person('maya', { ref: { kind: 'child', id: 'maya' }, displayName: 'Maya', age: 14, pronouns: 'she/her' });
const gran = person('gran', { displayName: 'Nana', characterType: 'Family', relationship: 'Grandma' });
const otter = person('otter', { displayName: 'Pip', characterType: 'Pet', origin: 'story' });
const roster = [sam, maya, gran, otter];

describe('castReference (who is who, for the passes that rewrite a finished story)', () => {
  it("gives each person in the text their relationship to the main child, age and pronouns", () => {
    const ref = castReference({ roster, hero: sam }, '[[cast:maya]] tapped the screen. [[cast:otter]] swam by. [[cast:gran]] waved.');
    expect(ref).toContain("- [[cast:sam]] = Sam: the main child, 11 years old, he/him");
    expect(ref).toContain("- [[cast:maya]] = Maya: the main child's sister, 14 years old, she/her");
    expect(ref).toContain("- [[cast:gran]] = Nana: the main child's Grandma, they/them");
    expect(ref).toContain('- [[cast:otter]] = Pip: pet');
    expect(ref).not.toContain('Pip: pet, they/them');
    expect(ref).toContain('Everyone keeps the relationship, age and pronouns given here');
  });

  it('leaves out people the text does not mention, but always names the main child', () => {
    const ref = castReference({ roster, hero: sam }, 'Nobody here.');
    expect(ref).toContain('[[cast:sam]]');
    expect(ref).not.toContain('[[cast:maya]]');
  });

  it('the story context says brothers and sisters stay children, only when there are some', () => {
    const base = { cast: [sam], hero: sam, castMembers: [], childAge: 11 } as unknown as Parameters<typeof formatStoryContext>[0];
    expect(formatStoryContext({ ...base, roster }).fullContext).toContain(SIBLINGS_RULE);
    expect(formatStoryContext({ ...base, roster: [sam] }).fullContext).not.toContain(SIBLINGS_RULE);
  });
});

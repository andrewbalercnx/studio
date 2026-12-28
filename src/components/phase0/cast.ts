import type { StoryDoc, TurnDoc } from '@/lib/stories/types';

type Turn = Pick<TurnDoc, 'index' | 'kind' | 'addedCast' | 'introducedCast'>;

// The story and turn listeners can arrive in either order. Only reveal a
// non-setup member once their joining prompt is visible to the player.
export function visibleCompanions(
  cast: StoryDoc['cast'],
  turns: readonly Turn[],
  met: ReadonlySet<string>,
  through: number,
) {
  const known = new Set<string>();
  for (const turn of turns) {
    if (turn.kind !== 'prompt' || turn.index > through) continue;
    for (const id of turn.addedCast ?? []) {
      if (turn.index < through || !turn.introducedCast?.includes(id) || met.has(id)) known.add(id);
    }
  }
  return (cast ?? [])
    .filter((member) => member.role === 'supporting' && (member.addedBy === 'setup' || known.has(member.castId)))
    .slice(-2)
    .map((member) => member.ref);
}

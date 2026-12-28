import type { TurnDoc } from '@/lib/stories/types';
import { destination } from './story-setting';

type Turn = Pick<TurnDoc, 'index' | 'role' | 'kind' | 'inputDisplay' | 'promptDisplay'>;

// Pair only adjacent turns. A missing prompt must never borrow another answer's question.
export function recapPages(turns: readonly Turn[]) {
  const prompts = new Map(turns.filter(t => t.kind === 'prompt' && t.role === 'ai')
    .map(t => [t.index, t.promptDisplay?.trim()]));
  let place: ReturnType<typeof destination>;
  return turns.filter(t => t.role === 'child' && t.kind === 'input' && t.inputDisplay?.trim())
    .sort((a, b) => a.index - b.index)
    .map(t => {
      const answer = t.inputDisplay!.trim();
      place = destination(answer) ?? place;
      return { index: t.index, question: prompts.get(t.index - 1), answer, place };
    });
}

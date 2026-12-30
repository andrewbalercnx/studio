type TurnDoc = { index: number; kind: string; role: string; inputDisplay?: string | null };

export type Setting = 'castle' | 'forest' | 'moon' | 'cave';

// Match standalone destinations, not incidental mentions, alternatives or names.
export function destination(label: string): Setting | undefined {
  const place = label.trim().toLowerCase()
    .replace(/[.!]+$/, '')
    .replace(/^(?:(?:go|walk|run|fly|head) (?:to|into)|visit|explore|enter) /, '')
    .replace(/^(a|the) /, '');
  if (place === 'castle' || place === 'palace') return 'castle';
  if (place === 'forest' || place === 'woods' || place === 'woodland') return 'forest';
  if (place === 'moon') return 'moon';
  if (place === 'cave' || place === 'cavern') return 'cave';
}

// Only committed child turns count. Keep the previous scene through the exit animation.
export function storySetting(
  turns: readonly Pick<TurnDoc, 'index' | 'kind' | 'role' | 'inputDisplay'>[],
  through = Infinity,
): Setting | undefined {
  let latest = -1;
  let setting: Setting | undefined;
  for (const turn of turns) {
    if (turn.index <= latest || turn.index > through || turn.kind !== 'input' || turn.role !== 'child') continue;
    const place = destination(turn.inputDisplay ?? '');
    if (place) {
      latest = turn.index;
      setting = place;
    }
  }
  return setting;
}

/**
 * Personal details a child types (an address, a phone number, an email) are
 * taken out of their words before the words are stored as a turn or sent to a
 * model. The story never needs them, and a Story's turns are kept.
 *
 * Detection is deliberately simple patterns, not a model call: it runs on every
 * typed turn, must be fast and predictable, and a miss is caught by the prompt
 * rule (context.ts `storyRules`) that the storyteller never writes one.
 */
import type { ChildInput } from '../data/schemas/story';

export const PERSONAL_DETAIL_PLACEHOLDER = '[private detail]';

const STREET_WORDS =
  'road|rd|street|st|avenue|ave|lane|ln|drive|dr|close|way|court|ct|crescent|place|pl|terrace|grove|gardens|gdns|boulevard|blvd|row|square|sq|mews|walk|parade|hill';

/** A pattern, and the capture group that is the detail itself (0: the whole match). */
type Detector = { kind: 'email' | 'phone' | 'postcode' | 'address' | 'school'; pattern: RegExp; group?: number };

const DETECTORS: Detector[] = [
  { kind: 'email', pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  // Phone numbers as written, not any long number ("a 1000000 years later" stays):
  // international (+44 (0)20 7946 0018), national with a leading 0 (07700 900123), or 555-123-4567.
  {
    kind: 'phone',
    pattern: /(?:\+\d{1,3}[\s.-]*(?:\(\d{1,5}\)[\s.-]*)?\d(?:[\s.-]*\d){6,}|(?<![\d.])0(?:[\s.-]*\d){9,10}(?![\d])|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/g,
  },
  // UK postcodes (LS1 4AP, SW1A 1AA).
  { kind: 'postcode', pattern: /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi },
  // A house number then a street: "14 Elm Road", "221b Baker Street", optionally with the town after it.
  { kind: 'address', pattern: new RegExp(`\\b\\d{1,5}[a-z]?,?\\s+(?:[A-Z][A-Za-z'-]*\\s+){1,3}(?:${STREET_WORDS})\\b\\.?(?:,?\\s+[A-Z][A-Za-z-]+)?`, 'gi') },
  // The child's own school, introduced as theirs: "my school is St Mary's Primary in Bristol".
  // Only the name (and town) is taken. Case-sensitive, so the name must be capitalised ("my school is
  // boring" stays), and "I go to …" counts only with a school word ("I go to Mars" stays), so a place
  // invented in the story is never taken.
  {
    kind: 'school',
    pattern: /\b[Mm]y [Ss]chool(?: is| called)?\s+((?:[A-Z][\w'.-]*\s*){1,5}(?:(?:in|at)\s+[A-Z][A-Za-z-]+)?)/g,
    group: 1,
  },
  {
    kind: 'school',
    pattern: /\b(?:[Ii] go to|[Ii]'m at|[Ii] am at)\s+((?:[A-Z][\w'.-]*\s+){0,4}(?:Primary|School|Academy|College|Infants|Juniors|High)\b(?:\s+School)?(?:\s+(?:in|at)\s+[A-Z][A-Za-z-]+)?)/g,
    group: 1,
  },
];

export type PersonalDetailHit = { kind: Detector['kind']; text: string };

/** Every personal detail found in `text`, in order of appearance. */
export function findPersonalDetails(text: string): PersonalDetailHit[] {
  const hits: Array<PersonalDetailHit & { index: number }> = [];
  for (const { kind, pattern, group } of DETECTORS) {
    for (const match of text.matchAll(pattern)) {
      const detail = (group ? match[group] : match[0])?.trim();
      if (!detail) continue;
      hits.push({ kind, text: detail, index: match.index ?? 0 });
    }
  }
  return hits.sort((a, b) => a.index - b.index).map(({ kind, text: t }) => ({ kind, text: t }));
}

/** `text` with every personal detail replaced by a placeholder. */
export function redactPersonalDetails(text: string): { text: string; redacted: PersonalDetailHit[] } {
  const redacted = findPersonalDetails(text);
  let out = text;
  for (const { pattern, group } of DETECTORS) {
    out = out.replace(pattern, (whole: string, ...groups: unknown[]) => {
      if (!group) return PERSONAL_DETAIL_PLACEHOLDER;
      const detail = String(groups[group - 1] ?? '');
      const trimmed = detail.trimEnd();
      return detail ? whole.replace(trimmed, PERSONAL_DETAIL_PLACEHOLDER) : whole;
    });
  }
  // "[private detail], [private detail]" → one placeholder.
  out = out.replace(/\[private detail\](?:[\s,]*\[private detail\])+/g, PERSONAL_DETAIL_PLACEHOLDER);
  return { text: out, redacted };
}

/** The child's input with personal details taken out of any typed text. */
export function withoutPersonalDetails(input: ChildInput): ChildInput {
  if (input.kind !== 'text') return input;
  const { text } = redactPersonalDetails(input.text);
  return text === input.text ? input : { ...input, text };
}

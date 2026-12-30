import { z } from 'zod';
import { displayText, type Cast } from './cast';
import type { ManuscriptPageData, RawPage } from './pagination';

const words = (text: string) => text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

// Check the sequence before fitting the page count. If the model starts the
// book again after the last word, only the complete first pass is retained.
// Refrains in the original are consumed in order, just like any other text.
export function oneStory(pages: RawPage[], source: string, cast: Cast): RawPage[] | null {
  const expected = words(displayText(source, cast));
  if (!expected.length) return null;
  let offset = 0;
  const result: RawPage[] = [];
  for (const page of pages) {
    const actual = words(displayText(page.text, cast));
    if (!actual.length) continue;
    if (actual.every((word, i) => word === expected[offset + i])) {
      result.push(page);
      offset += actual.length;
      if (offset === expected.length) return result;
    } else if (actual.length > offset || !actual.every((word, i) => word === expected[offset - actual.length + i])) {
      // Unexplained restart, omitted words or a new ending: request a fresh split.
      return null;
    }
  }
  return null;
}

export const figuresSchema = z.array(z.object({
  label: z.string(),
  appearance: z.string(),
  appearances: z.array(z.object({ pageNumber: z.number().int(), evidence: z.string(), action: z.string() })),
}));

export const figureInstructions = `
Include a top-level "supportingFigures" array. Audit each page for physically present participants missing from its draft cast, INCLUDING named story-only people, animals and groups without character IDs. Never invent people to fill space. Exclude absent people mentioned in conversation, memories or plans. Keep distinct groups as groups. Use one entry per recurring participant, with the SAME appearance throughout. For example:
[{"label":"the musicians","appearance":"a small group in green hats","appearances":[{"pageNumber":2,"evidence":"the musicians played","action":"playing beside the hero"}]}]
Use a label copied from the story (or the exact registered name). Each evidence must be an exact phrase from that page showing participation, including when a pronoun refers to them. Use [] if none are missing.`;

function contains(text: string, phrase: string) {
  const part = words(phrase).join(' ');
  return !!part && (' ' + words(text).join(' ') + ' ').includes(' ' + part + ' ');
}

// Visual roles only. Never create profiles or look up a family member by a
// model-supplied ID. Registered participants can only come from the story cast.
export function restoreFigures(pages: ManuscriptPageData[], cast: Cast, figures: z.infer<typeof figuresSchema>) {
  const source = pages.map(p => p.text).join(' ');
  const byNumber = new Map(pages.map(p => [p.pageNumber, p]));
  for (const figure of figures) {
    const label = figure.label.trim();
    if (!label || label.length > 80 || !contains(source, label)) continue;
    const matches = cast.members.filter(m => m.displayName.toLowerCase() === label.toLowerCase());
    if (matches.length > 1) continue;
    const member = matches[0];
    for (const item of figure.appearances) {
      const page = byNumber.get(item.pageNumber);
      if (!page || !contains(page.text, item.evidence)) continue;
      const scene = page.scene;
      const action = displayText(item.action, cast).slice(0, 240) || 'in the scene';
      if (member) {
        if (scene.presentCast.includes(member.castId)) continue;
        scene.presentCast.push(member.castId);
        scene.castActions.push({castId: member.castId, action});
        scene.action += '\n' + member.displayName + ': ' + action;
      } else {
        const extras = scene.supportingFigures ??= [];
        if (extras.some(f => f.label.toLowerCase() === label.toLowerCase())) continue;
        extras.push({label, appearance: displayText(figure.appearance, cast).slice(0, 240), action});
      }
    }
  }
}

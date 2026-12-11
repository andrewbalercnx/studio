/**
 * The seeded help wizards (src/data/help-wizards.json) point at app routes and at elements
 * marked `data-wiz-target`. When a page is withdrawn or an element renamed, the tour breaks in
 * front of the person following it. These checks fail the build instead.
 */
import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import wizardData from '@/data/help-wizards.json';

type Page = { title: string; route: string; wizardTargetId?: string; action?: string };
type Wizard = { id: string; title: string; pages: Page[] };

const SRC = path.resolve(__dirname, '../..');
const APP = path.join(SRC, 'app');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

/** One regex per page.tsx under src/app: route groups dropped, [param] matches one segment. */
const routePatterns: RegExp[] = walk(APP)
  .filter((f) => path.basename(f) === 'page.tsx')
  .map((f) => {
    const segments = path
      .relative(APP, path.dirname(f))
      .split(path.sep)
      .filter((seg) => seg && !(seg.startsWith('(') && seg.endsWith(')')));
    const body = segments
      .map((seg) => (seg.startsWith('[') ? '[^/]+' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      .join('/');
    return new RegExp(`^/${body}$`);
  });

/** Every .tsx outside src/data, for finding wizard targets. */
const sourceText = walk(SRC)
  .filter((f) => f.endsWith('.tsx') && !f.includes(`${path.sep}data${path.sep}`))
  // The admin wizard page editor lists target ids as examples; it does not render them.
  .filter((f) => !f.includes(`${path.sep}components${path.sep}admin${path.sep}HelpWizard`))
  .map((f) => fs.readFileSync(f, 'utf8'))
  .join('\n');

/** Prefixes of templated targets, e.g. data-wiz-target={`child-edit-${child.id}`} gives "child-edit-". */
const templatePrefixes = [...sourceText.matchAll(/`([a-z0-9-]+-)\$\{/g)].map((m) => m[1]);

function targetExists(id: string): boolean {
  if (sourceText.includes(`"${id}"`) || sourceText.includes(`'${id}'`)) return true;
  return templatePrefixes.some((prefix) => id.startsWith(prefix) && id.length > prefix.length);
}

const wizards = (wizardData as { wizards: Wizard[] }).wizards;

describe('seeded help wizards', () => {
  for (const wizard of wizards) {
    describe(wizard.id, () => {
      it('has at least one step', () => {
        expect(wizard.pages.length).toBeGreaterThan(0);
      });
      wizard.pages.forEach((page, i) => {
        const label = `step ${i + 1} "${page.title}"`;
        if (page.route) {
          it(`${label}: route ${page.route} exists`, () => {
            const route = page.route.split(/[?#]/)[0];
            expect(routePatterns.some((re) => re.test(route))).toBe(true);
          });
        }
        if (page.wizardTargetId) {
          it(`${label}: target ${page.wizardTargetId} is rendered somewhere`, () => {
            expect(targetExists(page.wizardTargetId!)).toBe(true);
          });
        }
        if (page.action === 'click') {
          it(`${label}: a click step names its target`, () => {
            expect(page.wizardTargetId).toBeTruthy();
          });
        }
      });
    });
  }
});

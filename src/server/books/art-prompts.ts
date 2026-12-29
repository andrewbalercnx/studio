/**
 * Prompt text for cast sheets and page art, ported from
 * story-exemplar-generation-flow.ts (reference sheets) and story-image-flow.ts
 * (createImage). Pure functions: the job handlers fetch the images and call the
 * AI harness.
 *
 * Changes from today:
 * - Characters are named by display name, not `$$id$$`, and only the page's
 *   `presentCast` is described (no scraping of page text).
 * - Cast sheets are drawn from the portrait (or original photos while there is
 *   no portrait) plus the appearance text; never from `avatarUrl` (ADR-0006).
 */
import type { Scene } from '../data/schemas/manuscript';
import type { CastEntry } from './cast';

// ---------------------------------------------------------------------------
// Cast sheet
// ---------------------------------------------------------------------------

export type CastSheetSource = 'portrait' | 'photos' | 'appearance';

export function buildCastSheetPrompt(input: {
  member: CastEntry;
  stylePrompt: string;
  styleExampleCount: number;
  source: CastSheetSource;
  referenceCount: number;
  synopsis: string | null;
  /** The clothes the story introduces them in; null leaves the choice to the model. */
  outfit?: string | null;
  heroAge: string | null;
}): string {
  const { member } = input;
  const appearance = [
    member.likeness.appearance ? `Physical appearance: ${member.likeness.appearance}` : null,
    member.description ? `Description: ${member.description}` : null,
    member.likes.length ? `Likes: ${member.likes.join(', ')}` : null,
  ].filter(Boolean);
  const type = member.characterType ? ` (${member.characterType.toLowerCase()})` : '';
  const firstReference = input.styleExampleCount + 1;
  const references =
    input.referenceCount === 0
      ? 'There is no photo of this character: draw them from the written appearance above, consistently in all four views.'
      : input.source === 'portrait'
        ? `IDENTITY REFERENCE: image ${firstReference} is a portrait of this character. Keep their face, hair, skin tone and build recognisably the same, rendered in the art style.`
        : `IDENTITY REFERENCE: images ${firstReference}-${firstReference + input.referenceCount - 1} are photos of this character. Keep their face, hair, skin tone and build recognisably the same, rendered in the art style.`;

  return `Create a character reference sheet for a children's storybook character.

=== ART STYLE (CRITICAL - MUST FOLLOW EXACTLY) ===
${input.stylePrompt}

${input.styleExampleCount > 0 ? `STYLE REFERENCE IMAGES: The first ${input.styleExampleCount} image(s) show the EXACT art style you must use. Replicate:` : 'Apply this art style consistently:'}
- The exact rendering technique (watercolor, digital, pencil, realistic, etc.)
- Color palette, saturation levels, and color harmony
- Line weight, edge treatment, and outline style
- Level of detail, texture, and shading approach
- Overall aesthetic, mood, and visual tone

=== CHARACTER TO DEPICT ===
Name: ${member.displayName}${type}
Pronouns: ${member.pronouns ?? 'they/them'}${appearance.length ? `\n\n${appearance.join('\n')}` : ''}

${references}
${input.synopsis ? `\n=== STORY CONTEXT ===\nThis character appears in a story with this synopsis:\n${input.synopsis}\n${input.outfit ? '' : "\nChoose clothing and accessories appropriate for this story's setting.\n"}` : ''}${input.outfit ? `\n=== CLOTHING (CRITICAL) ===\nDress the character in exactly this outfit, in all four views: ${input.outfit}\nThey wear it through the book, so draw every garment, colour and accessory clearly.\n` : ''}
=== REFERENCE SHEET LAYOUT (CRITICAL) ===
A SQUARE image divided into 4 EQUAL QUADRANTS (2 rows × 2 columns):
1. TOP-LEFT: FACE CLOSE-UP — head and shoulders only, the most important view (eyes, eyebrows, nose, mouth, ears in clear detail)
2. TOP-RIGHT: full body FRONT view, simple standing pose
3. BOTTOM-LEFT: full body 3/4 view
4. BOTTOM-RIGHT: full body BACK view

=== STRICT REQUIREMENTS ===
1. Plain WHITE or very light neutral background — no scenery, no props, no text, no signature, watermark or labels
2. All four views show the EXACT SAME character: identical face, hair, skin tone, clothing and proportions
3. Neutral standing poses for the full-body views
4. ${input.heroAge ? `Make the character appealing and appropriate for a child who is ${input.heroAge}.` : 'Make the character appealing and appropriate for young children.'}
5. Each quadrant clearly separated with equal spacing

This sheet keeps the character consistent across every illustration in the book.`;
}

// ---------------------------------------------------------------------------
// Page art
// ---------------------------------------------------------------------------

/** Prompt levels, one per job attempt (story-image-flow's progressive simplification). */
export type ArtPromptLevel = 'full' | 'noStyleImages' | 'minimal';

export function artLevelForAttempt(attempt: number): ArtPromptLevel {
  if (attempt <= 1) return 'full';
  if (attempt === 2) return 'noStyleImages';
  return 'minimal';
}

export type PresentMember = {
  member: CastEntry;
  action: string;
  /** What they wear in this picture; null when the Manuscript does not say. */
  outfit?: string | null;
  /** Index (1-based) of this member's reference image among all attached images, or null. */
  referenceImage: number | null;
  /** What the reference image is. */
  referenceKind: 'castSheet' | 'portrait' | 'photo' | null;
};

export type PagePromptInput = {
  kind: 'cover' | 'story' | 'back';
  scene: Scene;
  present: PresentMember[];
  stylePrompt: string;
  styleImageCount: number;
  globalPrefix: string | null;
  title: string | null;
  heroName: string | null;
  heroAge: string | null;
  level: ArtPromptLevel;
};

function roleOf(member: CastEntry): string {
  return member.role === 'hero' ? 'main character' : member.characterType ?? 'supporting character';
}

/**
 * The one list of who is in the scene. At `detailed` levels each bullet also
 * carries the character's role, pronouns, appearance and description, so the
 * cast is named once rather than repeated as a separate JSON block.
 */
/**
 * The continuity pass's notes for this picture (continuity.ts): the same place, season, weather
 * and passage of time as the rest of the book. Empty for Manuscripts paginated before the pass.
 */
export function continuityBlock(scene: Scene): string {
  const c = scene.continuity;
  if (!c) return '';
  const lines = [
    c.timeOfDay ? `- Time of day: ${c.timeOfDay}` : null,
    c.season ? `- Season: ${c.season}` : null,
    c.weather ? `- Weather: ${c.weather}` : null,
    c.lighting ? `- Light: ${c.lighting}` : null,
    c.viewpoint ? `- Viewpoint: ${c.viewpoint}` : null,
    c.feeling ? `- Feeling: ${c.feeling}` : null,
    c.notes ? `- Keep from other pages: ${c.notes}` : null,
  ].filter(Boolean);
  if (lines.length === 0) return '';
  return `SETTING CONTINUITY (this picture is one of a series; every page shows the same world):
${lines.join('\n')}
- The Location is the same place on every page set there: keep its layout, colours and landmarks where the description puts them, seen from this picture's viewpoint. A different viewpoint shows a different side of the same place, never a rearranged one.
Where the Atmosphere line disagrees with these, these win.`;
}

/**
 * Image models draw "night" as daylight with a blue tint. Every night picture (by its scene tag,
 * so older Manuscripts get it too) says plainly that it is dark.
 */
export function nightRule(scene: Scene): string {
  return scene.tag.endsWith('-night')
    ? 'NIGHT: it is dark. Keep most of the picture in deep blue-black shadow, lit only where a light source in the scene reaches (a lantern, a torch, a lit window, the moon). Moonlight is dim, cool and silvery, never as bright as day. Faces stay readable in that light.'
    : '';
}

function sceneBlock(scene: Scene, present: PresentMember[], detailed: boolean): string {
  const count = present.length;
  const countWord = count === 1 ? '1 character' : `${count} characters`;
  const lines = present
    .map((p) => {
      const head = `• ${p.member.displayName} (${roleOf(p.member)}, ${p.member.pronouns ?? 'they/them'}): ${p.action}`;
      if (!detailed) return `• ${p.member.displayName}: ${p.action}${p.outfit ? `\n  Wearing: ${p.outfit}` : ''}`;
      const extra = [
        p.member.likeness.appearance ? `  Appearance: ${p.member.likeness.appearance}` : null,
        p.member.description ? `  Description: ${p.member.description}` : null,
        p.outfit ? `  Wearing: ${p.outfit}` : null,
      ].filter(Boolean);
      return extra.length ? `${head}\n${extra.join('\n')}` : head;
    })
    .join('\n');
  const continuity = continuityBlock(scene);
  const night = nightRule(scene);
  const setting = `Location: ${scene.location}\nAtmosphere: ${scene.mood}${continuity ? `\n\n${continuity}` : ''}${night ? `\n\n${night}` : ''}`;
  if (scene.supportingFigures?.length) {
    const figures = scene.supportingFigures.map(f => `• ${f.label}: ${f.action}. Appearance: ${f.appearance}`).join('\n');
    return `${setting}

Show ALL the following participants together. Include every listed group visibly, with multiple distinct members. Keep the hero prominent without cropping out the supporting figures. No unlisted characters.
${lines}
${figures}`;
  }
  if (count === 0) {
    return `${setting}\n\nNo characters appear in this illustration.`;
  }
  return `${setting}

Characters in this scene (EXACTLY ${countWord} — no other people or figures):
${lines}

IMPORTANT: Only the ${countWord} listed above may appear in this illustration. Do not add any other people, children, figures, crowd members, or background characters.${present.some((p) => p.outfit) ? '\n\nCLOTHING: dress each character in exactly what their "Wearing" line says, every garment and colour. Their clothes are the same on every page of the book, so do not restyle, add or swap anything.' : ''}`;
}

/**
 * Image models like to sign their work and to letter whatever the prompt
 * quotes. Every picture ends with this rule; the cover's version allows only
 * its title and author line (given as bare lines, never inside a sentence the
 * model could copy onto the art).
 */
export const NO_EXTRA_MARKS =
  'Do not add any signature, artist name, initials, monogram, watermark, logo, stamp, caption, label or page number anywhere in the image.';

/** The rule for every picture that carries no words: Book pages and each Style's sample image. */
export const NO_WORDS_RULE = `Do not add any words, letters or numbers. ${NO_EXTRA_MARKS}`;

export function coverTextRule(hasTitle: boolean): string {
  return hasTitle
    ? `The only words in the image are the title and the author line listed above. Do not letter these instructions, the words "TITLE" or "AUTHOR LINE", or quotation marks. ${NO_EXTRA_MARKS}`
    : `Do not add any words or letters. ${NO_EXTRA_MARKS}`;
}

function textRule(kind: PagePromptInput['kind'], title: string | null | undefined): string {
  return kind === 'cover' ? coverTextRule(!!title) : NO_WORDS_RULE;
}

export function buildPagePrompt(input: PagePromptInput): string {
  const parts: string[] = [];
  if (input.globalPrefix) parts.push(input.globalPrefix);

  if (input.level === 'minimal') {
    parts.push(`Art Style: ${input.stylePrompt}`);
    parts.push(`Scene: ${sceneBlock(input.scene, input.present, false)}`);
    if (input.kind === 'cover' && input.title) {
      parts.push(`This is the front cover. Letter the title in large, clear letters at the top.\nTITLE: ${input.title}`);
    }
    if (input.kind === 'back') parts.push('This is the back cover: everyone together and happy.');
    parts.push(textRule(input.kind, input.title));
    return parts.join('\n\n');
  }

  if (input.kind === 'cover') {
    const author = input.heroName ? `by ${input.heroName}` : null;
    parts.push(`Create a FRONT COVER for a personalized children's storybook.
${input.title ? `
=== COVER LETTERING ===
Letter these words on the cover, exactly as spelled, and nothing else:
TITLE: ${input.title}
${author ? `AUTHOR LINE: ${author}\n` : ''}
How to letter them:
- The title goes prominently at the TOP of the image, in large, clear, LEGIBLE letters a child can read, in a fun, rounded, child-friendly font
- Make each letter distinct and well-formed; use contrasting colors so the words stand out
- Spell every word exactly as given${author ? '\n- The author line goes smaller, below the title' : ''}
` : '\nLeave space at the top for a title.\n'}
ILLUSTRATION REQUIREMENTS:
- Show the main character(s) in a dynamic, engaging pose
- Capture the story's spirit and invite readers in
- Make it eye-catching and appealing to both children and parents`);
    parts.push(sceneBlock(input.scene, input.present, true));
  } else if (input.kind === 'back') {
    // Ported from the old storybook pipeline's back-cover prompt.
    parts.push(`Create a BACK COVER illustration for a personalized children's storybook.

REQUIREMENTS FOR THE BACK COVER:
- This is the BACK COVER of a printed book: the final image a child sees
- Show the characters together in a warm, joyful, celebratory scene; the story is over and everyone is happy
- Leave a calm area of background where a short blurb can be printed over the picture`);
    parts.push(sceneBlock(input.scene, input.present, true));
  } else {
    parts.push(
      input.heroName && input.heroAge
        ? `Create an image for a child's storybook. The main child (${input.heroName}) is ${input.heroAge}. Create an image of the following scene, suitable for a child of this age.`
        : `Create an image for a child's storybook.`
    );
    parts.push(`Scene: ${sceneBlock(input.scene, input.present, true)}`);
  }

  const styleImages = input.level === 'full' ? input.styleImageCount : 0;
  parts.push(
    styleImages > 0
      ? `Art Style: ${input.stylePrompt}\n\nIMPORTANT: Use the first ${styleImages} image(s) provided as visual style reference. Match their artistic style, color palette, line weight, and overall aesthetic closely.`
      : `Art Style: ${input.stylePrompt}`
  );

  const withReferences = input.present.filter((p) => p.referenceImage !== null);
  if (input.present.length > 0) {
    if (withReferences.length > 0) {
      const mapping = withReferences
        .map((p) => `- Image ${p.referenceImage}: ${p.member.displayName}${p.referenceKind === 'castSheet' ? ' (character reference sheet)' : ''}`)
        .join('\n');
      const usesSheets = withReferences.some((p) => p.referenceKind === 'castSheet');
      parts.push(`IMPORTANT: The images after the style examples are CHARACTER REFERENCES.

IMAGE-TO-CHARACTER MAPPING (use the correct reference for each character):
${mapping}
${usesSheets ? `
Each reference sheet is a 2x2 grid: TOP-LEFT face close-up (use it for facial features), TOP-RIGHT front view, BOTTOM-LEFT 3/4 view, BOTTOM-RIGHT back view.
` : ''}
CRITICAL: Match each character's facial features (eyes, nose, mouth, hair, skin tone) EXACTLY as shown in their reference. The face must be recognizably the same person, rendered in the art style.${withReferences.some((p) => p.outfit) ? `
Clothes come from the "Wearing" line in the scene above; where it differs from the reference, the "Wearing" line wins.` : ''}`);
    }
  }
  parts.push(textRule(input.kind, input.title));
  return parts.join('\n\n');
}

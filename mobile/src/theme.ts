/**
 * Shared visual identity for the StoryPic Kids app: the website's one warm palette (the theme
 * variables in `src/app/globals.css`, docs/SYSTEM_DESIGN.md "Look and feel"). Paper and Cream
 * grounds, Ink text, Amber for the one action (Ink on Amber, never white), Sun, Sky and Leaf for the
 * children's cards; PT Sans for text, Baloo 2 for headings.
 */

export const colors = {
  // the one action
  primary: '#F2A93B',       // Amber (--primary)
  onPrimary: '#3A2A12',     // Ink on Amber, 6.9:1 (--primary-foreground)
  primaryEdge: '#C9821C',   // under the Amber button (--amber-edge)
  primaryText: '#7A4A00',   // words in Amber's family that pass on Paper and Cream (--link)
  primaryLight: '#FFF1C2',  // Sun tint: tinted cards and fills (--secondary)
  accent: '#7CC4F2',        // Sky (--sky)
  accentText: '#1F5F8B',    // (--sky-text)
  spark: '#F2A93B',         // the logo glint

  // children's colours
  sun: '#FFE07A',
  sunEdge: '#E0A800',
  sky: '#7CC4F2',
  skyTint: '#DCF0FC',
  leaf: '#8FD18A',
  leafTint: '#E3F5E0',
  leafText: '#2F6B2C',
  go: '#2E9E5B',            // "This one!"

  // surfaces
  background: '#FFF4DC',    // Cream: the children's ground (--cream)
  paper: '#FFFBF3',         // Paper (--background)
  surface: '#ffffff',
  muted: '#F6ECD8',         // (--muted)
  border: '#EADFCB',        // (--border)

  // text
  ink: '#3A2A12',           // Ink (--foreground)
  inkSoft: '#6B5A44',       // muted text (--muted-foreground)
  inkFaint: '#8C7A62',

  // semantic
  success: '#2E9E5B',
  danger: '#B42318',        // (--destructive)
  dangerDark: '#B42318',
  white: '#ffffff',
} as const;

export const font = {
  regular: 'PTSans_400Regular',
  bold: 'PTSans_700Bold',
  heading: 'Baloo2_700Bold',
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
} as const;

export const spacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 24,
} as const;

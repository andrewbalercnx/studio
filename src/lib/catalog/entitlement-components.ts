/**
 * Code-defined entitlement components — the grantable building blocks a product manager assembles
 * products from. Fixed in code because each needs enforcement logic; the *combinations* (products)
 * are unlimited and admin-driven. See docs/PRODUCTS.md.
 */
import type { EntitlementComponentDef, EntitlementComponentKey } from '@/lib/types';

export const ENTITLEMENT_COMPONENTS: Record<EntitlementComponentKey, EntitlementComponentDef> = {
  print_credit: {
    key: 'print_credit',
    label: 'Print credit',
    description: 'Allows printing one physical book (decrements on print).',
    meter: 'consumable',
    unit: 'books',
    defaultScope: 'family',
  },
  story_allowance: {
    key: 'story_allowance',
    label: 'Story allowance',
    description: 'How many stories can be created.',
    meter: 'quota',
    unit: 'stories',
    defaultScope: 'family',
  },
  storybook_allowance: {
    key: 'storybook_allowance',
    label: 'Storybook allowance',
    description: 'How many storybooks can be generated.',
    meter: 'quota',
    unit: 'storybooks',
    defaultScope: 'family',
  },
  personal_style_slots: {
    key: 'personal_style_slots',
    label: 'Picture Style slots',
    description: 'How many of its own picture Styles a family may keep at once (a capacity: never spent).',
    meter: 'capacity',
    unit: 'styles',
    defaultScope: 'family',
  },
  child_slots: {
    key: 'child_slots',
    label: 'Child slots',
    description: 'How many children can be active at once (a capacity: never spent). Enforced while the purchasing flag is on.',
    meter: 'capacity',
    unit: 'children',
    defaultScope: 'family',
  },
  ai_credit: {
    key: 'ai_credit',
    label: 'AI credits',
    description: 'Spent on costly AI actions other than stories and books (a redraw, a dance, read-aloud), priced per action in Admin → AI costs. Enforced while the purchasing flag is on.',
    meter: 'consumable',
    unit: 'credits',
    defaultScope: 'family',
  },
  feature_voice_clone: {
    key: 'feature_voice_clone',
    label: 'Narrator voice clone',
    description: 'A premium feature: the family may record a voice and clone it as a narrator. On while any live lot exists (give 1, lifetime, on a paid plan). Enforced while the purchasing flag is on.',
    meter: 'feature',
    unit: 'feature',
    defaultScope: 'family',
  },
  feature_dancing_avatar: {
    key: 'feature_dancing_avatar',
    label: 'Dancing avatar',
    description: "A premium feature: a child's avatar is made into a dance video. On while any live lot exists (give 1, lifetime, on a paid plan). Enforced while the purchasing flag is on.",
    meter: 'feature',
    unit: 'feature',
    defaultScope: 'family',
  },
};

export const ENTITLEMENT_COMPONENT_LIST: EntitlementComponentDef[] = Object.values(ENTITLEMENT_COMPONENTS);

export function isEntitlementComponentKey(key: string): key is EntitlementComponentKey {
  return key in ENTITLEMENT_COMPONENTS;
}

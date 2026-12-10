/**
 * One engine per surviving mode (creation.md, ADR-0009). Adding a mode means
 * one engine here and one config document; no new routes.
 */
import type { CreationModeId } from '../../data/schemas/story';
import type { CreationModeEngine, EngineDeps } from '../engine';
import { createAdventureEngine, type AdventureCatalog } from './adventure';
import { createFreeplayEngine } from './freeplay';
import { createFriendsEngine } from './friends';
import { createGuidedEngine } from './guided';
import { withSimplify } from './simplify';
import { createWizardEngine } from './wizard';

export type EngineSetDeps = EngineDeps & { storyTypes: AdventureCatalog };

export function createEngines(deps: EngineSetDeps): Record<CreationModeId, CreationModeEngine> {
  return {
    wizard: withSimplify(createWizardEngine(deps), deps),
    freeplay: withSimplify(createFreeplayEngine(deps), deps),
    guided: withSimplify(createGuidedEngine(deps), deps),
    friends: withSimplify(createFriendsEngine(deps), deps),
    adventure: withSimplify(createAdventureEngine(deps), deps),
  };
}

export type { AdventureCatalog };

/**
 * What tools reach beyond Firestore: the evaluation engine, the music service
 * and the AI price table. Production loads them lazily; tests pass fakes
 * through `McpServerDeps.services`.
 */
import type { AIPricing } from '../ai/pricing';
import type { StoryTypeMusicDeps } from '../catalog/story-type-music';
import type { EvalDeps } from '../creation/eval/session';
import type { Firestore } from 'firebase-admin/firestore';

export type ToolServices = {
  evalDeps: () => Promise<EvalDeps>;
  musicDeps: (db: Firestore) => Promise<StoryTypeMusicDeps>;
  pricing: () => Promise<Pick<AIPricing, 'models'>>;
};

export const productionToolServices: ToolServices = {
  evalDeps: async () => (await import('../creation/eval/deps')).defaultEvalDeps(),
  musicDeps: async (db) => {
    const { getStoryBucket } = await import('@/firebase/admin/storage');
    return { db, bucket: getStoryBucket, fetch, apiKey: process.env.ELEVENLABS_API_KEY };
  },
  pricing: async () => {
    const [{ configService }, { aiPricingConfig }] = await Promise.all([import('../config/config-service'), import('../ai/pricing')]);
    return configService.get(aiPricingConfig);
  },
};

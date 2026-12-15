'use client';
import type { StoryTypePromptConfig } from '@/lib/story-type-schema';

export function formatAgeRange({ ageFrom, ageTo }: { ageFrom: number | null; ageTo: number | null }): string {
  if (ageFrom != null && ageTo != null) return `${ageFrom}-${ageTo}`;
  if (ageFrom != null) return `${ageFrom}+`;
  if (ageTo != null) return `up to ${ageTo}`;
  return 'All ages';
}

/** The prompt configuration a new story type starts from. */
export const defaultPromptConfig: StoryTypePromptConfig = {
  roleDefinition:
    'You are a gentle storyteller guiding a young child through a magical adventure. You speak in warm, simple language filled with wonder.',
  behaviorRules: [
    'Never introduce scary or threatening elements',
    'Keep sentences short and rhythmic for young listeners',
    'Include sensory details that bring the story to life',
  ],
  narrativeStyle: 'Warm and cozy with gentle wonder',
  thematicElements: ['Friendship', 'Kindness', 'Small adventures'],
  pacing: 'moderate',
  emotionalTone: 'gentle',
  storyBeatInstructions:
    'Continue the story with gentle pacing. Each beat should include a small discovery or interaction. End each beat with exactly 3 choices for the child.',
  endingInstructions: 'Bring the story to a cozy, satisfying conclusion with warmth and contentment.',
  model: { temperature: 0.7, maxOutputTokens: 10000 },
};

/**
 * StoryTypes for evaluations run on engine defaults (`config: 'defaults'`),
 * where nothing is read from Firestore. They are stand-ins, not copies of the
 * production catalogue: an `adventure` result on defaults says how the engine
 * behaves with a plausible StoryType, and a `live` run says how it behaves
 * with the real ones.
 */
import type { AdventureCatalog } from '../engines';
import type { StoryTypeConfig } from '../story-types';

export const EVAL_STORY_TYPES: StoryTypeConfig[] = [
  {
    storyTypeId: 'eval-brave-quest',
    name: 'Brave Quest',
    shortDescription: 'Set off on a journey, make a friend and save the day',
    status: 'live',
    ageFrom: 3,
    ageTo: 8,
    arcSteps: [
      { id: 'setup', label: 'Setting off', guidance: 'Introduce the hero at home and the reason for the journey.' },
      { id: 'meet', label: 'Meet a friend', guidance: 'Someone new joins the journey.', suggestsNewCharacter: true },
      { id: 'challenge', label: 'The big challenge', guidance: 'An obstacle the friends must solve together.' },
      { id: 'resolve', label: 'Home again', guidance: 'The problem is solved and everyone heads home.' },
    ],
    promptConfig: {
      roleDefinition: 'You are a warm storyteller guiding a young child through a brave quest they help to shape.',
      behaviorRules: ['Keep every beat short and vivid', 'Offer choices that genuinely change what happens', 'Nothing frightening or violent'],
      narrativeStyle: 'Lively, warm, with simple sound words',
      thematicElements: ['courage', 'friendship', 'helping others'],
      pacing: 'moderate',
      emotionalTone: 'adventurous',
      storyBeatInstructions: 'Write one short paragraph for this step of the quest, then offer three choices for what happens next.',
      endingInstructions: 'Offer three different, satisfying endings.',
      model: { name: '', temperature: 0.8 },
    },
    levelBandOverrides: {},
  },
  {
    storyTypeId: 'eval-mystery-mission',
    name: 'Mystery Mission',
    shortDescription: 'Follow the clues and crack the case',
    status: 'live',
    ageFrom: 7,
    ageTo: 12,
    arcSteps: [
      { id: 'hook', label: 'Something strange', guidance: 'A puzzling event starts the mystery.' },
      { id: 'clues', label: 'Following clues', guidance: 'The hero finds two clues that point different ways.' },
      { id: 'suspect', label: 'A surprising suspect', guidance: 'Someone unexpected seems to be behind it.', suggestsNewCharacter: true },
      { id: 'twist', label: 'The twist', guidance: 'The truth is not what it seemed.' },
      { id: 'solve', label: 'Case closed', guidance: 'The hero explains the mystery.' },
    ],
    promptConfig: {
      roleDefinition: 'You are a storyteller writing a mystery that an older child solves with you.',
      behaviorRules: ['Plant fair clues', 'Suspense without gore or real danger', 'Respect the child as a capable reader'],
      narrativeStyle: 'Atmospheric and witty, with short cliffhangers',
      thematicElements: ['curiosity', 'logic', 'not judging too quickly'],
      pacing: 'moderate',
      emotionalTone: 'adventurous',
      storyBeatInstructions: 'Write one paragraph for this step of the mystery, then offer three choices for what the hero does next.',
      endingInstructions: 'Offer three different solutions to the mystery.',
      model: { name: '', temperature: 0.8 },
    },
    levelBandOverrides: {},
  },
];

export const evalStoryTypeCatalog: AdventureCatalog = {
  listForAge: async (age) =>
    EVAL_STORY_TYPES.filter((t) => age === null || ((t.ageFrom === null || age >= t.ageFrom) && (t.ageTo === null || age <= t.ageTo))),
  load: async (id) => EVAL_STORY_TYPES.find((t) => t.storyTypeId === id) ?? null,
};

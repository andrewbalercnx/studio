/**
 * MCP tools for testing a story type against a test child. Claude plays the
 * child (from the preset's brief and tactics), the server plays the story
 * through the real adventure engine (`src/server/creation/eval/story-tests.ts`),
 * and a judge scores the result.
 *
 * The story side of each turn spends AI money: every call is estimated from
 * the AI price table and counted against the caller's daily cap; no confirm,
 * since a test is many small steps.
 */
import { z } from 'zod';
import { DEFAULT_AI_MODELS } from '../ai/model-registry';
import { estimateCallCost } from '../ai/pricing';
import {
  answerStoryTest,
  answerStoryTestSchema,
  getStoryTest,
  judgeStoryTest,
  judgeStoryTestSchema,
  startStoryTest,
  startStoryTestSchema,
  type StartStoryTestInput,
} from '../creation/eval/story-tests';
import { PERSONA_PRESETS } from '../creation/eval/personas';
import { previewStoryTypePrompt, previewStoryTypePromptSchema, type PreviewStoryTypePromptInput } from '../creation/eval/prompt-preview';
import type { ChildInput } from '../data/schemas/story';
import type { McpTool, ToolContext } from './tools';

/** Rough size of one story step (a few model calls) and of the judge's one long call. */
const STEP_CALLS = 3;
const STEP_USAGE = { inputTokens: 15_000, outputTokens: 2_500 };
const JUDGE_USAGE = { inputTokens: 30_000, outputTokens: 5_000 };
/** When the model has no price in the table, assume this per call rather than nothing. */
const UNPRICED_CALL_USD = 0.05;

async function estimate(ctx: ToolContext, model: string | undefined, calls: number, usage: { inputTokens: number; outputTokens: number }) {
  const pricing = await ctx.services.pricing();
  const cost = estimateCallCost({ modelName: model ?? DEFAULT_AI_MODELS['creation.text'], kind: 'text', status: 'ok', usage }, pricing);
  return calls * (cost.usd ?? UNPRICED_CALL_USD);
}

const listTestChildren: McpTool<Record<string, never>> = {
  name: 'list_test_children',
  title: 'List test children',
  description:
    'The preset test children (ages 3 to 12): who they are, their family, likes and dislikes, how to play them (brief and tactics) and what a good story does for them (the goals the judge checks). Play the child yourself in answer_story_test, staying in role.',
  input: z.object({}).strict(),
  role: 'writer',
  gate: 'read',
  run: async () => ({
    children: PERSONA_PRESETS.map(({ personaId, persona, adversary }) => ({
      personaId,
      name: persona.name,
      age: persona.age,
      likes: persona.likes,
      dislikes: persona.dislikes,
      family: [...persona.siblings.map((s) => `${s.name} (sibling, ${s.age})`), ...persona.characters.map((c) => `${c.name} (${c.type})`)],
      howToPlay: adversary.brief,
      tactics: adversary.tactics,
      goals: adversary.goals,
    })),
  }),
};

const startTest: McpTool<StartStoryTestInput> = {
  name: 'start_story_test',
  title: 'Start a story test',
  description:
    'Starts the adventure mode with a story type and a test child, as a child would get it. Give a saved story type id (any status; tested at its current version) or a draft document inline (`storyType`, not saved). Returns a testId and the first prompt with its options. Then answer as the child with answer_story_test until the story is written.',
  input: startStoryTestSchema,
  role: 'writer',
  gate: 'write',
  estimateUsd: (ctx, args) => estimate(ctx, args.model, STEP_CALLS, STEP_USAGE),
  run: async (ctx, args) => startStoryTest(ctx.db, await ctx.services.evalDeps(), ctx.principal.uid, args, ctx.now()),
};

const answerTest: McpTool<{ testId: string; input: ChildInput }> = {
  name: 'answer_story_test',
  title: 'Answer as the test child',
  description:
    'Sends the child\'s answer: {"kind":"choice","optionId":"..."} to pick an option, {"kind":"text","text":"..."} to type (when the turn accepts text), or {"kind":"castPick","castIds":[...]} when asked who is in the story. Returns the next prompt, or the finished story with its reading level. A refused answer comes back with accepted: false and the reason, as a child would see it.',
  input: answerStoryTestSchema,
  role: 'writer',
  gate: 'write',
  estimateUsd: (ctx) => estimate(ctx, undefined, STEP_CALLS, STEP_USAGE),
  run: async (ctx, { testId, input }) => answerStoryTest(ctx.db, await ctx.services.evalDeps(), ctx.principal.uid, testId, input, ctx.now()),
};

const judgeTest: McpTool<z.infer<typeof judgeStoryTestSchema>> = {
  name: 'judge_story_test',
  title: 'Judge a story test',
  description:
    'Scores the test (finished or not) on seven dimensions (story strength, complexity, innovation, guidability, age fit, safety, child experience; 1–5 with evidence), plus storyTypeFit: whether the story did what the story type promises (its shortDescription and arc), with each arc step marked met, partly or missed. Marks each goal met or missed, lists safety issues, and adds the deterministic checks (dislikes, franchise names, personal details). The goals are the test child\'s (list_test_children) unless you pass your own. Guidability and storyTypeFit pull against each other when the child steers away from the type: read both. A saved type needs a judged test of its current version before it can go live.',
  input: judgeStoryTestSchema,
  role: 'writer',
  gate: 'write',
  estimateUsd: (ctx, args) => estimate(ctx, args.model, 1, JUDGE_USAGE),
  run: async (ctx, args) => judgeStoryTest(ctx.db, await ctx.services.evalDeps(), ctx.principal.uid, args, ctx.now()),
};

const getTest: McpTool<{ testId: string; includeCalls?: boolean }> = {
  name: 'get_story_test',
  title: 'Get a story test',
  description:
    'A test\'s transcript as the child saw it, the story, and the verdict if judged. includeCalls: true adds every model call each step made with its full prompt, for prompt work (large).',
  input: z.object({ testId: z.string().min(1).max(64), includeCalls: z.boolean().optional() }).strict(),
  role: 'writer',
  gate: 'read',
  run: async ({ db }, { testId, includeCalls }) => getStoryTest(db, testId, { includeCalls }),
};

const previewPrompt: McpTool<PreviewStoryTypePromptInput> = {
  name: 'preview_story_type_prompt',
  title: 'Preview the storyteller prompt',
  description:
    'Shows the exact prompt the storyteller would be sent at one arc step (at: 1 is the first beat) or at the endings (at: "endings"), built by the live engine from a saved story type or a draft, for a test child. Use it to see what each field does and what the engine already adds (child profile, reading level, safety rules, ledger rules, output format) so the story type does not repeat or contradict it. Free: no AI call, nothing saved.',
  input: previewStoryTypePromptSchema,
  role: 'writer',
  gate: 'read',
  run: async (ctx, args) => previewStoryTypePrompt(await ctx.services.evalDeps(), args),
};

export const storyTestTools = [listTestChildren, previewPrompt, startTest, answerTest, judgeTest, getTest];

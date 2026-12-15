/** Every tool the MCP server offers, in the order clients list them. */
import { storyTestTools } from './story-test-tools';
import { storyTypeTools } from './story-type-tools';
import { accountTools, type AnyMcpTool } from './tools';

export const MCP_TOOLS: readonly AnyMcpTool[] = [...accountTools, ...storyTypeTools, ...storyTestTools];

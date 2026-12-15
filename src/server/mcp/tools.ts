/**
 * The shape of an MCP tool and the tools Storypic offers.
 *
 * A tool wraps a `src/server` function; it never writes Firestore itself, so
 * the same rules apply as on the admin pages. Each declares:
 *   role – the least role that may call it (the claim is read on every call)
 *   gate – read: just runs. write: runs and is audited. confirm: the first call
 *          returns a preview and a confirmToken, the second call with that token
 *          runs it. ai: as confirm, with the estimated AI cost in the preview,
 *          counted against the caller's daily cap.
 * Input schemas are zod; the JSON Schema clients see is derived from them.
 */
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { Firestore } from 'firebase-admin/firestore';
import type { McpPrincipal } from './oauth';

export type ToolGate = 'read' | 'write' | 'confirm' | 'ai';
export type ToolRole = 'writer' | 'admin';

export type ToolContext = {
  db: Firestore;
  principal: McpPrincipal;
  now: () => number;
};

export type ToolResult = {
  /** JSON-serialisable result, returned as structured content and as text. */
  data: unknown;
};

export type McpTool<Args = unknown> = {
  name: string;
  title: string;
  description: string;
  input: z.ZodType<Args>;
  role: ToolRole;
  gate: ToolGate;
  /** Required for gate 'ai': the estimated cost in US dollars, from the AI price table. */
  estimateUsd?: (ctx: ToolContext, args: Args) => Promise<number>;
  /** Required for gates 'confirm' and 'ai': what will happen, shown before the confirm call. */
  preview?: (ctx: ToolContext, args: Args) => Promise<unknown>;
  run: (ctx: ToolContext, args: Args) => Promise<unknown>;
};

export type AnyMcpTool = McpTool<any>;

/** The argument a confirm-gated call carries on its second call. */
export const CONFIRM_TOKEN_ARG = 'confirmToken';

export function mayCall(tool: AnyMcpTool, principal: McpPrincipal): boolean {
  return tool.role === 'admin' ? principal.isAdmin : principal.isAdmin || principal.isWriter;
}

/** JSON Schema for tools/list, with the confirmToken argument added to gated tools. */
export function inputSchemaOf(tool: AnyMcpTool): Record<string, unknown> {
  const schema = zodToJsonSchema(tool.input, { target: 'jsonSchema7', $refStrategy: 'none' }) as Record<string, unknown>;
  delete schema.$schema;
  if (tool.gate === 'confirm' || tool.gate === 'ai') {
    const properties = { ...((schema.properties as Record<string, unknown>) ?? {}) };
    properties[CONFIRM_TOKEN_ARG] = {
      type: 'string',
      description: 'Leave out on the first call, which returns a preview and a confirmToken. Send that token to carry it out.',
    };
    schema.properties = properties;
  }
  return schema;
}

export function annotationsOf(tool: AnyMcpTool): Record<string, unknown> {
  const readOnly = tool.gate === 'read';
  return {
    title: tool.title,
    readOnlyHint: readOnly,
    destructiveHint: tool.gate === 'confirm',
    idempotentHint: readOnly,
    openWorldHint: false,
  };
}

const whoami: McpTool<Record<string, never>> = {
  name: 'whoami',
  title: 'Who am I',
  description:
    'The StoryPic account this connection acts as, its roles (read from the account right now), and the connection it uses.',
  input: z.object({}).strict(),
  role: 'writer',
  gate: 'read',
  run: async ({ principal }) => ({
    uid: principal.uid,
    email: principal.email,
    roles: { admin: principal.isAdmin, writer: principal.isWriter },
    connection: { id: principal.grantId, client: principal.clientId, scopes: principal.scopes },
  }),
};

/** Every tool the server offers. Story type and story test tools join in the next step. */
export const MCP_TOOLS: readonly AnyMcpTool[] = [whoami];

/**
 * The shape of an MCP tool and the tools Storypic offers.
 *
 * A tool wraps a `src/server` function; it never writes Firestore itself, so
 * the same rules apply as on the admin pages. Each declares:
 *   role – the least role that may call it (the claim is read on every call)
 *   gate – read: just runs. write: runs and is audited. confirm: the first call
 *          returns a preview and a confirmToken, the second call with that token
 *          runs it (only when `confirmIf` says so, if the tool has one).
 *   estimateUsd – present on tools that spend AI money: the estimate is shown in
 *          a confirm preview and counted against the caller's daily cap, and at
 *          most two such calls run at once.
 * Input schemas are zod; the JSON Schema clients see is derived from them.
 */
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { Firestore } from 'firebase-admin/firestore';
import type { McpPrincipal } from './oauth';
import type { ToolServices } from './services';

export type ToolGate = 'read' | 'write' | 'confirm';
export type ToolRole = 'writer' | 'admin';

export type ToolContext = {
  db: Firestore;
  principal: McpPrincipal;
  now: () => number;
  services: ToolServices;
};

export type ToolResult = {
  /** JSON-serialisable result, returned as structured content and as text. */
  data: unknown;
};

export type McpTool<Args = unknown> = {
  name: string;
  title: string;
  description: string;
  /** zod schema whose output is `Args` (typed loosely: some schemas, like the story type's, infer through refinements). */
  input: z.ZodTypeAny;
  role: ToolRole;
  gate: ToolGate;
  /** AI-spending tools: the estimated cost in US dollars, from the AI price table. */
  estimateUsd?: (ctx: ToolContext, args: Args) => Promise<number>;
  /** Gate 'confirm': whether this call needs confirming (default: always), e.g. only for a live story type. */
  confirmIf?: (ctx: ToolContext, args: Args) => Promise<boolean>;
  /** Gate 'confirm': what will happen, shown before the confirm call. */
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
  if (tool.gate === 'confirm') {
    const properties = { ...((schema.properties as Record<string, unknown>) ?? {}) };
    properties[CONFIRM_TOKEN_ARG] = {
      type: 'string',
      description:
        'Leave out on the first call: if the change needs confirming, that call changes nothing and returns a preview and a confirmToken. Send the token back, with the same arguments, to carry it out.',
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
    openWorldHint: false,
    idempotentHint: readOnly,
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

export const accountTools: readonly AnyMcpTool[] = [whoami];

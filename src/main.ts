#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { HnClient } from "./hn-client.js";
import { runTool } from "./tools/index.js";
import { TOOL_DEFINITIONS } from "./tool-definitions.js";
import type { ToolName } from "./types.js";

const VALID_TOOL_NAMES = new Set<string>(TOOL_DEFINITIONS.map((t) => t.name));

async function main(): Promise<void> {
  const server = new Server(
    { name: "mcp-server-hn", version: "0.1.0" },
    { capabilities: { tools: {} } },
  );

  const client = new HnClient();

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOL_DEFINITIONS,
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    if (!VALID_TOOL_NAMES.has(name)) {
      return {
        isError: true,
        content: [
          { type: "text" as const, text: `Unknown tool: ${name}. Valid tools: ${[...VALID_TOOL_NAMES].join(", ")}` },
        ],
      };
    }
    try {
      const result = await runTool(name as ToolName, args ?? {}, client);
      return {
        content: [
          { type: "text" as const, text: JSON.stringify(result, null, 2) },
        ],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        isError: true,
        content: [
          { type: "text" as const, text: `Tool '${name}' failed: ${message}` },
        ],
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  // MCP server stays alive on stdio; do not log to stdout (would corrupt JSON-RPC frames).
  // Diagnostic logs go to stderr only.
  process.stderr.write("[mcp-server-hn] ready\n");
}

main().catch((err) => {
  process.stderr.write(`[mcp-server-hn] fatal: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});

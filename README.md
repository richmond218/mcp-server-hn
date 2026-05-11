# mcp-server-hn

An [MCP (Model Context Protocol)](https://modelcontextprotocol.io) server that exposes Hacker News as four tools any MCP-compatible client (Claude Desktop, Cursor, Continue, Cline, etc.) can call.

No API key. No auth. No accounts. Just `npx mcp-server-hn`.

## Tools

| Tool | Purpose |
|---|---|
| `top_stories` | List top / new / best / ask / show / job stories |
| `get_item` | Fetch a story or comment by ID (optionally with its full comment tree) |
| `user_profile` | Fetch a user's karma, about, and submission count |
| `search` | Algolia-backed search across HN with tag + time filters |

## Install in Claude Desktop

Edit your Claude Desktop config file:

- **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`
- **Linux**: `~/.config/Claude/claude_desktop_config.json`

Add this server:

```json
{
  "mcpServers": {
    "hn": {
      "command": "npx",
      "args": ["-y", "mcp-server-hn"]
    }
  }
}
```

Restart Claude Desktop. You'll see a 🔌 icon in the input bar; click it and the four HN tools should be listed.

## Install in Cursor / Continue / Cline

Most MCP-aware editors accept the same shape:

```json
{
  "mcpServers": {
    "hn": { "command": "npx", "args": ["-y", "mcp-server-hn"] }
  }
}
```

## Example prompts

Once installed:

> "What's on the HN front page right now? Pull the top 10 and summarize."

> "Get HN story 8863 with its comment tree, 2 levels deep."

> "Search HN for posts about Devvit in the last month and group by theme."

> "What has @pg posted on HN recently? Pull his last 10 submissions."

## Run locally (development / debugging)

```bash
git clone https://github.com/richmond218/mcp-server-hn
cd mcp-server-hn
npm install
npm run build
node dist/main.js
# Server reads JSON-RPC frames from stdin, writes to stdout.
# Diagnostic logs go to stderr only (so they don't corrupt the protocol).
```

Quick test from a shell:

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node dist/main.js
```

## Tests

```bash
npm test
```

27 tests across client (HN Firebase + Algolia, retry/backoff), dispatcher (4 tools end-to-end with mocked fetch), and definitions (schema sanity checks).

## Architecture

```
src/
  main.ts             MCP stdio server — registers tools + dispatches calls
  tool-definitions.ts JSON Schema for each tool (what MCP clients see)
  tools/index.ts      Single async dispatcher; one runner per tool
  hn-client.ts        HN Firebase + Algolia clients; retry + concurrency cap
  types.ts            Zod schemas for input validation
```

The HN client is the same one used in the [Apify-hosted version of this server](https://github.com/richmond218/apify-hn-mcp) — both wrappers share the same battle-tested logic, just over different transports (MCP stdio here, Apify Actor there).

## Sister servers

- [`mcp-server-bluesky`](https://github.com/richmond218/mcp-server-bluesky) — same shape, for Bluesky

## License

MIT

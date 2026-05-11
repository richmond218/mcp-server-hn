/**
 * MCP tool schemas in JSON Schema form. Mirrors the Zod schemas in types.ts
 * but written explicitly so MCP clients (Claude Desktop etc.) get rich tool
 * documentation in their picker.
 */
export const TOOL_DEFINITIONS = [
  {
    name: "top_stories",
    description:
      "List IDs and metadata for Hacker News stories from one of six streams (top, new, best, ask, show, job). Returns ordered story items with titles, authors, scores, and URLs.",
    inputSchema: {
      type: "object",
      properties: {
        story_type: {
          type: "string",
          enum: ["top", "new", "best", "ask", "show", "job"],
          description: "Which HN stream to read from.",
          default: "top",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 500,
          description: "Max number of stories to return (1-500).",
          default: 30,
        },
      },
    },
  },
  {
    name: "get_item",
    description:
      "Fetch a single HN item (story or comment) by ID. Optionally loads the full comment tree up to a configurable depth.",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "integer",
          minimum: 1,
          description: "The HN item ID (positive integer).",
        },
        with_comments: {
          type: "boolean",
          description: "If true, recursively load child comments.",
          default: false,
        },
        max_comment_depth: {
          type: "integer",
          minimum: 0,
          maximum: 10,
          description: "How deep to recurse when loading comments.",
          default: 3,
        },
        max_comments_per_level: {
          type: "integer",
          minimum: 1,
          maximum: 200,
          description: "Cap on comments fetched per nesting level.",
          default: 50,
        },
      },
      required: ["id"],
    },
  },
  {
    name: "user_profile",
    description:
      "Fetch an HN user's profile: karma, about, account-creation date, and submission count. Optionally includes their most recent submissions.",
    inputSchema: {
      type: "object",
      properties: {
        username: {
          type: "string",
          minLength: 1,
          description: "The HN username (case-sensitive).",
        },
        include_recent_submitted: {
          type: "boolean",
          description: "If true, fetch the user's recent submitted items.",
          default: false,
        },
        recent_limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          description: "Number of recent submissions to include.",
          default: 10,
        },
      },
      required: ["username"],
    },
  },
  {
    name: "search",
    description:
      "Search HN via the Algolia backend. Supports filters by tag (story/comment/poll/show_hn/ask_hn/front_page), time range, and sort order.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          minLength: 1,
          description: "The search query.",
        },
        sort: {
          type: "string",
          enum: ["relevance", "date"],
          description: "Sort by relevance or by date (newest first).",
          default: "relevance",
        },
        tags: {
          type: "array",
          items: {
            type: "string",
            enum: ["story", "comment", "poll", "show_hn", "ask_hn", "front_page"],
          },
          description: "Restrict to certain item types or front_page items.",
          default: ["story"],
        },
        since: {
          type: "integer",
          minimum: 0,
          description: "Unix timestamp (seconds) lower bound on creation time.",
        },
        until: {
          type: "integer",
          minimum: 0,
          description: "Unix timestamp (seconds) upper bound on creation time.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Number of hits to return.",
          default: 20,
        },
      },
      required: ["query"],
    },
  },
] as const;

import { describe, it, expect } from "vitest";
import { HnClient } from "../src/hn-client.js";
import { runTool } from "../src/tools/index.js";
import { STORY_ITEM, COMMENT_ITEM, USER_ITEM, TOP_STORY_IDS, ALGOLIA_SEARCH_RESPONSE } from "./fixtures.js";

function makeMockClient(): HnClient {
  // Each test wires up its own fetchImpl; this is just a helper for routing.
  const itemsById = new Map<number, unknown>([
    [STORY_ITEM.id, STORY_ITEM],
    [COMMENT_ITEM.id, COMMENT_ITEM],
  ]);

  const fetchImpl = (async (input: string | URL) => {
    const url = String(input);
    if (url.includes("/v0/topstories.json")) {
      return new Response(JSON.stringify(TOP_STORY_IDS));
    }
    const itemMatch = url.match(/\/v0\/item\/(\d+)\.json/);
    if (itemMatch?.[1]) {
      const id = Number(itemMatch[1]);
      const raw = itemsById.get(id);
      if (!raw) return new Response("null", { status: 200 });
      return new Response(JSON.stringify(raw));
    }
    const userMatch = url.match(/\/v0\/user\/([^.]+)\.json/);
    if (userMatch?.[1]) {
      if (userMatch[1] === "pg") return new Response(JSON.stringify(USER_ITEM));
      return new Response("null", { status: 200 });
    }
    if (url.includes("/api/v1/search")) {
      return new Response(JSON.stringify(ALGOLIA_SEARCH_RESPONSE));
    }
    return new Response("", { status: 404 });
  }) as unknown as typeof fetch;

  return new HnClient({ fetchImpl, maxRetries: 0, concurrency: 4 });
}

describe("runTool('top_stories')", () => {
  it("returns N stories from the requested stream", async () => {
    const result = (await runTool("top_stories", { story_type: "top", limit: 2 }, makeMockClient())) as {
      story_type: string;
      items: Array<{ id: number; title: string }>;
    };
    expect(result.story_type).toBe("top");
    expect(result.items.length).toBeLessThanOrEqual(2);
  });

  it("uses defaults when args omitted", async () => {
    const result = (await runTool("top_stories", {}, makeMockClient())) as { story_type: string };
    expect(result.story_type).toBe("top");
  });
});

describe("runTool('get_item')", () => {
  it("returns the item without comments by default", async () => {
    const result = (await runTool("get_item", { id: STORY_ITEM.id }, makeMockClient())) as {
      id: number;
      title?: string;
      comments?: unknown[];
    };
    expect(result.id).toBe(STORY_ITEM.id);
    expect(result.title).toContain("Dropbox");
    expect(result.comments).toBeUndefined();
  });

  it("returns not_found for missing item", async () => {
    const result = (await runTool("get_item", { id: 999999999 }, makeMockClient())) as { not_found: boolean };
    expect(result.not_found).toBe(true);
  });

  it("loads comment tree when with_comments=true", async () => {
    const result = (await runTool(
      "get_item",
      { id: STORY_ITEM.id, with_comments: true, max_comment_depth: 1 },
      makeMockClient(),
    )) as { comments?: Array<{ id: number }> };
    expect(Array.isArray(result.comments)).toBe(true);
    // Story's kids include 9224 (the comment fixture); others are missing → filtered out.
    expect(result.comments!.some((c) => c.id === COMMENT_ITEM.id)).toBe(true);
  });
});

describe("runTool('user_profile')", () => {
  it("returns user info for known user", async () => {
    const result = (await runTool("user_profile", { username: "pg" }, makeMockClient())) as {
      username: string;
      karma: number;
    };
    expect(result.username).toBe("pg");
    expect(result.karma).toBe(USER_ITEM.karma);
  });

  it("returns not_found for unknown user", async () => {
    const result = (await runTool("user_profile", { username: "noone_xyz" }, makeMockClient())) as {
      not_found: boolean;
    };
    expect(result.not_found).toBe(true);
  });
});

describe("runTool('search')", () => {
  it("returns hits with normalized shape", async () => {
    const result = (await runTool("search", { query: "startups" }, makeMockClient())) as {
      query: string;
      hits: Array<{ id: number; hn_url: string }>;
    };
    expect(result.query).toBe("startups");
    expect(result.hits.length).toBeGreaterThan(0);
    expect(result.hits[0]?.hn_url).toMatch(/news\.ycombinator\.com\/item\?id=/);
  });
});

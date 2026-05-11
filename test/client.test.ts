import { describe, it, expect, vi } from "vitest";
import { HnClient, HnApiError, transformItem, transformUser } from "../src/hn-client.js";
import {
  STORY_ITEM,
  COMMENT_ITEM,
  DELETED_ITEM,
  USER_ITEM,
  TOP_STORY_IDS,
  ALGOLIA_SEARCH_RESPONSE,
} from "./fixtures.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
}

describe("HnClient.listStoryIds", () => {
  it("maps story_type to the right endpoint and returns ID array", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(TOP_STORY_IDS)) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl });
    const ids = await client.listStoryIds("top");
    expect(ids).toEqual(TOP_STORY_IDS);

    const url = String((fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]![0]);
    expect(url).toContain("/v0/topstories.json");
  });

  it("uses askstories endpoint for type=ask", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(TOP_STORY_IDS)) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl });
    await client.listStoryIds("ask");
    const url = String((fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]![0]);
    expect(url).toContain("/v0/askstories.json");
  });

  it("returns empty array when API returns null", async () => {
    const fetchImpl = (async () => jsonResponse(null)) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl });
    expect(await client.listStoryIds("top")).toEqual([]);
  });
});

describe("HnClient.getRawItem", () => {
  it("fetches and validates a story", async () => {
    const fetchImpl = (async () => jsonResponse(STORY_ITEM)) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl });
    const item = await client.getRawItem(8863);
    expect(item?.id).toBe(8863);
    expect(item?.type).toBe("story");
    expect(item?.title).toContain("Dropbox");
  });

  it("fetches a comment with parent", async () => {
    const fetchImpl = (async () => jsonResponse(COMMENT_ITEM)) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl });
    const item = await client.getRawItem(9224);
    expect(item?.type).toBe("comment");
    expect(item?.parent).toBe(8863);
  });

  it("preserves deleted flag", async () => {
    const fetchImpl = (async () => jsonResponse(DELETED_ITEM)) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl });
    const item = await client.getRawItem(99999);
    expect(item?.deleted).toBe(true);
  });

  it("returns null on 404", async () => {
    const fetchImpl = (async () => new Response("", { status: 404 })) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl });
    expect(await client.getRawItem(0)).toBeNull();
  });
});

describe("HnClient.getRawItems (concurrency)", () => {
  it("fetches many items in parallel and preserves order", async () => {
    const map = new Map<string, unknown>([
      ["/v0/item/1.json", { ...STORY_ITEM, id: 1 }],
      ["/v0/item/2.json", { ...STORY_ITEM, id: 2 }],
      ["/v0/item/3.json", { ...STORY_ITEM, id: 3 }],
    ]);
    const fetchImpl = (async (url: string | URL) => {
      const u = String(url);
      for (const [key, body] of map) {
        if (u.endsWith(key)) return jsonResponse(body);
      }
      return new Response("", { status: 404 });
    }) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl, concurrency: 2 });
    const items = await client.getRawItems([1, 2, 3]);
    expect(items.map((i) => i.id)).toEqual([1, 2, 3]);
  });
});

describe("HnClient.search (Algolia)", () => {
  it("calls /search by default, /search_by_date when sort='date'", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(ALGOLIA_SEARCH_RESPONSE)) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl });
    await client.search("AI", { sort: "relevance" });
    let url = String((fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]![0]);
    expect(url).toContain("/api/v1/search?");

    await client.search("AI", { sort: "date" });
    url = String((fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls[1]![0]);
    expect(url).toContain("/api/v1/search_by_date?");
  });

  it("encodes tags + numeric filters", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(ALGOLIA_SEARCH_RESPONSE)) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl });
    await client.search("AI", { tags: ["story", "front_page"], since: 1000, until: 2000 });
    const url = String((fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]![0]);
    expect(url).toContain("tags=story%2Cfront_page");
    expect(url).toContain("created_at_i");
  });

  it("transforms Algolia hits to SearchHit shape", async () => {
    const fetchImpl = (async () => jsonResponse(ALGOLIA_SEARCH_RESPONSE)) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl });
    const hits = await client.search("startups");
    expect(hits).toHaveLength(2);
    expect(hits[0]?.id).toBe(100);
    expect(hits[0]?.score).toBe(500);
    expect(hits[0]?.hn_url).toContain("id=100");
  });
});

describe("HnClient — error handling", () => {
  it("retries 429 then succeeds", async () => {
    let call = 0;
    const fetchImpl = (async () => {
      call++;
      if (call === 1) return new Response("rate limit", { status: 429 });
      return jsonResponse(STORY_ITEM);
    }) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl, maxRetries: 2 });
    const item = await client.getRawItem(STORY_ITEM.id);
    expect(item?.id).toBe(STORY_ITEM.id);
    expect(call).toBe(2);
  });

  it("throws HnApiError on persistent 503", async () => {
    const fetchImpl = (async () => new Response("oh no", { status: 503 })) as unknown as typeof fetch;
    const client = new HnClient({ fetchImpl, maxRetries: 1 });
    await expect(client.getRawItem(1)).rejects.toBeInstanceOf(HnApiError);
  });
});

describe("transformItem / transformUser", () => {
  it("converts story to ItemOutput", () => {
    const o = transformItem(STORY_ITEM);
    expect(o.id).toBe(8863);
    expect(o.author).toBe("dhouston");
    expect(o.posted_at).toMatch(/^2007-/);
    expect(o.hn_url).toContain("id=8863");
  });

  it("preserves deleted/dead flags", () => {
    const o = transformItem(DELETED_ITEM);
    expect(o.is_deleted).toBe(true);
  });

  it("transformUser converts created timestamp + counts submissions", () => {
    const o = transformUser(USER_ITEM);
    expect(o.username).toBe("pg");
    expect(o.karma).toBe(155000);
    expect(o.submitted_count).toBe(USER_ITEM.submitted!.length);
    expect(o.hn_url).toContain("user?id=pg");
  });
});

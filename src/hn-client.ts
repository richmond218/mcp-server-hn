import type {
  HnRawItem,
  HnRawUser,
  ItemOutput,
  SearchHit,
  UserOutput,
} from "./types.js";
import { HnRawItemSchema, HnRawUserSchema } from "./types.js";

const FIREBASE_BASE = "https://hacker-news.firebaseio.com/v0";
const ALGOLIA_BASE = "https://hn.algolia.com/api/v1";
const HN_WEB_BASE = "https://news.ycombinator.com";

export interface HnClientOptions {
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  /** Cap on concurrent firebase fetches (to be courteous to HN). */
  concurrency?: number;
}

export class HnClient {
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly concurrency: number;

  constructor(opts: HnClientOptions = {}) {
    this.fetchImpl = opts.fetchImpl ?? globalThis.fetch;
    this.maxRetries = opts.maxRetries ?? 3;
    this.concurrency = Math.max(1, opts.concurrency ?? 8);
  }

  // -------- Firebase API (canonical, real-time) --------

  /** Returns an ordered list of item IDs for top/new/best/ask/show/job streams. */
  async listStoryIds(
    type: "top" | "new" | "best" | "ask" | "show" | "job",
  ): Promise<number[]> {
    const endpoint = type === "top" ? "topstories"
      : type === "new" ? "newstories"
      : type === "best" ? "beststories"
      : type === "ask" ? "askstories"
      : type === "show" ? "showstories"
      : "jobstories";
    return (await this.getJson<number[]>(`${FIREBASE_BASE}/${endpoint}.json`)) ?? [];
  }

  async getRawItem(id: number): Promise<HnRawItem | null> {
    const raw = await this.getJson<unknown>(`${FIREBASE_BASE}/item/${id}.json`);
    if (raw === null || raw === undefined) return null;
    const parsed = HnRawItemSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  }

  async getRawUser(username: string): Promise<HnRawUser | null> {
    const raw = await this.getJson<unknown>(`${FIREBASE_BASE}/user/${encodeURIComponent(username)}.json`);
    if (raw === null || raw === undefined) return null;
    const parsed = HnRawUserSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  }

  /** Concurrency-limited batch of item fetches. */
  async getRawItems(ids: number[]): Promise<HnRawItem[]> {
    const out: (HnRawItem | null)[] = new Array(ids.length).fill(null);
    const queue = ids.map((id, idx) => ({ id, idx }));
    const workers = Array.from({ length: this.concurrency }, async () => {
      for (;;) {
        const task = queue.shift();
        if (!task) return;
        out[task.idx] = await this.getRawItem(task.id);
      }
    });
    await Promise.all(workers);
    return out.filter((x): x is HnRawItem => x !== null);
  }

  // -------- Algolia HN search --------

  async search(
    query: string,
    opts: {
      sort?: "relevance" | "date";
      tags?: string[];
      since?: number;
      until?: number;
      limit?: number;
    } = {},
  ): Promise<SearchHit[]> {
    const params = new URLSearchParams();
    params.set("query", query);
    if (opts.tags && opts.tags.length) params.set("tags", opts.tags.join(","));
    if (opts.since !== undefined || opts.until !== undefined) {
      const since = opts.since ?? 0;
      const until = opts.until ?? Math.floor(Date.now() / 1000);
      params.set("numericFilters", `created_at_i>=${since},created_at_i<=${until}`);
    }
    params.set("hitsPerPage", String(Math.min(100, Math.max(1, opts.limit ?? 20))));
    const endpoint = opts.sort === "date" ? "search_by_date" : "search";

    const body = await this.getJson<{
      hits: Array<{
        objectID: string;
        author?: string;
        created_at: string;
        title?: string;
        story_text?: string;
        comment_text?: string;
        url?: string;
        points?: number;
        num_comments?: number;
        _tags?: string[];
      }>;
    }>(`${ALGOLIA_BASE}/${endpoint}?${params.toString()}`);

    if (!body) return [];
    return body.hits.map((h): SearchHit => {
      const id = Number(h.objectID);
      const tags = h._tags ?? [];
      const type =
        tags.includes("comment") ? "comment"
        : tags.includes("poll") ? "poll"
        : "story";
      return {
        id,
        type,
        author: h.author,
        posted_at: h.created_at,
        title: h.title,
        text: h.story_text ?? h.comment_text,
        url: h.url,
        hn_url: `${HN_WEB_BASE}/item?id=${id}`,
        score: h.points,
        comment_count: h.num_comments,
        tags,
      };
    });
  }

  // -------- Internal --------

  private async getJson<T>(url: string): Promise<T | null> {
    let lastError: Error | null = null;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const res = await this.fetchImpl(url, {
          headers: { Accept: "application/json" },
        });
        if (res.status === 429 || res.status >= 500) {
          if (attempt < this.maxRetries) {
            await sleep(exponentialBackoff(attempt));
            continue;
          }
          throw new HnApiError(`HN API ${url} → ${res.status} after ${attempt + 1} attempts`, res.status);
        }
        if (res.status === 404) return null;
        if (!res.ok) {
          throw new HnApiError(`HN API ${url} → ${res.status}`, res.status);
        }
        const text = await res.text();
        if (!text || text === "null") return null;
        return JSON.parse(text) as T;
      } catch (err) {
        lastError = err as Error;
        if (err instanceof HnApiError && err.status !== undefined && err.status < 500 && err.status !== 429) {
          throw err;
        }
        if (attempt >= this.maxRetries) throw lastError;
        await sleep(exponentialBackoff(attempt));
      }
    }
    throw lastError ?? new Error("Unreachable retry loop");
  }
}

export function transformItem(raw: HnRawItem): ItemOutput {
  return {
    id: raw.id,
    type: raw.type ?? "story",
    author: raw.by,
    posted_at: raw.time ? new Date(raw.time * 1000).toISOString() : new Date(0).toISOString(),
    title: raw.title,
    text: raw.text,
    url: raw.url,
    hn_url: `${HN_WEB_BASE}/item?id=${raw.id}`,
    score: raw.score,
    comment_count: raw.descendants,
    parent_id: raw.parent,
    is_deleted: raw.deleted ?? false,
    is_dead: raw.dead ?? false,
  };
}

export function transformUser(raw: HnRawUser): UserOutput {
  return {
    username: raw.id,
    karma: raw.karma,
    created_at: new Date(raw.created * 1000).toISOString(),
    about: raw.about,
    submitted_count: raw.submitted?.length ?? 0,
    hn_url: `${HN_WEB_BASE}/user?id=${raw.id}`,
  };
}

export class HnApiError extends Error {
  override name = "HnApiError";
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function exponentialBackoff(attempt: number): number {
  return Math.min(8000, 250 * 2 ** attempt) + Math.floor(Math.random() * 200);
}

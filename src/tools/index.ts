import {
  GetItemArgsSchema,
  SearchArgsSchema,
  TopStoriesArgsSchema,
  UserProfileArgsSchema,
  type ItemOutput,
  type ToolName,
} from "../types.js";
import { HnClient, transformItem, transformUser } from "../hn-client.js";

/**
 * Dispatch a single tool call. Returns the typed result for the chosen tool.
 *
 * Each Apify Actor run handles ONE tool call. The caller (typically an LLM
 * agent's MCP transport) picks the tool + args and gets back a normalized
 * response.
 */
export async function runTool(
  tool: ToolName,
  args: unknown,
  client: HnClient,
): Promise<unknown> {
  switch (tool) {
    case "top_stories":
      return runTopStories(args, client);
    case "get_item":
      return runGetItem(args, client);
    case "user_profile":
      return runUserProfile(args, client);
    case "search":
      return runSearch(args, client);
  }
}

async function runTopStories(rawArgs: unknown, client: HnClient) {
  const args = TopStoriesArgsSchema.parse(rawArgs ?? {});
  const ids = (await client.listStoryIds(args.story_type)).slice(0, args.limit);
  const items = await client.getRawItems(ids);
  return {
    story_type: args.story_type,
    requested_limit: args.limit,
    returned: items.length,
    items: items.map(transformItem),
  };
}

async function runGetItem(rawArgs: unknown, client: HnClient) {
  const args = GetItemArgsSchema.parse(rawArgs);
  const raw = await client.getRawItem(args.id);
  if (!raw) return { id: args.id, not_found: true };
  const item: ItemOutput = transformItem(raw);
  if (args.with_comments && raw.kids?.length) {
    item.comments = await loadCommentTree(
      raw.kids,
      client,
      args.max_comment_depth,
      args.max_comments_per_level,
      1,
    );
  }
  return item;
}

async function loadCommentTree(
  ids: number[],
  client: HnClient,
  maxDepth: number,
  maxPerLevel: number,
  depth: number,
): Promise<ItemOutput[]> {
  if (depth > maxDepth) return [];
  const sliced = ids.slice(0, maxPerLevel);
  const raws = await client.getRawItems(sliced);
  const out: ItemOutput[] = [];
  for (const raw of raws) {
    const c: ItemOutput = transformItem(raw);
    if (raw.kids?.length && depth < maxDepth) {
      c.comments = await loadCommentTree(raw.kids, client, maxDepth, maxPerLevel, depth + 1);
    }
    out.push(c);
  }
  return out;
}

async function runUserProfile(rawArgs: unknown, client: HnClient) {
  const args = UserProfileArgsSchema.parse(rawArgs);
  const raw = await client.getRawUser(args.username);
  if (!raw) return { username: args.username, not_found: true };
  const profile = transformUser(raw);
  if (args.include_recent_submitted && raw.submitted?.length) {
    const recent = await client.getRawItems(raw.submitted.slice(0, args.recent_limit));
    profile.recent_submitted = recent.map(transformItem);
  }
  return profile;
}

async function runSearch(rawArgs: unknown, client: HnClient) {
  const args = SearchArgsSchema.parse(rawArgs);
  const opts: Parameters<HnClient["search"]>[1] = {
    sort: args.sort,
    tags: args.tags,
    limit: args.limit,
  };
  if (args.since !== undefined) opts.since = args.since;
  if (args.until !== undefined) opts.until = args.until;
  const hits = await client.search(args.query, opts);
  return {
    query: args.query,
    returned: hits.length,
    hits,
  };
}

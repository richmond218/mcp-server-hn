import { z } from "zod";

/** The MCP-style tool selector — single Actor invocation = single tool call. */
export const ToolNameSchema = z.enum([
  "top_stories",
  "get_item",
  "user_profile",
  "search",
]);
export type ToolName = z.infer<typeof ToolNameSchema>;

/** Input — what the Apify Actor receives per run. */
export const InputSchema = z
  .object({
    tool: ToolNameSchema,
    args: z.record(z.unknown()).default({}),
  })
  .strict();
export type Input = z.infer<typeof InputSchema>;

/** Top-stories tool args. */
export const TopStoriesArgsSchema = z.object({
  story_type: z.enum(["top", "new", "best", "ask", "show", "job"]).default("top"),
  limit: z.number().int().min(1).max(500).default(30),
});
export type TopStoriesArgs = z.infer<typeof TopStoriesArgsSchema>;

/** Get-item tool args. */
export const GetItemArgsSchema = z.object({
  id: z.number().int().positive(),
  /** Include the full comment tree (recursive). Cap depth to prevent abuse. */
  with_comments: z.boolean().default(false),
  max_comment_depth: z.number().int().min(0).max(10).default(3),
  max_comments_per_level: z.number().int().min(1).max(200).default(50),
});
export type GetItemArgs = z.infer<typeof GetItemArgsSchema>;

/** User-profile tool args. */
export const UserProfileArgsSchema = z.object({
  username: z.string().min(1),
  include_recent_submitted: z.boolean().default(false),
  recent_limit: z.number().int().min(1).max(50).default(10),
});
export type UserProfileArgs = z.infer<typeof UserProfileArgsSchema>;

/** Search tool args — uses Algolia HN backend. */
export const SearchArgsSchema = z.object({
  query: z.string().min(1),
  sort: z.enum(["relevance", "date"]).default("relevance"),
  tags: z
    .array(z.enum(["story", "comment", "poll", "show_hn", "ask_hn", "front_page"]))
    .default(["story"]),
  /** Unix timestamps (seconds). */
  since: z.number().int().nonnegative().optional(),
  until: z.number().int().nonnegative().optional(),
  limit: z.number().int().min(1).max(100).default(20),
});
export type SearchArgs = z.infer<typeof SearchArgsSchema>;

/** HN raw item shape (from firebase API). */
export const HnRawItemSchema = z.object({
  id: z.number().int(),
  type: z.enum(["story", "comment", "job", "poll", "pollopt"]).optional(),
  by: z.string().optional(),
  time: z.number().int().optional(),
  title: z.string().optional(),
  text: z.string().optional(),
  url: z.string().optional(),
  score: z.number().int().optional(),
  descendants: z.number().int().optional(),
  kids: z.array(z.number().int()).optional(),
  parent: z.number().int().optional(),
  parts: z.array(z.number().int()).optional(),
  poll: z.number().int().optional(),
  deleted: z.boolean().optional(),
  dead: z.boolean().optional(),
});
export type HnRawItem = z.infer<typeof HnRawItemSchema>;

export const HnRawUserSchema = z.object({
  id: z.string(),
  created: z.number().int(),
  karma: z.number().int(),
  about: z.string().optional(),
  submitted: z.array(z.number().int()).optional(),
});
export type HnRawUser = z.infer<typeof HnRawUserSchema>;

/** Public, denormalized output for one HN item. */
export const ItemOutputSchema = z.object({
  id: z.number().int(),
  type: z.string(),
  author: z.string().optional(),
  posted_at: z.string().describe("ISO timestamp"),
  title: z.string().optional(),
  text: z.string().optional(),
  url: z.string().optional(),
  hn_url: z.string().describe("https://news.ycombinator.com/item?id=..."),
  score: z.number().int().optional(),
  comment_count: z.number().int().optional(),
  parent_id: z.number().int().optional(),
  is_deleted: z.boolean().default(false),
  is_dead: z.boolean().default(false),
  comments: z.array(z.lazy((): z.ZodTypeAny => ItemOutputSchema)).optional(),
});
export type ItemOutput = z.infer<typeof ItemOutputSchema>;

export const UserOutputSchema = z.object({
  username: z.string(),
  karma: z.number().int(),
  created_at: z.string(),
  about: z.string().optional(),
  submitted_count: z.number().int(),
  hn_url: z.string(),
  recent_submitted: z.array(ItemOutputSchema).optional(),
});
export type UserOutput = z.infer<typeof UserOutputSchema>;

export const SearchHitSchema = z.object({
  id: z.number().int(),
  type: z.string(),
  author: z.string().optional(),
  posted_at: z.string(),
  title: z.string().optional(),
  text: z.string().optional(),
  url: z.string().optional(),
  hn_url: z.string(),
  score: z.number().int().optional(),
  comment_count: z.number().int().optional(),
  tags: z.array(z.string()).default([]),
});
export type SearchHit = z.infer<typeof SearchHitSchema>;

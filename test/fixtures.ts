import type { HnRawItem, HnRawUser } from "../src/types.js";

export const STORY_ITEM: HnRawItem = {
  id: 8863,
  type: "story",
  by: "dhouston",
  time: 1175714200,
  title: "My YC app: Dropbox - Throw away your USB drive",
  url: "http://www.getdropbox.com/u/2/screencast.html",
  score: 111,
  descendants: 71,
  kids: [9224, 8881, 8884],
};

export const COMMENT_ITEM: HnRawItem = {
  id: 9224,
  type: "comment",
  by: "BrandonM",
  time: 1175726563,
  text: "Hey, this is awesome, but I'd suggest a Mac client.",
  parent: 8863,
};

export const DELETED_ITEM: HnRawItem = {
  id: 99999,
  type: "comment",
  deleted: true,
  time: 1234567890,
};

export const USER_ITEM: HnRawUser = {
  id: "pg",
  created: 1160418092,
  karma: 155000,
  about: "Paul Graham — co-founder of Y Combinator",
  submitted: [1, 2, 3, 4, 5, 100, 1000, 10000],
};

export const TOP_STORY_IDS = [8863, 9224, 9999, 12345, 67890];

export const ALGOLIA_SEARCH_RESPONSE = {
  hits: [
    {
      objectID: "100",
      author: "pg",
      created_at: "2024-01-01T00:00:00.000Z",
      title: "Why startups fail",
      url: "http://paulgraham.com/fail.html",
      points: 500,
      num_comments: 250,
      _tags: ["story", "front_page"],
    },
    {
      objectID: "200",
      author: "sama",
      created_at: "2024-02-01T00:00:00.000Z",
      title: "How to do great work",
      story_text: "Long-form essay on productivity...",
      points: 800,
      num_comments: 400,
      _tags: ["story", "front_page"],
    },
  ],
};

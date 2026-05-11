import { describe, it, expect } from "vitest";
import { TOOL_DEFINITIONS } from "../src/tool-definitions.js";

describe("TOOL_DEFINITIONS", () => {
  it("exports four tools matching the dispatcher", () => {
    const names = TOOL_DEFINITIONS.map((t) => t.name);
    expect(names).toEqual(["top_stories", "get_item", "user_profile", "search"]);
  });

  it("each tool has a non-empty description and an object schema", () => {
    for (const tool of TOOL_DEFINITIONS) {
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.inputSchema.properties).toBeDefined();
    }
  });

  it("tools with required inputs declare them", () => {
    const getItem = TOOL_DEFINITIONS.find((t) => t.name === "get_item");
    const userProfile = TOOL_DEFINITIONS.find((t) => t.name === "user_profile");
    const search = TOOL_DEFINITIONS.find((t) => t.name === "search");
    expect((getItem as { inputSchema: { required?: string[] } }).inputSchema.required).toContain("id");
    expect((userProfile as { inputSchema: { required?: string[] } }).inputSchema.required).toContain("username");
    expect((search as { inputSchema: { required?: string[] } }).inputSchema.required).toContain("query");
  });
});

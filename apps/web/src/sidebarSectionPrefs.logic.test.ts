import { describe, expect, it } from "vite-plus/test";

import { parseHiddenSections } from "./sidebarSectionPrefs.logic";

describe("parseHiddenSections", () => {
  it("keeps only known sections", () => {
    expect(parseHiddenSections('["working","bogus","snoozed",2]')).toEqual([
      "working",
      "snoozed",
    ]);
  });

  it("tolerates missing or malformed storage", () => {
    expect(parseHiddenSections(null)).toEqual([]);
    expect(parseHiddenSections("not json")).toEqual([]);
    expect(parseHiddenSections('{"working":true}')).toEqual([]);
  });
});

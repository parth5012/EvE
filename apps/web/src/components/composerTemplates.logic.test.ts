import { describe, expect, it } from "vite-plus/test";

import { visibleTemplateEntries } from "./composerTemplates.logic";

const entries = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

describe("visibleTemplateEntries", () => {
  it("caps the row at the chosen count", () => {
    expect(visibleTemplateEntries(entries, { maxPills: 2, hiddenIds: [] }).map((e) => e.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("leaves out hidden entries before applying the cap", () => {
    expect(
      visibleTemplateEntries(entries, { maxPills: 2, hiddenIds: ["a", "c"] }).map((e) => e.id),
    ).toEqual(["b", "d"]);
  });

  it("shows nothing at zero", () => {
    expect(visibleTemplateEntries(entries, { maxPills: 0, hiddenIds: [] })).toEqual([]);
  });
});

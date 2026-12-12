import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import { rankRecentThreads } from "./recentsSwitcher.logic";

function shell(id: string, updatedAt: string): EnvironmentThreadShell {
  return { id, updatedAt } as unknown as EnvironmentThreadShell;
}

describe("rankRecentThreads", () => {
  it("orders by most recent activity and caps the list", () => {
    const ranked = rankRecentThreads(
      [
        shell("old", "2026-12-01T00:00:00.000Z"),
        shell("newest", "2026-12-12T00:00:00.000Z"),
        shell("middle", "2026-12-05T00:00:00.000Z"),
      ],
      2,
    );
    expect(ranked.map((thread) => thread.id)).toEqual(["newest", "middle"]);
  });

  it("does not mutate the input", () => {
    const threads = [shell("a", "2026-12-01T00:00:00.000Z"), shell("b", "2026-12-02T00:00:00.000Z")];
    rankRecentThreads(threads, 10);
    expect(threads.map((thread) => thread.id)).toEqual(["a", "b"]);
  });
});

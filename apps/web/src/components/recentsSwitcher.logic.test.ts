import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import { rankRecentThreads, threadSwitchStatus } from "./recentsSwitcher.logic";

function shell(
  id: string,
  updatedAt: string,
  relationshipToParent: "subagent" | "side-chat" | null = null,
  parked: { readonly settled?: boolean; readonly archived?: boolean } = {},
): EnvironmentThreadShell {
  return {
    id,
    environmentId: "environment-test",
    updatedAt,
    archivedAt: parked.archived ? updatedAt : null,
    settledAt: parked.settled ? updatedAt : null,
    settledOverride: null,
    lineage: {
      relationshipToParent: relationshipToParent === "side-chat" ? null : relationshipToParent,
      sideChat: relationshipToParent === "side-chat",
    },
    delegatedFrom: null,
  } as unknown as EnvironmentThreadShell;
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

  it("leaves out subagents and side chats", () => {
    const ranked = rankRecentThreads(
      [
        shell("thread", "2026-12-01T00:00:00.000Z"),
        shell("subagent", "2026-12-12T00:00:00.000Z", "subagent"),
        shell("side-chat", "2026-12-11T00:00:00.000Z", "side-chat"),
      ],
      8,
    );
    expect(ranked.map((thread) => thread.id)).toEqual(["thread"]);
  });

  it("leaves out settled and archived threads", () => {
    const ranked = rankRecentThreads(
      [
        shell("live", "2026-12-01T00:00:00.000Z"),
        shell("settled", "2026-12-12T00:00:00.000Z", null, { settled: true }),
        shell("archived", "2026-12-11T00:00:00.000Z", null, { archived: true }),
      ],
      8,
    );
    expect(ranked.map((thread) => thread.id)).toEqual(["live"]);
  });

  it("leaves out threads the person excluded", () => {
    const ranked = rankRecentThreads(
      [
        shell("keep", "2026-12-01T00:00:00.000Z"),
        shell("hidden", "2026-12-12T00:00:00.000Z"),
      ],
      8,
      new Set(["environment-test:hidden"]),
    );
    expect(ranked.map((thread) => thread.id)).toEqual(["keep"]);
  });

  it("names what a switcher tile should say about each thread", () => {
    const withState = (overrides: Record<string, unknown>) =>
      ({ runtime: null, ...overrides }) as unknown as EnvironmentThreadShell;
    expect(threadSwitchStatus(withState({ hasPendingApprovals: true }))).toBe("approval");
    expect(threadSwitchStatus(withState({ hasPendingUserInput: true }))).toBe("question");
    expect(threadSwitchStatus(withState({ runtime: { status: "running" } }))).toBe("working");
    expect(threadSwitchStatus(withState({ runtime: { status: "idle" } }))).toBe("idle");
  });

  it("does not mutate the input", () => {
    const threads = [shell("a", "2026-12-01T00:00:00.000Z"), shell("b", "2026-12-02T00:00:00.000Z")];
    rankRecentThreads(threads, 10);
    expect(threads.map((thread) => thread.id)).toEqual(["a", "b"]);
  });
});

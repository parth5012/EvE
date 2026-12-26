import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ThreadRuntimeSummary } from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import {
  groupThreadsForMissionControl,
  isMissionControlShortcut,
  missionControlColumnOf,
  type MissionControlThreadInput,
} from "./MissionControl.logic";

const UPDATED_AT = "2026-01-01T00:00:00.000Z";

function runtime(status: ThreadRuntimeSummary["status"]): ThreadRuntimeSummary {
  return {
    status,
    activeRunId: null,
    providerInstanceId: ProviderInstanceId.make("codex"),
    providerName: null,
    lastError: null,
    updatedAt: UPDATED_AT,
  };
}

type TestThread = MissionControlThreadInput & { readonly id: string };

function thread(id: string, overrides: Partial<MissionControlThreadInput> = {}): TestThread {
  return {
    id,
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    runtime: null,
    settledOverride: null,
    settledAt: null,
    archivedAt: null,
    ...overrides,
  };
}

describe("missionControlColumnOf", () => {
  it("files threads waiting on the user under approval", () => {
    expect(missionControlColumnOf(thread("a", { hasPendingApprovals: true }))).toBe("approval");
    expect(missionControlColumnOf(thread("b", { hasPendingUserInput: true }))).toBe("approval");
  });

  it("prefers approval over work and settlement", () => {
    expect(
      missionControlColumnOf(
        thread("a", {
          hasPendingApprovals: true,
          runtime: runtime("running"),
          settledAt: UPDATED_AT,
        }),
      ),
    ).toBe("approval");
  });

  it.each(["preparing", "queued", "starting", "running", "waiting"] as const)(
    "files a %s runtime under working",
    (status) => {
      expect(missionControlColumnOf(thread("a", { runtime: runtime(status) }))).toBe("working");
    },
  );

  it("files an idle or missing runtime under idle", () => {
    expect(missionControlColumnOf(thread("a", { runtime: runtime("idle") }))).toBe("idle");
    expect(missionControlColumnOf(thread("b"))).toBe("idle");
  });

  it("files settled, archived, and overridden threads under settled", () => {
    expect(missionControlColumnOf(thread("a", { settledAt: UPDATED_AT }))).toBe("settled");
    expect(missionControlColumnOf(thread("b", { archivedAt: UPDATED_AT }))).toBe("settled");
    expect(missionControlColumnOf(thread("c", { settledOverride: "settled" }))).toBe("settled");
  });

  it("keeps a thread unsettled while its override is active", () => {
    expect(missionControlColumnOf(thread("a", { settledOverride: "active" }))).toBe("idle");
  });

  it("prefers work over a stale settlement stamp", () => {
    expect(
      missionControlColumnOf(thread("a", { runtime: runtime("running"), settledAt: UPDATED_AT })),
    ).toBe("working");
  });
});

describe("groupThreadsForMissionControl", () => {
  it("buckets threads and keeps their input order within each column", () => {
    const input = [
      thread("settled-1", { settledAt: UPDATED_AT }),
      thread("working-1", { runtime: runtime("running") }),
      thread("idle-1"),
      thread("approval-1", { hasPendingApprovals: true }),
      thread("working-2", { runtime: runtime("starting") }),
      thread("idle-2", { runtime: runtime("idle") }),
    ];

    const columns = groupThreadsForMissionControl(input);

    expect(columns.approval.map((entry) => entry.id)).toEqual(["approval-1"]);
    expect(columns.working.map((entry) => entry.id)).toEqual(["working-1", "working-2"]);
    expect(columns.idle.map((entry) => entry.id)).toEqual(["idle-1", "idle-2"]);
    expect(columns.settled.map((entry) => entry.id)).toEqual(["settled-1"]);
  });

  it("returns empty columns for no threads", () => {
    expect(groupThreadsForMissionControl([])).toEqual({
      approval: [],
      working: [],
      idle: [],
      settled: [],
    });
  });
});

describe("isMissionControlShortcut", () => {
  const event = {
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    code: "KeyB",
  };

  it("matches Alt+B", () => {
    expect(isMissionControlShortcut({ ...event, altKey: true })).toBe(true);
  });

  it("ignores other modifiers and keys", () => {
    expect(isMissionControlShortcut(event)).toBe(false);
    expect(isMissionControlShortcut({ ...event, altKey: true, ctrlKey: true })).toBe(false);
    expect(isMissionControlShortcut({ ...event, altKey: true, shiftKey: true })).toBe(false);
    expect(isMissionControlShortcut({ ...event, altKey: true, code: "KeyC" })).toBe(false);
  });
});

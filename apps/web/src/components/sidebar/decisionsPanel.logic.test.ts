import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import { partitionDecisionThreads } from "./decisionsPanel.logic";

function shell(
  id: string,
  overrides: {
    readonly approvals?: boolean;
    readonly input?: boolean;
    readonly runtimeStatus?: string | null;
  } = {},
): EnvironmentThreadShell {
  return {
    id,
    hasPendingApprovals: overrides.approvals ?? false,
    hasPendingUserInput: overrides.input ?? false,
    runtime: overrides.runtimeStatus === null ? null : { status: overrides.runtimeStatus ?? "idle" },
  } as unknown as EnvironmentThreadShell;
}

describe("partitionDecisionThreads", () => {
  it("puts threads waiting on the user first and never counts them as working", () => {
    const { attention, working } = partitionDecisionThreads([
      shell("approval", { approvals: true, runtimeStatus: "running" }),
      shell("question", { input: true }),
      shell("running", { runtimeStatus: "running" }),
      shell("idle"),
    ]);

    expect(attention.map((thread) => thread.id)).toEqual(["approval", "question"]);
    expect(working.map((thread) => thread.id)).toEqual(["running"]);
  });

  it("returns empty lists when nothing needs attention or is running", () => {
    const { attention, working } = partitionDecisionThreads([shell("idle", { runtimeStatus: null })]);
    expect(attention).toEqual([]);
    expect(working).toEqual([]);
  });
});

import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import {
  groupSubagentsByParent,
  subagentFaceStatus,
  subagentFaces,
} from "./subagentGrouping";

const environmentId = EnvironmentId.make("environment-test");

function shell(
  id: string,
  overrides: {
    readonly createdAt?: string;
    readonly parentThreadId?: string | null;
    readonly relationshipToParent?: "subagent" | "fork" | "side-chat" | null;
    readonly delegatedFrom?: { environmentId: string; threadId: string } | null;
    readonly runtimeStatus?: string | null;
    readonly approvals?: boolean;
    readonly input?: boolean;
  } = {},
): EnvironmentThreadShell {
  const status = overrides.runtimeStatus ?? "idle";
  return {
    id: ThreadId.make(id),
    environmentId,
    title: id,
    createdAt: overrides.createdAt ?? "2026-12-01T00:00:00.000Z",
    hasPendingApprovals: overrides.approvals ?? false,
    hasPendingUserInput: overrides.input ?? false,
    runtime: status === null ? null : { status },
    lineage: {
      parentThreadId: overrides.parentThreadId ?? null,
      relationshipToParent: overrides.relationshipToParent ?? null,
    },
    delegatedFrom: overrides.delegatedFrom ?? null,
  } as unknown as EnvironmentThreadShell;
}

describe("subagentGrouping", () => {
  it("groups only children the sidebar hides under their parent, in creation order", () => {
    const parent = shell("parent");
    const laterChild = shell("later", {
      createdAt: "2026-12-02T00:00:00.000Z",
      parentThreadId: "parent",
      relationshipToParent: "subagent",
    });
    const earlierChild = shell("earlier", {
      createdAt: "2026-12-01T12:00:00.000Z",
      parentThreadId: "parent",
      relationshipToParent: "subagent",
    });
    const ownRowChild = shell("own-row", {
      parentThreadId: "parent",
      relationshipToParent: "subagent",
    });
    const delegated = shell("delegated", {
      createdAt: "2026-12-03T00:00:00.000Z",
      delegatedFrom: { environmentId, threadId: "parent" },
    });

    const grouped = groupSubagentsByParent(
      [parent, laterChild, earlierChild, ownRowChild, delegated],
      new Set([
        `environment-test:parent`,
        `environment-test:later`,
        `environment-test:earlier`,
        `environment-test:delegated`,
      ]),
    );

    const children = grouped.get("environment-test:parent") ?? [];
    expect(children.map((thread) => thread.id)).toEqual(["earlier", "later", "delegated"]);
  });

  it("reads a child as needing attention, working, or finished", () => {
    expect(subagentFaceStatus(shell("a", { approvals: true }))).toBe("attention");
    expect(subagentFaceStatus(shell("b", { input: true }))).toBe("attention");
    expect(subagentFaceStatus(shell("c", { runtimeStatus: "running" }))).toBe("working");
    expect(subagentFaceStatus(shell("d", { runtimeStatus: "idle" }))).toBe("finished");
    expect(subagentFaceStatus(shell("e", { runtimeStatus: null }))).toBe("finished");
  });

  it("builds a face with its scoped ref", () => {
    const [face] = subagentFaces([shell("child")]);
    expect(face?.ref).toEqual({ environmentId, threadId: "child" });
    expect(face?.status).toBe("finished");
  });
});

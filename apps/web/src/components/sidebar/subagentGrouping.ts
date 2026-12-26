import {
  scopeThreadRef,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import {
  threadRuntimeIsActive,
  type EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";

/** How a child thread's face reads: waiting on the user, at work, or done. */
export type SubagentFaceStatus = "attention" | "working" | "finished";

export interface SubagentFace {
  readonly thread: EnvironmentThreadShell;
  readonly ref: ScopedThreadRef;
  readonly status: SubagentFaceStatus;
}

export function subagentFaceStatus(thread: EnvironmentThreadShell): SubagentFaceStatus {
  if (thread.hasPendingApprovals || thread.hasPendingUserInput) return "attention";
  if (threadRuntimeIsActive(thread.runtime)) return "working";
  return "finished";
}

/** The listed thread a delegated or spawned child hangs under, if any. */
export function subagentParentRef(thread: EnvironmentThreadShell): ScopedThreadRef | null {
  if (thread.lineage.relationshipToParent === "subagent" && thread.lineage.parentThreadId !== null) {
    return scopeThreadRef(thread.environmentId, thread.lineage.parentThreadId);
  }
  if (thread.delegatedFrom != null) {
    return scopeThreadRef(thread.delegatedFrom.environmentId, thread.delegatedFrom.threadId);
  }
  return null;
}

/**
 * Child threads by their parent's thread key. Only children the sidebar hides
 * under a parent are included; one whose parent is not listed keeps its own row.
 */
export function groupSubagentsByParent(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  delegatedUnderParent: ReadonlySet<string>,
): ReadonlyMap<string, ReadonlyArray<EnvironmentThreadShell>> {
  const byParent = new Map<string, EnvironmentThreadShell[]>();
  for (const thread of threads) {
    const ownKey = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
    if (!delegatedUnderParent.has(ownKey)) continue;
    const parentRef = subagentParentRef(thread);
    if (parentRef === null) continue;
    const parentKey = scopedThreadKey(parentRef);
    const siblings = byParent.get(parentKey);
    if (siblings === undefined) byParent.set(parentKey, [thread]);
    else siblings.push(thread);
  }
  for (const siblings of byParent.values()) {
    siblings.sort(
      (left, right) =>
        left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
    );
  }
  return byParent;
}

export function subagentFaces(
  subagents: ReadonlyArray<EnvironmentThreadShell>,
): ReadonlyArray<SubagentFace> {
  return subagents.map((thread) => ({
    thread,
    ref: scopeThreadRef(thread.environmentId, thread.id),
    status: subagentFaceStatus(thread),
  }));
}

import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

export function switcherThreadKey(thread: EnvironmentThreadShell): string {
  return scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
}

/**
 * Subagents, side chats and delegated children are work inside a thread, not
 * threads to switch to, and settled or archived threads are parked, not recent.
 */
export function isTopLevelThread(thread: EnvironmentThreadShell): boolean {
  return (
    thread.lineage.relationshipToParent !== "subagent" &&
    thread.lineage.sideChat !== true &&
    thread.delegatedFrom == null &&
    thread.archivedAt == null &&
    thread.settledAt == null &&
    thread.settledOverride !== "settled"
  );
}

/**
 * Most recently active top-level threads first, capped for the Ctrl+Tab
 * switcher. Threads the person excluded are left out.
 */
export function rankRecentThreads(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  limit: number,
  excludedKeys: ReadonlySet<string> = new Set(),
): ReadonlyArray<EnvironmentThreadShell> {
  return threads
    .filter(isTopLevelThread)
    .filter((thread) => !excludedKeys.has(switcherThreadKey(thread)))
    .toSorted((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, limit);
}

export type ThreadSwitchStatus = "approval" | "question" | "working" | "idle";

/** What a switcher tile says about the thread, in the order that matters to a person. */
export function threadSwitchStatus(thread: EnvironmentThreadShell): ThreadSwitchStatus {
  if (thread.hasPendingApprovals) return "approval";
  if (thread.hasPendingUserInput) return "question";
  if (thread.runtime !== null && thread.runtime.status !== "idle") return "working";
  return "idle";
}

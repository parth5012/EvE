import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

/** Subagents, side chats and delegated children are work inside a thread, not threads to switch to. */
export function isTopLevelThread(thread: EnvironmentThreadShell): boolean {
  return (
    thread.lineage.relationshipToParent !== "subagent" &&
    thread.lineage.sideChat !== true &&
    thread.delegatedFrom == null
  );
}

/** Most recently active top-level threads first, capped for the Ctrl+Tab switcher. */
export function rankRecentThreads(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  limit: number,
): ReadonlyArray<EnvironmentThreadShell> {
  return threads
    .filter(isTopLevelThread)
    .toSorted((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, limit);
}

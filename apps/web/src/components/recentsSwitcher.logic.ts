import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

/** Most recently active threads first, capped for the Ctrl+Tab switcher. */
export function rankRecentThreads(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  limit: number,
): ReadonlyArray<EnvironmentThreadShell> {
  return [...threads]
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, limit);
}

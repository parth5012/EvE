import { threadRuntimeIsActive, type EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

/**
 * Splits threads into the ones waiting on the user (an approval or a question)
 * and the ones still at work. A thread waiting on the user never counts as
 * working, even while its runtime is active.
 */
export function partitionDecisionThreads(threads: ReadonlyArray<EnvironmentThreadShell>): {
  readonly attention: ReadonlyArray<EnvironmentThreadShell>;
  readonly working: ReadonlyArray<EnvironmentThreadShell>;
} {
  const attention: EnvironmentThreadShell[] = [];
  const working: EnvironmentThreadShell[] = [];
  for (const thread of threads) {
    if (thread.hasPendingApprovals || thread.hasPendingUserInput) attention.push(thread);
    else if (threadRuntimeIsActive(thread.runtime)) working.push(thread);
  }
  return { attention, working };
}

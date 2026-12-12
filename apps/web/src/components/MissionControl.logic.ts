import {
  threadRuntimeIsActive,
  type ThreadStructureRuntime,
} from "@t3tools/client-runtime/state/models";

/** The Mission Control columns, in board order. */
export type MissionControlColumnId = "approval" | "working" | "idle" | "settled";

export const MISSION_CONTROL_COLUMNS: ReadonlyArray<MissionControlColumnId> = [
  "approval",
  "working",
  "idle",
  "settled",
];

/**
 * The shell fields a column depends on. A thread waiting on the user, or at work, is never
 * filed under Settled even if it carries a settlement stamp from an earlier turn.
 */
export interface MissionControlThreadInput {
  readonly hasPendingApprovals: boolean;
  readonly hasPendingUserInput: boolean;
  readonly runtime: ThreadStructureRuntime | null | undefined;
  readonly settledOverride: "settled" | "active" | null;
  readonly settledAt: string | null;
  readonly archivedAt: string | null;
}

export function missionControlColumnOf(thread: MissionControlThreadInput): MissionControlColumnId {
  if (thread.hasPendingApprovals || thread.hasPendingUserInput) return "approval";
  if (threadRuntimeIsActive(thread.runtime)) return "working";
  if (
    thread.archivedAt !== null ||
    thread.settledAt !== null ||
    thread.settledOverride === "settled"
  ) {
    return "settled";
  }
  return "idle";
}

export function groupThreadsForMissionControl<T extends MissionControlThreadInput>(
  threads: ReadonlyArray<T>,
): Record<MissionControlColumnId, T[]> {
  const columns: Record<MissionControlColumnId, T[]> = {
    approval: [],
    working: [],
    idle: [],
    settled: [],
  };
  for (const thread of threads) {
    columns[missionControlColumnOf(thread)].push(thread);
  }
  return columns;
}

/** Alt+B toggles the board; `code` keeps it working on layouts where Alt+B types a symbol. */
export function isMissionControlShortcut(
  event: Pick<KeyboardEvent, "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "code">,
): boolean {
  return (
    event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.code === "KeyB"
  );
}

import { useMatches } from "@tanstack/react-router";
import { useMemo } from "react";

import { useThreadShell } from "~/state/entities";
import { resolveThreadRouteRef } from "~/threadRoutes";
import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/models";

type AmbientStatus = "running" | "needs-input" | "error" | "done" | "idle";

const STATUS_COLOR: Record<Exclude<AmbientStatus, "idle">, string> = {
  running: "oklch(0.72 0.16 245)",
  "needs-input": "oklch(0.8 0.16 85)",
  error: "oklch(0.68 0.2 25)",
  done: "oklch(0.74 0.17 155)",
};

function resolveAmbientStatus(input: {
  hasPendingApprovals: boolean;
  hasPendingUserInput: boolean;
  runtimeStatus: string | null;
  isActive: boolean;
}): AmbientStatus {
  if (input.hasPendingApprovals || input.hasPendingUserInput || input.runtimeStatus === "waiting") {
    return "needs-input";
  }
  if (input.isActive) return "running";
  if (
    input.runtimeStatus === "failed" ||
    input.runtimeStatus === "interrupted" ||
    input.runtimeStatus === "cancelled" ||
    input.runtimeStatus === "rolled_back"
  ) {
    return "error";
  }
  if (input.runtimeStatus === "completed") return "done";
  return "idle";
}

/**
 * Subtle top-edge glow that reflects the active thread's run state.
 * Running=blue, needs input=amber, error=red, done=green.
 */
export function AmbientStatusTheme() {
  const routeThreadRef = useMatches({
    select: (matches) => resolveThreadRouteRef(matches.at(-1)?.params ?? {}),
  });
  const thread = useThreadShell(routeThreadRef);

  const status = useMemo<AmbientStatus>(() => {
    if (!thread) return "idle";
    return resolveAmbientStatus({
      hasPendingApprovals: thread.hasPendingApprovals,
      hasPendingUserInput: thread.hasPendingUserInput,
      runtimeStatus: thread.runtime?.status ?? null,
      isActive: threadRuntimeIsActive(thread.runtime),
    });
  }, [thread]);

  if (status === "idle") return null;
  const color = STATUS_COLOR[status];

  return (
    <div
      aria-hidden
      data-ambient-status={status}
      className="pointer-events-none fixed inset-x-0 top-0 z-40"
      style={{ height: 28 }}
    >
      <div
        className="absolute inset-x-0 top-0 h-px"
        style={{ backgroundColor: color, opacity: 0.9 }}
      />
      <div
        className="absolute inset-x-0 top-0 h-7"
        style={{
          background: `linear-gradient(to bottom, color-mix(in oklab, ${color} 22%, transparent), transparent)`,
        }}
      />
    </div>
  );
}

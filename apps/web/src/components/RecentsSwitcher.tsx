import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useQuietThreadShells } from "../state/entities";
import { buildThreadRouteParams } from "../threadRoutes";
import { rankRecentThreads, threadSwitchStatus } from "./recentsSwitcher.logic";
import { cn } from "../lib/utils";

const MAX_RECENTS = 8;

/**
 * Ctrl+Tab quick switcher: hold Ctrl and tap Tab to cycle the most recently
 * active threads, release Ctrl to open the highlighted one. Escape cancels.
 */
export function RecentsSwitcher() {
  const threads = useQuietThreadShells();
  const router = useRouter();
  const [state, setState] = useState<{ open: boolean; index: number }>({
    open: false,
    index: 0,
  });
  const recents = useMemo(() => rankRecentThreads(threads, MAX_RECENTS), [threads]);
  const stateRef = useRef(state);
  stateRef.current = state;
  const recentsRef = useRef(recents);
  recentsRef.current = recents;

  const close = useCallback(
    (select: boolean) => {
      const current = stateRef.current;
      if (!current.open) return;
      const target = select ? recentsRef.current[current.index] : undefined;
      setState({ open: false, index: 0 });
      if (target) {
        void router.navigate({
          to: "/$environmentId/$threadId",
          params: buildThreadRouteParams(scopeThreadRef(target.environmentId, target.id)),
        });
      }
    },
    [router],
  );

  const select = (index: number) => {
    setState({ open: true, index });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && stateRef.current.open) {
        event.preventDefault();
        close(false);
        return;
      }
      if (event.key !== "Tab" || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      event.stopPropagation();
      const count = recentsRef.current.length;
      if (count === 0) return;
      setState((previous) =>
        previous.open
          ? { open: true, index: (previous.index + (event.shiftKey ? -1 : 1) + count) % count }
          : { open: true, index: event.shiftKey ? count - 1 : 0 },
      );
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if ((event.key === "Control" || event.key === "Meta") && stateRef.current.open) {
        close(true);
      }
    };
    const onBlur = () => close(false);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [close]);

  if (!state.open) return null;
  const statusLabel = {
    approval: "Needs approval",
    question: "Question waiting",
    working: "Working",
    idle: "Idle",
  } as const;
  const statusDot = {
    approval: "bg-warning-foreground",
    question: "bg-indigo-500",
    working: "bg-info-foreground",
    idle: "bg-muted-foreground/50",
  } as const;
  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/40 p-4"
      onPointerDown={() => close(false)}
    >
      <div
        role="listbox"
        aria-label="Recent threads"
        className="w-[34rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-popover p-3 shadow-2xl"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <p className="px-0.5 pb-2 text-[11px] font-medium text-muted-foreground">
          Recent threads
        </p>
        <div className="grid grid-cols-2 gap-2">
          {recents.map((thread, index) => {
            const status = threadSwitchStatus(thread);
            return (
              <button
                key={`${thread.environmentId}:${thread.id}`}
                type="button"
                role="option"
                aria-selected={index === state.index}
                onPointerEnter={() => select(index)}
                onClick={() => close(true)}
                className={cn(
                  "flex min-w-0 flex-col gap-1 rounded-xl border p-2.5 text-left transition-colors",
                  index === state.index
                    ? "border-foreground/35 bg-accent text-accent-foreground shadow-sm"
                    : "border-border/70 bg-card/40 text-popover-foreground hover:bg-accent/50",
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    aria-hidden
                    className={cn("size-1.5 shrink-0 rounded-full", statusDot[status])}
                  />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
                    {thread.title}
                  </span>
                </span>
                <span className="truncate text-[10.5px] text-muted-foreground">
                  {statusLabel[status]}
                </span>
              </button>
            );
          })}
        </div>
        <p className="px-0.5 pt-2 text-[10px] text-muted-foreground">
          Ctrl+Tab cycles · release Ctrl to open · Esc cancels
        </p>
      </div>
    </div>
  );
}

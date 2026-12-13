import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useQuietThreadShells } from "../state/entities";
import { buildThreadRouteParams } from "../threadRoutes";
import { rankRecentThreads } from "./recentsSwitcher.logic";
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
  return (
    <div
      className="fixed inset-0 z-100 flex items-start justify-center bg-black/40 pt-[18vh]"
      onPointerDown={() => close(false)}
    >
      <div
        role="listbox"
        aria-label="Recent threads"
        className="w-[30rem] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-2 shadow-2xl"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <p className="px-2 pb-1.5 pt-0.5 text-[11px] font-medium text-muted-foreground">
          Recent threads
        </p>
        {recents.map((thread, index) => (
          <button
            key={`${thread.environmentId}:${thread.id}`}
            type="button"
            role="option"
            aria-selected={index === state.index}
            onPointerEnter={() => select(index)}
            onClick={() => close(true)}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[13px]",
              index === state.index
                ? "bg-accent text-accent-foreground"
                : "text-popover-foreground hover:bg-accent/60",
            )}
          >
            <span className="flex size-5 shrink-0 items-center justify-center rounded border border-border/70 text-[10px] text-muted-foreground tabular-nums">
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 truncate">{thread.title}</span>
          </button>
        ))}
        <p className="px-2 pt-1.5 text-[10px] text-muted-foreground">
          Ctrl+Tab cycles · release Ctrl to open · Esc cancels
        </p>
      </div>
    </div>
  );
}

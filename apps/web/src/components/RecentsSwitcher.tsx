import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useRouter } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { XIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useLocalStorage } from "../hooks/useLocalStorage";
import { useQuietThreadShells } from "../state/entities";
import { buildThreadRouteParams } from "../threadRoutes";
import {
  rankRecentThreads,
  switcherThreadKey,
  threadSwitchStatus,
} from "./recentsSwitcher.logic";
import { cn } from "../lib/utils";

const MAX_RECENTS = 8;
const EXCLUDED_KEY = "t3code:recents-switcher:excluded:v1";
const NO_EXCLUDED: ReadonlyArray<string> = [];
const ExcludedKeys = Schema.Array(Schema.String);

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

/**
 * Ctrl+Tab quick switcher: hold Ctrl and tap Tab to cycle the most recently
 * active threads, release Ctrl to open the highlighted one. Escape cancels.
 * A thread can be hidden from the list and restored later.
 */
export function RecentsSwitcher() {
  const threads = useQuietThreadShells();
  const router = useRouter();
  const [excluded, setExcluded] = useLocalStorage(EXCLUDED_KEY, NO_EXCLUDED, ExcludedKeys);
  const [state, setState] = useState<{ open: boolean; index: number }>({
    open: false,
    index: 0,
  });
  const excludedSet = useMemo(() => new Set(excluded), [excluded]);
  const recents = useMemo(
    () => rankRecentThreads(threads, MAX_RECENTS, excludedSet),
    [threads, excludedSet],
  );
  const stateRef = useRef(state);
  stateRef.current = state;
  const recentsRef = useRef(recents);
  recentsRef.current = recents;

  const close = useCallback(
    (select: boolean) => {
      const current = stateRef.current;
      if (!current.open) return;
      const list = recentsRef.current;
      const target = select ? list[Math.min(current.index, list.length - 1)] : undefined;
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

  const exclude = (thread: EnvironmentThreadShell) => {
    const key = switcherThreadKey(thread);
    setExcluded((keys) => (keys.includes(key) ? keys : [...keys, key]));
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
  const index = Math.min(state.index, Math.max(0, recents.length - 1));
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
        {recents.length === 0 ? (
          <p className="px-0.5 py-2 text-[12px] text-muted-foreground">
            Nothing recent left - restore hidden threads below.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {recents.map((thread, at) => {
              const status = threadSwitchStatus(thread);
              return (
                <div
                  key={switcherThreadKey(thread)}
                  role="option"
                  aria-selected={at === index}
                  tabIndex={-1}
                  onPointerEnter={() => select(at)}
                  onClick={() => close(true)}
                  className={cn(
                    "group/tile flex min-w-0 cursor-pointer flex-col gap-1 rounded-xl border p-2.5 text-left transition-colors",
                    at === index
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
                    <button
                      type="button"
                      aria-label={`Hide ${thread.title} from Ctrl+Tab`}
                      onClick={(event) => {
                        event.stopPropagation();
                        exclude(thread);
                      }}
                      className="hidden shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground group-hover/tile:block in-focus-visible:block"
                    >
                      <XIcon aria-hidden className="size-3" />
                    </button>
                  </span>
                  <span className="truncate text-[10.5px] text-muted-foreground">
                    {statusLabel[status]}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        <p className="flex items-center gap-1 px-0.5 pt-2 text-[10px] text-muted-foreground">
          Ctrl+Tab cycles · release Ctrl to open · Esc cancels
          {excluded.length > 0 ? (
            <button
              type="button"
              onClick={() => setExcluded(NO_EXCLUDED)}
              className="ml-auto underline-offset-2 hover:text-foreground hover:underline"
            >
              Restore {excluded.length} hidden
            </button>
          ) : null}
        </p>
      </div>
    </div>
  );
}

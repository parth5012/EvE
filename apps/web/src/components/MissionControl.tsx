import { useAtomValue } from "@effect/atom-react";
import { scopeProjectRef, scopedProjectKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { formatModelSlugName } from "@t3tools/shared/model";
import { useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { LayoutGridIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { environmentCatalog } from "~/connection/catalog";
import { isCommandPaletteOpen } from "~/commandPaletteBus";
import { Button } from "~/components/ui/button";
import { Kbd, KbdGroup } from "~/components/ui/kbd";
import { isTerminalFocused } from "~/lib/terminalFocus";
import { cn } from "~/lib/utils";
import { registerCommands } from "~/shortcuts/dispatcher";
import { useProjects, useQuietThreadShells } from "~/state/entities";
import { buildThreadRouteParams } from "~/threadRoutes";
import {
  groupThreadsForMissionControl,
  isMissionControlShortcut,
  MISSION_CONTROL_COLUMNS,
  type MissionControlColumnId,
} from "./MissionControl.logic";

const COLUMN_DOT_CLASS: Record<MissionControlColumnId, string> = {
  approval: "bg-warning",
  working: "bg-info",
  idle: "bg-muted-foreground/40",
  settled: "bg-success",
};

function MissionThreadCard({
  thread,
  column,
  projectTitle,
  environmentLabel,
  onOpen,
}: {
  readonly thread: EnvironmentThreadShell;
  readonly column: MissionControlColumnId;
  readonly projectTitle: string | null;
  readonly environmentLabel: string;
  readonly onOpen: (thread: EnvironmentThreadShell) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(thread)}
      className="group flex w-full flex-col gap-2 rounded-lg border border-border/70 bg-card/70 p-3 text-left transition-colors outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex min-w-0 items-start gap-2">
        <span
          aria-hidden
          className={cn(
            "mt-1.5 size-2 shrink-0 rounded-full",
            COLUMN_DOT_CLASS[column],
          )}
        />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
          {thread.title}
        </span>
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pl-4 text-xs text-muted-foreground">
        {projectTitle === null ? null : <span className="max-w-full truncate">{projectTitle}</span>}
        <span className="truncate">{environmentLabel}</span>
        <span className="truncate">{formatModelSlugName(thread.modelSelection.model)}</span>
      </span>
    </button>
  );
}

/**
 * A full-screen board of every listed thread, grouped by what it needs: approval, work, or
 * nothing. Alt+B toggles it from anywhere in the app shell; Escape closes it.
 */
export function MissionControl() {
  const gt = useGT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const threads = useQuietThreadShells();
  const projects = useProjects();
  const catalog = useAtomValue(environmentCatalog.catalogValueAtom);

  useEffect(() => {
    return registerCommands(
      {},
      {
        capture: true,
        onKeyDown: (event) => {
          if (event.isComposing || event.repeat) return false;
          if (isMissionControlShortcut(event)) {
            // Alt+B is a readline word motion in a focused terminal.
            if (isTerminalFocused()) return false;
            event.preventDefault();
            event.stopPropagation();
            setOpen((current) => !current);
            return true;
          }
          if (open && event.key === "Escape" && !isCommandPaletteOpen()) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            return true;
          }
          return false;
        },
      },
    );
  }, [open]);

  // Keep keyboard focus in the overlay while it is open, and hand it back on close.
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement;
    overlayRef.current?.focus();
    return () => {
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [open]);

  if (!open) return null;

  const projectTitleByKey = new Map(
    projects.map((project) => [
      scopedProjectKey(scopeProjectRef(project.environmentId, project.id)),
      project.title,
    ]),
  );
  const columns = groupThreadsForMissionControl(threads);

  const openThread = (thread: EnvironmentThreadShell) => {
    setOpen(false);
    void router.navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
    });
  };

  const columnLabel = (column: MissionControlColumnId): string => {
    switch (column) {
      case "approval":
        return gt`Needs Approval`;
      case "working":
        return gt`Working`;
      case "idle":
        return gt`Idle`;
      case "settled":
        return gt`Settled`;
    }
  };

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={gt`Mission Control`}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-background/95 outline-none backdrop-blur-sm"
    >
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border/70 px-4">
        <div className="flex min-w-0 items-center gap-2">
          <LayoutGridIcon aria-hidden className="size-4 text-muted-foreground" />
          <h2 className="truncate text-sm font-semibold tracking-tight">{gt`Mission Control`}</h2>
        </div>
        <div className="flex items-center gap-3">
          <KbdGroup className="hidden text-muted-foreground sm:flex">
            <Kbd>Alt</Kbd>
            <Kbd>B</Kbd>
            <span>{gt`Toggle`}</span>
          </KbdGroup>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={gt`Close Mission Control`}
            onClick={() => setOpen(false)}
          >
            <XIcon />
          </Button>
        </div>
      </header>
      <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-4 md:grid-cols-2 2xl:grid-cols-4">
        {MISSION_CONTROL_COLUMNS.map((column) => {
          const columnThreads = columns[column];
          return (
            <section
              key={column}
              className="flex min-h-0 flex-col rounded-xl border border-border/70 bg-card/40"
            >
              <header className="flex shrink-0 items-center justify-between border-b border-border/70 px-3 py-2">
                <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  <span
                    aria-hidden
                    className={cn("size-2 rounded-full", COLUMN_DOT_CLASS[column])}
                  />
                  {columnLabel(column)}
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {columnThreads.length}
                </span>
              </header>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
                {columnThreads.length === 0 ? (
                  <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                    {gt`No threads`}
                  </p>
                ) : (
                  columnThreads.map((thread) => (
                    <MissionThreadCard
                      key={`${thread.environmentId}:${thread.id}`}
                      thread={thread}
                      column={column}
                      projectTitle={
                        projectTitleByKey.get(
                          scopedProjectKey(
                            scopeProjectRef(thread.environmentId, thread.projectId),
                          ),
                        ) ?? null
                      }
                      environmentLabel={
                        catalog.entries.get(thread.environmentId)?.target.label ??
                        thread.environmentId
                      }
                      onOpen={openThread}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

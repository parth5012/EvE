import { useGT } from "gt-react";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { cn } from "~/lib/utils";
import { subagentFaces, type SubagentFaceStatus } from "./subagentGrouping";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

const MAX_FACES = 4;

const faceClassName: Record<SubagentFaceStatus, string> = {
  attention: "border-warning-foreground/60 bg-warning/25 text-warning-foreground",
  working: "border-info-foreground/50 bg-info/20 text-info-foreground",
  finished: "border-border bg-muted text-muted-foreground opacity-40 grayscale",
};

function faceInitial(thread: EnvironmentThreadShell): string {
  const title = thread.title.trim();
  return title.length > 0 ? (Array.from(title)[0] ?? "•").toUpperCase() : "•";
}

/**
 * Tiny child faces under a parent thread row. Working children stay bright,
 * children waiting on the user are highlighted, finished ones are dimmed.
 */
export function SubagentStrip(props: {
  readonly subagents: ReadonlyArray<EnvironmentThreadShell>;
  readonly onOpen: (ref: ScopedThreadRef) => void;
}) {
  const gt = useGT();
  if (props.subagents.length === 0) return null;
  const faces = subagentFaces(props.subagents);
  const shown = faces.slice(0, MAX_FACES);
  const hidden = faces.length - shown.length;

  return (
    <span
      className="ms-auto flex shrink-0 items-center gap-1"
      aria-label={gt`Child threads`}
    >
      {shown.map((face) => (
        <button
          key={face.thread.id}
          type="button"
          tabIndex={-1}
          data-subagent-face={face.status}
          aria-label={gt`Open child thread ${{ title: face.thread.title }}`}
          className={cn(
            "flex size-3.5 items-center justify-center rounded-full border text-[8px] leading-none font-medium transition-opacity",
            faceClassName[face.status],
          )}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            props.onOpen(face.ref);
          }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {faceInitial(face.thread)}
        </button>
      ))}
      {hidden > 0 ? (
        <span className="text-[10px] tabular-nums text-muted-foreground">+{hidden}</span>
      ) : null}
    </span>
  );
}

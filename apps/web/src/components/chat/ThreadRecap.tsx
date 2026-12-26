import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { SparklesIcon } from "lucide-react";

import { useQuietThreadShell, useQuietThreadVisibleTurnItems } from "../../state/entities";
import { buildThreadRecap } from "./threadRecap.logic";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";

function RecapLine(props: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {props.label}
      </span>
      <span className="text-xs text-foreground">{props.children}</span>
    </div>
  );
}

/** "Wait, what?": a one-click four-line recap of what this thread is doing and where it stopped. */
export function ThreadRecapButton(p: {
  readonly threadRef: ScopedThreadRef;
  readonly title: string;
}) {
  const thread = useQuietThreadShell(p.threadRef);
  const items = useQuietThreadVisibleTurnItems(p.threadRef);
  if (thread === null) return null;
  const recap = buildThreadRecap({
    title: p.title,
    items,
    runStatus: thread.latestRun?.status ?? null,
    turnEnded: thread.latestRun?.turnEnded === true,
    pendingApprovals: thread.hasPendingApprovals ? 1 : 0,
    pendingUserInputs: thread.hasPendingUserInput ? 1 : 0,
  });
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label="Recap this thread"
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <SparklesIcon aria-hidden className="size-3.5" />
          </button>
        }
      />
      <PopoverPopup align="end" side="bottom" className="w-80 p-3">
        <div className="flex flex-col gap-2.5">
          <RecapLine label="Doing">{recap.doing}</RecapLine>
          {recap.lastAsk !== null ? (
            <RecapLine label="Last ask">{recap.lastAsk}</RecapLine>
          ) : null}
          {recap.lastAnswer !== null ? (
            <RecapLine label="Last answer">{recap.lastAnswer}</RecapLine>
          ) : null}
          <RecapLine label="Stopped">{recap.stoppedAt}</RecapLine>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

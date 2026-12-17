/** A four-line "wait, what?" recap of a thread, from data the client already has. */
export interface ThreadRecap {
  readonly doing: string;
  readonly lastAsk: string | null;
  readonly lastAnswer: string | null;
  readonly stoppedAt: string;
}

interface RecapItem {
  readonly item: {
    readonly type: string;
    readonly text?: string | undefined;
    readonly phase?: string | undefined;
  };
}

export interface ThreadRecapInput {
  readonly title: string;
  readonly items: ReadonlyArray<RecapItem>;
  readonly runStatus: string | null;
  readonly turnEnded: boolean;
  readonly pendingApprovals: number;
  readonly pendingUserInputs: number;
}

const ACTIVE_RUN_STATUSES = new Set(["preparing", "queued", "starting", "running", "waiting"]);

function compact(text: string, max: number): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine;
}

function lastText(items: ReadonlyArray<RecapItem>, type: "user_message" | "assistant_message") {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index]?.item;
    if (item?.type === type && typeof item.text === "string" && item.text.trim().length > 0) {
      return item.text;
    }
  }
  return null;
}

export function buildThreadRecap(input: ThreadRecapInput): ThreadRecap {
  const active = input.runStatus !== null && ACTIVE_RUN_STATUSES.has(input.runStatus);
  const doing =
    input.pendingApprovals > 0
      ? "needs your approval"
      : input.pendingUserInputs > 0
        ? "needs your answer"
        : active && !input.turnEnded
          ? "working"
          : input.runStatus === "failed"
            ? "last run failed"
            : "idle";
  const ask = lastText(input.items, "user_message");
  const answer = lastText(input.items, "assistant_message");
  const stoppedAt =
    input.pendingApprovals > 0
      ? "on an approval request"
      : input.pendingUserInputs > 0
        ? "on a question for you"
        : active && !input.turnEnded
          ? "still running"
          : input.runStatus === "failed"
            ? "when the last run failed"
            : answer !== null
              ? "after its last answer"
              : "before any answer";
  return {
    doing: `${input.title} · ${doing}`,
    lastAsk: ask === null ? null : compact(ask, 180),
    lastAnswer: answer === null ? null : compact(answer, 220),
    stoppedAt,
  };
}

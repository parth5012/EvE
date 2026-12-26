import { useAtomValue } from "@effect/atom-react";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { RuntimeRequestId } from "@t3tools/contracts/baseSchemas";
import type { ProviderApprovalDecision } from "@t3tools/contracts/providerPolicy";
import type {
  ThreadPendingApproval,
  ThreadPendingUserInput,
} from "@t3tools/client-runtime/state/thread-requests";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  buildPendingUserInputAnswers,
  normalizeSelectedOptionValues,
  type PendingUserInputDraftAnswer,
} from "@t3tools/client-runtime/state/pending-user-input";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useRouter } from "@tanstack/react-router";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MessageCircleQuestionIcon,
  ShieldQuestionIcon,
  XIcon,
} from "lucide-react";
import { Component, memo, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { buildThreadRouteParams } from "../../threadRoutes";
import { partitionDecisionThreads } from "./decisionsPanel.logic";
import { useQuietThreadShells } from "../../state/entities";
import { useEnvironmentScope } from "../../state/session";
import { environmentThreadDetails, threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { cn } from "../../lib/utils";
import { ApprovalText } from "../chat/ApprovalText";
import { ComposerPendingApprovalActions } from "../chat/ComposerPendingApprovalActions";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Could not send the answer.";
}

function OpenThreadButton({ thread }: { readonly thread: EnvironmentThreadShell }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
      onClick={() => {
        void router.navigate({
          to: "/$environmentId/$threadId",
          params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
        });
      }}
    >
      Open thread
    </button>
  );
}

function ApprovalDecision(props: {
  readonly thread: EnvironmentThreadShell;
  readonly approval: ThreadPendingApproval;
  readonly onResolved: () => void;
}) {
  const { thread, approval, onResolved } = props;
  const canRespond = useEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope);
  const respond = useAtomCommand(threadEnvironment.respondToApproval, { reportFailure: false });
  const [responding, setResponding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onRespond(requestId: RuntimeRequestId, decision: ProviderApprovalDecision) {
    if (!canRespond || responding) return;
    setResponding(true);
    setError(null);
    const result = await respond({
      environmentId: thread.environmentId,
      input: { threadId: thread.id, requestId, decision },
    });
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        setError(errorMessage(squashAtomCommandFailure(result)));
      }
      setResponding(false);
      return;
    }
    setResponding(false);
    onResolved();
  }

  return (
    <div className="flex flex-col gap-2">
      <ApprovalText text={approval.detail || approval.requestKind} />
      {approval.reason ? <p className="text-muted-foreground">{approval.reason}</p> : null}
      <ComposerPendingApprovalActions
        environmentId={thread.environmentId}
        requestId={approval.requestId}
        isResponding={responding}
        canRespond={approval.responseCapability === "live"}
        disabled={!canRespond}
        options={approval.options}
        onRespondToApproval={onRespond}
      />
      {error !== null ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <OpenThreadButton thread={thread} />
    </div>
  );
}

function QuestionDecision(props: {
  readonly thread: EnvironmentThreadShell;
  readonly request: ThreadPendingUserInput;
  readonly onResolved: () => void;
}) {
  const { thread, request, onResolved } = props;
  const canRespond = useEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope);
  const respond = useAtomCommand(threadEnvironment.respondToUserInput, { reportFailure: false });
  const [drafts, setDrafts] = useState<Record<string, PendingUserInputDraftAnswer>>({});
  const [responding, setResponding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const answers = buildPendingUserInputAnswers(request.questions, drafts);

  function toggleOption(
    questionId: string,
    value: string,
    multiSelect: boolean,
  ) {
    setDrafts((existing) => {
      const selected = existing[questionId]?.selectedOptionValues ?? [];
      const next = multiSelect
        ? selected.includes(value)
          ? selected.filter((entry) => entry !== value)
          : [...selected, value]
        : [value];
      return {
        ...existing,
        [questionId]: { ...existing[questionId], selectedOptionValues: next },
      };
    });
  }

  async function submit() {
    if (!answers || responding || !canRespond) return;
    setResponding(true);
    setError(null);
    const result = await respond({
      environmentId: thread.environmentId,
      input: { threadId: thread.id, requestId: request.requestId, answers },
    });
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        setError(errorMessage(squashAtomCommandFailure(result)));
      }
      setResponding(false);
      return;
    }
    setResponding(false);
    onResolved();
  }

  return (
    <div className="flex flex-col gap-3">
      {request.questions.map((question) => {
        const draft = drafts[question.id];
        const selected = new Set(
          normalizeSelectedOptionValues(question, draft?.selectedOptionValues),
        );
        return (
          <fieldset key={question.id} className="flex flex-col gap-1.5">
            <legend className="text-[11px] font-medium text-foreground">{question.header}</legend>
            <p className="text-sm text-muted-foreground">{question.question}</p>
            <div className="flex flex-col gap-1">
              {question.options.map((option) => {
                const value = option.value ?? option.label;
                const isSelected = selected.has(value);
                return (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleOption(question.id, value, question.multiSelect)}
                    className={cn(
                      "flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                      isSelected
                        ? "border-info-foreground/60 bg-info/15 text-foreground"
                        : "border-border/70 text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <span className="font-medium">{option.label}</span>
                    {option.description ? (
                      <span className="text-[11px] text-muted-foreground">
                        {option.description}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            {question.allowCustomAnswer !== false ? (
              <input
                value={draft?.customAnswer ?? ""}
                onChange={(event) =>
                  setDrafts((existing) => ({
                    ...existing,
                    [question.id]: {
                      ...existing[question.id],
                      customAnswer: event.target.value,
                    },
                  }))
                }
                placeholder="Other…"
                aria-label={`Answer to ${question.header}`}
                className="h-8 rounded-lg border border-border/70 bg-transparent px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            ) : null}
          </fieldset>
        );
      })}
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!answers || responding || !canRespond}
          onClick={() => void submit()}
          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
        >
          {responding ? "Sending…" : "Send answer"}
        </button>
        <OpenThreadButton thread={thread} />
      </div>
      {error !== null ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const DecisionBody = memo(function DecisionBody(props: {
  readonly thread: EnvironmentThreadShell;
  readonly onResolved: () => void;
}) {
  const { thread } = props;
  const pending = useAtomValue(
    environmentThreadDetails.pendingRequestsAtom(scopeThreadRef(thread.environmentId, thread.id)),
  );
  const approval = pending?.approvals[0] ?? null;
  const request = pending?.userInputs[0] ?? null;
  const remaining =
    (pending?.approvals.length ?? 0) + (pending?.userInputs.length ?? 0) - (approval || request ? 1 : 0);
  const remainingNote =
    remaining > 0 ? (
      <p className="text-[10px] text-muted-foreground">
        {remaining} more request{remaining === 1 ? "" : "s"} in this thread after this one
      </p>
    ) : null;
  if (approval !== null) {
    return (
      <div className="flex flex-col gap-2">
        <ApprovalDecision thread={thread} approval={approval} onResolved={props.onResolved} />
        {remainingNote}
      </div>
    );
  }
  if (request !== null) {
    return (
      <div className="flex flex-col gap-2">
        <QuestionDecision thread={thread} request={request} onResolved={props.onResolved} />
        {remainingNote}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 text-xs text-muted-foreground">
      <span>Waiting for this thread's request to load…</span>
      <OpenThreadButton thread={thread} />
    </div>
  );
});

/** A faulty decision must never take the sidebar down with it. */
class DecisionErrorBoundary extends Component<
  { readonly children: ReactNode },
  { readonly error: Error | null }
> {
  override state: { readonly error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    if (this.state.error !== null) {
      return (
        <div className="flex flex-col gap-1 text-xs">
          <span className="font-medium text-destructive">This decision could not be shown.</span>
          <span className="break-words text-muted-foreground">{this.state.error.message}</span>
        </div>
      );
    }
    return this.props.children;
  }
}

function DecisionFlashcards(props: {
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly initialIndex: number;
  readonly onClose: () => void;
}) {
  const [index, setIndex] = useState(props.initialIndex);
  const count = props.threads.length;

  useEffect(() => {
    if (count === 0) props.onClose();
  }, [count, props]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.onClose();
      else if (event.key === "ArrowRight") setIndex((value) => Math.min(count - 1, value + 1));
      else if (event.key === "ArrowLeft") setIndex((value) => Math.max(0, value - 1));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [count, props]);

  if (count === 0) return null;
  const current = props.threads[Math.min(index, count - 1)];
  if (current === undefined) return null;
  const kind = current.hasPendingApprovals ? "Approval" : "Question";

  // Portaled to the body: the sidebar's own stacking and clipping cannot
  // swallow the deck.
  return createPortal(
    <div className="fixed inset-0 z-100 flex items-center justify-center bg-black/40 p-4">
      <div className="w-[34rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-popover shadow-2xl">
        <div className="flex items-center gap-2 border-b border-border/60 px-4 py-2.5">
          <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
            Decision {Math.min(index + 1, count)} of {count}
          </span>
          <span className="rounded border border-border/70 px-1 text-[10px] text-muted-foreground">
            {kind}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
            {current.title}
          </span>
          <button
            type="button"
            aria-label="Close decisions"
            onClick={props.onClose}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <XIcon aria-hidden className="size-3.5" />
          </button>
        </div>
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={count}
          aria-valuenow={Math.min(index + 1, count)}
          className="h-0.5 w-full bg-border/60"
        >
          <div
            className="h-full bg-foreground/50 transition-[width] duration-200"
            style={{ width: `${(Math.min(index + 1, count) / count) * 100}%` }}
          />
        </div>
        <div className="min-h-40 px-4 py-3">
          <DecisionErrorBoundary>
            <DecisionBody
              key={`${current.environmentId}:${current.id}`}
              thread={current}
              onResolved={() => {
                // The resolved thread leaves the list, so the same index already
                // names the next decision; advancing would skip one.
                if (index >= count - 1) props.onClose();
              }}
            />
          </DecisionErrorBoundary>
        </div>
        <div className="flex items-center gap-1 border-t border-border/60 px-3 py-2">
          <button
            type="button"
            aria-label="Previous decision"
            disabled={index === 0}
            onClick={() => setIndex((value) => Math.max(0, value - 1))}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
          >
            <ChevronLeftIcon aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Next decision"
            disabled={index + 1 >= count}
            onClick={() => setIndex((value) => Math.min(count - 1, value + 1))}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
          >
            <ChevronRightIcon aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setIndex((value) => Math.min(count - 1, value + 1))}
            className="rounded px-1.5 py-1 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            Skip
          </button>
          <span className="ml-auto text-[10px] text-muted-foreground">
            ← → move · answers go to the session
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * "Needs you" queue in the sidebar: threads waiting on an approval or an answer,
 * opened as a one-by-one flashcard deck that can be resolved without the chat.
 */
export function DecisionsPanel() {
  const threads = useQuietThreadShells();
  const [collapsed, setCollapsed] = useState(false);
  const [review, setReview] = useState<{ readonly at: number } | null>(null);
  const { attention } = partitionDecisionThreads(threads);
  if (attention.length === 0) return null;

  return (
    <div className="mb-1" data-decisions-panel="">
      <div className="flex items-center gap-1 px-1">
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs font-medium text-sidebar-foreground hover:bg-sidebar-accent"
        >
          <ChevronDownIcon
            aria-hidden
            className={cn("size-3 shrink-0 transition-transform", collapsed && "-rotate-90")}
          />
          <MessageCircleQuestionIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">Decisions</span>
          {attention.length > 0 ? (
            <span className="rounded-full bg-warning/20 px-1 text-[10px] text-warning-foreground">
              {attention.length}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => setReview({ at: 0 })}
          className="rounded-md border border-border/70 px-1.5 py-0.5 text-[10px] font-medium text-sidebar-foreground hover:bg-sidebar-accent"
        >
          Review
        </button>
      </div>
      {collapsed ? null : (
        <div className="mt-1 flex flex-col gap-0.5">
          {attention.slice(0, 4).map((thread, index) => (
            <button
              key={`${thread.environmentId}:${thread.id}`}
              type="button"
              onClick={() => setReview({ at: index })}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11px] text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              {thread.hasPendingApprovals ? (
                <ShieldQuestionIcon aria-hidden className="size-3 shrink-0 text-warning-foreground" />
              ) : (
                <MessageCircleQuestionIcon
                  aria-hidden
                  className="size-3 shrink-0 text-indigo-600 dark:text-indigo-300"
                />
              )}
              <span className="min-w-0 flex-1 truncate">{thread.title}</span>
              <span className="shrink-0 rounded border border-border/70 px-0.5 text-[9px] text-muted-foreground">
                {thread.hasPendingApprovals ? "Approval" : "Question"}
              </span>
            </button>
          ))}
          {attention.length > 4 ? (
            <p className="px-2 text-[11px] text-muted-foreground">
              +{attention.length - 4} more waiting
            </p>
          ) : null}
        </div>
      )}
      {review !== null ? (
        <DecisionFlashcards
          threads={attention}
          initialIndex={review.at}
          onClose={() => setReview(null)}
        />
      ) : null}
    </div>
  );
}

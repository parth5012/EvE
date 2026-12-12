import { useAtomValue } from "@effect/atom-react";
import {
  AuthOrchestrationOperateScope,
  type ProviderApprovalDecision,
  type RuntimeRequestId,
} from "@t3tools/contracts";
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
import { ChevronDownIcon, MessageCircleQuestionIcon, ShieldQuestionIcon } from "lucide-react";
import { memo, useState } from "react";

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

const MAX_CARDS = 6;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Could not send the answer.";
}

function CardShell(props: {
  readonly thread: EnvironmentThreadShell;
  readonly kind: "Approval" | "Question";
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly children: React.ReactNode;
}) {
  const router = useRouter();
  const { thread } = props;
  return (
    <div
      data-decision-card={props.kind.toLowerCase()}
      className="rounded-lg border border-border/70 bg-card/70 text-xs"
    >
      <button
        type="button"
        aria-expanded={props.expanded}
        onClick={props.onToggle}
        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-sidebar-accent"
      >
        {props.kind === "Approval" ? (
          <ShieldQuestionIcon aria-hidden className="size-3.5 shrink-0 text-warning-foreground" />
        ) : (
          <MessageCircleQuestionIcon
            aria-hidden
            className="size-3.5 shrink-0 text-indigo-600 dark:text-indigo-300"
          />
        )}
        <span className="min-w-0 flex-1 truncate font-medium text-sidebar-foreground">
          {thread.title}
        </span>
        <span className="shrink-0 rounded border border-border/70 px-1 text-[10px] text-muted-foreground">
          {props.kind}
        </span>
        <ChevronDownIcon
          aria-hidden
          className={cn("size-3 shrink-0 text-icon-muted transition-transform", props.expanded && "rotate-180")}
        />
      </button>
      {props.expanded ? (
        <div className="flex flex-col gap-2 border-t border-border/60 px-2 py-2">
          {props.children}
          <button
            type="button"
            className="self-start text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => {
              void router.navigate({
                to: "/$environmentId/$threadId",
                params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
              });
            }}
          >
            Open thread
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ApprovalCard(props: {
  readonly thread: EnvironmentThreadShell;
  readonly approval: ThreadPendingApproval;
}) {
  const { thread, approval } = props;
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
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      setError(errorMessage(squashAtomCommandFailure(result)));
    }
    setResponding(false);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <ApprovalText text={approval.detail || approval.requestKind} />
      {approval.reason ? <p className="text-muted-foreground">{approval.reason}</p> : null}
      <ComposerPendingApprovalActions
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
    </div>
  );
}

function QuestionCard(props: {
  readonly thread: EnvironmentThreadShell;
  readonly request: ThreadPendingUserInput;
}) {
  const { thread, request } = props;
  const canRespond = useEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope);
  const respond = useAtomCommand(threadEnvironment.respondToUserInput, { reportFailure: false });
  const [drafts, setDrafts] = useState<Record<string, PendingUserInputDraftAnswer>>({});
  const [responding, setResponding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const answers = buildPendingUserInputAnswers(request.questions, drafts);

  function toggleOption(questionId: string, value: string, multiSelect: boolean) {
    setDrafts((existing) => {
      const selected = existing[questionId]?.selectedOptionValues ?? [];
      const next = multiSelect
        ? selected.includes(value)
          ? selected.filter((entry) => entry !== value)
          : [...selected, value]
        : [value];
      return { ...existing, [questionId]: { ...existing[questionId], selectedOptionValues: next } };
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
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      setError(errorMessage(squashAtomCommandFailure(result)));
    }
    setResponding(false);
  }

  return (
    <div className="flex flex-col gap-2">
      {request.questions.map((question, index) => {
        const draft = drafts[question.id];
        const selected = new Set(normalizeSelectedOptionValues(question, draft?.selectedOptionValues));
        return (
          <fieldset key={question.id} className="flex flex-col gap-1">
            <legend className="font-medium text-foreground">{question.header}</legend>
            <p className="text-muted-foreground">{question.question}</p>
            <div className="flex flex-wrap gap-1">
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
                      "rounded-md border px-1.5 py-0.5 text-[11px]",
                      isSelected
                        ? "border-info-foreground/60 bg-info/20 text-foreground"
                        : "border-border/70 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
                    )}
                  >
                    {option.label}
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
                    [question.id]: { ...existing[question.id], customAnswer: event.target.value },
                  }))
                }
                placeholder="Other…"
                aria-label={`Answer to ${question.header}`}
                className="h-6 rounded-md border border-border/70 bg-transparent px-1.5 text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                autoFocus={index === 0 && question.options.length === 0}
              />
            ) : null}
          </fieldset>
        );
      })}
      <button
        type="button"
        disabled={!answers || responding || !canRespond}
        onClick={() => void submit()}
        className="self-start rounded-md border border-border/70 px-2 py-0.5 text-[11px] font-medium hover:bg-sidebar-accent disabled:opacity-40"
      >
        {responding ? "Sending…" : "Send answer"}
      </button>
      {error !== null ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const DecisionCard = memo(function DecisionCard(props: {
  readonly thread: EnvironmentThreadShell;
}) {
  const { thread } = props;
  const pending = useAtomValue(
    environmentThreadDetails.pendingRequestsAtom(
      scopeThreadRef(thread.environmentId, thread.id),
    ),
  );
  const [expanded, setExpanded] = useState(false);
  const approval = pending?.approvals[0] ?? null;
  const request = pending?.userInputs[0] ?? null;
  if (approval === null && request === null) return null;
  return (
    <CardShell
      thread={thread}
      kind={approval !== null ? "Approval" : "Question"}
      expanded={expanded}
      onToggle={() => setExpanded((value) => !value)}
    >
      {approval !== null ? <ApprovalCard thread={thread} approval={approval} /> : null}
      {approval === null && request !== null ? (
        <QuestionCard thread={thread} request={request} />
      ) : null}
    </CardShell>
  );
});

/**
 * "Needs you" queue in the sidebar: threads waiting on an approval or an answer,
 * as expandable cards that can be resolved without opening the chat, with the
 * threads still at work listed below them.
 */
export function DecisionsPanel() {
  const threads = useQuietThreadShells();
  const [collapsed, setCollapsed] = useState(false);
  const { attention, working } = partitionDecisionThreads(threads);
  if (attention.length === 0 && working.length === 0) return null;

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
      </div>
      {collapsed ? null : (
        <div className="mt-1 flex flex-col gap-1">
          {attention.slice(0, MAX_CARDS).map((thread) => (
            <DecisionCard
              key={`${thread.environmentId}:${thread.id}`}
              thread={thread}
            />
          ))}
          {attention.length > MAX_CARDS ? (
            <p className="px-2 text-[11px] text-muted-foreground">
              +{attention.length - MAX_CARDS} more waiting
            </p>
          ) : null}
          {working.length > 0 ? (
            <p className="px-2 text-[11px] text-muted-foreground">
              {working.length} working: {working.slice(0, 3).map((thread) => thread.title).join(", ")}
              {working.length > 3 ? "…" : ""}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

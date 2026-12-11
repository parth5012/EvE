import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { proposedPlanTitle, stripDisplayedPlanMarkdown } from "@t3tools/shared/proposedPlanText";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import { memo, useState, useId, type ComponentProps } from "react";
import { AssistantCitationSource } from "./AssistantCitationSource";
import { findRevealRef } from "./markdownFindContext";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { AuthFilesystemWriteScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { OrchestrationV2RunStatus } from "@t3tools/contracts/orchestrationV2";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/models";
import {
  buildCollapsedProposedPlanPreviewMarkdown,
  buildProposedPlanMarkdownFilename,
  downloadPlanAsTextFile,
  normalizePlanMarkdownForExport,
} from "../../proposedPlan";
import ChatMarkdown from "../ChatMarkdown";
import { EllipsisIcon } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { Badge } from "../ui/badge";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { projectEnvironment } from "~/state/projects";
import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";
import { useStartPlanReview } from "~/hooks/useStartPlanReview";
import { useAtomCommand } from "~/state/use-atom-command";
import { readEnvironmentScope, useEnvironmentScope } from "~/state/session";
import {
  useAssistantMessageText,
  useQuietThreadVisibleTurnItems,
  useThreadShell,
} from "~/state/entities";

type PlanReviewState = "running" | "completed" | "error" | "stopped";

function planReviewState(
  reviewStarting: boolean,
  runStatus: OrchestrationV2RunStatus | null,
): PlanReviewState {
  if (reviewStarting) return "running";
  if (runStatus === "completed") return "completed";
  if (runStatus === "failed") return "error";
  if (runStatus === "interrupted" || runStatus === "cancelled" || runStatus === "rolled_back") {
    return "stopped";
  }
  return "running";
}

function planReviewButtonLabel(state: PlanReviewState | null, pending: boolean): string {
  if (pending) return "Reviewing plan…";
  if (state === "completed" || state === "error" || state === "stopped") return "Review again";
  return "Review plan";
}

function PlanReviewOutput(props: {
  readonly threadRef: ScopedThreadRef;
  readonly cwd: string | undefined;
  readonly pending: boolean;
  readonly canRevise: boolean;
  readonly revisePending: boolean;
  readonly onRevisePlan: (reviewFeedback: string) => void;
  readonly onOpenReview: (() => void) | undefined;
}) {
  const visibleTurnItems = useQuietThreadVisibleTurnItems(props.threadRef);
  const assistantMessages = visibleTurnItems.flatMap((projected) =>
    projected.item.type === "assistant_message" ? [projected.item] : [],
  );
  const latestAssistantMessage =
    assistantMessages.findLast((message) => message.phase === "final_answer") ??
    assistantMessages.findLast((message) => message.phase !== "commentary") ??
    assistantMessages.at(-1);
  const liveText = useAssistantMessageText(props.threadRef, latestAssistantMessage?.id);
  const output = (liveText ?? "").trim();

  return (
    <div className="mt-4 rounded-xl border border-border/70 bg-muted/30 p-3">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-foreground">Review output</span>
        {props.onOpenReview ? (
          <Button
            className="ml-auto"
            size="micro"
            variant="ghost"
            data-scroll-anchor-ignore
            onClick={props.onOpenReview}
          >
            Open review
          </Button>
        ) : null}
      </div>
      {output ? (
        <div className="mt-2 max-h-96 overflow-auto">
          <ChatMarkdown
            text={output}
            cwd={props.cwd}
            threadRef={props.threadRef}
            environmentId={props.threadRef.environmentId}
            isStreaming={props.pending}
          />
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          {props.pending ? "Reviewer is working…" : "No review output yet."}
        </p>
      )}
      {output && props.canRevise ? (
        <div className="mt-3 flex justify-end">
          <Button
            size="sm"
            data-scroll-anchor-ignore
            disabled={props.revisePending}
            onClick={() => props.onRevisePlan(output)}
          >
            {props.revisePending ? "Revising plan…" : "Revise plan"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export const ProposedPlanCard = memo(function ProposedPlanCard({
  planMarkdown,
  environmentId,
  threadRef,
  cwd,
  workspaceRoot,
  findActive = false,
  citationSource,
  onOpenReview,
}: {
  planMarkdown: string;
  environmentId: EnvironmentId;
  threadRef?: ScopedThreadRef | undefined;
  cwd: string | undefined;
  workspaceRoot: string | undefined;
  findActive?: boolean;
  citationSource?: Omit<ComponentProps<typeof AssistantCitationSource>, "children">;
  onOpenReview?: ((reviewThreadId: ThreadId) => void) | undefined;
}) {
  const gt = useGT();
  const messages = useMessages();
  const [expanded, setExpanded] = useState(false);
  const expandKey =
    citationSource?.request?.citation.messageId === citationSource?.messageId
      ? (citationSource?.request?.key ?? null)
      : null;
  // A row remounted after its jump landed must not reopen a plan the user collapsed.
  const [lastExpandKey, setLastExpandKey] = useState<string | null>(() =>
    citationSource?.request?.activationRef.current.scrolled ? expandKey : null,
  );
  if (expandKey !== lastExpandKey) {
    setLastExpandKey(expandKey);
    if (expandKey !== null) setExpanded(true);
  }
  const canWriteFiles = useEnvironmentScope(environmentId, AuthFilesystemWriteScope);
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const [lastSavePath, setLastSavePath] = useState("");
  const [isSavingToWorkspace, setIsSavingToWorkspace] = useState(false);
  const [reviewThreadId, setReviewThreadId] = useState<ThreadId | null>(null);
  const [reviewedPlanMarkdown, setReviewedPlanMarkdown] = useState<string | null>(null);
  const [reviewStarting, setReviewStarting] = useState(false);
  const [revisePending, setRevisePending] = useState(false);
  const writeProjectFile = useAtomCommand(projectEnvironment.writeFile, {
    reportFailure: false,
  });
  const { copyToClipboard, isCopied } = useCopyToClipboard({
    target: {
      target: "plan",
      unavailableMessage: msg("Clipboard API is unavailable while copying plan."),
      failureMessage: msg("Failed to copy plan to the clipboard."),
    },
    onError: (error) => {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not copy plan`,
          description:
            error instanceof Error
              ? (thrownErrorMessage(error, messages) ?? error.message)
              : gt`An error occurred while copying.`,
        }),
      );
    },
  });
  const title = proposedPlanTitle(planMarkdown) ?? gt`Proposed plan`;
  const canCollapse = planMarkdown.length > 900 || planMarkdown.split(/\r\n?|\n/, 21).length > 20;
  const displayedPlanMarkdown = stripDisplayedPlanMarkdown(planMarkdown);
  const collapsedPreview = canCollapse
    ? buildCollapsedProposedPlanPreviewMarkdown(planMarkdown, { maxLines: 10 }, messages)
    : null;
  const isCollapsed = canCollapse && !expanded;
  // Mount clipped plans during find to count hidden matches without revealing them.
  const showPreview = isCollapsed && !findActive;
  const revealRef = findRevealRef(() => setExpanded(true));
  const downloadFilename = buildProposedPlanMarkdownFilename(planMarkdown);
  const saveContents = normalizePlanMarkdownForExport(planMarkdown);

  const sourceThread = useThreadShell(threadRef ?? null);
  const sourceBusy = threadRuntimeIsActive(sourceThread?.runtime ?? null);
  const reviewThreadRef: ScopedThreadRef | null =
    reviewThreadId !== null
      ? { environmentId, threadId: reviewThreadId }
      : null;
  const reviewThreadShell = useThreadShell(reviewThreadRef);
  const reviewRunStatus = reviewThreadShell?.latestRun?.status ?? null;
  let reviewState: PlanReviewState | null = null;
  if (reviewThreadId !== null) reviewState = planReviewState(reviewStarting, reviewRunStatus);
  const reviewPending = reviewState === "running";
  const repositoryRoot = sourceThread?.worktreePath ?? workspaceRoot ?? cwd ?? "project checkout";
  const workingDirectory = cwd ?? repositoryRoot;
  const { startReview, revisePlan } = useStartPlanReview();

  async function handleReviewPlan(): Promise<void> {
    if (sourceThread === null || reviewPending) return;
    const planSnapshot = planMarkdown;
    let nextReviewThreadId: ThreadId | null = null;
    setReviewStarting(true);
    const repositoryContext = [
      `Repository root: ${repositoryRoot}`,
      `Working directory: ${workingDirectory}`,
      `Workspace root: ${workspaceRoot ?? repositoryRoot}`,
      `Branch: ${sourceThread.branch ?? "current checkout"}`,
      `Worktree: ${sourceThread.worktreePath ?? repositoryRoot}`,
    ].join("\n");
    try {
      nextReviewThreadId = await startReview({
        environmentId,
        sourceThread,
        planMarkdown: planSnapshot,
        repositoryContext,
      });
    } finally {
      setReviewStarting(false);
    }
    if (nextReviewThreadId !== null) {
      setReviewThreadId(nextReviewThreadId);
      setReviewedPlanMarkdown(planSnapshot);
    }
  }

  async function handleRevisePlan(reviewFeedback: string): Promise<void> {
    if (
      sourceThread === null ||
      revisePending ||
      sourceBusy ||
      reviewFeedback.trim().length === 0
    ) {
      return;
    }
    setRevisePending(true);
    try {
      await revisePlan({
        environmentId,
        sourceThread,
        planMarkdown: reviewedPlanMarkdown ?? planMarkdown,
        reviewFeedback,
      });
    } finally {
      setRevisePending(false);
    }
  }

  const handleDownload = () => {
    downloadPlanAsTextFile(downloadFilename, saveContents);
  };

  const handleCopyPlan = () => {
    copyToClipboard(saveContents);
  };

  const openSaveDialog = () => {
    if (!canWriteFiles) return;
    if (!workspaceRoot) {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Workspace path is unavailable`,
          description: gt`This thread does not have a workspace path to save into.`,
        }),
      );
      return;
    }
    setIsSaveDialogOpen(true);
  };

  const handleSaveToWorkspace = (savePath: string) => {
    const relativePath = savePath.trim();
    if (!workspaceRoot || !readEnvironmentScope(environmentId, AuthFilesystemWriteScope)) {
      return;
    }
    if (!relativePath) {
      toastManager.add({
        type: "warning",
        title: gt`Enter a workspace path`,
      });
      return;
    }

    setLastSavePath(savePath);
    setIsSavingToWorkspace(true);
    void (async () => {
      const result = await writeProjectFile({
        environmentId,
        input: {
          cwd: workspaceRoot,
          relativePath,
          contents: saveContents,
        },
      });
      setIsSavingToWorkspace(false);
      if (result._tag === "Success") {
        setIsSaveDialogOpen(false);
        toastManager.add({
          type: "success",
          title: gt`Plan saved to workspace`,
          description: result.value.relativePath,
        });
        return;
      }
      if (!isAtomCommandInterrupted(result)) {
        const error = squashAtomCommandFailure(result);
        toastManager.add(
          stackedThreadToast({
            type: "error",
            title: gt`Could not save plan`,
            description:
              error instanceof Error ? error.message : gt`An error occurred while saving.`,
          }),
        );
      }
    })();
  };

  return (
    <div className="rounded-2xl border border-border/80 bg-card/70 p-4 [--code-block-backdrop:color-mix(in_srgb,var(--card)_70%,var(--background))] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="secondary">{gt({ context: "badge, noun" })`Plan`}</Badge>
          {}
          <h3
            data-thread-find-text="true"
            className="truncate text-sm font-medium text-foreground"
            dir={textDirection(title)}
          >
            {title}
          </h3>
        </div>
        <Menu>
          <MenuTrigger
            render={<Button aria-label={gt`Plan actions`} size="icon-xs" variant="outline" />}
          >
            <EllipsisIcon aria-hidden="true" className="size-4" />
          </MenuTrigger>
          <MenuPopup align="end">
            <MenuItem onClick={handleCopyPlan}>
              {isCopied ? gt`Copied!` : gt`Copy to clipboard`}
            </MenuItem>
            <MenuItem onClick={handleDownload}>
              <T>Download as markdown</T>
            </MenuItem>
            <MenuItem
              onClick={openSaveDialog}
              disabled={!canWriteFiles || !workspaceRoot || isSavingToWorkspace}
            >
              <T>Save to workspace</T>
            </MenuItem>
          </MenuPopup>
        </Menu>
      </div>
      <div className="mt-4">
        <div
          ref={revealRef}
          className={cn("relative", isCollapsed && "max-h-104 overflow-hidden")}
          data-thread-find-text="true"
          data-thread-find-fold={isCollapsed ? "" : undefined}
        >
          {showPreview ? (
            <ChatMarkdown
              text={collapsedPreview ?? ""}
              cwd={cwd}
              environmentId={environmentId}
              threadRef={threadRef}
              isStreaming={false}
              headingLevelOffset={3}
            />
          ) : citationSource ? (
            <AssistantCitationSource {...citationSource}>
              <ChatMarkdown
                text={displayedPlanMarkdown}
                cwd={cwd}
                environmentId={environmentId}
                threadRef={threadRef}
                isStreaming={false}
                headingLevelOffset={3}
              />
            </AssistantCitationSource>
          ) : (
            <ChatMarkdown
              text={displayedPlanMarkdown}
              cwd={cwd}
              environmentId={environmentId}
              threadRef={threadRef}
              isStreaming={false}
              headingLevelOffset={3}
            />
          )}
          {isCollapsed ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-card/95 via-card/80 to-transparent" />
          ) : null}
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button
            size="sm"
            variant="outline"
            data-scroll-anchor-ignore
            disabled={sourceThread === null || reviewPending}
            onClick={() => {
              void handleReviewPlan();
            }}
          >
            {planReviewButtonLabel(reviewState, reviewPending)}
          </Button>
          {canCollapse ? (
            <Button
              size="sm"
              variant="outline"
              data-scroll-anchor-ignore
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? gt`Collapse plan` : gt`Expand plan`}
            </Button>
          ) : null}
        </div>
      </div>

      {reviewThreadRef ? (
        <PlanReviewOutput
          threadRef={reviewThreadRef}
          cwd={cwd}
          pending={reviewPending}
          canRevise={
            reviewState === "completed" && !sourceBusy && sourceThread !== null && !revisePending
          }
          revisePending={revisePending}
          onRevisePlan={(feedback) => {
            void handleRevisePlan(feedback);
          }}
          onOpenReview={
            onOpenReview && reviewThreadId !== null
              ? () => {
                  if (reviewThreadId !== null) onOpenReview(reviewThreadId);
                }
              : undefined
          }
        />
      ) : null}

      <Dialog
        open={isSaveDialogOpen}
        onOpenChange={(open) => {
          if (!isSavingToWorkspace) {
            setIsSaveDialogOpen(open);
          }
        }}
      >
        <DialogPopup className="max-w-xl">
          <SavePlanToWorkspaceForm
            initialPath={lastSavePath || downloadFilename}
            placeholder={downloadFilename}
            workspaceRoot={workspaceRoot}
            canWriteFiles={canWriteFiles}
            saving={isSavingToWorkspace}
            onCancel={() => setIsSaveDialogOpen(false)}
            onSave={handleSaveToWorkspace}
          />
        </DialogPopup>
      </Dialog>
    </div>
  );
});

function SavePlanToWorkspaceForm({
  initialPath,
  placeholder,
  workspaceRoot,
  canWriteFiles,
  saving,
  onCancel,
  onSave,
}: {
  initialPath: string;
  placeholder: string;
  workspaceRoot: string | undefined;
  canWriteFiles: boolean;
  saving: boolean;
  onCancel: () => void;
  onSave: (path: string) => void;
}) {
  const gt = useGT();
  const [savePath, setSavePath] = useState(initialPath);
  const savePathInputId = useId();
  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (canWriteFiles && !saving) onSave(savePath);
      }}
    >
      <DialogHeader>
        <DialogTitle>
          <T>Save plan to workspace</T>
        </DialogTitle>
        <DialogDescription>
          {workspaceRoot !== undefined ? (
            <T>
              Enter a path relative to{" "}
              <code>
                <Var>{workspaceRoot}</Var>
              </code>
              .
            </T>
          ) : (
            <T>
              Enter a path relative to <code>the workspace</code>.
            </T>
          )}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <label htmlFor={savePathInputId} className="grid gap-1.5">
          <span className="text-xs font-medium text-foreground">
            <T>Workspace path</T>
          </span>
          <Input
            id={savePathInputId}
            dir="ltr"
            value={savePath}
            onChange={(event) => setSavePath(event.target.value)}
            placeholder={placeholder}
            spellCheck={false}
            disabled={saving}
          />
        </label>
      </DialogPanel>
      <DialogFooter>
        <Button variant="outline" size="sm" onClick={onCancel} disabled={saving}>
          <T>Cancel</T>
        </Button>
        <Button type="submit" size="sm" disabled={!canWriteFiles || saving}>
          {saving ? gt`Saving...` : gt`Save`}
        </Button>
      </DialogFooter>
    </form>
  );
}

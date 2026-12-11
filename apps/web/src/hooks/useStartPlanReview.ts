import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useCallback } from "react";

import { stackedThreadToast, toastManager } from "~/components/ui/toast";
import { newMessageId, newThreadId } from "~/lib/utils";
import {
  buildPlanReviewPrompt,
  buildPlanReviewThreadTitle,
  buildPlanRevisionPrompt,
} from "~/planReview";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";

function reportPlanReviewFailure(title: string, error: unknown, fallback: string): void {
  toastManager.add(
    stackedThreadToast({
      type: "error",
      title,
      description: error instanceof Error ? error.message : fallback,
    }),
  );
}

export interface StartPlanReviewInput {
  readonly environmentId: EnvironmentId;
  readonly sourceThread: EnvironmentThreadShell;
  readonly planMarkdown: string;
  readonly repositoryContext: string;
}

export interface RevisePlanFromReviewInput {
  readonly environmentId: EnvironmentId;
  readonly sourceThread: EnvironmentThreadShell;
  readonly planMarkdown: string;
  readonly reviewFeedback: string;
}

export function useStartPlanReview() {
  const startThreadTurn = useAtomCommand(threadEnvironment.startTurn, { reportFailure: false });

  const startReview = useCallback(
    async ({
      environmentId,
      sourceThread,
      planMarkdown,
      repositoryContext,
    }: StartPlanReviewInput): Promise<ThreadId | null> => {
      const createdAt = new Date().toISOString();
      const reviewThreadId = newThreadId();
      const title = buildPlanReviewThreadTitle(planMarkdown);
      const modelSelection = sourceThread.modelSelection;

      const result = await startThreadTurn({
        environmentId,
        input: {
          threadId: reviewThreadId,
          message: {
            messageId: newMessageId(),
            role: "user",
            text: buildPlanReviewPrompt({ planMarkdown, repositoryContext }),
            attachments: [],
          },
          modelSelection,
          titleSeed: title,
          runtimeMode: sourceThread.runtimeMode,
          interactionMode: "default",
          bootstrap: {
            createThread: {
              projectId: sourceThread.projectId,
              title,
              modelSelection,
              runtimeMode: sourceThread.runtimeMode,
              interactionMode: "default",
              branch: sourceThread.branch,
              worktreePath: sourceThread.worktreePath,
              createdAt,
            },
          },
          createdAt,
        },
      });

      if (result._tag === "Success") {
        toastManager.add({
          type: "success",
          title: "Plan review started",
          description: "The reviewer is working in the background.",
        });
        return reviewThreadId;
      }
      if (!isAtomCommandInterrupted(result)) {
        reportPlanReviewFailure(
          "Could not start plan review",
          squashAtomCommandFailure(result),
          "An error occurred.",
        );
      }
      return null;
    },
    [startThreadTurn],
  );

  const revisePlan = useCallback(
    async ({
      environmentId,
      sourceThread,
      planMarkdown,
      reviewFeedback,
    }: RevisePlanFromReviewInput): Promise<boolean> => {
      const result = await startThreadTurn({
        environmentId,
        input: {
          threadId: sourceThread.id,
          message: {
            messageId: newMessageId(),
            role: "user",
            text: buildPlanRevisionPrompt({ planMarkdown, reviewFeedback }),
            attachments: [],
          },
          modelSelection: sourceThread.modelSelection,
          titleSeed: sourceThread.title,
          runtimeMode: sourceThread.runtimeMode,
          interactionMode: sourceThread.interactionMode,
          createdAt: new Date().toISOString(),
        },
      });

      if (result._tag === "Success") return true;
      if (!isAtomCommandInterrupted(result)) {
        reportPlanReviewFailure(
          "Could not revise plan",
          squashAtomCommandFailure(result),
          "Could not revise the plan from review feedback.",
        );
      }
      return false;
    },
    [startThreadTurn],
  );

  return { startReview, revisePlan };
}

import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { DecisionsPanel } from "./DecisionsPanel";

const respond = vi.hoisted(() =>
  vi.fn(async (_input: unknown) => ({ _tag: "Success" as const, value: {} })),
);

const thread = {
  id: ThreadId.make("thread-waiting"),
  environmentId: EnvironmentId.make("environment-test"),
  title: "Waiting thread",
  hasPendingApprovals: true,
  hasPendingUserInput: false,
  runtime: null,
} as unknown as EnvironmentThreadShell;

vi.mock(import("../../state/entities"), () => ({
  useQuietThreadShells: () => [thread],
}));

vi.mock(import("../../state/threads"), () => ({
  environmentThreadDetails: {
    pendingRequestsAtom: () => ({
      approvals: [
        {
          requestId: "request-1",
          requestKind: "command",
          createdAt: "2026-12-16T00:00:00.000Z",
          detail: "rm -rf build",
          responseCapability: "live",
        },
      ],
      userInputs: [],
    }),
  },
  threadEnvironment: { respondToApproval: {}, respondToUserInput: {} },
}) as never);

vi.mock(import("../../state/session"), () => ({
  useEnvironmentScope: () => true,
}));

vi.mock(import("../../state/use-atom-command"), () => ({
  useAtomCommand: (() => respond) as never,
}));

vi.mock(import("@effect/atom-react"), async (original) => ({
  ...(await original()),
  useAtomValue: ((atom: unknown) => atom) as never,
}));

vi.mock(import("../chat/ApprovalText"), () => ({
  ApprovalText: ({ text }: { text: string }) => <span>{text}</span>,
}));

vi.mock(import("../chat/ComposerPendingApprovalActions"), () => ({
  ComposerPendingApprovalActions: (props: {
    requestId: string;
    onRespondToApproval: (requestId: string, decision: string) => void;
  }) => (
    <button type="button" onClick={() => props.onRespondToApproval(props.requestId, "accept")}>
      Approve test
    </button>
  ),
}) as never);

it("opens the decision deck from a waiting thread and answers its approval", async () => {
  await using _screen = await render(<DecisionsPanel />);
  await page.getByRole("button", { name: /Waiting thread/ }).first().click();

  await expect.element(page.getByText("Decision 1 of 1")).toBeVisible();
  await page.getByRole("button", { name: "Approve test" }).click();

  expect(respond).toHaveBeenCalledWith({
    environmentId: "environment-test",
    input: { threadId: "thread-waiting", requestId: "request-1", decision: "accept" },
  });
});

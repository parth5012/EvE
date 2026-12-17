import { describe, expect, it } from "vite-plus/test";

import { buildThreadRecap } from "./threadRecap.logic";

const message = (type: string, text: string) => ({ item: { type, text } });

describe("buildThreadRecap", () => {
  it("names the pending decision before the run state", () => {
    const recap = buildThreadRecap({
      title: "Prompt Library sync",
      items: [],
      runStatus: "running",
      turnEnded: false,
      pendingApprovals: 1,
      pendingUserInputs: 0,
    });
    expect(recap.doing).toContain("needs your approval");
    expect(recap.stoppedAt).toBe("on an approval request");
  });

  it("keeps the last ask and answer, compacted to one line", () => {
    const recap = buildThreadRecap({
      title: "Fix auth",
      items: [
        message("user_message", "first ask"),
        message("assistant_message", "first answer"),
        message("user_message", "  later\n\n ask  "),
        message("assistant_message", "later answer"),
      ],
      runStatus: "completed",
      turnEnded: true,
      pendingApprovals: 0,
      pendingUserInputs: 0,
    });
    expect(recap.lastAsk).toBe("later ask");
    expect(recap.lastAnswer).toBe("later answer");
    expect(recap.stoppedAt).toBe("after its last answer");
  });

  it("reports a failed run and a still-running turn", () => {
    const failed = buildThreadRecap({
      title: "Build",
      items: [],
      runStatus: "failed",
      turnEnded: true,
      pendingApprovals: 0,
      pendingUserInputs: 0,
    });
    expect(failed.doing).toContain("last run failed");
    expect(failed.stoppedAt).toBe("when the last run failed");

    const running = buildThreadRecap({
      title: "Build",
      items: [],
      runStatus: "running",
      turnEnded: false,
      pendingApprovals: 0,
      pendingUserInputs: 0,
    });
    expect(running.doing).toContain("working");
    expect(running.stoppedAt).toBe("still running");
  });

  it("truncates very long text", () => {
    const recap = buildThreadRecap({
      title: "Long",
      items: [message("assistant_message", "x".repeat(500))],
      runStatus: "completed",
      turnEnded: true,
      pendingApprovals: 0,
      pendingUserInputs: 0,
    });
    expect(recap.lastAnswer?.endsWith("…")).toBe(true);
    expect(recap.lastAnswer?.length).toBeLessThanOrEqual(220);
  });
});

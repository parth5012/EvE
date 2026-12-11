import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { describe, expect, it } from "vite-plus/test";

import {
  providerModelKey,
  recentModelRanks,
  sortProviderModelItems,
} from "@t3tools/client-runtime/model-ordering";

const codex = ProviderInstanceId.make("codex");
const claude = ProviderInstanceId.make("claude");
const now = Date.parse("2026-12-10T12:00:00Z");
const thread = (instanceId: ProviderInstanceId, model: string, daysAgo: number | null) => ({
  modelSelection: { instanceId, model },
  latestUserMessageAt: daysAgo === null ? null : new Date(now - daysAgo * 86_400_000).toISOString(),
});

describe("recentModelRanks", () => {
  it("ranks by thread count, then recency, and skips old or empty threads", () => {
    const ranks = recentModelRanks(
      [
        thread(claude, "opus", 1),
        thread(codex, "gpt", 5),
        thread(codex, "gpt", 6),
        thread(claude, "sonnet", 0),
        thread(claude, "haiku", 30),
        thread(claude, "fable", null),
      ],
      now,
    );
    expect([...ranks.keys()]).toEqual(["codex:gpt", "claude:sonnet", "claude:opus"]);
  });

  it("puts ranked models first when sorting", () => {
    const items = [
      { instanceId: claude, slug: "opus" },
      { instanceId: codex, slug: "gpt" },
    ];
    const sorted = sortProviderModelItems(items, { recentRanks: new Map([["codex:gpt", 0]]) });
    expect(sorted.map((item) => item.slug)).toEqual(["gpt", "opus"]);
  });

  it("can group favorite models before non-favorites", () => {
    const items = [
      { instanceId: claude, slug: "opus" },
      { instanceId: codex, slug: "gpt" },
      { instanceId: claude, slug: "sonnet" },
    ];
    const sorted = sortProviderModelItems(items, {
      favoriteModelKeys: [providerModelKey(claude, "sonnet")],
      groupFavorites: true,
    });
    expect(sorted.map((item) => item.slug)).toEqual(["sonnet", "opus", "gpt"]);
  });
});

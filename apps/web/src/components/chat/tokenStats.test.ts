import { describe, expect, it } from "vite-plus/test";

import { cacheHitPercent, EMPTY_TOKEN_STATS, nextTokenStats } from "./tokenStats";

const usage = (overrides: {
  readonly outputTokens?: number;
  readonly updatedAt?: string;
} = {}) => ({
  inputTokens: 100,
  cachedInputTokens: 25,
  outputTokens: overrides.outputTokens ?? 0,
  reasoningOutputTokens: 0,
  updatedAt: overrides.updatedAt ?? "2026-12-11T12:00:00.000Z",
});

describe("token stats", () => {
  it("computes speed from output-token growth over elapsed time", () => {
    const first = nextTokenStats(EMPTY_TOKEN_STATS, usage());
    const second = nextTokenStats(
      first,
      usage({ outputTokens: 10, updatedAt: "2026-12-11T12:00:01.000Z" }),
    );

    expect(second.tokensPerSecond).toBe(10);
  });

  it("computes cache hit percentage only when input and cache counts are known", () => {
    expect(cacheHitPercent({ inputTokens: 200, cachedInputTokens: 50 })).toBe(25);
    expect(cacheHitPercent({ inputTokens: 0, cachedInputTokens: 0 })).toBeNull();
    expect(cacheHitPercent({ inputTokens: 100, cachedInputTokens: undefined })).toBeNull();
    expect(cacheHitPercent(null)).toBeNull();
  });
});

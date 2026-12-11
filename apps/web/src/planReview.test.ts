import { describe, expect, it } from "vite-plus/test";

import {
  buildPlanReviewPrompt,
  buildPlanReviewThreadTitle,
  buildPlanRevisionPrompt,
} from "./planReview";

describe("plan review prompts", () => {
  it("includes the complete plan and repository context without allowing implementation", () => {
    const planMarkdown = `# Implement cache invalidation\n\n${"1. Keep all requirements.\n".repeat(100)}`;
    const prompt = buildPlanReviewPrompt({
      planMarkdown,
      repositoryContext: "Repository root: /repo\nBranch: feature/cache\nWorktree: /repo-worktree",
    });

    expect(prompt).toContain(planMarkdown);
    expect(prompt).toContain("Repository root: /repo");
    expect(prompt).toContain("Branch: feature/cache");
    expect(prompt).toContain("Worktree: /repo-worktree");
    expect(prompt).toContain("Do not implement it or make any file changes.");
    expect(prompt).toContain("Return advisory feedback only.");
  });

  it("builds a replacement-plan revision request without implementing anything", () => {
    const prompt = buildPlanRevisionPrompt({
      planMarkdown: "# Original\n\n1. Keep this",
      reviewFeedback: "Add a migration test.",
    });

    expect(prompt).toContain("# Original\n\n1. Keep this");
    expect(prompt).toContain("Add a migration test.");
    expect(prompt).toContain("Return a complete replacement proposed plan");
    expect(prompt).toContain("Do not implement anything.");
  });

  it("derives a review thread title from the plan", () => {
    expect(buildPlanReviewThreadTitle("# Cache invalidation\n\nDetails")).toBe(
      "Review plan · Cache invalidation",
    );
  });
});

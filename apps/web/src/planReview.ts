import { proposedPlanTitle } from "@t3tools/shared/proposedPlanText";

export function buildPlanReviewThreadTitle(planMarkdown: string): string {
  return `Review plan · ${proposedPlanTitle(planMarkdown) ?? "Untitled plan"}`;
}

export function buildPlanReviewPrompt(input: {
  readonly planMarkdown: string;
  readonly repositoryContext: string;
}): string {
  const repositoryContext = input.repositoryContext.trim();
  return [
    "Review this proposed implementation plan. Do not implement it or make any file changes.",
    "You may inspect repository files and run read-only checks. Return advisory feedback only.",
    "Identify correctness problems, missing requirements, risks, unnecessary complexity, test gaps, and concrete suggested revisions.",
    "Do not implement anything. The complete proposed plan is included below; do not truncate or replace it.",
    "",
    "## Repository context",
    "",
    repositoryContext || "Inspect the repository checkout attached to this review.",
    "",
    "## Proposed plan",
    "",
    input.planMarkdown,
  ].join("\n");
}

export function buildPlanRevisionPrompt(input: {
  readonly planMarkdown: string;
  readonly reviewFeedback: string;
}): string {
  return [
    "A separate agent reviewed the plan below.",
    "",
    "## Original plan",
    "",
    input.planMarkdown.trim(),
    "",
    "## Reviewer feedback",
    "",
    input.reviewFeedback.trim(),
    "",
    "Revise the plan to address valid feedback. Do not implement anything. Return a complete replacement proposed plan, preserving valid parts of the original and making assumptions explicit.",
  ].join("\n");
}

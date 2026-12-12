import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { usePromptLibraryStore } from "../../promptLibraryStore";
import { usePromptLibraryUiStore } from "../../promptLibraryUiStore";
import { PromptLibraryEditorDialog } from "./PromptLibraryEditorDialog";

// Lets one test hold an edit in flight and observe the saving state.
const gate = vi.hoisted(() => ({ wait: null as Promise<void> | null }));

vi.mock(import("../../promptLibraryActions"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    updatePrompt: async (...args: Parameters<typeof actual.updatePrompt>) => {
      if (gate.wait) await gate.wait;
      return actual.updatePrompt(...args);
    },
  };
});

function seedEditor(): () => void {
  const storeState = usePromptLibraryStore.getState();
  const uiState = usePromptLibraryUiStore.getState();
  usePromptLibraryStore.setState({
    entries: [
      {
        id: "prompt-1",
        title: "Old title",
        text: "Old text",
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ],
  });
  usePromptLibraryUiStore.setState({
    session: { kind: "edit", id: 1, promptId: "prompt-1", confirmDelete: false },
  });
  return () => {
    usePromptLibraryStore.setState(storeState, true);
    usePromptLibraryUiStore.setState(uiState, true);
  };
}

it("edits and saves a saved prompt", async () => {
  const restore = seedEditor();
  try {
    await using _screen = await render(<PromptLibraryEditorDialog />);
    await page.getByRole("textbox", { name: "Name" }).fill("New title");
    await page.getByRole("textbox", { name: "Prompt" }).fill("New text");
    await page.getByRole("button", { name: "Save prompt" }).click();

    const saved = usePromptLibraryStore
      .getState()
      .entries.find((entry) => entry.id === "prompt-1");
    expect(saved?.title).toBe("New title");
    expect(saved?.text).toBe("New text");
    expect(usePromptLibraryUiStore.getState().session).toBeNull();
  } finally {
    restore();
  }
});

it("shows a saving state until the edit settles", async () => {
  const restore = seedEditor();
  let release = () => {};
  gate.wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await using _screen = await render(<PromptLibraryEditorDialog />);
    await page.getByRole("textbox", { name: "Name" }).fill("Pending title");
    await page.getByRole("button", { name: "Save prompt" }).click();

    const saving = page.getByRole("button", { name: "Saving…" });
    await expect.element(saving).toBeVisible();
    await expect.element(saving).toBeDisabled();

    release();
    await expect.element(page.getByRole("textbox", { name: "Name" })).not.toBeInTheDocument();
  } finally {
    gate.wait = null;
    release();
    restore();
  }
});

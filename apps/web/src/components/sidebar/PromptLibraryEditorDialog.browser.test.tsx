import { expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { usePromptLibraryStore } from "../../promptLibraryStore";
import { usePromptLibraryUiStore } from "../../promptLibraryUiStore";
import { PromptLibraryEditorDialog } from "./PromptLibraryEditorDialog";

it("edits and saves a saved prompt", async () => {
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
    usePromptLibraryStore.setState(storeState, true);
    usePromptLibraryUiStore.setState(uiState, true);
  }
});

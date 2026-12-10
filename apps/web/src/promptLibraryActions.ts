import { stackedThreadToast, toastManager } from "./components/ui/toast";
import { usePromptLibraryStore, type LibraryPrompt } from "./promptLibraryStore";
import {
  createRemotePrompt,
  deleteRemotePrompt,
  fetchRemotePrompts,
  readSyncConfig,
  updateRemotePrompt,
} from "./promptLibrarySync";

function notifySyncError(error: unknown): void {
  toastManager.add(
    stackedThreadToast({
      type: "error",
      title: "Prompt library sync failed",
      description: error instanceof Error ? error.message : "The shared library is unreachable.",
    }),
  );
}

async function refreshFromServer(): Promise<boolean> {
  const config = readSyncConfig();
  if (!config) return true;
  try {
    const entries = await fetchRemotePrompts(config);
    return usePromptLibraryStore.getState().replaceEntries(entries).durable;
  } catch (error) {
    notifySyncError(error);
    return false;
  }
}

export async function addPrompt(input: {
  title: string;
  text: string;
}): Promise<{ entry: LibraryPrompt | null; durable: boolean }> {
  const config = readSyncConfig();
  if (!config) return usePromptLibraryStore.getState().addPrompt(input);

  try {
    const entry = await createRemotePrompt(config, input);
    const durable = await refreshFromServer();
    return { entry, durable };
  } catch (error) {
    notifySyncError(error);
    return { entry: null, durable: true };
  }
}

export async function updatePrompt(
  id: string,
  input: { title: string; text: string },
): Promise<{ entry: LibraryPrompt | null; durable: boolean }> {
  const config = readSyncConfig();
  if (!config) return usePromptLibraryStore.getState().updatePrompt(id, input);

  const existing = usePromptLibraryStore.getState().entries.find((entry) => entry.id === id);
  if (!existing) return { entry: null, durable: true };

  try {
    const entry = await updateRemotePrompt(config, { ...existing, ...input });
    const durable = await refreshFromServer();
    return { entry, durable };
  } catch (error) {
    notifySyncError(error);
    return { entry: null, durable: true };
  }
}

export async function removePrompt(
  id: string,
): Promise<{ entry: LibraryPrompt | null; durable: boolean }> {
  const config = readSyncConfig();
  if (!config) return usePromptLibraryStore.getState().removePrompt(id);

  const existing = usePromptLibraryStore.getState().entries.find((entry) => entry.id === id);
  if (!existing) return { entry: null, durable: true };

  try {
    await deleteRemotePrompt(config, existing);
    const durable = await refreshFromServer();
    return { entry: existing, durable };
  } catch (error) {
    notifySyncError(error);
    return { entry: null, durable: true };
  }
}

export async function syncNow(): Promise<boolean> {
  return refreshFromServer();
}

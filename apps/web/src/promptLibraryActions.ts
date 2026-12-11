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
  let lastError: unknown = null;
  // The serverless API can cold-start with a transient 500; retry reads.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const entries = await fetchRemotePrompts(config);
      return usePromptLibraryStore.getState().replaceEntries(entries).durable;
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
      }
    }
  }
  notifySyncError(lastError);
  return false;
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

/** Like {@link syncNow} but returns the failure message instead of only a boolean. */
export async function syncNowDetailed(): Promise<string | null> {
  const config = readSyncConfig();
  if (!config) return "No sync config saved.";
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const entries = await fetchRemotePrompts(config);
      usePromptLibraryStore.getState().replaceEntries(entries);
      return null;
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
      }
    }
  }
  return lastError instanceof Error ? lastError.message : "The shared library is unreachable.";
}

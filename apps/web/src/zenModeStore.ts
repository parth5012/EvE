import { create } from "zustand";

const STORAGE_KEY = "t3code:zen-mode:v1";

function readEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

interface ZenModeState {
  readonly enabled: boolean;
  readonly setEnabled: (enabled: boolean) => void;
}

/** Zen mode hides the sidebar and reveals it only when the pointer nears the left edge. */
export const useZenModeStore = create<ZenModeState>((set) => ({
  enabled: readEnabled(),
  setEnabled: (enabled) => {
    try {
      localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      // Keep the preference in memory when storage is unavailable.
    }
    set({ enabled });
  },
}));

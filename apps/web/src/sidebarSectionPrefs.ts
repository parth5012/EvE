import { create } from "zustand";

import {
  parseHiddenSections,
  type HideableSidebarSection,
} from "./sidebarSectionPrefs.logic";

const STORAGE_KEY = "t3code:sidebar:hidden-sections:v1";

interface SidebarSectionPrefs {
  readonly hidden: ReadonlyArray<HideableSidebarSection>;
  readonly toggle: (section: HideableSidebarSection) => void;
}

function readHidden(): ReadonlyArray<HideableSidebarSection> {
  try {
    return parseHiddenSections(localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

/** Which sidebar shelves are hidden completely, kept across reloads. */
export const useSidebarSectionPrefs = create<SidebarSectionPrefs>((set, get) => ({
  hidden: readHidden(),
  toggle: (section) => {
    const hidden = get().hidden.includes(section)
      ? get().hidden.filter((entry) => entry !== section)
      : [...get().hidden, section];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(hidden));
    } catch {
      // Keep the choice in memory when storage is unavailable.
    }
    set({ hidden });
  },
}));

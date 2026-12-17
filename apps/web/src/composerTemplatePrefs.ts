import { create } from "zustand";

const STORAGE_KEY = "t3code:composer-prompt-templates:v1";
export const DEFAULT_MAX_TEMPLATE_PILLS = 6;
export const MAX_TEMPLATE_PILLS = 12;

interface TemplatePrefs {
  readonly maxPills: number;
  readonly hiddenIds: ReadonlyArray<string>;
}

function readPrefs(): TemplatePrefs {
  const defaults: TemplatePrefs = { maxPills: DEFAULT_MAX_TEMPLATE_PILLS, hiddenIds: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return defaults;
    const record = parsed as { maxPills?: unknown; hiddenIds?: unknown };
    return {
      maxPills:
        typeof record.maxPills === "number" && Number.isFinite(record.maxPills)
          ? Math.min(MAX_TEMPLATE_PILLS, Math.max(0, Math.floor(record.maxPills)))
          : defaults.maxPills,
      hiddenIds: Array.isArray(record.hiddenIds)
        ? record.hiddenIds.filter((id): id is string => typeof id === "string")
        : [],
    };
  } catch {
    return defaults;
  }
}

interface ComposerTemplatePrefs extends TemplatePrefs {
  readonly setMaxPills: (maxPills: number) => void;
  readonly toggleHidden: (id: string) => void;
}

function persist(prefs: TemplatePrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Keep the choice in memory when storage is unavailable.
  }
}

export const useComposerTemplatePrefs = create<ComposerTemplatePrefs>((set, get) => ({
  ...readPrefs(),
  setMaxPills: (value) => {
    const maxPills = Math.min(MAX_TEMPLATE_PILLS, Math.max(0, Math.floor(value)));
    persist({ maxPills, hiddenIds: get().hiddenIds });
    set({ maxPills });
  },
  toggleHidden: (id) => {
    const hiddenIds = get().hiddenIds.includes(id)
      ? get().hiddenIds.filter((entry) => entry !== id)
      : [...get().hiddenIds, id];
    persist({ maxPills: get().maxPills, hiddenIds });
    set({ hiddenIds });
  },
}));

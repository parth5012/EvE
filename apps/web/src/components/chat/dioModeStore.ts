import { create } from "zustand";

const STORAGE_KEY = "t3code:dio-mode:v1";
const STORAGE_READ_KEY = "t3code:dio-read:v1";

export interface DioModeSettings {
  readonly enabled: boolean;
  readonly hideWork: boolean;
  readonly dimRead: boolean;
  readonly collapseRead: boolean;
}

interface DioModeState extends DioModeSettings {
  readonly readByThread: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly messageIdsByThread: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly setSetting: (key: keyof DioModeSettings, value: boolean) => void;
  readonly rememberMessageIds: (threadKey: string, messageIds: ReadonlyArray<string>) => void;
  readonly setMessageRead: (threadKey: string, messageId: string, read: boolean) => void;
  readonly markAllRead: (threadKey: string) => void;
  readonly resetRead: (threadKey: string) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStringArray(value: unknown): value is ReadonlyArray<string> {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function readStoredSettings(): DioModeSettings {
  const defaults = { enabled: false, hideWork: true, dimRead: true, collapseRead: true };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return defaults;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : defaults.enabled,
      hideWork: typeof parsed.hideWork === "boolean" ? parsed.hideWork : defaults.hideWork,
      dimRead: typeof parsed.dimRead === "boolean" ? parsed.dimRead : defaults.dimRead,
      collapseRead:
        typeof parsed.collapseRead === "boolean" ? parsed.collapseRead : defaults.collapseRead,
    };
  } catch {
    return defaults;
  }
}

function persistSettings(state: DioModeSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Keep in-memory preferences when browser storage is blocked.
  }
}

function readStoredReadState(): Readonly<Record<string, ReadonlyArray<string>>> {
  try {
    const raw = localStorage.getItem(STORAGE_READ_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const out: Record<string, ReadonlyArray<string>> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (isStringArray(value)) out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

function persistRead(readByThread: Readonly<Record<string, ReadonlyArray<string>>>): void {
  try {
    localStorage.setItem(STORAGE_READ_KEY, JSON.stringify(readByThread));
  } catch {
    // Keep in-memory read state when browser storage is blocked.
  }
}

export const useDioModeStore = create<DioModeState>((set, get) => ({
  ...readStoredSettings(),
  readByThread: readStoredReadState(),
  messageIdsByThread: {},
  setSetting: (key, value) => {
    if (key === "enabled") set({ enabled: value });
    else if (key === "hideWork") set({ hideWork: value });
    else if (key === "dimRead") set({ dimRead: value });
    else if (key === "collapseRead") set({ collapseRead: value });
    const { enabled, hideWork, dimRead, collapseRead } = get();
    persistSettings({ enabled, hideWork, dimRead, collapseRead });
  },
  rememberMessageIds: (threadKey, messageIds) => {
    const previous = get().messageIdsByThread[threadKey] ?? [];
    const same = previous.length === messageIds.length && previous.every((id, i) => id === messageIds[i]);
    if (same) return;
    set((state) => ({
      messageIdsByThread: { ...state.messageIdsByThread, [threadKey]: messageIds },
    }));
  },
  setMessageRead: (threadKey, messageId, read) => {
    const current = get().readByThread[threadKey] ?? [];
    const next = read
      ? current.includes(messageId)
        ? current
        : [...current, messageId]
      : current.filter((id) => id !== messageId);
    set((state) => ({ readByThread: { ...state.readByThread, [threadKey]: next } }));
    persistRead(get().readByThread);
  },
  markAllRead: (threadKey) => {
    const messageIds = get().messageIdsByThread[threadKey] ?? [];
    const current = get().readByThread[threadKey] ?? [];
    const next = [...new Set([...current, ...messageIds])];
    set((state) => ({ readByThread: { ...state.readByThread, [threadKey]: next } }));
    persistRead(get().readByThread);
  },
  resetRead: (threadKey) => {
    set((state) => ({ readByThread: { ...state.readByThread, [threadKey]: [] } }));
    persistRead(get().readByThread);
  },
}));

export const EMPTY_MESSAGE_IDS: ReadonlyArray<string> = [];
export const EMPTY_READ_IDS: ReadonlyArray<string> = [];

export function unreadCount(threadKey: string, state: DioModeState): number {
  const read = new Set(state.readByThread[threadKey] ?? []);
  const ids = state.messageIdsByThread[threadKey] ?? [];
  return ids.filter((id) => !read.has(id)).length;
}

export type { DioModeState };
export { isStringArray };

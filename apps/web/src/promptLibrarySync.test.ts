import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  clearSyncConfig,
  createRemotePrompt,
  deleteRemotePrompt,
  fetchRemotePrompts,
  PROMPT_LIBRARY_SYNC_KEY,
  readSyncConfig,
  remoteToLocal,
  updateRemotePrompt,
  writeSyncConfig,
} from "./promptLibrarySync";

function createStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}

const config = { apiBase: "https://example.test", token: "scoped-token" };
const remote = {
  slug: "review",
  title: "Review",
  body: "Review this diff",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-02T00:00:00Z",
};

describe("promptLibrarySync", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createStorage());
    vi.restoreAllMocks();
  });
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("stores and reads a trimmed config", () => {
    expect(readSyncConfig()).toBeNull();
    writeSyncConfig("  https://example.test/  ", "  scoped-token  ");
    expect(readSyncConfig()).toEqual(config);
    expect(localStorage.getItem(PROMPT_LIBRARY_SYNC_KEY)).toBeTruthy();
    clearSyncConfig();
    expect(readSyncConfig()).toBeNull();
  });

  it("migrates the legacy direct Vercel base to the same-origin proxy", () => {
    localStorage.setItem(
      PROMPT_LIBRARY_SYNC_KEY,
      JSON.stringify({ apiBase: "https://cron-system.vercel.app", token: "scoped-token" }),
    );
    expect(readSyncConfig()).toEqual({ apiBase: "", token: "scoped-token" });
  });

  it("maps a remote prompt to a local entry", () => {
    expect(remoteToLocal(remote)).toEqual({
      id: "review",
      title: "Review",
      text: "Review this diff",
      createdAt: remote.created_at,
      updatedAt: remote.updated_at,
    });
  });

  it("fetches and decodes the shared prompt list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ items: [remote], next_cursor: null, count: 1 }),
      })),
    );

    const entries = await fetchRemotePrompts(config);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.id).toBe("review");
    expect(fetch).toHaveBeenCalledWith(
      "https://example.test/prompts/api/prompts?limit=100",
      { cache: "no-store" },
    );
  });

  it("sends the scoped token on writes", async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => remote,
    }));
    vi.stubGlobal("fetch", mockFetch);

    await createRemotePrompt(config, { title: "Review", text: "Review this diff" });
    const [createUrl, createInit] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(createUrl).toBe("https://example.test/prompts/api/prompts");
    expect(createInit.method).toBe("POST");
    expect((createInit.headers as Record<string, string>)["X-Prompt-Client-Token"]).toBe(
      "scoped-token",
    );

    await updateRemotePrompt(config, remoteToLocal(remote));
    const [updateUrl, updateInit] = mockFetch.mock.calls[1] as unknown as [string, RequestInit];
    expect(updateUrl).toBe("https://example.test/prompts/api/prompts/review");
    expect(updateInit.method).toBe("PATCH");

    await deleteRemotePrompt(config, remoteToLocal(remote));
    const [deleteUrl, deleteInit] = mockFetch.mock.calls[2] as unknown as [string, RequestInit];
    expect(deleteUrl).toBe("https://example.test/prompts/api/prompts/review");
    expect(deleteInit.method).toBe("DELETE");
  });

  it("falls back to the shared API when the same-origin proxy answers HTML", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "text/html" }),
        json: async () => {
          throw new SyntaxError("Unexpected token '<'");
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ items: [remote], next_cursor: null, count: 1 }),
      });
    vi.stubGlobal("fetch", mockFetch);

    const entries = await fetchRemotePrompts({ apiBase: "", token: "scoped-token" });
    expect(entries).toHaveLength(1);
    expect((mockFetch.mock.calls[0] as [string])[0]).toBe("/prompts/api/prompts?limit=100");
    expect((mockFetch.mock.calls[1] as [string])[0]).toBe(
      "https://cron-system.vercel.app/prompts/api/prompts?limit=100",
    );
  });

  it("says when a failed request was blocked by CORS rather than the network", async () => {
    const mockFetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ ok: true, status: 200 });
    vi.stubGlobal("fetch", mockFetch);
    vi.stubGlobal("navigator", { onLine: true });

    await expect(fetchRemotePrompts(config)).rejects.toThrow(
      "Failed to fetch (host reachable, request blocked by CORS)",
    );
    expect((mockFetch.mock.calls[1] as [string, RequestInit])[1].mode).toBe("no-cors");
  });

  it("says when the host is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );
    vi.stubGlobal("navigator", { onLine: true });

    await expect(fetchRemotePrompts(config)).rejects.toThrow(
      "Failed to fetch (host unreachable from this app)",
    );
  });

  it("falls back to the shared API when the same-origin origin answers 405", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 405, headers: new Headers(), json: async () => ({}) })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => remote,
      });
    vi.stubGlobal("fetch", mockFetch);

    const entry = await createRemotePrompt(
      { apiBase: "", token: "scoped-token" },
      { title: "Review", text: "Review this diff" },
    );
    expect(entry.id).toBe("review");
    expect((mockFetch.mock.calls[0] as [string])[0]).toBe("/prompts/api/prompts");
    expect((mockFetch.mock.calls[1] as [string])[0]).toBe(
      "https://cron-system.vercel.app/prompts/api/prompts",
    );
  });

  it("explains an HTML response instead of a JSON parse error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => {
          throw new SyntaxError("Unexpected token '<'");
        },
      })),
    );
    await expect(fetchRemotePrompts(config)).rejects.toThrow("returned HTML instead of JSON");
  });

  it("throws on a failed response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) })));
    await expect(fetchRemotePrompts(config)).rejects.toThrow("401");
  });
});

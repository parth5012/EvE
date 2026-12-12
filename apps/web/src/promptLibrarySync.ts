import * as Schema from "effect/Schema";

import type { LibraryPrompt } from "./promptLibraryStore";

export const PROMPT_LIBRARY_SYNC_KEY = "t3code:prompt-library-sync:v1";
// Empty means "same origin": the dev server proxies /prompts/api to the shared
// Vercel API. Direct cross-origin fetches from the Electron renderer can fail
// with "Failed to fetch", so the proxy is the default route.
const DEFAULT_API_BASE = "";
const LEGACY_DIRECT_API_BASE = "https://cron-system.vercel.app";

const SyncConfigSchema = Schema.Struct({
  apiBase: Schema.String,
  token: Schema.String,
});
type SyncConfig = typeof SyncConfigSchema.Type;

const RemotePromptSchema = Schema.Struct({
  slug: Schema.String,
  title: Schema.String,
  body: Schema.String,
  created_at: Schema.String,
  updated_at: Schema.String,
});

const RemoteListSchema = Schema.Struct({
  items: Schema.Array(RemotePromptSchema),
});

function readRaw(): unknown {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(PROMPT_LIBRARY_SYNC_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function readSyncConfig(): SyncConfig | null {
  const parsed = readRaw();
  if (!parsed || typeof parsed !== "object") return null;
  const candidate = parsed as { apiBase?: unknown; token?: unknown };
  if (typeof candidate.apiBase !== "string" || typeof candidate.token !== "string") {
    return null;
  }
  if (!candidate.token.trim()) return null;
  const trimmedBase = candidate.apiBase.trim().replace(/\/$/, "");
  return {
    // Migrate the old direct-Vercel default to the same-origin proxy route.
    apiBase: trimmedBase === LEGACY_DIRECT_API_BASE ? "" : trimmedBase,
    token: candidate.token.trim(),
  };
}

export function writeSyncConfig(apiBase: string, token: string): void {
  const config: SyncConfig = {
    apiBase: apiBase.trim().replace(/\/$/, ""),
    token: token.trim(),
  };
  try {
    localStorage.setItem(PROMPT_LIBRARY_SYNC_KEY, JSON.stringify(config));
  } catch {
    // In-memory-only sessions simply stay local; the UI reports the failure.
  }
}

export function clearSyncConfig(): void {
  try {
    localStorage.removeItem(PROMPT_LIBRARY_SYNC_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

export function defaultApiBase(): string {
  return DEFAULT_API_BASE;
}

export function remoteToLocal(remote: {
  slug: string;
  title: string;
  body: string;
  created_at: string;
  updated_at: string;
}): LibraryPrompt {
  return {
    id: remote.slug,
    title: remote.title,
    text: remote.body,
    createdAt: remote.created_at,
    updatedAt: remote.updated_at,
  };
}

/**
 * The same-origin proxy exists only in the Vite dev server. A production build
 * (the desktop custom frontend) answers /prompts/api with the app's HTML, so an
 * empty base retries against the shared API directly. CORS there is wildcard.
 */
async function fetchOrExplain(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    // A no-cors retry succeeding means the host is reachable and only CORS blocked it;
    // failing again points at the network, TLS or an offline renderer.
    let reason = navigator.onLine ? "" : " (offline)";
    try {
      await fetch(url, { ...init, mode: "no-cors" });
      reason += " (host reachable, request blocked by CORS)";
    } catch {
      reason += " (host unreachable from this app)";
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Prompt library request to ${url} failed: ${message}${reason}`);
  }
}

async function request(config: SyncConfig, path: string, init?: RequestInit): Promise<Response> {
  const response = await fetchOrExplain(`${config.apiBase}${path}`, init);
  if (config.apiBase !== "") return response;
  // An empty base means "try the same origin, then the shared API". Only the
  // dev server proxies /prompts/api; the desktop origin answers with HTML or a
  // 405 for writes, so any failed same-origin reply falls back to the API.
  const contentType = response.headers?.get("content-type") ?? "";
  if (response.ok && !contentType.includes("text/html")) return response;
  return fetchOrExplain(`${LEGACY_DIRECT_API_BASE}${path}`, init);
}

async function parseResponse(response: Response): Promise<unknown> {
  if (!response.ok) {
    throw new Error(`Prompt library request failed (${response.status})`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error(
      "Prompt library request returned HTML instead of JSON. Set the API base URL to https://cron-system.vercel.app in settings.",
    );
  }
}

function writeHeaders(config: SyncConfig): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "X-Prompt-Client-Token": config.token,
  };
}

export async function fetchRemotePrompts(config: SyncConfig): Promise<LibraryPrompt[]> {
  const response = await request(config, "/prompts/api/prompts?limit=100", {
    cache: "no-store",
  });
  const decoded = Schema.decodeUnknownSync(RemoteListSchema)(await parseResponse(response));
  return decoded.items.map(remoteToLocal);
}

function slugFromTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function createRemotePrompt(
  config: SyncConfig,
  input: { title: string; text: string },
): Promise<LibraryPrompt> {
  const slug = slugFromTitle(input.title);
  const response = await request(config, "/prompts/api/prompts", {
    method: "POST",
    headers: writeHeaders(config),
    body: JSON.stringify({
      title: input.title,
      ...(slug ? { slug } : {}),
      body: input.text,
    }),
  });
  return remoteToLocal(
    Schema.decodeUnknownSync(RemotePromptSchema)(await parseResponse(response)),
  );
}

export async function updateRemotePrompt(
  config: SyncConfig,
  entry: LibraryPrompt,
): Promise<LibraryPrompt> {
  const response = await request(
    config,
    `/prompts/api/prompts/${encodeURIComponent(entry.id)}`,
    {
      method: "PATCH",
      headers: writeHeaders(config),
      body: JSON.stringify({ title: entry.title, body: entry.text }),
    },
  );
  return remoteToLocal(
    Schema.decodeUnknownSync(RemotePromptSchema)(await parseResponse(response)),
  );
}

export async function deleteRemotePrompt(
  config: SyncConfig,
  entry: LibraryPrompt,
): Promise<void> {
  const response = await request(
    config,
    `/prompts/api/prompts/${encodeURIComponent(entry.id)}`,
    { method: "DELETE", headers: writeHeaders(config) },
  );
  await parseResponse(response);
}

import { useState } from "react";

import { syncNowDetailed } from "../../promptLibraryActions";
import {
  clearSyncConfig,
  defaultApiBase,
  readSyncConfig,
  writeSyncConfig,
} from "../../promptLibrarySync";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { usePromptLibraryUiStore } from "../../promptLibraryUiStore";

function SettingsBody({ close }: { readonly close: () => void }) {
  const [apiBase, setApiBase] = useState(readSyncConfig()?.apiBase ?? defaultApiBase());
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    setBusy(true);
    setStatus(null);
    try {
      writeSyncConfig(apiBase, token);
      const error = await syncNowDetailed();
      if (error) {
        setStatus(`Sync failed: ${error}`);
      } else {
        setStatus("Connected and synced.");
        close();
      }
    } catch (caught) {
      setStatus(
        `Sync failed: ${caught instanceof Error ? caught.message : "unexpected error"}`,
      );
    } finally {
      setBusy(false);
    }
  }

  function disconnect(): void {
    clearSyncConfig();
    setToken("");
    setStatus("Disconnected. Prompts are local to this browser again.");
  }

  return (
    <DialogPopup className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Prompt Library sync</DialogTitle>
        <DialogDescription>
          Connect to the shared Prompt Library so prompts persist on the server and are
          available from every client. Leave the token empty to stay local-only.
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <div className="flex flex-col gap-4">
          <Label className="flex flex-col items-stretch gap-1.5">
            API base URL (leave empty for built-in proxy)
            <Input
              value={apiBase}
              onChange={(event) => setApiBase(event.target.value)}
              placeholder="Empty = same-origin proxy"
            />
          </Label>
          <Label className="flex flex-col items-stretch gap-1.5">
            Client token
            <Input
              type="password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder={readSyncConfig() ? "Saved — enter a new token to replace" : "Paste client token"}
            />
          </Label>
          {status ? <p className="text-sm text-muted-foreground">{status}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={disconnect}>
              Disconnect
            </Button>
            <Button type="button" onClick={() => void save()} disabled={busy || !token.trim()}>
              {busy ? "Connecting…" : "Connect and sync"}
            </Button>
          </DialogFooter>
        </div>
      </DialogPanel>
    </DialogPopup>
  );
}

export function PromptLibrarySettingsDialog() {
  const session = usePromptLibraryUiStore((state) => state.session);
  const close = usePromptLibraryUiStore((state) => state.close);

  return (
    <Dialog
      open={session?.kind === "settings"}
      onOpenChange={(open) => { if (!open) close(); }}
    >
      {session?.kind === "settings" ? <SettingsBody key={session.id} close={close} /> : null}
    </Dialog>
  );
}

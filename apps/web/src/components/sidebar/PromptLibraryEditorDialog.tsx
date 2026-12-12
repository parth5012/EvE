import { useState } from "react";
import { Loader2Icon } from "lucide-react";

import { addPrompt, removePrompt, updatePrompt } from "../../promptLibraryActions";
import { defaultLibraryTitle } from "./PromptLibraryShelf.logic";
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
import { Textarea } from "../ui/textarea";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { usePromptLibraryStore } from "../../promptLibraryStore";
import {
  usePromptLibraryUiStore,
  type PromptLibraryPromptSession,
} from "../../promptLibraryUiStore";

function notifyNotDurable(): void {
  toastManager.add(
    stackedThreadToast({
      type: "warning",
      title: "Saved for this session only",
      description: "Browser storage is unavailable, so this prompt will not survive a reload.",
    }),
  );
}

function PromptLibraryEditor(props: {
  readonly session: PromptLibraryPromptSession;
  readonly close: () => void;
}) {
  const { session, close } = props;
  const entries = usePromptLibraryStore((state) => state.entries);

  const initial = (() => {
    if (session.kind === "new") {
      return { title: defaultLibraryTitle(session.sourceText), text: session.sourceText };
    }
    const entry = entries.find((candidate) => candidate.id === session.promptId);
    return { title: entry?.title ?? "", text: entry?.text ?? "" };
  })();

  const [title, setTitle] = useState(initial.title);
  const [text, setText] = useState(initial.text);
  const [confirmDelete, setConfirmDelete] = useState(
    session.kind === "edit" && session.confirmDelete,
  );
  const [pending, setPending] = useState<"save" | "delete" | null>(null);

  const isEditing = session.kind === "edit";
  const canSave = title.trim().length > 0 && text.trim().length > 0;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!canSave || pending !== null) return;
    setPending("save");
    try {
      const result =
        session.kind === "new"
          ? await addPrompt({ title, text })
          : await updatePrompt(session.promptId, { title, text });
      if (!result.entry) return;
      if (!result.durable) notifyNotDurable();
      close();
    } finally {
      setPending(null);
    }
  }

  async function handleDelete(): Promise<void> {
    if (session.kind !== "edit" || pending !== null) return;
    setPending("delete");
    try {
      const result = await removePrompt(session.promptId);
      if (result.entry && !result.durable) notifyNotDurable();
      close();
    } finally {
      setPending(null);
    }
  }

  return (
    <DialogPopup className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{isEditing ? "Edit prompt" : "New prompt"}</DialogTitle>
        <DialogDescription>
          Save a prompt you can drop into any thread without retyping it.
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        {confirmDelete ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm">Delete “{title}”? This cannot be undone.</p>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={pending !== null}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={pending !== null}
                aria-busy={pending === "delete" || undefined}
                onClick={() => void handleDelete()}
              >
                {pending === "delete" ? (
                  <Loader2Icon aria-hidden className="animate-spin" />
                ) : null}
                {pending === "delete" ? "Deleting…" : "Delete"}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)}>
            <Label className="flex flex-col items-stretch gap-1.5">
              Name
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Review for security"
                autoFocus
              />
            </Label>
            <Label className="flex flex-col items-stretch gap-1.5">
              Prompt
              <Textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="What should the agent do?"
                rows={7}
              />
            </Label>
            <DialogFooter>
              {isEditing ? (
                <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>
                  Delete
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                disabled={pending !== null}
                onClick={close}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!canSave || pending !== null}
                aria-busy={pending === "save" || undefined}
              >
                {pending === "save" ? (
                  <Loader2Icon aria-hidden className="animate-spin" />
                ) : null}
                {pending === "save" ? "Saving…" : "Save prompt"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogPanel>
    </DialogPopup>
  );
}

export function PromptLibraryEditorDialog() {
  const session = usePromptLibraryUiStore((state) => state.session);
  const close = usePromptLibraryUiStore((state) => state.close);

  return (
    <Dialog
      open={session?.kind === "new" || session?.kind === "edit"}
      onOpenChange={(open) => { if (!open) close(); }}
    >
      {session && session.kind !== "settings" ? (
        <PromptLibraryEditor key={session.id} session={session} close={close} />
      ) : null}
    </Dialog>
  );
}

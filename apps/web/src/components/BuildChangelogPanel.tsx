import { SparklesIcon } from "lucide-react";
import { useState } from "react";

import changelog from "../eveChangelog.md?raw";
import ChatMarkdown from "./ChatMarkdown";
import {
  Dialog,
  DialogPopup,
  DialogPanel,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";

/** "What's new": the EvE feature list shipped with this build. */
export function BuildChangelogPanel() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="What's new in EvE"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-sidebar-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
      >
        <SparklesIcon aria-hidden className="size-3" />
        What's new
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>What's new in EvE</DialogTitle>
            <DialogDescription>
              Features the EvE layer adds over the T3 Code nightly it is built on.
            </DialogDescription>
          </DialogHeader>
          <DialogPanel className="max-h-[70vh] overflow-y-auto">
            <ChatMarkdown text={changelog} cwd={undefined} />
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </>
  );
}

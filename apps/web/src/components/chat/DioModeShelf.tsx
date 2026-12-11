import { useEffect, useRef } from "react";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Switch } from "../ui/switch";
import {
  EMPTY_MESSAGE_IDS,
  EMPTY_READ_IDS,
  useDioModeStore,
  type DioModeSettings,
} from "./dioModeStore";

export const DIO_NEXT_UNREAD_EVENT = "t3dio:next-unread";

function DioToggle(props: {
  readonly label: string;
  readonly setting: keyof DioModeSettings;
  readonly checked: boolean;
}) {
  const setSetting = useDioModeStore((state) => state.setSetting);
  return (
    <label className="flex items-center justify-between gap-3 rounded-md px-1.5 py-1 text-xs text-sidebar-foreground hover:bg-sidebar-accent">
      {props.label}
      <Switch
        checked={props.checked}
        onCheckedChange={(checked) => setSetting(props.setting, Boolean(checked))}
      />
    </label>
  );
}

export function DioModeShelf(props: { readonly threadKey: string }) {
  const enabled = useDioModeStore((state) => state.enabled);
  const hideWork = useDioModeStore((state) => state.hideWork);
  const dimRead = useDioModeStore((state) => state.dimRead);
  const collapseRead = useDioModeStore((state) => state.collapseRead);
  const setSetting = useDioModeStore((state) => state.setSetting);
  const markAllRead = useDioModeStore((state) => state.markAllRead);
  const resetRead = useDioModeStore((state) => state.resetRead);
  const readIds = useDioModeStore(
    (state) => state.readByThread[props.threadKey] ?? EMPTY_READ_IDS,
  );
  const messageIds = useDioModeStore(
    (state) => state.messageIdsByThread[props.threadKey] ?? EMPTY_MESSAGE_IDS,
  );
  const readSet = new Set(readIds);
  const unreadIds = messageIds.filter((id) => !readSet.has(id));
  const nextUnreadCursor = useRef<string | null>(null);

  function goToNextUnread(): void {
    if (unreadIds.length === 0) return;
    const currentIndex = nextUnreadCursor.current ? unreadIds.indexOf(nextUnreadCursor.current) : -1;
    const target = unreadIds[(currentIndex + 1) % unreadIds.length];
    if (target === undefined) return;
    nextUnreadCursor.current = target;
    window.dispatchEvent(new CustomEvent(DIO_NEXT_UNREAD_EVENT, { detail: target }));
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (!event.altKey || event.key.toLowerCase() !== "w" || event.repeat) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest("input, textarea, [contenteditable]"))
      ) {
        return;
      }
      event.preventDefault();
      setSetting("hideWork", !hideWork);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hideWork, setSetting]);

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button size="icon-xs" variant="ghost-muted" aria-label="Dio Mode">
            <span aria-hidden="true">✦</span>
          </Button>
        }
      />
      <PopoverPopup align="end" className="w-64 p-2">
        <DioToggle label="Dio Mode" setting="enabled" checked={enabled} />
        {enabled ? (
          <div className="mt-1 flex flex-col gap-0.5 border-t border-border/70 pt-1">
            <DioToggle label="Hide work rows" setting="hideWork" checked={hideWork} />
            <DioToggle label="Dim read messages" setting="dimRead" checked={dimRead} />
            <DioToggle label="Collapse read messages" setting="collapseRead" checked={collapseRead} />
            <div className="mt-1 flex items-center justify-between gap-2 px-1.5 pt-1">
              <span className="text-xs text-muted-foreground">
                Unread {unreadIds.length}
              </span>
              <div className="flex items-center gap-1">
                <Button size="micro" variant="outline" onClick={() => markAllRead(props.threadKey)}>
                  Mark all read
                </Button>
                <Button size="micro" variant="ghost" onClick={() => resetRead(props.threadKey)}>
                  Reset read
                </Button>
              </div>
            </div>
            <div className="mt-1 flex justify-end px-1.5 pt-1">
              <Button
                size="micro"
                variant="outline"
                disabled={unreadIds.length === 0}
                onClick={goToNextUnread}
              >
                Next unread
              </Button>
            </div>
          </div>
        ) : null}
      </PopoverPopup>
    </Popover>
  );
}

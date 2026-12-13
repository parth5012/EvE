import { useEffect, useRef } from "react";

import { useZenModeStore } from "../zenModeStore";
import { useSidebar } from "./ui/sidebar";

const EDGE_WIDTH_PX = 10;

/**
 * Zen mode, like a browser's: the sidebar stays hidden and slides out when the
 * pointer reaches the left edge, then slides away when it leaves. Mounted inside
 * the SidebarProvider so it can read and set the sidebar's open state.
 */
export function ZenModeController() {
  const enabled = useZenModeStore((state) => state.enabled);
  const { open, setOpen, isMobile } = useSidebar();
  const openTimer = useRef<number | undefined>(undefined);
  const cancelOpen = () => {
    if (openTimer.current !== undefined) window.clearTimeout(openTimer.current);
    openTimer.current = undefined;
  };
  useEffect(() => cancelOpen, []);

  // Entering zen (or reloading with it on) hides the sidebar; leaving it is
  // handled by the Alt+Z shortcut, which opens the sidebar again.
  useEffect(() => {
    if (!isMobile && enabled) setOpen(false);
  }, [enabled, isMobile, setOpen]);

  // Leaving the revealed sidebar hides it again, after a short grace period so
  // brushing past a dialog or the resize handle does not snap it shut.
  useEffect(() => {
    if (!enabled || !open || isMobile) return;
    const sidebar = document.querySelector('[data-slot="sidebar"]');
    if (!(sidebar instanceof HTMLElement)) return;
    let timer: number | undefined;
    const cancel = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
    };
    const onPointerEnter = () => cancel();
    const onPointerLeave = (event: PointerEvent) => {
      // Ignore leaving into a floating surface attached to the sidebar.
      if (event.relatedTarget instanceof Node && sidebar.contains(event.relatedTarget)) return;
      cancel();
      timer = window.setTimeout(() => setOpen(false), 280);
    };
    sidebar.addEventListener("pointerenter", onPointerEnter);
    sidebar.addEventListener("pointerleave", onPointerLeave);
    return () => {
      cancel();
      sidebar.removeEventListener("pointerenter", onPointerEnter);
      sidebar.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [enabled, isMobile, open, setOpen]);

  if (!enabled || isMobile) return null;
  if (open) return null;
  return (
    <div
      aria-hidden="true"
      data-zen-edge=""
      className="fixed inset-y-0 left-0 z-50"
      style={{ width: EDGE_WIDTH_PX }}
      onPointerEnter={(event) => {
        // A short dwell keeps a pointer merely crossing the edge from popping the sidebar.
        if (event.pointerType === "touch") return;
        cancelOpen();
        openTimer.current = window.setTimeout(() => setOpen(true), 80);
      }}
      onPointerLeave={cancelOpen}
    />
  );
}

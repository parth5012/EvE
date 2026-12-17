import { useParams } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";

import { useZenModeStore } from "../zenModeStore";
import { selectThreadRightPanelState, useRightPanelStore } from "../rightPanelStore";
import { resolveThreadRouteRef } from "../threadRoutes";
import { useSidebar } from "./ui/sidebar";

const EDGE_WIDTH_PX = 10;
const HIDE_GRACE_MS = 280;
const OPEN_DWELL_MS = 80;

/**
 * Zen mode, like a browser's: both sidebars stay hidden and slide out when the
 * pointer reaches their edge, then slide away when it leaves. Mounted inside the
 * SidebarProvider so it can read and set the left sidebar's open state; the right
 * panel's state lives in the right panel store per thread.
 */
export function ZenModeController() {
  const enabled = useZenModeStore((state) => state.enabled);
  const { open: sidebarOpen, setOpen: setSidebarOpen, isMobile } = useSidebar();
  const params = useParams({ strict: false });
  const environmentId = params.environmentId;
  const threadId = params.threadId;
  // The params object is new every render; key the ref on its ids instead.
  const routeThreadRef = useMemo(
    () => resolveThreadRouteRef({ environmentId, threadId }),
    [environmentId, threadId],
  );
  const rightPanelOpen = useRightPanelStore((state) =>
    routeThreadRef === null
      ? false
      : selectThreadRightPanelState(state.byThreadKey, routeThreadRef).isOpen,
  );
  const openTimer = useRef<number | undefined>(undefined);
  const cancelOpen = () => {
    if (openTimer.current !== undefined) window.clearTimeout(openTimer.current);
    openTimer.current = undefined;
  };
  useEffect(() => cancelOpen, []);

  // Entering zen (or reloading with it on) hides the sidebars; leaving it is
  // handled by the Alt+Z shortcut, which opens the left sidebar again.
  useEffect(() => {
    if (!isMobile && enabled) setSidebarOpen(false);
  }, [enabled, isMobile, setSidebarOpen]);

  const wasEnabled = useRef(enabled);
  useEffect(() => {
    const turnedOn = enabled && !wasEnabled.current;
    wasEnabled.current = enabled;
    if (!turnedOn || isMobile || routeThreadRef === null) return;
    useRightPanelStore.getState().close(routeThreadRef);
  }, [enabled, isMobile, routeThreadRef]);

  // Leaving a revealed sidebar hides it again, after a short grace period so
  // brushing past a dialog or the resize handle does not snap it shut.
  useEffect(() => {
    if (!enabled || !sidebarOpen || isMobile) return;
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
      timer = window.setTimeout(() => setSidebarOpen(false), HIDE_GRACE_MS);
    };
    sidebar.addEventListener("pointerenter", onPointerEnter);
    sidebar.addEventListener("pointerleave", onPointerLeave);
    return () => {
      cancel();
      sidebar.removeEventListener("pointerenter", onPointerEnter);
      sidebar.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [enabled, isMobile, sidebarOpen, setSidebarOpen]);

  // The revealed right panel hides once the pointer moves back into the chat.
  useEffect(() => {
    if (!enabled || !rightPanelOpen || isMobile || routeThreadRef === null) return;
    const leftEdge = () =>
      document.querySelector("[data-right-panel-tabbar]")?.getBoundingClientRect().left ??
      window.innerWidth;
    let edge = leftEdge();
    let timer: number | undefined;
    const cancel = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
    };
    const onResize = () => {
      edge = leftEdge();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.clientX < edge - 24) {
        if (timer === undefined) {
          timer = window.setTimeout(() => {
            timer = undefined;
            useRightPanelStore.getState().close(routeThreadRef);
          }, HIDE_GRACE_MS);
        }
      } else {
        cancel();
      }
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("pointermove", onPointerMove);
    return () => {
      cancel();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("pointermove", onPointerMove);
    };
  }, [enabled, isMobile, rightPanelOpen, routeThreadRef]);

  if (!enabled || isMobile) return null;
  return (
    <>
      {sidebarOpen ? null : (
        <div
          aria-hidden="true"
          data-zen-edge=""
          className="fixed inset-y-0 left-0 z-50"
          style={{ width: EDGE_WIDTH_PX }}
          onPointerEnter={(event) => {
            // A short dwell keeps a pointer merely crossing the edge from popping the sidebar.
            if (event.pointerType === "touch") return;
            cancelOpen();
            openTimer.current = window.setTimeout(() => setSidebarOpen(true), OPEN_DWELL_MS);
          }}
          onPointerLeave={cancelOpen}
        />
      )}
      {routeThreadRef !== null && !rightPanelOpen ? (
        <div
          aria-hidden="true"
          data-zen-edge="right"
          className="fixed inset-y-0 right-0 z-50"
          style={{ width: EDGE_WIDTH_PX }}
          onPointerEnter={(event) => {
            if (event.pointerType === "touch") return;
            cancelOpen();
            openTimer.current = window.setTimeout(
              () => useRightPanelStore.getState().show(routeThreadRef),
              OPEN_DWELL_MS,
            );
          }}
          onPointerLeave={cancelOpen}
        />
      ) : null}
    </>
  );
}

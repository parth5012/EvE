import { useGT } from "gt-react";

import { cn, isMacPlatform } from "../lib/utils";
import { SharedTooltipTrigger } from "./ui/shared-tooltip";

type DesktopBridge = NonNullable<Window["desktopBridge"]>;
type MinimizableDesktopBridge = DesktopBridge & {
  minimizeWindow?: () => unknown;
};

const BUTTON_CLASS =
  "pointer-events-auto flex size-[12px] shrink-0 items-center justify-center rounded-full border-0 p-0 [-webkit-app-region:no-drag] outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const GLYPH_CLASS = "size-[7px] shrink-0 text-transparent group-hover/traffic-lights:text-black/45";

/** Platform reported by the desktop shell, or the browser's platform outside Electron. */
export function desktopBridgePlatform(bridge: Window["desktopBridge"]): string {
  if (!bridge) return typeof navigator === "undefined" ? "" : navigator.platform;
  try {
    const platform = bridge.getClientPlatform?.();
    if (typeof platform === "string" && platform.length > 0) return platform;
  } catch {
    // Fall back to the browser platform when the bridge cannot answer.
  }
  return typeof navigator === "undefined" ? "" : navigator.platform;
}

export function isMacDesktopPlatform(platform: string): boolean {
  return platform.toLowerCase() === "darwin" || isMacPlatform(platform);
}

function ControlGlyph({ kind }: { readonly kind: "close" | "minimize" | "maximize" }) {
  if (kind === "close") {
    return (
      <svg aria-hidden="true" className={GLYPH_CLASS} fill="none" viewBox="0 0 16 16">
        <path
          d="M11.5 4.5L4.5 11.5"
          stroke="currentColor"
          strokeLinecap="square"
          strokeLinejoin="round"
          strokeWidth="1.2"
        />
        <path
          d="M4.5 4.5L11.5 11.5"
          stroke="currentColor"
          strokeLinecap="square"
          strokeLinejoin="round"
          strokeWidth="1.2"
        />
      </svg>
    );
  }
  if (kind === "minimize") {
    return (
      <svg aria-hidden="true" className={GLYPH_CLASS} fill="none" viewBox="0 0 16 16">
        <path d="M4 8H12" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" className={GLYPH_CLASS} fill="none" viewBox="0 0 16 16">
      <path d="M11.5 4.5H4.5V11.5H11.5V4.5Z" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

/**
 * macOS-style traffic lights for Windows and Linux desktop builds, which draw their native
 * caption buttons on the right. The red dot closes the window, the yellow dot minimizes when
 * the desktop bridge exposes `minimizeWindow`, and the green dot enters full screen.
 */
export function TrafficLightControls({ bridge }: { readonly bridge: DesktopBridge }) {
  const gt = useGT();
  const minimizeWindow = (bridge as MinimizableDesktopBridge).minimizeWindow;
  const minimizeSupported = typeof minimizeWindow === "function";
  const closeLabel = gt`Close window`;
  const minimizeLabel = minimizeSupported
    ? gt`Minimize window`
    : gt`Minimize window (unavailable)`;
  const fullscreenLabel = gt`Enter full screen`;

  const closeWindow = () => {
    window.close();
  };

  const minimize = () => {
    if (!minimizeWindow) return;
    try {
      void Promise.resolve(minimizeWindow.call(bridge)).catch(() => undefined);
    } catch {
      // A failed minimize leaves the window where it is.
    }
  };

  const enterFullscreen = () => {
    try {
      const request = document.documentElement.requestFullscreen;
      if (typeof request !== "function") return;
      void Promise.resolve(request.call(document.documentElement)).catch(() => undefined);
    } catch {
      // Full screen is best-effort when the runtime refuses the request.
    }
  };

  return (
    <div
      className="pointer-events-none fixed left-[16px] top-[var(--workspace-controls-top)] z-[135] flex h-[var(--workspace-topbar-height)] items-center"
      data-traffic-lights=""
    >
      <div className="group/traffic-lights flex items-center gap-[8px]">
        <SharedTooltipTrigger
          render={
            <button
              aria-label={closeLabel}
              className={cn(BUTTON_CLASS, "cursor-pointer bg-[#ff5f57]")}
              onClick={closeWindow}
              type="button"
            />
          }
          label={closeLabel}
          side="bottom"
        >
          <ControlGlyph kind="close" />
        </SharedTooltipTrigger>
        <SharedTooltipTrigger
          render={
            <button
              aria-disabled={minimizeSupported ? undefined : true}
              aria-label={minimizeLabel}
              className={cn(
                BUTTON_CLASS,
                "bg-[#febc2e]",
                minimizeSupported ? "cursor-pointer" : "cursor-default opacity-60",
              )}
              onClick={(event) => {
                if (!minimizeSupported) {
                  event.preventDefault();
                  event.stopPropagation();
                  return;
                }
                minimize();
              }}
              type="button"
            />
          }
          label={minimizeLabel}
          side="bottom"
        >
          <ControlGlyph kind="minimize" />
        </SharedTooltipTrigger>
        <SharedTooltipTrigger
          render={
            <button
              aria-label={fullscreenLabel}
              className={cn(BUTTON_CLASS, "cursor-pointer bg-[#28c840]")}
              onClick={enterFullscreen}
              type="button"
            />
          }
          label={fullscreenLabel}
          side="bottom"
        >
          <ControlGlyph kind="maximize" />
        </SharedTooltipTrigger>
      </div>
    </div>
  );
}

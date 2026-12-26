import { page, userEvent } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";

import "~/index.css";

import { act, render, stubGlobal } from "../../test/render";
import { SidebarFooter, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "./ui/sidebar";
import { SharedTooltipProvider } from "./ui/shared-tooltip";
import { __setClientSettingsForTests } from "../hooks/useSettings";

vi.mock(import("../state/server"), async (original) => {
  const actual = await original();
  const { Atom } = await import("effect/reactivity");
  const { compileResolvedKeybindingsConfig } = await import("@t3tools/shared/keybindings");
  const keybindings = compileResolvedKeybindingsConfig([
    { key: "mod+b", command: "sidebar.toggle", when: "!terminalFocus" },
  ]);
  return { ...actual, primaryServerKeybindingsAtom: Atom.make(keybindings) };
});
// The thread list needs live environments; the shortcut lives in the shell around it.
vi.mock(import("./Sidebar"), () => ({ default: (() => null) as never }));

import { AppSidebarLayout } from "./AppSidebarLayout";

describe("sidebar toggle shortcut", () => {
  it("leaves the key to a focused terminal when its rule excludes terminalFocus", async () => {
    await page.viewport(1280, 800);
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
    await using screen = await render(
      <AppSidebarLayout>
        <div data-terminal-owner="drawer">
          <textarea aria-label="Terminal input" />
        </div>
        <button type="button">Outside</button>
      </AppSidebarLayout>,
    );
    const wrapper = screen.container.querySelector('[data-slot="sidebar-wrapper"]')!;

    await userEvent.click(screen.getByRole("textbox", { name: "Terminal input" }));
    await userEvent.keyboard("{Control>}b{/Control}");
    expect(wrapper.getAttribute("data-sidebar-state")).toBe("expanded");

    await userEvent.click(screen.getByRole("button", { name: "Outside" }));
    await userEvent.keyboard("{Control>}b{/Control}");
    await vi.waitFor(() => expect(wrapper.getAttribute("data-sidebar-state")).toBe("collapsed"));
  });

  it("aligns the sidebar toggle icon with the sidebar icon column on Linux", async () => {
    await page.viewport(1280, 800);
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
    document.documentElement.classList.add("wco");
    const previousFontSize = document.documentElement.style.fontSize;
    try {
      await using screen = await render(
        <AppSidebarLayout>
          <div className="fixed bottom-0 left-0 w-64">
            <SidebarFooter>
              <SidebarMenu className="flex-row items-center">
                <SidebarMenuItem>
                  <SidebarMenuButton aria-label="Settings" size="icon">
                    <svg className="size-4" data-testid="footer-icon" />
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarFooter>
          </div>
        </AppSidebarLayout>,
      );

      const triggerIcon = screen.container.querySelector<SVGElement>(
        '[data-sidebar="trigger"] svg',
      )!;
      const footerIcon = screen.container.querySelector<SVGElement>('[data-testid="footer-icon"]')!;

      for (const fontSize of [16, 18]) {
        document.documentElement.style.fontSize = `${fontSize}px`;
        await vi.waitFor(() => {
          const triggerRect = triggerIcon.getBoundingClientRect();
          const footerRect = footerIcon.getBoundingClientRect();
          expect(triggerRect.left + triggerRect.width / 2).toBeCloseTo(
            footerRect.left + footerRect.width / 2,
            1,
          );
        });
      }

      document.documentElement.style.fontSize = "16px";
      await page.viewport(375, 800);
      await vi.waitFor(() => {
        const mobileTriggerRect = triggerIcon.getBoundingClientRect();
        const mobileFooterRect = footerIcon.getBoundingClientRect();
        expect(mobileTriggerRect.left + mobileTriggerRect.width / 2).toBeCloseTo(
          mobileFooterRect.left + mobileFooterRect.width / 2,
          1,
        );
      });
    } finally {
      document.documentElement.classList.remove("wco");
      document.documentElement.style.fontSize = previousFontSize;
    }
  });
});

// regression: #19079
it("disables macOS window dragging in native fullscreen and restores it on exit", async () => {
  using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
  let setFullscreen: (fullscreen: boolean) => void;
  using _bridge = stubGlobal("desktopBridge", {
    getWindowFullscreenState: () => true,
    onWindowFullscreenStateChange: (listener: (fullscreen: boolean) => void) => {
      setFullscreen = listener;
      return () => {};
    },
    onMenuAction: () => () => {},
  });
  await using screen = await render(
    <AppSidebarLayout>
      <header className="drag-region" />
    </AppSidebarLayout>,
  );
  const titlebar = screen.getByRole("banner").element();
  const region = () => getComputedStyle(titlebar).getPropertyValue("-webkit-app-region");
  expect(region()).not.toBe("drag");
  await act(() => setFullscreen(false));
  expect(region()).toBe("drag");
});

it("leaves Pull requests on plain Escape, not on Shift+Escape or a dialog's Escape", async () => {
  await page.viewport(1280, 800);
  const layout = (dialog: boolean) => (
    <AppSidebarLayout>
      <button type="button">Outside</button>
      {dialog && (
        <div role="dialog" aria-modal="true">
          <button type="button">Inside</button>
        </div>
      )}
    </AppSidebarLayout>
  );
  await using screen = await render(layout(true), { router: "/pull-requests" });
  const router = screen.router!;
  using navigate = vi.spyOn(router, "navigate");

  await userEvent.click(screen.getByRole("button", { name: "Inside" }));
  await userEvent.keyboard("{Escape}");
  expect(navigate).not.toHaveBeenCalled();

  await screen.rerender(layout(false));
  await userEvent.click(screen.getByRole("button", { name: "Outside" }));
  await userEvent.keyboard("{Shift>}{Escape}{/Shift}");
  expect(navigate).not.toHaveBeenCalled();

  await userEvent.keyboard("{Escape}");
  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/"));
});

function desktopBridgeStub(overrides: Record<string, unknown> = {}) {
  return {
    getClientPlatform: () => "linux",
    getWindowFullscreenState: () => false,
    onWindowFullscreenStateChange: () => () => {},
    onMenuAction: () => () => {},
    ...overrides,
  };
}

describe("custom traffic-light window controls", () => {
  it("shows Sonora-style traffic lights with a left inset on a non-macOS desktop bridge", async () => {
    await page.viewport(1280, 800);
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    using _bridge = stubGlobal(
      "desktopBridge",
      desktopBridgeStub({ getClientPlatform: () => "win32" }),
    );
    await using screen = await render(
      <AppSidebarLayout>
        <div />
      </AppSidebarLayout>,
    );

    const wrapper = screen.container.querySelector<HTMLElement>('[data-slot="sidebar-wrapper"]')!;
    const lights = screen.container.querySelector<HTMLElement>("[data-traffic-lights]");
    expect(lights).not.toBeNull();
    expect(wrapper.style.getPropertyValue("--workspace-controls-left")).toBe("90px");
    expect(lights!.getBoundingClientRect().left).toBeCloseTo(16, 1);

    const buttons = [...lights!.querySelectorAll<HTMLButtonElement>("button")];
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Close window",
      "Minimize window (unavailable)",
      "Enter full screen",
    ]);
    expect(buttons[1]!.getAttribute("aria-disabled")).toBe("true");
    expect(getComputedStyle(buttons[0]!).backgroundColor).toBe("rgb(255, 95, 87)");
    expect(getComputedStyle(buttons[1]!).backgroundColor).toBe("rgb(254, 188, 46)");
    expect(getComputedStyle(buttons[2]!).backgroundColor).toBe("rgb(40, 200, 64)");

    const rects = buttons.map((button) => button.getBoundingClientRect());
    for (const rect of rects) {
      expect(rect.width).toBeCloseTo(12, 1);
      expect(rect.height).toBeCloseTo(12, 1);
    }
    expect(rects[1]!.left - rects[0]!.right).toBeCloseTo(8, 1);
    expect(rects[2]!.left - rects[1]!.right).toBeCloseTo(8, 1);

    const glyph = buttons[0]!.querySelector("svg")!;
    expect(glyph.getBoundingClientRect().width).toBeCloseTo(7, 1);
    const hiddenColor = getComputedStyle(glyph).color;
    expect(hiddenColor).toBe("rgba(0, 0, 0, 0)");
    await userEvent.hover(buttons[0]!);
    await vi.waitFor(() => expect(getComputedStyle(glyph).color).not.toBe(hiddenColor));
  });

  it("keeps custom traffic lights off in browsers and on a darwin desktop bridge", async () => {
    await page.viewport(1280, 800);
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
    {
      await using browser = await render(
        <AppSidebarLayout>
          <div />
        </AppSidebarLayout>,
      );
      expect(browser.container.querySelector("[data-traffic-lights]")).toBeNull();
      expect(
        browser.container
          .querySelector<HTMLElement>('[data-slot="sidebar-wrapper"]')!
          .style.getPropertyValue("--workspace-controls-left"),
      ).toBe("");
    }

    using _bridge = stubGlobal(
      "desktopBridge",
      desktopBridgeStub({ getClientPlatform: () => "darwin" }),
    );
    await using mac = await render(
      <AppSidebarLayout>
        <div />
      </AppSidebarLayout>,
    );
    expect(mac.container.querySelector("[data-traffic-lights]")).toBeNull();
    expect(
      mac.container
        .querySelector<HTMLElement>('[data-slot="sidebar-wrapper"]')!
        .style.getPropertyValue("--workspace-controls-left"),
    ).toBe("var(--desktop-window-controls-inset, 90px)");
  });

  it("closes the window, enters full screen and explains unavailable minimize", async () => {
    await page.viewport(1280, 800);
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
    using _bridge = stubGlobal("desktopBridge", desktopBridgeStub());
    using closeSpy = vi.spyOn(window, "close").mockImplementation(() => {});
    using fullscreenSpy = vi
      .spyOn(document.documentElement, "requestFullscreen")
      .mockResolvedValue(undefined);
    await using screen = await render(
      <SharedTooltipProvider>
        <AppSidebarLayout>
          <div />
        </AppSidebarLayout>
      </SharedTooltipProvider>,
    );

    const minimize = screen.getByRole("button", { name: "Minimize window (unavailable)" });
    await userEvent.hover(minimize);
    await expect.element(page.getByText("Minimize window (unavailable)")).toBeVisible();
    minimize.element().dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(minimize.element().getAttribute("aria-disabled")).toBe("true");
    expect(closeSpy).not.toHaveBeenCalled();
    expect(fullscreenSpy).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Close window" }));
    expect(closeSpy).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Enter full screen" }));
    expect(fullscreenSpy).toHaveBeenCalledOnce();
    expect(fullscreenSpy.mock.instances[0]).toBe(document.documentElement);
  });

  it("calls the desktop bridge minimize method when it is available", async () => {
    await page.viewport(1280, 800);
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Win32");
    const minimizeWindow = vi.fn(async () => undefined);
    using _bridge = stubGlobal(
      "desktopBridge",
      desktopBridgeStub({ minimizeWindow }),
    );
    await using screen = await render(
      <AppSidebarLayout>
        <div />
      </AppSidebarLayout>,
    );

    const minimize = screen.getByRole("button", { name: "Minimize window" });
    expect(minimize.element().getAttribute("aria-disabled")).toBeNull();
    await userEvent.click(minimize);
    await vi.waitFor(() => expect(minimizeWindow).toHaveBeenCalledOnce());
  });

  it("hides custom traffic lights in native fullscreen and restores the inset after exit", async () => {
    await page.viewport(1280, 800);
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
    let setFullscreen!: (fullscreen: boolean) => void;
    using _bridge = stubGlobal(
      "desktopBridge",
      desktopBridgeStub({
        onWindowFullscreenStateChange: (listener: (fullscreen: boolean) => void) => {
          setFullscreen = listener;
          return () => {};
        },
      }),
    );
    await using screen = await render(
      <AppSidebarLayout>
        <div />
      </AppSidebarLayout>,
    );

    const wrapper = screen.container.querySelector<HTMLElement>('[data-slot="sidebar-wrapper"]')!;
    expect(screen.container.querySelector("[data-traffic-lights]")).not.toBeNull();
    expect(wrapper.style.getPropertyValue("--workspace-controls-left")).toBe("90px");

    await act(() => setFullscreen(true));
    expect(screen.container.querySelector("[data-traffic-lights]")).toBeNull();
    expect(wrapper.hasAttribute("data-window-fullscreen")).toBe(true);
    expect(wrapper.style.getPropertyValue("--workspace-controls-left")).toBe("");

    await act(() => setFullscreen(false));
    expect(screen.container.querySelector("[data-traffic-lights]")).not.toBeNull();
    expect(wrapper.hasAttribute("data-window-fullscreen")).toBe(false);
    expect(wrapper.style.getPropertyValue("--workspace-controls-left")).toBe("90px");
  });
});

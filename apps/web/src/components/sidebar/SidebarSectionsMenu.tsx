import { SlidersHorizontalIcon } from "lucide-react";

import {
  useSidebarSectionPrefs,
} from "../../sidebarSectionPrefs";
import type { HideableSidebarSection } from "../../sidebarSectionPrefs.logic";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";

const LABELS: Record<HideableSidebarSection, string> = {
  working: "Working",
  snoozed: "Snoozed",
  settled: "Settled",
};

/** Lets a person hide the Working or Snoozed shelf from the sidebar entirely. */
export function SidebarSectionsMenu() {
  const hidden = useSidebarSectionPrefs((state) => state.hidden);
  const toggle = useSidebarSectionPrefs((state) => state.toggle);
  return (
    <div className="flex items-center px-1 pb-0.5">
      <Popover>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label="Sidebar sections"
              className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-sidebar-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              <SlidersHorizontalIcon aria-hidden className="size-3" />
              Sections
              {hidden.length > 0 ? (
                <span className="rounded-full bg-sidebar-accent px-1 text-[9px] text-sidebar-foreground">
                  {hidden.length} hidden
                </span>
              ) : null}
            </button>
          }
        />
        <PopoverPopup align="start" side="top" className="w-44 p-2">
          <p className="px-1 pb-1 text-[10px] font-medium text-muted-foreground">Show shelves</p>
          {(Object.keys(LABELS) as HideableSidebarSection[]).map((section) => (
            <label
              key={section}
              className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-[11px] text-foreground hover:bg-accent"
            >
              <input
                type="checkbox"
                checked={!hidden.includes(section)}
                onChange={() => toggle(section)}
                className="size-3 accent-current"
              />
              {LABELS[section]}
            </label>
          ))}
        </PopoverPopup>
      </Popover>
    </div>
  );
}

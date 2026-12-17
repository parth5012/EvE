import { useEffect, useRef } from "react";
import { SlidersHorizontalIcon } from "lucide-react";

import { useComposerTemplatePrefs, MAX_TEMPLATE_PILLS } from "../../composerTemplatePrefs";
import { usePromptLibraryStore } from "../../promptLibraryStore";
import { visibleTemplateEntries } from "../composerTemplates.logic";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";

/**
 * Small pills under the composer for the saved Prompt Library entries.
 * The sliders button chooses which entries show and how many.
 * Alt+P focuses the first pill; arrows move between them, Enter inserts,
 * Escape returns focus without inserting.
 */
export function ComposerPromptTemplates(props: {
  readonly onInsert: (text: string) => void;
}) {
  const entries = usePromptLibraryStore((state) => state.entries);
  const maxPills = useComposerTemplatePrefs((state) => state.maxPills);
  const hiddenIds = useComposerTemplatePrefs((state) => state.hiddenIds);
  const setMaxPills = useComposerTemplatePrefs((state) => state.setMaxPills);
  const toggleHidden = useComposerTemplatePrefs((state) => state.toggleHidden);
  const pills = visibleTemplateEntries(entries, { maxPills, hiddenIds });
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (pills.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.key.toLowerCase() !== "p" || event.repeat) return;
      if (event.defaultPrevented) return;
      const target = event.target;
      // Let other text fields keep their own Alt+P; the composer itself is fine.
      if (target instanceof HTMLElement && target.closest("input, textarea") !== null) {
        return;
      }
      event.preventDefault();
      buttonRefs.current[0]?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pills.length]);

  if (entries.length === 0) return null;
  return (
    <div
      data-composer-prompt-templates=""
      className="flex min-w-0 flex-wrap items-center gap-1 px-2 pb-1"
    >
      {pills.map((entry, index) => (
        <button
          key={entry.id}
          type="button"
          ref={(node) => {
            buttonRefs.current[index] = node;
          }}
          aria-label={`Insert template ${entry.title} (Alt+P)`}
          onClick={() => props.onInsert(entry.text)}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
              event.preventDefault();
              const next =
                (index + (event.key === "ArrowRight" ? 1 : -1) + pills.length) % pills.length;
              buttonRefs.current[next]?.focus();
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          className="max-w-40 truncate rounded-full border border-border/70 px-2 py-0.5 text-[10.5px] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {entry.title}
        </button>
      ))}
      <Popover>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label="Choose prompt templates"
              className="rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <SlidersHorizontalIcon aria-hidden className="size-3" />
            </button>
          }
        />
        <PopoverPopup align="start" side="top" className="w-64 p-2">
          <label className="flex items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
            Shown
            <input
              type="number"
              min={0}
              max={MAX_TEMPLATE_PILLS}
              value={maxPills}
              aria-label="Number of prompt pills"
              onChange={(event) => setMaxPills(Number(event.target.value))}
              className="h-6 w-14 rounded border border-border/70 bg-transparent px-1.5 text-right text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <div className="mt-1 flex max-h-56 flex-col gap-px overflow-y-auto border-t border-border/60 pt-1">
            {entries.map((entry) => {
              const shown = !hiddenIds.includes(entry.id);
              return (
                <label
                  key={entry.id}
                  className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-[11px] text-foreground hover:bg-accent"
                >
                  <input
                    type="checkbox"
                    checked={shown}
                    onChange={() => toggleHidden(entry.id)}
                    className="size-3 accent-current"
                  />
                  <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                </label>
              );
            })}
          </div>
        </PopoverPopup>
      </Popover>
    </div>
  );
}

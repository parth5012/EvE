import { useEffect, useRef } from "react";

import { usePromptLibraryStore } from "../../promptLibraryStore";

const MAX_PILLS = 6;

/**
 * Small pills under the composer for the saved Prompt Library entries.
 * Alt+P focuses the first pill; arrows move between them, Enter inserts,
 * Escape returns focus without inserting.
 */
export function ComposerPromptTemplates(props: {
  readonly onInsert: (text: string) => void;
}) {
  const entries = usePromptLibraryStore((state) => state.entries);
  const pills = entries.slice(0, MAX_PILLS);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (pills.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.key.toLowerCase() !== "p" || event.repeat) return;
      if (event.defaultPrevented) return;
      const target = event.target;
      // Let other text fields keep their own Alt+P; the composer itself is fine.
      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea") !== null
      ) {
        return;
      }
      event.preventDefault();
      buttonRefs.current[0]?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pills.length]);

  if (pills.length === 0) return null;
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
    </div>
  );
}

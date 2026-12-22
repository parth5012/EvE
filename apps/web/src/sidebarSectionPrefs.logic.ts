/** The sidebar shelves a person may hide completely. */
export type HideableSidebarSection = "working" | "snoozed" | "settled";
const HIDEABLE: ReadonlyArray<HideableSidebarSection> = ["working", "snoozed", "settled"];

export function parseHiddenSections(raw: string | null): ReadonlyArray<HideableSidebarSection> {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is HideableSidebarSection =>
      HIDEABLE.includes(entry as HideableSidebarSection),
    );
  } catch {
    return [];
  }
}

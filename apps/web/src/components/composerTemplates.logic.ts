/** The entries a pill row shows: not hidden, capped at the chosen count. */
export function visibleTemplateEntries<T extends { readonly id: string }>(
  entries: ReadonlyArray<T>,
  prefs: { readonly maxPills: number; readonly hiddenIds: ReadonlyArray<string> },
): ReadonlyArray<T> {
  const hidden = new Set(prefs.hiddenIds);
  return entries.filter((entry) => !hidden.has(entry.id)).slice(0, Math.max(0, prefs.maxPills));
}

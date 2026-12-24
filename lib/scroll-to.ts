/** Jumping to an element that the URL points to (browser only). */

/**
 * False if the element isn't on the page (e.g. filtered out). Not getElementById:
 * Next keeps earlier pages in the document, hidden, and those can have the same one.
 */
export function scrollToId(id: string): boolean {
  const el = [...document.querySelectorAll(`[id="${CSS.escape(id)}"]`)].find((e) => e.getClientRects().length > 0);
  el?.scrollIntoView({ block: "start" });
  return el !== undefined;
}

/**
 * Identifies the visit: new for every link followed, the same again after
 * back / forward. Empty in browsers without the Navigation API.
 */
export function visitKey(): string {
  const { navigation } = window as { navigation?: { currentEntry?: { key: string } | null } };
  return navigation?.currentEntry?.key ?? "";
}

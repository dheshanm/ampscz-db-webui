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
 * Scrolls to the first of the elements (in document order), unless one of them can be seen already.
 * `top`: y below which nothing covers the page. Where it stops is up to their scroll margins.
 */
export function revealFirst(all: HTMLElement[], top: number) {
  // Not those in a closed <details>
  const els = all.filter((e) => e.getClientRects().length > 0);
  const inView = (el: HTMLElement) => {
    const box = el.getBoundingClientRect();
    return box.top >= top && box.bottom <= window.innerHeight;
  };
  if (els.length === 0 || els.some(inView)) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  els[0].scrollIntoView({ block: "nearest", behavior: still ? "instant" : "smooth" });
}

/**
 * Identifies the visit: new for every link followed, the same again after
 * back / forward. Empty in browsers without the Navigation API.
 */
export function visitKey(): string {
  const { navigation } = window as { navigation?: { currentEntry?: { key: string } | null } };
  return navigation?.currentEntry?.key ?? "";
}

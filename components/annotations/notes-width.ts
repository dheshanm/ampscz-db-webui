/** Width of the notes beside the page in pixels, remembered in this browser. */
const STORAGE_KEY = "notes-panel-width";
export const DEFAULT_WIDTH = 384;
export const MIN_WIDTH = 320;

/** Only in the browser. */
export function savedWidth(): number {
  try {
    const width = Number(localStorage.getItem(STORAGE_KEY));
    return width >= MIN_WIDTH ? width : DEFAULT_WIDTH;
  } catch {
    return DEFAULT_WIDTH;
  }
}

export function saveWidth(width: number) {
  try {
    localStorage.setItem(STORAGE_KEY, `${Math.round(width)}`);
  } catch {
    // Storage is blocked: it holds until the page is reloaded.
  }
}

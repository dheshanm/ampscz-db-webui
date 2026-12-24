/** Shared by the server and client components, so not in the client file `linked-row.tsx`. */

/** Element id of a drug's row. Keys can contain spaces, ids can't. */
export const rowId = (key: string) => `drug-${encodeURIComponent(key)}`;

/** Clears the app header, the tabs, the filters (on several lines below xl) and the header of the table (sticky from xl on). */
export const ROW_SCROLL_MARGIN = "scroll-mt-57 xl:scroll-mt-49";

/** The row that the URL points to. An outline: a ring (box shadow) isn't drawn on rows with collapsed borders. */
export const LINKED_ROW = "bg-primary/5 outline-2 -outline-offset-2 outline-primary/60";

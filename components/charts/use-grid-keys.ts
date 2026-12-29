import { type KeyboardEvent, useRef, useState } from "react";

const MOVES: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** A grid as one tab stop: arrow keys move between its cells. */
export function useGridKeys<T extends HTMLElement = HTMLTableElement>(rows: number, cols: number) {
  const table = useRef<T>(null);
  const [active, setActive] = useState<[number, number]>([0, 0]);
  // The grid can shrink.
  const row = Math.min(active[0], rows - 1);
  const col = Math.min(active[1], cols - 1);

  return {
    table,
    row,
    col,
    /** On the key presses of `table`, the element around the cells. */
    move: (e: KeyboardEvent) => {
      const step = MOVES[e.key];
      if (!step) return;
      e.preventDefault();
      const r = Math.max(0, Math.min(rows - 1, row + step[0]));
      const c = Math.max(0, Math.min(cols - 1, col + step[1]));
      setActive([r, c]);
      table.current?.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`)?.focus();
    },
    /** For the element of each cell that takes the focus. */
    cellProps: (r: number, c: number) => ({
      "data-cell": `${r}-${c}`,
      tabIndex: r === row && c === col ? 0 : -1,
      onFocus: () => setActive([r, c]),
    }),
  };
}

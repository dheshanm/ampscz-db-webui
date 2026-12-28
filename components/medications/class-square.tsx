import type { ClassFamily } from "@/lib/medications";
import { hatch } from "./gaps";

export const SQUARE = "mr-1 inline-block size-2.5 shrink-0 rounded-sm";

/** As CSS `background`. Hatched sets unknown medications apart from the other grey class. */
export const squareFill = ({ key, color }: ClassFamily) => (key === "unknown" ? hatch(color) : color);

/** Colour of a medication class, in front of a name. Its name has to be near: colour alone says nothing. */
export function ClassSquare({ family }: { family: ClassFamily }) {
  return <span className={SQUARE} style={{ background: squareFill(family) }} aria-hidden />;
}

/**
 * Child of a positioned bar (h-3.5) that makes it easier to hit: 24px tall, and wider by `left` and
 * `right` px. One more on the right, by which bars are drawn short of their end.
 */
export const HitArea = ({ left, right }: { left: number; right: number }) => (
  <span className="absolute -inset-y-[5px]" style={{ left: -left, right: -right - 1 }} aria-hidden />
);

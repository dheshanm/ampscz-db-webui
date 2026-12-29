/** A count against a cutoff, as a half ring with one segment per item. Plain SVG: it is there before any script runs. */

const COLOR = "var(--viz-1)";
const WIDTH = 132;
const HEIGHT = 76;
const CENTER = { x: WIDTH / 2, y: 70 };
const OUTER = 54;
const INNER = 42;
/** Between two segments, in px. */
const GAP = 2;

/** Rounded, so that server and browser render the same text. */
const at = (radius: number, angle: number) =>
  `${(CENTER.x - radius * Math.cos(angle)).toFixed(2)} ${(CENTER.y - radius * Math.sin(angle)).toFixed(2)}`;

/** Angles from the left end (0) to the right end (π). */
function segment(from: number, to: number): string {
  const [o, i] = [GAP / 2 / OUTER, GAP / 2 / INNER];
  return `M${at(OUTER, from + o)} A${OUTER} ${OUTER} 0 0 1 ${at(OUTER, to - o)} L${at(INNER, to - i)} A${INNER} ${INNER} 0 0 0 ${at(INNER, from + i)}Z`;
}

export function CriteriaGauge({
  n,
  of,
  needed,
  pale,
}: {
  n: number;
  of: number;
  /** Marked by a line on the ring. */
  needed: number;
  /** Light with an outline: not the current state. */
  pale?: boolean;
}) {
  const step = Math.PI / of;
  const cutoff = needed * step;
  const [x, y] = at(OUTER + 11, cutoff).split(" ");
  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`${n} of ${of}, needs ${needed}`}
    >
      {Array.from({ length: of }, (_, i) => (
        <path
          key={i}
          d={segment(i * step, (i + 1) * step)}
          strokeWidth={1}
          style={
            i >= n
              ? { fill: "color-mix(in oklab, var(--foreground) 9%, transparent)" }
              : { fill: pale ? `color-mix(in oklab, ${COLOR} 25%, transparent)` : COLOR, stroke: COLOR }
          }
        />
      ))}
      <path d={`M${at(INNER - 3, cutoff)} L${at(OUTER + 4, cutoff)}`} className="stroke-foreground" strokeWidth={2} />
      <text x={x} y={y} dy="0.35em" textAnchor="middle" className="fill-muted-foreground text-[10px] tabular-nums">
        {needed}
      </text>
      <text x={CENTER.x} y={CENTER.y - 4} textAnchor="middle" className="fill-foreground text-xl font-semibold tabular-nums">
        {n}
        <tspan className="fill-muted-foreground text-[11px] font-normal"> of {of}</tspan>
      </text>
    </svg>
  );
}

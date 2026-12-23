import { colour, type Kind } from "../domain/kind.ts";

// glyph colours no token carries: white, and the dark text colour on amber
const ON_DEEP = "#fff";
const ON_AMBER = "#1D1B1C";

const QUESTION = "M22 22a6 6 0 1 1 8 5.6c-1.5.7-2 1.6-2 3.4M28 38h.01";

// outline: a path, or the radius of a circle
type Mark = { outline: string | number; edge: number; sign: string; ink: string; width: number };
const MARKS: Record<Exclude<Kind, "limited" | "no-data">, Mark> = {
  high: { outline: "M28 5 53 49H3Z", edge: 4, sign: "M28 20v14M28 41h.01", ink: ON_DEEP, width: 5 },
  medium: {
    outline: "M28 4 52 28 28 52 4 28Z",
    edge: 3,
    sign: "M19 24h18M19 32h18",
    ink: ON_AMBER,
    width: 4,
  },
  low: { outline: 24, edge: 0, sign: "m18 24 10 10 10-10", ink: ON_DEEP, width: 5 },
};

export function TierMark({ kind, className = "size-14" }: { kind: Kind; className?: string }) {
  const c = colour(kind);
  const thin = kind === "limited" || kind === "no-data";
  const { outline, edge, sign, ink, width }: Mark = thin
    ? { outline: 23, edge: 3, sign: QUESTION, ink: c, width: 4 }
    : MARKS[kind];
  const body = {
    fill: thin ? "var(--surface-container-lowest)" : c,
    stroke: c,
    strokeWidth: edge,
    strokeDasharray: thin ? "5 4" : undefined,
  };
  return (
    <svg
      viewBox="0 0 56 56"
      className={`flex-none ${className}`}
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {typeof outline === "string" ? (
        <path d={outline} {...body} />
      ) : (
        <circle cx="28" cy="28" r={outline} {...body} />
      )}
      <path d={sign} stroke={ink} strokeWidth={width} strokeLinecap="round" fill="none" />
    </svg>
  );
}

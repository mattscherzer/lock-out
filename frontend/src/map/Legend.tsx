import { Palette } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { STRINGS } from "../strings.ts";
import { PaletteToggle } from "./PaletteToggle.tsx";

const S = STRINGS.legend;
// Whole class strings so Tailwind can see them.
const FILL = "bg-[color-mix(in_srgb,var(--c)_calc(var(--map-fill-light)*100%),transparent)]";
const HATCH =
  "border-dashed bg-[repeating-linear-gradient(45deg,var(--c)_0_var(--hatch-line),transparent_var(--hatch-line)_var(--hatch-pitch))]";
const ITEMS = [
  [S.low, "low", FILL],
  [S.medium, "medium", FILL],
  [S.high, "high", FILL],
  [S.limited, "no-data", HATCH],
];

// The palette toggle takes its own row under a divider; w-0 min-w-full wraps it without widening the legend.
const STACKED = {
  row: "mt-1 flex w-0 min-w-full items-center border-0 border-t border-solid border-outline-variant pt-2",
  toggle: "w-full flex-row-reverse justify-between",
};
// one row from 870px, where it clears the open answer card
const STACKED_NARROW = {
  row: "flex items-center max-[869px]:mt-1 max-[869px]:w-0 max-[869px]:min-w-full max-[869px]:border-0 max-[869px]:border-t max-[869px]:border-solid max-[869px]:border-outline-variant max-[869px]:pt-2",
  toggle: "max-[869px]:w-full max-[869px]:flex-row-reverse max-[869px]:justify-between",
};

function LegendList({
  palette,
  className,
  ...rest
}: { palette: typeof STACKED } & ComponentProps<"ul">) {
  return (
    <ul
      className={`m-0 flex list-none flex-wrap gap-y-1 rounded-sm bg-surface-container-lowest py-2 body-sm whitespace-nowrap text-on-surface shadow-elevation-2 ${className}`}
      {...rest}
    >
      {ITEMS.map(([label, colour, fill]) => (
        <li key={label} className="flex items-center gap-1">
          <span
            aria-hidden="true"
            className={`box-border size-legend-swatch rounded-xs border border-(--c) ${fill}`}
            style={{ "--c": `var(--risk-${colour})` } as CSSProperties}
          />
          {label}
        </li>
      ))}
      <li className={palette.row}>
        <PaletteToggle className={palette.toggle} />
      </li>
    </ul>
  );
}

export const Legend = () => (
  <LegendList aria-label={S.label} palette={STACKED_NARROW} className="gap-x-3 px-4" />
);

// Phone, sheet open: the bottom legend would sit under the sheet, so it slides out of a button on tap and back in when focus or a press leaves it.
export function LegendMenu() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const leave = (to: EventTarget | null) => {
    if (!root.current?.contains(to as Node | null)) setOpen(false);
  };
  useEffect(() => {
    if (!open) return;
    const listening = new AbortController();
    const { signal } = listening;
    document.addEventListener("pointerdown", (e) => leave(e.target), { capture: true, signal });
    document.addEventListener("keydown", (e) => e.key === "Escape" && setOpen(false), { signal });
    return () => listening.abort();
  }, [open]);
  return (
    <div ref={root} className="relative" onBlur={(e) => leave(e.relatedTarget)}>
      <button
        type="button"
        className="grid size-control-md cursor-pointer place-items-center rounded-sm border-0 bg-surface-container-lowest text-on-surface shadow-elevation-2"
        aria-label={S.label}
        aria-expanded={open}
        aria-controls="legend-list"
        onClick={() => setOpen(!open)}
      >
        <Palette aria-hidden="true" className="size-icon-md" />
      </button>
      {/* the clip lets the bar slide out from behind the button; its padding keeps the shadow (-top-2 cancels it) */}
      <div className="absolute -top-2 right-full box-border w-max max-w-[calc(100vw-var(--space-4)-var(--control-md))] overflow-hidden p-2">
        <LegendList
          id="legend-list"
          aria-hidden={!open}
          palette={STACKED}
          className={`box-border gap-x-2 px-3 transition-[translate,visibility] duration-base ease-standard ${open ? "visible translate-x-0" : "invisible translate-x-[calc(100%+var(--space-2))]"}`}
        />
      </div>
    </div>
  );
}

import { ChevronDown, Mail, MapPin, Road, TrainFront, VectorPolygon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { Areas } from "../domain/lookup.ts";
import { STRINGS } from "../strings.ts";
import { bezirkLabel, EXAMPLES, isPlainStreet, placeKey } from "./places.ts";
import type { Place, Row } from "./types.ts";

const S = STRINGS.search;
export const GLYPH = "grid size-9 flex-none place-items-center rounded-full";
export const GLYPH_COLOUR = "bg-secondary-container text-on-secondary-container";
export const GLYPH_ICON = { "aria-hidden": true, size: 18, strokeWidth: 1.8 };

const kindWord = (place: Place) =>
  place.sub ? S.stationSub(place.sub) : (place.type ?? S.kind[place.kind]); // type: Water, Square, Motorway...

// Outline glyph per kind; water is any other named place (square, motorway, forest). The type is also written in words, so the glyph is never the only signal.
const ICON = {
  area: VectorPolygon,
  postcode: Mail,
  station: TrainFront,
  street: Road,
  water: MapPin,
};
const iconOf = (place: Place) =>
  place.kind === "street" && !isPlainStreet(place) ? "water" : place.kind;

// Write class strings out whole so Tailwind sees them; never build one from state.
const OPTION =
  "box-border flex min-h-16 cursor-pointer items-center gap-3 px-4 py-2 aria-selected:bg-surface-container";
// area-search-parent and area-search-name are test hooks, no CSS selects them
const PARENT =
  "area-search-parent box-border flex min-h-14 cursor-default items-center gap-3 px-4 py-2";
const CHILD =
  "box-border flex min-h-tap-target cursor-pointer items-center gap-2 bg-surface py-2 pr-4 pl-16 aria-selected:bg-surface-container";
const MORE =
  "body-md box-border flex min-h-tap-target cursor-pointer items-center gap-2 py-2 pr-4 pl-16 font-semibold text-on-primary-container aria-selected:bg-surface-container";
const NAME = "area-search-name line-clamp-2 [overflow-wrap:anywhere] [&_b]:font-semibold";

// Matches the typed text literally, so "muller" does not bold the "Mü" of "Müller".
function Bold({ text, part }: { text: string; part: string }) {
  const at = part ? text.toLowerCase().indexOf(part.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <b>{text.slice(at, at + part.length)}</b>
      {text.slice(at + part.length)}
    </>
  );
}

// without an icon it is an area under the row of its place
function Item({
  icon,
  name,
  sub,
  query = "",
  children,
  ...li
}: {
  icon?: keyof typeof ICON;
  name: string;
  sub: string;
  query?: string;
  children?: ReactNode;
} & ComponentProps<"li">) {
  const Icon = icon && ICON[icon];
  return (
    <li className={icon ? OPTION : CHILD} {...li}>
      {Icon && (
        <span className={`${GLYPH} ${GLYPH_COLOUR}`}>
          <Icon {...GLYPH_ICON} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`${NAME} ${icon ? "body-lg" : "body-md font-medium"}`}>
          <Bold text={name} part={query} />
        </span>
        <span className={`truncate body-sm text-on-surface-variant ${icon ? "mt-0.5" : ""}`}>
          {sub}
        </span>
      </span>
      {children}
    </li>
  );
}

type ListProps = { idPrefix: string; current: number; onHover: (i: number) => void };
const option = ({ idPrefix, current, onHover }: ListProps, i: number, onClick: () => void) => ({
  id: `${idPrefix}-${i}`,
  role: "option",
  "aria-selected": i === current,
  onClick,
  onMouseMove: () => onHover(i),
});

export const ExampleRows = ({ onPick, ...list }: ListProps & { onPick: (label: string) => void }) =>
  EXAMPLES.map(({ label, kind, word }, i) => (
    <Item
      key={label}
      icon={kind}
      name={label}
      sub={word}
      {...option(list, i, () => onPick(label))}
    />
  ));

// all: label rows included; rows: the options only, numbered for ids and the active row
export function ResultRows({
  all,
  rows,
  areas,
  query,
  onChoose,
  ...list
}: ListProps & {
  all: Row[];
  rows: Row[];
  areas: Areas;
  query: string;
  onChoose: (r: Row) => void;
}) {
  return all.map((r) => {
    const { place } = r;
    const key = `${r.type}|${placeKey(place)}|${r.type === "area" && r.id}`; // a place spans several areas
    const name = place.bezirk ? `${place.label} (${bezirkLabel(place.bezirk)})` : place.label;
    const icon = iconOf(place);
    if (r.type === "label") {
      const sub = S.inAreas(kindWord(place), place.areas.length);
      const label = { role: "presentation", className: PARENT, title: name };
      return <Item key={key} {...{ icon, name, sub, query }} {...label} />;
    }
    const props = option(list, rows.indexOf(r), () => onChoose(r));
    if (r.type === "more")
      return (
        <li key={key} className={MORE} {...props}>
          {S.more(r.n, name)}
          <ChevronDown aria-hidden size={16} strokeWidth={2} />
        </li>
      );
    const area = areas[r.id];
    const bezirk = bezirkLabel(area.bzr_name);
    if (r.pct === null) {
      const sub =
        place.kind === "area" ? S.areaSub(bezirk) : S.placeSub(kindWord(place), area.name, bezirk);
      return <Item key={key} {...{ icon, name, sub, query }} title={name} {...props} />;
    }
    const sub = S.areaSub(bezirk);
    return (
      <Item
        key={key}
        name={area.name}
        sub={sub}
        query={query}
        title={area.name}
        aria-label={S.rowLabel(area.name, sub, name, r.pct)}
        {...props}
      >
        <span
          className="h-1.5 w-11 flex-none overflow-hidden rounded-xs bg-outline-variant"
          aria-hidden
        >
          <span className="block h-full rounded-xs bg-primary" style={{ width: `${r.pct}%` }} />
        </span>
        <span className="min-w-9 flex-none text-right body-sm font-semibold text-on-primary-container">
          {r.pct}%
        </span>
      </Item>
    );
  });
}

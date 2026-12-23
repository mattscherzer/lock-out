// Place search over the static gazetteer: pure functions, no DOM, no network.

import type { Areas } from "../domain/lookup.ts";
import { STRINGS } from "../strings.ts";
import type { Gazetteer, Share, StreetsFile } from "../data/files.ts";
import type { Index, Place, Row } from "./types.ts";

export const MAX_AREAS_PER_RESULT = 3; // the rest sit behind one "+N more areas" row
export const MAX_ROWS = { mobile: 8, wide: 10 };

export const bezirkLabel = (s: string) => s.replace(/^\d+\s*-\s*/, "");
export const LOADING_DELAY_MS = 300; // a reply faster than this never flashes the loading rows

// Fixed quick filters for the empty field, one per kind and across Bezirke; places.test.ts checks each against the shipped data.
const example = <K extends keyof typeof STRINGS.search.kind>(label: string, kind: K) => ({
  label,
  kind,
  word: STRINGS.search.kind[kind],
});
export const EXAMPLES = [
  example("Kurfürstendamm", "street"),
  example("12043", "postcode"),
  example("Hermannplatz", "station"),
  example("Kollwitzplatz", "area"),
  example("Großer Müggelsee", "water"),
];

const UMLAUTS: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue" };

// Plain fold drops diacritics ("müller" -> "muller"); expanded writes umlauts out ("mueller").
// Line breaks survive, so thousands of names fold in one pass.
export const fold = (s: string, expandUmlauts = false) =>
  (expandUmlauts ? s.toLowerCase().replace(/[äöü]/g, (c) => UMLAUTS[c]) : s.toLowerCase())
    .normalize("NFD")
    .replace(/[̀-ͯ]+/g, "")
    .replace(/ß/g, "ss")
    .replace(/str\./g, "strasse")
    .replace(/[^a-z0-9\n]+/g, " ")
    .replace(/^ | $/gm, "");

// "Invalidenstraße 43": there is no house-number data, so search the street part and say so.
export function parseQuery(q: string) {
  const m = q.trim().match(/^(.*\D)\s+\d+(?:\s*[-/]\s*\d+)?\s*[a-z]?$/i);
  return { text: m ? m[1] : q, houseNumber: !!m };
}

const known = (areas: Areas, shares: Share[]) => {
  const list: Place["areas"] = [];
  for (const [id, pct] of shares) if (id in areas) list.push({ id, pct });
  return list.length > 1 ? list.sort((a, b) => b.pct - a.pct) : list; // largest share first; the file does not guarantee it
};
const kept = (places: Place[]) => places.filter((p) => p.areas.length > 0);
const byName = new Intl.Collator("de").compare;

// Streets come separately (streetPlaces) because their file is fetched on the first search.
export const buildIndex = (gazetteer: Gazetteer, areas: Areas): Index => ({
  postcode: kept(
    Object.entries(gazetteer.plz).map(([label, shares]) => ({
      label,
      kind: "postcode",
      areas: known(areas, shares),
    })),
  ),
  station: kept(
    gazetteer.stations.map(([label, sub, id, lat, lon]) => ({
      label,
      kind: "station",
      areas: known(areas, [[id, 100]]),
      sub,
      ll: [lat, lon],
    })),
  ),
  street: [],
  area: Object.entries(areas)
    .map(([id, a]): Place => ({
      label: a.name,
      kind: "area",
      areas: [{ id, pct: 100 }],
      detail: a.bzr_name,
    }))
    .sort((a, b) => byName(a.label, b.label)),
});

export function streetPlaces(file: StreetsFile | null | undefined, areas: Areas): Place[] {
  const { ids, streets } = file ?? {};
  if (!Array.isArray(ids) || !streets) throw new Error("gazetteer_streets.json: unexpected shape");
  const places: Place[] = [];
  for (const [bezirk, types] of Object.entries(streets))
    for (const [type, names] of Object.entries(types))
      for (const label in names) {
        const shares = names[label].map(([i, pct]): Share => [ids[i], pct]);
        places.push({ label, kind: "street", areas: known(areas, shares), type, bezirk });
      }
  return kept(places);
}

export const placeKey = (p: Place) => `${p.kind}|${p.label}|${p.bezirk}|${p.type}|${p.ll}`; // one name can repeat per Bezirk and type, and per station

// Rows for the dropdown: a place in several areas gets a label row, then one row per area (largest share first)
// and, past MAX_AREAS_PER_RESULT, a "+N more" row until its key is in expanded. overflow: results were cut at limit.
export function buildRows(
  places: Place[],
  limit: number,
  expanded: ReadonlySet<string> = new Set(),
) {
  const rows: Row[] = [];
  let cap = limit; // grows for an expanded place: asking for all areas must not cut them
  for (const place of places) {
    const all = place.areas.length;
    const label = all > 1 ? 1 : 0;
    const open = expanded.has(placeKey(place));
    if (open) cap = Math.max(cap, rows.length + label + all); // never trimmed, whatever came before it
    const room = cap - rows.length - label; // rows left for this place's areas and its "+N more"
    if (room < 1 + label) return { rows, overflow: true };
    let shown = open ? all : Math.min(all, MAX_AREAS_PER_RESULT);
    // a place that does not fit loses areas, never its "+N more" row, so the rest stays reachable
    if (shown + (shown < all ? 1 : 0) > room) shown = Math.max(room - 1, 1);
    if (label) rows.push({ type: "label", place });
    for (const { id, pct } of place.areas.slice(0, shown))
      rows.push({ type: "area", place, id, pct: label ? pct : null });
    if (shown < all) rows.push({ type: "more", place, n: all - shown });
  }
  return { rows, overflow: false };
}

export const isPlainStreet = (p: Place) => p.kind === "street" && (!p.type || p.type === "Street");
const KIND_ORDER = { area: 0, station: 1, street: 2, postcode: 4 };
const NAMED_PLACE = 3; // squares, waters, motorways: after the plain streets

type Haystack = {
  places: Place[]; // area, station, street, other named places, postcode; shorter names first
  text: string; // every folded spelling on its own line, in that order
  starts: number[]; // per line: where it starts in text, and the position of its place
  owners: number[];
};
// English speakers type "muller", Germans "mueller": both must find "Müller". A place keeps both spellings
// and a query matches against either, so "neue" still doesn't match "Neukölln".
export function buildHaystack(unsorted: Place[]): Haystack {
  const names = unsorted.map((p) => (p.detail ? `${p.label} ${p.detail}` : p.label));
  const plain = fold(names.join("\n")).split("\n");
  const umlauts = names.flatMap((name, i) => (/[äöü]/i.test(name) ? i : []));
  const written = fold(umlauts.map((i) => names[i]).join("\n"), true).split("\n");
  const second = new Map(umlauts.map((i, n) => [i, written[n]]));
  // one number per place (kind, length, position) sorts far faster than a comparator
  const order = Float64Array.from(unsorted, (p, i) => {
    const kind = p.kind === "street" && !isPlainStreet(p) ? NAMED_PLACE : KIND_ORDER[p.kind];
    return (kind * 1e4 + plain[i].length) * 1e6 + i;
  }).sort();
  const starts: number[] = [];
  const owners: number[] = [];
  let text = "";
  const add = (spelling: string, place: number) => {
    starts.push(text.length);
    owners.push(place);
    text += `\n${spelling}`;
  };
  const places = Array.from(order, (key, place) => {
    const i = key % 1e6;
    add(plain[i], place);
    if (second.has(i)) add(second.get(i)!, place);
    return unsorted[i];
  });
  starts.push(text.length);
  return { places, text, starts, owners };
}

// positions of the first max places with needle in a spelling; a needle that starts with "\n" matches prefixes only
function find({ text, starts, owners }: Haystack, needle: string, max: number) {
  const found: number[] = [];
  for (let at = text.indexOf(needle), line = 0; at >= 0 && found.length < max;) {
    while (starts[line + 1] <= at) line++;
    if (found.at(-1) !== owners[line]) found.push(owners[line]);
    at = text.indexOf(needle, starts[line + 1]);
  }
  return found;
}

const haystacks = new WeakMap<Index, { digits: Haystack; names: Haystack }>();

// called when the data arrives, so the first typed letter does not wait for it
export function prepareSearch(index: Index) {
  let built = haystacks.get(index);
  if (!built) {
    const names = [...index.area, ...index.station, ...index.street];
    built = { digits: buildHaystack(index.postcode), names: buildHaystack(names) };
    haystacks.set(index, built);
  }
  return built;
}

// Prefix matches first. max: stop early when only the top of the list is shown.
export function searchPlaces(index: Index, text: string, max = Infinity) {
  const needles = [...new Set([fold(text), fold(text, true)])];
  if (needles[0].length < 2) return [];
  const built = prepareSearch(index);
  const digits = /^\d+$/.test(needles[0]);
  const haystack = digits ? built.digits : built.names;
  const matches = (before: string) =>
    needles.flatMap((n) => find(haystack, before + n, max)).sort((a, b) => a - b);
  const found = new Set([...matches("\n"), ...(digits ? [] : matches(""))]);
  return [...found].slice(0, max).map((i) => haystack.places[i]);
}

// the place of the picked row first so Enter keeps it, then places in the same area
export const rank = (p: Place, selected: string, picked?: string) => {
  if (placeKey(p) === picked) return 0;
  if (!p.areas.some((a) => a.id === selected)) return 3;
  return p.kind === "area" ? 1 : 2;
};

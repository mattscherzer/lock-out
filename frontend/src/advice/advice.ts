// The copy lives in the string table; this file only says which pieces each lock level uses. The router reads the bike value band and the area's thin-data flags, never
// the area's tier: the advice is the same strong standard everywhere, so a Low area never reads as "lock less".
import type { AreaRecord } from "../domain/lookup.ts";
import { STRINGS } from "../strings.ts";

const A = STRINGS.advice;

export const DEFAULT_BIKE_VALUE = "under_eur_1000";
export type DataFlags = Pick<AreaRecord, "limited_data" | "no_record">;
export type Level = "oneLock" | "twoLocks";

type Step = keyof typeof A.step;
type Tip = keyof typeof A.tip;
type Term = keyof typeof A.term;
type Source = keyof typeof A.source;
export type KeyStep = keyof typeof A.key;

const SOURCE_URLS: Record<Source, string> = {
  polizeiBerlin:
    "https://www.berlin.de/polizei/aufgaben/praevention/diebstahl-und-einbruch/artikel.228483.php",
  propk:
    "https://www.polizei-beratung.de/aktuelles/detailansicht/sichere-fahrradschloesser-finden/",
  adfcTypes: "https://www.adfc.de/artikel/fahrradschloss-typen",
  adfcPrevent: "https://www.adfc.de/artikel/fahrraddiebstahl-vorbeugen",
  vds: "https://shop.vds.de/publikation/vds-2597",
};

const BASE_STEPS: Step[] = ["anchor", "solidLock", "tested", "position", "neverAlone"];
// for every level: battery advice is text for everyone, not an e-bike filter
const TIPS: Tip[] = ["budget", "battery", "parts"];
const TERMS: Term[] = [
  "uLock",
  "chainLock",
  "foldingLock",
  "frameLock",
  "cableLock",
  "vds",
  "discDetainer",
  "securityNuts",
];

// Two lock levels. twoLocks keeps every step of oneLock and adds to it, so a higher bike value never gets less.
export const CATALOG: Record<Level, { steps: Step[] }> = {
  oneLock: { steps: BASE_STEPS },
  twoLocks: { steps: [...BASE_STEPS, "secondLock", "threeMinutes", "higherClass"] },
};

const KEYS: Record<Level, KeyStep[]> = {
  oneLock: ["anchor", "solidLock", "neverAlone", "position"],
  twoLocks: ["anchor", "solidLock", "neverAlone", "secondLock"],
};

export type Advice = ReturnType<typeof adviceFor>;

// bikeValue is typed loosely on purpose: a value from the JSON that is not a known level gets two locks, never one
export function adviceFor(bikeValue: string, data: DataFlags) {
  const level: Level = bikeValue === DEFAULT_BIKE_VALUE ? "oneLock" : "twoLocks";
  return {
    level,
    headline: A.headline[level],
    banner: A.banner[level],
    hint: level === "oneLock" ? A.secondLockHint : null,
    why: A.why[level],
    keys: KEYS[level].map((id) => ({ id, text: A.key[id] })),
    note: data.no_record ? A.note.noRecord : data.limited_data ? A.note.limitedData : null,
    steps: CATALOG[level].steps.map((s) => A.step[s]),
    tips: TIPS.map((t) => A.tip[t]),
    terms: TERMS.map((t) => ({ term: A.term[t][0], meaning: A.term[t][1] })),
    sourcesLabel: A.sourcesLabel,
    sources: (Object.keys(SOURCE_URLS) as Source[]).map((s) => ({
      label: A.source[s],
      url: SOURCE_URLS[s],
    })),
  };
}

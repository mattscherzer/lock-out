import { Info } from "lucide-react";
import { useId, useState } from "react";
import type { AreaRecord, Lookup, RatedMetadata } from "../domain/lookup.ts";
import { STRINGS } from "../strings.ts";
import { BarGroup } from "./BarGroup.tsx";
import { Eyebrow, Muted } from "./parts.tsx";
import { longDate } from "./text.ts";

const S = STRINGS.details;
const DAY_COUNT = { Mon_Thu: 4, Friday: 1, Weekend: 2 };

const Tile = ({ big, text }: { big: string | number; text: string }) => (
  <div className="flex flex-col gap-0.5 rounded-md bg-surface-container px-3 py-2.5">
    <strong className="headline-sm tabular-nums">{big}</strong>
    <span className="body-sm text-on-surface-variant">{text}</span>
  </div>
);

// Quiet detail under the verdict, visible without a tap.
export function Details({
  area,
  selectors,
  metadata,
  onAbout,
}: {
  area: AreaRecord;
  selectors: Lookup["selectors"];
  metadata: RatedMetadata;
  onAbout: () => void;
}) {
  const { reports_up_to: upTo, confidence_thresholds: thresholds } = metadata;
  const [why, setWhy] = useState(false);
  const whyId = useId();
  return (
    <div className="flex flex-col gap-4.5 border-t border-outline-variant pt-3.5">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <Eyebrow>{S.lastSeen}</Eyebrow>
          <button
            type="button"
            aria-expanded={why}
            aria-controls={whyId}
            onClick={() => setWhy(!why)}
            className="relative inline-flex min-h-5.5 cursor-pointer items-center gap-1 rounded-full border-0 bg-surface-container px-2 label-sm text-on-surface-variant after:absolute after:-inset-x-2 after:-inset-y-3 after:content-['']"
          >
            {S.pattern[selectors.time_band.pattern]}
            <Info aria-hidden="true" size={12} />
          </button>
        </div>
        {why && (
          <p id={whyId} className="m-0 rounded-md bg-surface-container p-3 body-sm">
            {S.whyPattern}
          </p>
        )}
      </div>
      <BarGroup label={S.timeOfDay} labels={S.time} selector={selectors.time_band} />
      <div className="flex flex-col gap-1.5">
        <BarGroup
          label={S.dayOfWeek}
          labels={S.day}
          selector={selectors.day_group}
          perDay={DAY_COUNT}
        />
        <Muted>{S.perDay}</Muted>
      </div>
      <div className="flex flex-col gap-2 border-t border-outline-variant pt-3.5">
        <Eyebrow>{S.areaData}</Eyebrow>
        <div className="grid grid-cols-2 gap-2">
          <Tile big={area.reports_12m} text={S.reportsIn12(area.reports_12m)} />
          <Tile big={longDate(upTo).replace(/ \d{4}$/, "")} text={S.dataUpTo(upTo.slice(0, 4))} />
        </div>
        <Muted>{S.thresholds(thresholds.plenty_from, thresholds.limited_below)}</Muted>
      </div>
      <a
        href="#about"
        className="inline-block body-md text-tertiary"
        onClick={(e) => {
          e.preventDefault();
          onAbout();
        }}
      >
        {STRINGS.about.title}
      </a>
    </div>
  );
}

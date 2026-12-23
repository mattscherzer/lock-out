import { Ban, BarChart3, Database, ListOrdered, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { AreaRecord, Lookup, RatedMetadata } from "../domain/lookup.ts";
import { colour, TIER, type Kind } from "../domain/kind.ts";
import { STRINGS } from "../strings.ts";
import { longDate } from "./text.ts";

const S = STRINGS.explain;
const PIN_HALF_PX = 7;
const PIN_HEIGHT_PX = 11;

const Part = ({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-2">
    <h3 className="m-0 flex items-center gap-2 title-sm">
      <Icon aria-hidden="true" className="size-5 flex-none" />
      {title}
    </h3>
    {children}
  </section>
);

const Text = ({ lead, children }: { lead?: string; children: ReactNode }) => (
  <p className="m-0 body-md">
    {lead && <b>{lead} </b>}
    {children}
  </p>
);

export function Explain({
  area,
  kind,
  bands,
  metadata,
}: {
  area: AreaRecord;
  kind: Kind;
  bands: Lookup["risk_bands"];
  metadata: RatedMetadata;
}) {
  // the file carries the tier, not a rank: the pin marks the middle of the group the area is in
  const pin = kind === "limited" || kind === "no-data" ? null : bands[area.tier];
  const { data_window: w, truncation_lag_days: lag } = metadata;
  const { limited_below, plenty_from } = metadata.confidence_thresholds;
  return (
    <>
      <Part icon={BarChart3} title={S.rankTitle}>
        {pin && (
          <div className="relative pt-4.5">
            <div
              className="absolute top-0"
              style={{
                left: `${((pin.min_percentile + pin.max_percentile) / 2) * 100}%`,
                marginLeft: -PIN_HALF_PX,
                borderInline: `${PIN_HALF_PX}px solid transparent`,
                borderTop: `${PIN_HEIGHT_PX}px solid var(--on-surface)`,
              }}
            />
            <div className="flex h-3.5 gap-0.75" aria-hidden="true">
              {(["LOW", "MEDIUM", "HIGH"] as const).map((grade) => {
                const { min_percentile, max_percentile } = bands[grade];
                return (
                  <i
                    key={grade}
                    className="rounded-xs"
                    style={{
                      flex: Math.round((max_percentile - min_percentile) * 100),
                      background: colour(TIER[grade]),
                    }}
                  />
                );
              })}
            </div>
            <div className="mt-1 flex justify-between label-sm text-on-surface-variant">
              <span>{S.fewest}</span>
              <span>{S.most}</span>
            </div>
          </div>
        )}
        <p className="m-0 body-md text-on-surface-variant">
          {pin ? S.ranked(area.name) : S.unplaced(area.reports_12m)}
        </p>
      </Part>
      <Part icon={ListOrdered} title={S.dataTitle}>
        <Text>{S.dataIntro}</Text>
        <Text lead={S.plentyTitle}>{S.plenty(plenty_from)}</Text>
        <Text lead={S.someTitle}>{S.some(limited_below, plenty_from - 1)}</Text>
        <Text lead={S.limitedTitle}>{S.limited(limited_below)}</Text>
        <Text>{S.dataClosing}</Text>
      </Part>
      <Part icon={Ban} title={S.notTitle}>
        <Text>{S.not}</Text>
      </Part>
      <Part icon={Database} title={S.sourceTitle}>
        <Text>{S.source(longDate(w.start), longDate(w.end), lag)}</Text>
      </Part>
    </>
  );
}

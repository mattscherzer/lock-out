import { ChevronDown, LoaderCircle } from "lucide-react";
import { useRef, type ComponentProps } from "react";
import { STRINGS } from "../strings.ts";
import { LocateIcon } from "./LocateIcon.tsx";
import { GLYPH, GLYPH_COLOUR, GLYPH_ICON } from "./ResultRows.tsx";
import type { LocateView } from "./useLocate.ts";

const S = STRINGS.search.location;
const SUB = { denied: S.denied, wait: S.wait, fail: S.failed, ready: S.ready };

// a press keeps the focus in the field, so the keyboard and the list stay as they are
export const keepFocus = (e: React.MouseEvent) => e.preventDefault();

export const RetryButton = (props: ComponentProps<"button">) => (
  <button type="button" onMouseDown={keepFocus} {...props}>
    {STRINGS.search.retry}
  </button>
);

type Props = {
  view: LocateView;
  helpOpen: boolean;
  helpId: string;
  located: boolean; // a position was found earlier and is on the map
  onLocate: () => void;
  onToggleHelp: () => void;
};

// A button, not an option: Tab reaches it after the field and the list keeps only the examples. The row and "Try again" are siblings, as buttons cannot nest.
export function LocationRow({ view, helpOpen, helpId, located, onLocate, onToggleHelp }: Props) {
  const row = useRef<HTMLButtonElement>(null);
  const denied = view === "denied";
  const wait = view === "wait";
  return (
    <div>
      <div className="flex items-center">
        <button
          ref={row}
          type="button"
          className="area-search-locate-row hover-tint"
          aria-busy={wait || undefined}
          aria-expanded={denied ? helpOpen : undefined}
          aria-controls={denied ? helpId : undefined}
          onMouseDown={keepFocus}
          onClick={denied ? onToggleHelp : onLocate}
        >
          <span
            className={`${GLYPH} ${denied ? "bg-surface-container text-on-surface-variant" : GLYPH_COLOUR}`}
          >
            {wait ? (
              <LoaderCircle
                aria-hidden
                className="animate-spin motion-reduce:animate-none"
                size={GLYPH_ICON.size}
              />
            ) : (
              <LocateIcon blocked={denied} located={located} {...GLYPH_ICON} />
            )}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span
              className={`body-lg font-semibold ${denied ? "text-on-surface-variant" : "text-on-primary-container"}`}
            >
              {wait ? S.waitTitle : S.title}
            </span>
            <span className="body-sm text-on-surface-variant">{SUB[view]}</span>
          </span>
          {denied && (
            <ChevronDown {...GLYPH_ICON} className={helpOpen ? "rotate-180" : undefined} />
          )}
        </button>
        {view === "fail" && (
          <RetryButton
            className="area-search-retry mr-4"
            onClick={() => {
              onLocate();
              row.current?.focus(); // this button unmounts while waiting: keep the keyboard user in the list
            }}
          />
        )}
      </div>
      {denied && helpOpen && (
        // pl-16 lines the text up with the row title: px-4 + size-9 glyph + gap-3
        <p
          id={helpId}
          className="m-0 bg-surface-container py-3 pr-4 pl-16 body-sm text-on-surface-variant"
        >
          {S.help}
        </p>
      )}
    </div>
  );
}

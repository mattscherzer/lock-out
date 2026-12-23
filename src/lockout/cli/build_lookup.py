"""Score the model on both folds and write the schema-checked data/processed/lookup_schema_v1.json.

Run from the repo root: uv run python -m lockout.cli.build_lookup [path to the police CSV]
"""

import sys

import pandas as pd

from lockout.cli.common import load_cleaned
from lockout.geo.lor import area_names
from lockout.lookup.generate import generate, write_lookup
from lockout.models.backtest import FOLDS
from lockout.models.evaluate import evaluate, selector_flags, targets
from lockout.paths import LOOKUP


def main() -> None:
    path, cleaned, areas, reports_up_to, cutoff = load_cleaned(sys.argv)
    if pd.Timestamp(FOLDS[-1][1]) > cutoff:
        sys.exit(f"The file is only complete up to {cutoff:%d %b %Y}, before the last fold ends; use a newer file.")
    rows = evaluate(cleaned, areas)
    flags = selector_flags(rows)
    try:
        write_lookup(generate(cleaned, areas, area_names(), reports_up_to, cutoff, path.name, flags))
    except ValueError as e:  # a short message on the command line instead of a traceback
        sys.exit(str(e))
    for fold, target, value, ok in targets(rows):
        print(f"{'pass' if ok else 'MISS'}  {fold}  {target}: {value}")
    for selector, flag in flags.items():
        print(f"{selector}: {flag['pattern']} ({flag['reason']})")
    print(f"Wrote {LOOKUP}")


if __name__ == "__main__":
    main()

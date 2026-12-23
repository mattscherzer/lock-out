"""Audit the police CSV: overview, street filter, LOR hierarchy, reporting lag, offence windows and cell sparsity.

Run from the repo root: uv run python -m lockout.cli.audit
"""

import sys

import pandas as pd

from lockout.cli.common import load_raw
from lockout.geo.lor import polygon_ids
from lockout.pipeline.clean import parse_dates, street_rows, theft_hours


def main() -> None:
    _, df = load_raw(sys.argv)
    street = street_rows(df)
    polygons = polygon_ids()

    print("=== 1. RAW DATASET OVERVIEW ===")
    print(f"Total Rows: {len(df):,}\nColumns: {list(df.columns)}\n")

    print("=== 2. INDOOR VS. OUTDOOR FILTERING (DELIKT & ERFASSUNGSGRUND) ===")
    for column in ["DELIKT", "ERFASSUNGSGRUND"]:
        print(f"{column} breakdown:\n{df[column].value_counts(dropna=False)} \n")
    print(f"Outdoor rows retained: {len(street):,} ({len(street) / len(df):.1%} of total)\n")

    print("=== 3. LOR HIERARCHY & GEOJSON ALIGNMENT ===")
    lor = street["LOR"].str.zfill(8)
    for name, digits, expected in [
        ("Bezirke (digits 1-2):        ", 2, 12),
        ("Prognoseräume (digits 1-4):  ", 4, 58),
        ("Bezirksregionen (digits 1-6):", 6, 143),
        ("Planungsräume (digits 1-8):  ", 8, len(polygons)),
    ]:
        print(f"Unique {name}{lor.str[:digits].nunique()} (Expected: {expected})")
    zero_areas = sorted(polygons - set(df["LOR"].str.zfill(8)))
    print(f"Street rows: {len(street):,}\nAreas with no record ({len(zero_areas)}): {zero_areas}\n")

    print("=== 4. REPORTING LAG DISTRIBUTION (HOLDOUT TRUNCATION CUTOFF) ===")
    dated = parse_dates(street)
    lag = (dated["ANGELEGT_AM"] - dated["TATZEIT_ENDE_DATUM"]).dt.days
    p50, p90, p95 = lag[lag >= 0].quantile([0.5, 0.9, 0.95])
    print(f"50th percentile (Median) lag: {p50:.0f} days")
    print(f"90th percentile lag:          {p90:.0f} days")
    print(f"95th percentile lag (Cutoff): {p95:.0f} days\n")

    print("=== 5. OFFENSE WINDOW DURATION ===")
    start, end = theft_hours(dated)
    hours = (end - start) / pd.Timedelta(hours=1)
    hours = hours[hours.between(0, 72)]
    for limit, gap in [(1, "  "), (4, "  "), (6, "  "), (24, " ")]:
        print(f"Windows <= {limit}h:{gap}{(hours <= limit).mean():.1%}")

    print("\n=== 6. SPARSITY CHECK: 28 CELLS VS. 12 CELLS PER AREA ===")
    for days, gap in [(7, ""), (3, " ")]:
        cells = len(polygons) * days * 4
        print(
            f"{days * 4}-Cell Grid ({len(polygons)} x {days} x 4 = {cells:,} cells){gap} -> Mean total thefts/cell: {len(street) / cells:.2f}"
        )


if __name__ == "__main__":
    main()

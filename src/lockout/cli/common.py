import sys
from collections.abc import Sequence
from pathlib import Path
from typing import NamedTuple

import pandas as pd

from lockout.geo.lor import polygon_ids
from lockout.ingest.fetch import find_raw_csv
from lockout.ingest.police_csv import CsvError, load_police_csv
from lockout.paths import RAW_DIR
from lockout.pipeline.clean import clean, cutoff


class Cleaned(NamedTuple):
    path: Path
    df: pd.DataFrame
    areas: list[str]
    reports_up_to: pd.Timestamp
    cutoff: pd.Timestamp


def load_raw(argv: Sequence[str]) -> tuple[Path, pd.DataFrame]:
    """Load and check the police CSV named in argv[1] (default: the raw file in data/raw); exit with a message if that fails."""
    path = Path(argv[1]) if len(argv) > 1 else find_raw_csv()
    if path is None or not path.is_file():
        sys.exit(f"No police CSV at {path or RAW_DIR}; run `python -m lockout.cli.fetch` first.")
    try:
        return path, load_police_csv(path)
    except CsvError as e:
        sys.exit(f"CSV CHECK FAILED: {e}")


def load_cleaned(argv: Sequence[str]) -> Cleaned:
    path, raw = load_raw(argv)
    df = clean(raw)
    return Cleaned(path, df, sorted(polygon_ids()), df["ANGELEGT_AM"].max(), cutoff(df))

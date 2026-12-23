"""Load the police CSV and stop if it is broken."""

import csv
import io
from pathlib import Path

import pandas as pd

from lockout import config
from lockout.geo.lor import polygon_ids


class CsvError(Exception):
    pass


def load_police_csv(path: Path, min_rows: int = config.MIN_ROWS) -> pd.DataFrame:
    raw = path.read_bytes()
    try:
        encoding, text = "utf-8", raw.decode("utf-8")
    except UnicodeDecodeError:
        encoding, text = "iso-8859-1", raw.decode("iso-8859-1")
    try:
        delimiter = csv.Sniffer().sniff(text[:5000], delimiters=",;").delimiter
    except csv.Error:
        raise CsvError("Could not detect the delimiter (expected , or ;)") from None
    df = pd.read_csv(io.StringIO(text), sep=delimiter, dtype={"LOR": str})
    missing = set(config.REQUIRED_COLUMNS) - set(df.columns)
    if missing:
        raise CsvError(f"Missing columns: {sorted(missing)}")
    if len(df) < min_rows:
        raise CsvError(f"Only {len(df):,} rows, expected at least {min_rows:,}")
    known = polygon_ids()
    unknown = set(df["LOR"].str.zfill(8)) - known
    if unknown:
        raise CsvError(f"Area IDs not among the {len(known)} polygons: {sorted(unknown)}")
    print(f"Encoding: {encoding}, delimiter: {delimiter!r}, rows: {len(df):,}")
    return df

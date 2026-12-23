"""Clean the police CSV for the model: street thefts only, lag-truncated, time bands allocated."""

from collections.abc import Sequence

import numpy as np
import pandas as pd

from lockout import config

# hours in each band after the first h hours from midnight, over two days so a window can run past midnight
HOURS_IN_BAND = np.cumsum(
    [[False] * len(config.TIME_BANDS)] + [[h % 24 in band for band in config.TIME_BANDS.values()] for h in range(48)],
    axis=0,
)


def street_rows(df: pd.DataFrame) -> pd.DataFrame:
    cellar = (df["DELIKT"] == "Keller- und Bodeneinbruch") | df["ERFASSUNGSGRUND"].str.contains("Keller", na=False)
    return df[~cellar]


def parse_dates(df: pd.DataFrame) -> pd.DataFrame:
    columns = ["ANGELEGT_AM", "TATZEIT_ANFANG_DATUM", "TATZEIT_ENDE_DATUM"]
    return df.assign(**{col: pd.to_datetime(df[col], format="%d.%m.%Y") for col in columns})


def cutoff(df: pd.DataFrame) -> pd.Timestamp:
    """Last month end at least the reporting lag before the latest report: later thefts are mostly not reported yet."""
    return pd.offsets.MonthEnd().rollback(df["ANGELEGT_AM"].max() - pd.Timedelta(days=config.LAG_CUTOFF_DAYS))


def truncate(df: pd.DataFrame) -> pd.DataFrame:
    return df[df["TATZEIT_ENDE_DATUM"] <= cutoff(df)]


def ended_between(df: pd.DataFrame, start: pd.Timestamp | str, end: pd.Timestamp | str) -> pd.DataFrame:
    """Thefts whose window ended between start and end, both days included."""
    return df[df["TATZEIT_ENDE_DATUM"].between(pd.Timestamp(start), pd.Timestamp(end))]


def thefts_per_area(df: pd.DataFrame, areas: Sequence[str]) -> pd.Series:
    return df.groupby("LOR").size().reindex(areas, fill_value=0)


def theft_hours(df: pd.DataFrame) -> tuple[pd.Series, pd.Series]:
    """First and last hour of each offence window, from parsed dates."""
    start, end = (
        df[f"TATZEIT_{side}_DATUM"]
        + pd.to_timedelta(pd.to_numeric(df[f"TATZEIT_{side}_STUNDE"], errors="coerce"), unit="h")
        for side in ("ANFANG", "ENDE")
    )
    return start, end


def band_shares(start: pd.Series, end: pd.Series) -> pd.DataFrame:
    """Share of each offence window in each time band, counted by the hours it covers."""
    hours = (end - start) // pd.Timedelta(hours=1) + 1
    # no hours recorded: spread evenly over the day; an end before the start: only the start hour
    n = hours.fillna(24).clip(lower=1).to_numpy(dtype=int)
    first = start.dt.hour.where(hours.notna(), 0).to_numpy(dtype=int)
    covered = HOURS_IN_BAND[first + n % 24] - HOURS_IN_BAND[first] + (n // 24)[:, None] * HOURS_IN_BAND[24]
    return pd.DataFrame(covered / n[:, None], index=start.index, columns=list(config.TIME_BANDS))


def clean(df: pd.DataFrame) -> pd.DataFrame:
    street = parse_dates(street_rows(df))
    kept = truncate(street.assign(LOR=street["LOR"].str.zfill(8)))
    return kept.join(band_shares(*theft_hours(kept)))


def stolen_value(df: pd.DataFrame) -> pd.Series:
    """SCHADENSHOEHE in euros; blank, unreadable or 0 is NaN, as no field description defines 0."""
    value = pd.to_numeric(df["SCHADENSHOEHE"], errors="coerce")
    return value.where(value > 0)

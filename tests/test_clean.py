import pandas as pd
import pytest

from lockout import config
from lockout.cli import common
from lockout.pipeline.clean import band_shares, clean, cutoff, parse_dates, truncate

BANDS = list(config.TIME_BANDS)


def test_allocation_conserves_counts(raw):
    cleaned = clean(raw)
    assert cleaned[BANDS].sum().sum() == pytest.approx(len(cleaned))
    assert cleaned[BANDS].sum(axis=1).round(9).eq(1).all()


def test_truncation_removes_exactly_rows_newer_than_cutoff(raw):
    df = parse_dates(raw)
    last_day = cutoff(df)
    newer = (df["TATZEIT_ENDE_DATUM"] > last_day).sum()
    kept = truncate(df)
    assert newer > 0
    assert len(df) - len(kept) == newer
    assert (kept["TATZEIT_ENDE_DATUM"] <= last_day).all()


@pytest.mark.parametrize(
    "latest_report, month_end",
    [("2027-01-13", "2026-11-30"), ("2027-01-14", "2026-12-31"), ("2027-02-13", "2026-12-31")],
)
def test_cutoff_is_the_last_month_end_the_lag_has_passed(latest_report, month_end):
    df = pd.DataFrame({"ANGELEGT_AM": pd.to_datetime([latest_report])})
    assert cutoff(df) == pd.Timestamp(month_end)


def test_truncation_keeps_rows_ending_on_the_cutoff_day():
    df = pd.DataFrame(
        {
            "ANGELEGT_AM": pd.to_datetime(["2026-10-14"] * 3),
            "TATZEIT_ENDE_DATUM": pd.to_datetime(["2026-09-29", "2026-09-30", "2026-10-01"]),
            "row": ["day before", "on the cutoff", "day after"],
        }
    )
    assert list(truncate(df)["row"]) == ["day before", "on the cutoff"]


def test_the_cutoff_comes_from_the_latest_report_even_when_that_theft_is_truncated(raw, monkeypatch):
    late = raw.head(1).assign(
        ANGELEGT_AM="14.01.2027", TATZEIT_ANFANG_DATUM="13.01.2027", TATZEIT_ENDE_DATUM="13.01.2027"
    )
    monkeypatch.setattr(common, "load_raw", lambda argv: (None, pd.concat([raw, late])))
    data = common.load_cleaned([])
    assert (data.reports_up_to, data.cutoff) == (pd.Timestamp("2027-01-14"), pd.Timestamp("2026-12-31"))


def test_clean_zero_fills_area_ids(raw):
    short = raw.assign(LOR=raw["LOR"].str.lstrip("0"))
    assert clean(short)["LOR"].str.len().eq(8).all()


def test_street_filter_applied(raw):
    assert not clean(raw)["ERFASSUNGSGRUND"].str.contains("Keller").any()


def hours(day, hour):
    return pd.Timestamp(day) + pd.Timedelta(hours=hour)


@pytest.mark.parametrize(
    "start, end, expected",
    [
        (hours("2026-10-01", 13), hours("2026-10-01", 13), {"Afternoon": 1}),
        (hours("2026-10-01", 21), hours("2026-10-01", 23), {"Evening": 1 / 3, "Night": 2 / 3}),
        (hours("2026-10-01", 22), hours("2026-10-02", 5), {"Night": 1}),
        (pd.NaT, pd.NaT, {"Morning": 5 / 24, "Afternoon": 6 / 24, "Evening": 5 / 24, "Night": 8 / 24}),
    ],
)
def test_band_shares(start, end, expected):
    shares = band_shares(pd.Series([start]), pd.Series([end])).loc[0].to_dict()
    assert shares == pytest.approx({band: expected.get(band, 0) for band in BANDS})

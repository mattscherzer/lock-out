"""Baselines, scores and the two rolling folds they are measured on."""

from collections.abc import Iterator, Sequence
from typing import NamedTuple, TypeAlias

import numpy as np
import pandas as pd

from lockout.pipeline.clean import ended_between, thefts_per_area

Period: TypeAlias = tuple[pd.Timestamp, pd.Timestamp]

FOLDS = [("2026-04-01", "2026-06-30"), ("2026-07-01", "2026-09-29")]
HISTORY_MONTHS = 12
EMPTY_AREA_COUNT = 0.5  # history count for an area with no thefts; the deviance needs a prediction above 0


def counts(df: pd.DataFrame, areas: Sequence[str], start: pd.Timestamp | str, end: pd.Timestamp | str) -> pd.Series:
    """Thefts per area whose window ended between start and end, both days included."""
    return thefts_per_area(ended_between(df, start, end), areas)


def baselines(history: pd.Series, scale: float) -> dict[str, pd.Series]:
    """Expected counts per area on a fold, scaled from the history by scale (fold days / history days)."""
    city = pd.Series(history.mean() * scale, index=history.index)
    return {"citywide": city, "raw": history.where(history > 0, EMPTY_AREA_COUNT) * scale}


def deviance(actual: np.ndarray | pd.Series, predicted: np.ndarray | pd.Series) -> float:
    """Mean Poisson deviance; a prediction of 0 anywhere cannot be scored: infinitely bad."""
    y, mu = np.ravel(actual).astype(float), np.ravel(predicted)
    if (mu <= 0).any():
        return float("inf")
    return float(2 * np.mean(y * np.log(np.where(y > 0, y / mu, 1)) - y + mu))


def score(actual: pd.Series, predicted: pd.Series) -> tuple[float, float]:
    """Deviance and Spearman correlation; the correlation is NaN when either side is the same for every area."""
    ranked = predicted.nunique() > 1 and actual.nunique() > 1
    return deviance(actual, predicted), predicted.rank().corr(actual.rank()) if ranked else float("nan")


class FoldData(NamedTuple):
    label: str
    history: pd.Series
    actual: pd.Series
    scale: float  # fold days / history days
    history_period: Period
    period: Period


def fold_data(df: pd.DataFrame, areas: Sequence[str]) -> Iterator[FoldData]:
    """Per fold: its label, the history and actual counts per area, the day scale and both periods."""
    day = pd.Timedelta(days=1)
    for start, end in (map(pd.Timestamp, fold) for fold in FOLDS):
        history = (start - pd.DateOffset(months=HISTORY_MONTHS), start - day)
        yield FoldData(
            f"{start:%Y-%m-%d} to {end:%Y-%m-%d}",
            counts(df, areas, *history),
            counts(df, areas, start, end),
            (end - start + day) / (start - history[0]),
            history,
            (start, end),
        )

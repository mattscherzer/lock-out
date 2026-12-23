"""Score the model on the backtest folds against the targets, with the selector checks."""

from collections.abc import Sequence
from typing import TypedDict

import pandas as pd

from lockout.models.backtest import baselines, deviance, fold_data, score
from lockout.models.eb import fit, tiers
from lockout.models.selectors import SELECTORS, Flag, HoldoutResult, flag, holdout

TOP_QUARTILE = 0.75
TARGET_HIGH_IN_TOP_QUARTILE = 0.70
TARGET_SPEARMAN = 0.6  # checked on the last fold only
TARGET_WITHIN_RAW = 1.01  # deviance within 1% of the raw area history


class FoldRow(TypedDict):
    fold: str
    deviance: float
    citywide: float
    raw: float
    spearman: float
    high_in_top_quartile: float
    selectors: dict[str, HoldoutResult]


def share_in_top_quartile(actual: pd.Series, high: pd.Series) -> float:
    """Share of the High areas whose actual count is in the top quartile; a count of 0 never counts as top."""
    top = (actual >= actual.quantile(TOP_QUARTILE)) & (actual > 0)
    return float(top[high].mean())


def evaluate(df: pd.DataFrame, areas: Sequence[str]) -> list[FoldRow]:
    """Per fold: the scores against the targets, plus the selector checks."""
    rows: list[FoldRow] = []
    for f in fold_data(df, areas):
        rate, _ = fit(f.history)
        expected = rate * f.scale
        dev, rho = score(f.actual, expected)
        rows.append(
            {
                "fold": f.label,
                "deviance": dev,
                **{name: deviance(f.actual, base) for name, base in baselines(f.history, f.scale).items()},
                "spearman": rho,
                "high_in_top_quartile": share_in_top_quartile(f.actual, tiers(rate) == "HIGH"),
                "selectors": {s: holdout(df, areas, expected, f.history_period, f.period, s) for s in SELECTORS},
            }
        )
    return rows


def selector_flags(rows: Sequence[FoldRow]) -> dict[str, Flag]:
    """Per selector: "area pattern" or "citywide pattern", with the reason, from the checks on both folds."""
    return {s: flag([r["selectors"][s] for r in rows]) for s in SELECTORS}


def targets(rows: Sequence[FoldRow]) -> list[tuple[str, str, str, bool]]:
    """(fold, target, the numbers compared, passed)."""
    checks = []
    for r in rows:
        dev, city, raw, high = r["deviance"], r["citywide"], r["raw"], r["high_in_top_quartile"]
        checks += [
            (r["fold"], "Deviance better than citywide share", f"{dev:.3f} vs {city:.3f}", dev < city),
            (
                r["fold"],
                f"Deviance within {TARGET_WITHIN_RAW - 1:.0%} of or better than raw area history",
                f"{dev:.3f} vs {raw:.3f}",
                dev <= TARGET_WITHIN_RAW * raw,
            ),
            (
                r["fold"],
                f"High-tier areas in the actual top quartile >= {TARGET_HIGH_IN_TOP_QUARTILE:.0%}",
                f"{high:.0%}",
                high >= TARGET_HIGH_IN_TOP_QUARTILE,
            ),
        ]
    rho = rows[-1]["spearman"]
    label = f"Spearman >= {TARGET_SPEARMAN} (last fold only)"
    return [*checks, (rows[-1]["fold"], label, f"{rho:.3f}", rho >= TARGET_SPEARMAN)]

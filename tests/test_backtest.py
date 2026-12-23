import math

import pandas as pd
import pytest

from lockout.models.backtest import baselines, counts, deviance, fold_data, score
from lockout.models.evaluate import evaluate, targets


def test_counts_use_end_date_with_both_days_included():
    df = pd.DataFrame(
        {
            "LOR": ["A"] * 4,
            "TATZEIT_ENDE_DATUM": pd.to_datetime(["2026-03-31", "2026-04-01", "2026-06-30", "2026-07-01"]),
        }
    )
    assert counts(df, ["A", "B"], "2026-04-01", "2026-06-30").tolist() == [2, 0]


def test_baselines_scale_to_fold_length_and_replace_zero():
    history = pd.Series([0, 10, 20], index=["A", "B", "C"])
    predicted = baselines(history, scale=0.5)
    assert predicted["citywide"].tolist() == [5, 5, 5]
    assert predicted["raw"].tolist() == [0.25, 5, 10]


def test_constant_prediction_has_no_spearman():
    deviance, rho = score(pd.Series([1, 2, 3]), pd.Series([2.0, 2.0, 2.0]))
    assert deviance > 0
    assert math.isnan(rho)


def test_deviance_is_infinite_for_a_zero_prediction():
    assert deviance(pd.Series([0, 1]), pd.Series([0.0, 1.0])) == math.inf


def test_evaluate_scores_the_model_and_both_baselines_on_both_folds(cleaned, areas):
    rows = evaluate(cleaned, areas)
    assert len({r["fold"] for r in rows}) == 2
    assert all(math.isfinite(r[k]) for r in rows for k in ["deviance", "citywide", "raw", "spearman"])
    checks = targets(rows)
    assert len(checks) == 7 and checks[-1][:2] == (rows[1]["fold"], "Spearman >= 0.6 (last fold only)")


def test_backtest_windows_and_a_hand_computed_value():
    # Fold 1 history is 1 Apr 2025 to 31 Mar 2026 (365 days), the test is 1 Apr to 30 Jun 2026 (91 days).
    ends = {
        "A": ["2025-03-31", "2025-04-01", "2025-04-01", "2026-03-31", "2026-03-31", "2026-04-01"],
        "B": ["2026-05-15", "2026-06-30"],
    }
    df = pd.DataFrame(
        [(area, day) for area, days in ends.items() for day in days], columns=["LOR", "TATZEIT_ENDE_DATUM"]
    )
    df["TATZEIT_ENDE_DATUM"] = pd.to_datetime(df["TATZEIT_ENDE_DATUM"])
    fold = next(fold_data(df, ["A", "B"]))
    dev, rho = score(fold.actual, baselines(fold.history, fold.scale)["raw"])
    # History: A = 4 (the day before the window is out, the first test day is not history), B = 0, so 0.5.
    # Predictions scaled by 91/365: A = 0.99726, B = 0.12466. Actual: A = 1, B = 2.
    # Deviance per area 2 * (y * ln(y / mu) - (y - mu)): A = 0.0000075, B = 7.3506; mean = 3.675.
    assert fold.actual.sum() == 3
    assert dev == pytest.approx(3.6753, abs=1e-4)
    assert rho == pytest.approx(-1.0)

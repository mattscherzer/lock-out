from pathlib import Path

import pandas as pd
import pytest

from lockout.geo.lor import area_names, polygon_ids
from lockout.lookup.generate import generate
from lockout.models.selectors import SELECTORS
from lockout.pipeline.clean import clean, cutoff

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "fahrraddiebstahl_sample.csv"


@pytest.fixture(scope="session")
def raw():
    return pd.read_csv(FIXTURE, encoding="iso-8859-1", dtype={"LOR": str})


@pytest.fixture(scope="session")
def cleaned(raw):
    """The sample without its injected unknown area ID, cleaned."""
    return clean(raw[raw["LOR"] != "99999999"])


@pytest.fixture(scope="session")
def areas():
    return sorted(polygon_ids())


@pytest.fixture(scope="session")
def generated(cleaned, areas):
    """generated(flags, last_day): the generator's output on the sample."""

    def run(flags=None, last_day=None):
        flags = flags or {s: {"pattern": "citywide pattern", "reason": "test"} for s in SELECTORS}
        reports_up_to = cleaned["ANGELEGT_AM"].max()
        return generate(cleaned, areas, area_names(), reports_up_to, last_day or cutoff(cleaned), "sample.csv", flags)

    return run

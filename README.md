# LockOut 🚲🔒

LockOut is a map-first geospatial web application that helps urban cyclists see how many bike thefts the police reported around a place and choose the right locking strategy before leaving their bike unattended. Starting in Berlin across all 542 official planning areas (*Lebensweltlich orientierte Räume* — LOR), LockOut turns the open police theft records into a tier per area (reported thefts compared with other areas, smoothed for thin data), with a confidence label and lock advice. It is not the chance that a particular bike is stolen.

---

## 🚧 Status

There is no server and no API. The product is the static `lookup_schema_v1.json` plus the polygons, both read by the frontend in the browser.

As of the lookup with reports up to 24 Oct 2026 (12-month window 11 Oct 2025 to 10 Oct 2026), 8 of the 542 areas have no street theft at all in the cleaned data; they are shrunk toward their parent and flagged `no_record`. A further 6 areas have thefts in the data but none in the 12-month window.

**Lookup schema v1 (locked).** `data/processed/lookup_schema_v1.json` is written by `lockout.cli.build_lookup` and must match `schemas/lookup_v1.schema.json`; `uv run pytest` and `uv run python -m lockout.cli.check_lookup` check it. `frontend/public/lookup_schema_v1.json` is a copy made by `lockout.cli.build_public`. After the lock, changes are additive only: a new optional field is a minor version bump (1.x.0); removing or renaming a field, or changing its meaning, is a new major version.

---

## 🎯 Problem & Core Value Proposition

Around 16,000 street bicycle thefts were reported in Berlin in the 12 months to 10 Oct 2026 in the open police dataset (rounded to the nearest thousand; cellar break-ins excluded). The police's own crime statistics (PKS) for calendar year 2025 count close to 23,000 bicycle thefts of all kinds, so the street thefts in the open data are roughly 70% of that figure (the two periods and definitions differ, so this is only a rough comparison).

**LockOut shows these parts, per planning area:**

* **Tier:** Low, Medium or High, a percentile band of the Empirical Bayes smoothed expected theft count (see below), shown as reported thefts compared with other areas.
* **Confidence and limited-data flags:** a LOW, MEDIUM or HIGH confidence label from the number of thefts behind the area, plus `limited_data` and `no_record` flags, so a thin area never reads as reassuring.
* **Citywide patterns:** time of day and day of week as citywide shares, the same for every area. Bike value is only the toggle that picks the lock advice.
* **Lock advice:** a one-lock or two-lock recommendation chosen by bike value, with steps and sources from Polizei Berlin, the police crime-prevention service (ProPK), ADFC and VdS. It does not depend on the area's tier.

The lookup also holds the median stolen bicycle value (`SCHADENSHOEHE`, the area's own when it has enough values, otherwise the citywide one) and the citywide share of thefts where a lock was defeated. The frontend does not show them yet.

**What it is not.** The tier is not the chance that a bike is stolen. There is no exposure adjustment, so busy places collect more reports.

---

## 🏗️ System Architecture

LockOut is a static precompute. A Python pipeline turns the police CSV into one schema-checked JSON file; the frontend reads that file and the area polygons in the browser. Nothing runs on a server.

```text
police CSV -> fetch -> audit -> clean -> model -> lookup_schema_v1.json -> frontend/public/ -> browser
```

**Python layers.** `src/lockout/` imports downwards only: `config, paths <- geo, ingest <- pipeline <- models <- lookup <- cli`. `tests/test_layers.py` enforces this and that only `cli/` has `sys.exit` or a `__main__` block.

| Layer | Responsibility |
| --- | --- |
| `config`, `paths` | Constants (lag cutoff, time bands, day groups, required columns) and every repo path |
| `ingest` | Download of the police CSV with cache fallback; CSV checks (encoding, delimiter, columns, row count, area IDs) |
| `geo` | LOR polygons and names, boundary simplification for the map, place-search gazetteer |
| `pipeline` | Cleaning: street thefts only, reporting-lag truncation, offence windows spread over time bands |
| `models` | Pure statistics: Empirical Bayes, backtest, selector hold-out, area statistics |
| `lookup` | The lookup JSON generator and its schema check |
| `cli` | The only layer with `main()`, argv and `sys.exit`; one module per command |

**Data flow and refresh.**

1. `lockout.cli.fetch` downloads `Fahrraddiebstahl.csv` from `polizei-berlin.eu` (excluded from Git). A download under 1 MB is discarded. If the download fails, the cached CSV is used for up to 21 days (the age is kept in `data/raw/.fetched_at`); after that the command fails.
2. `lockout.cli.build_lookup` cleans the CSV, scores the model on two backtest folds, prints the results, and writes `data/processed/lookup_schema_v1.json` only if it matches `schemas/lookup_v1.schema.json` and holds no NaN or infinity. It exits without writing if the cleaned CSV, complete up to the last month end at least 14 days before its latest report, ends before the last backtest fold (29 Sep 2026).
3. `lockout.cli.build_public` copies the lookup to `frontend/public/` and writes `areas.geojson`, the 542 polygons simplified to about 15 m.
4. A monthly GitHub Action (`.github/workflows/refresh_data.yaml`) fetches, audits, rebuilds the lookup and its frontend copy, schema-checks, then opens a PR; `main` is protected, so it never pushes.

**Frontend.** React + TypeScript (strict) + Vite + Tailwind + Leaflet in `frontend/`. It loads `lookup_schema_v1.json`, `areas.geojson` and, for place search, `gazetteer.json` and `gazetteer_streets.json` from `frontend/public/`, and draws the 542 areas on an OpenStreetMap basemap. Place search is optional: without the gazetteer, area-name search still works.

---

## 🧠 Statistical Modeling & Data Hygiene

* **Street filter:** drops indoor and basement break-ins (`DELIKT` is `Keller- und Bodeneinbruch`, or `ERFASSUNGSGRUND` mentions `Keller`).
* **Reporting-lag truncation:** keeps whole months: drops thefts whose offence window ended after the last month end that lies at least 14 days before the latest report date. The 95th percentile of the reporting lag is about 10 days (`lockout.cli.audit`); 14 is that figure rounded up, because late reports are missing from the lag distribution itself.
* **Offence windows:** a theft has a start and an end hour, not one time. Its weight is spread over the four time bands (Morning 6-10, Afternoon 11-16, Evening 17-21, Night 22-5) in proportion to the hours the window covers; with no hours recorded, it is spread evenly over the day. This is a proportional split, not an EM allocation. A theft belongs to the period in which its window ended.
* **Empirical Bayes:** Gamma-Poisson shrinkage of the 12-month theft count per area, first area toward its Bezirksregion (6-digit LOR prefix) and each Bezirksregion toward the city. The prior strength at each step is estimated from the data by the method of moments, so an area with few thefts moves further toward its parent.
* **Tiers:** relative percentile bands of the shrunk rates: Low 60%, Medium 25%, High 15% of areas. Areas with the same rate get the same, higher tier.
* **Confidence:** from all street thefts in the area in the 12-month window: LOW below 5 (the same line as `limited_data`), MEDIUM 5 to 19, HIGH from 20.
* **Median stolen value:** an area's own median when at least 20 of its thefts have a usable value, the citywide median otherwise. A blank, unreadable or 0 value counts as unknown.
* **Selectors:** time band, day group (Mon-Thu, Friday, weekend) and bike value (split at EUR 1000) are stored as citywide shares in the lookup, each with a hold-out flag. A selector gets an "area pattern" flag only if its counts are not too sparse (median of at least 5 per area and level) and area-specific shares predict both backtest folds better than the citywide shares; otherwise "citywide pattern". The lookup carries no area values for any selector (`area_values` is false).
* **Backtest:** two three-month folds (1 Apr to 30 Jun and 1 Jul to 29 Sep 2026), each with 12 months of history before it. The model beats the citywide share and the raw area history on mean Poisson deviance in both folds, with a Spearman correlation of about 0.87.

---

## 📂 Repository Structure

```text
lock-out/
├── .github/workflows/
│   ├── refresh_data.yaml                # Monthly fetch, audit, schema check and PR
│   ├── tests.yaml                       # ruff, pytest, schema check and the frontend build and tests on every PR and push to main
│   ├── release.yaml                     # Monthly tag and GitHub Release when frontend/ changed
│   └── deploy.yaml                      # Builds a v* tag and deploys it to GitHub Pages
├── data/
│   ├── raw/                             # LOR polygons (tracked), police CSV (git-ignored)
│   └── processed/lookup_schema_v1.json  # The precomputed lookup
├── frontend/                            # React + TypeScript + Vite + Leaflet app
│   └── public/                          # JSON the app reads, written by lockout.cli.build_public and build_gazetteer
├── schemas/lookup_v1.schema.json        # JSON Schema of the lookup file
├── src/lockout/
│   ├── config.py, paths.py              # Constants and every repo path
│   ├── ingest/                          # Downloader with cache fallback, CSV checks
│   ├── geo/                             # Polygons, boundary simplification, gazetteer
│   ├── pipeline/                        # Cleaning
│   ├── models/                          # Pure statistics
│   ├── lookup/                          # Lookup generator and schema check
│   └── cli/                             # Commands: uv run python -m lockout.cli.<name>
├── tests/                               # pytest, including the layer rule and the schema check
├── pyproject.toml / uv.lock             # Dependencies and the exact locked versions
└── .python-version                      # Python version used by uv
```

---

## 🚀 Quickstart

### Prerequisites

* **Python 3.11+** and [uv](https://docs.astral.sh/uv/getting-started/installation/)
* **Node.js 22.13+** (22.x, 24 or 26+; not 23 or 25) for the frontend

### 1. Environment Setup

```bash
git clone https://github.com/mattscherzer/lock-out.git
cd lock-out
uv sync   # creates .venv with the Python and package versions from uv.lock
```

### 2. Run the Pipeline

Each command runs from the repo root. The ones that read the police CSV take an optional path to it and default to the file in `data/raw/`.

```bash
uv run python -m lockout.cli.fetch          # download the police CSV, or fall back to the cached one
uv run python -m lockout.cli.audit          # audit the raw CSV; prints, writes nothing
uv run python -m lockout.cli.clean          # writes data/processed/street_thefts_clean.csv for inspection
uv run python -m lockout.cli.build_lookup   # EB model; writes data/processed/lookup_schema_v1.json
uv run python -m lockout.cli.area_stats     # prints median-value and confidence counts
uv run python -m lockout.cli.build_public   # writes frontend/public/areas.geojson and the lookup copy
uv run python -m lockout.cli.check_lookup   # schema check; exits 1 if a lookup file does not match
```

Separate from the main run: `lockout.cli.build_gazetteer` writes the place-search files in `frontend/public/` from downloaded street, postcode and station data (see its docstring).

### 3. Run the Tests

CI runs these on every PR (`.github/workflows/tests.yaml`):

```bash
uv run ruff check src tests
uv run ruff format --check src tests
uv run pytest
uv run python -m lockout.cli.check_lookup
cd frontend && npm run build && npm test
```

### 4. Run the Frontend

Needs internet access (the basemap tiles load from `tile.openstreetmap.org`).

```bash
cd frontend
npm install
npm run dev        # dev server, open the printed URL (http://localhost:5173)
```

To test the production build instead:

```bash
npm run build && npm run preview   # serves dist/ at http://localhost:4173
```

`npm run typecheck` and `npm test` run the type check and the tests. More in [frontend/README.md](frontend/README.md).

---

## 🔄 Automated Data Refresh (CI/CD)

The GitHub Actions workflow `.github/workflows/refresh_data.yaml` runs on the 17th of each month at `06:00 UTC` (and supports manual triggers via `workflow_dispatch`):

1. Restores the last known good `fahrraddiebstahl.csv` from the GitHub Actions cache.
2. Runs `uv run python -m lockout.cli.fetch` to pull fresh data from `polizei-berlin.eu` (or retain the cached copy if the portal is down).
3. Runs `lockout.cli.audit`, then `lockout.cli.build_lookup` and `lockout.cli.build_public` to regenerate the lookup and its frontend copy.
4. Checks the lookup against the schema and opens a pull request when the lookup or the area polygons changed; `main` is branch-protected, so a direct push is not possible. The bot's PR does not start the required `pytest` check: close and reopen it (or use **Update branch** when offered) before merging. A manual run with **Dry run** ticked opens the PR even without a data change, to test this path; close that PR without merging.

---

## 🚢 Releases

The site is `https://mattscherzer.github.io/lock-out/`. On the 20th of each month at `06:00 UTC` (`.github/workflows/release.yaml`) the workflow checks whether `frontend/` changed since the last `vMAJOR.MINOR.PATCH` tag. If so, it builds and tests, tags `main` with the next minor version (the first release is `v1.0.0`), publishes a GitHub Release with generated notes and starts `deploy.yaml`, which builds that tag and deploys it. No change means no release.

The site reads its own copy of the lookup, `frontend/public/lookup_schema_v1.json`. The refresh PR updates that copy, so new data ships with the next release once the PR is merged.

- **Out of cycle:** run *Release* manually and pick `patch`, `minor` or `major`. It only runs from `main`, and it is still skipped when nothing changed since the last tag.
- **Roll back, or deploy a tag whose deploy failed:** run *Deploy to GitHub Pages* with *Use workflow from* set to that `v*` tag. A failed deploy leaves the tag in place, so the next monthly run sees no change and does not retry it. The `github-pages` environment accepts nothing but `v*` tags, so `main` never deploys directly.
- **Approval:** every deploy waits for approval from `mattscherzer` (required reviewer on the `github-pages` environment), so a stray `v*` tag cannot ship by itself. After the monthly release, approve the pending *Deploy* run in the Actions tab. The ruleset *Release tags are immutable* stops released tags from being moved or deleted.

---

## 🔒 Privacy & Ethics

* **No user tracking:** the site is static. There are no accounts, no analytics and no server that receives user input; place search matches typed text against the bundled gazetteer files in the browser. The basemap tiles come from `tile.openstreetmap.org`, which sees the visitor's IP address and the map area viewed.
* **Location:** "Use my location" reads one position when asked and finds the area in the browser. The position is never stored or sent; the basemap tiles requested around it follow the map view as usual.
* **Non-Stigmatizing Framing:** Tiers describe reported thefts compared with other areas, never labeling neighborhoods as "unsafe", and they are not the risk to a particular bike. The lock advice is the same in every area.

---

## 📜 Data Sources & Legal Attribution

This project relies on open public datasets and complies with their respective attribution requirements:

* **Bicycle Theft Data:** *Datenquelle: Polizei Berlin – [Fahrraddiebstahl in Berlin](https://daten.berlin.de/) (Licensed under [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/))*.
* **Spatial Boundaries (LOR 2021):** *Amt für Statistik Berlin-Brandenburg / Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen – [ODIS Berlin](https://daten.odis-berlin.de/) (Licensed under dl-de/by-2-0)*.
* **Basemap:** *© [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (Licensed under [ODbL](https://opendatacommons.org/licenses/odbl/))*.
* **Place Search:** *Amt für Statistik Berlin-Brandenburg, postcodes and streets via the Berlin geoportal (Licensed under CC-BY 3.0); station names from the VBB GTFS data (VBB licence not yet confirmed).*
* **Lock Advice:** guidance from Polizei Berlin, the police crime-prevention service (ProPK), the ADFC and the VdS 2597 standard for two-wheeler locks; the page links are in the app's advice details.

---

## 📄 License

Distributed under the GNU General Public License v3.0. See [LICENSE](./LICENSE) for more information.
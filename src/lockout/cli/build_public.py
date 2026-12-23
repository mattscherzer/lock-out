"""Build frontend/public files from the LOR GeoJSON.

Writes areas.geojson (simplified boundaries) and lookup_schema_v1.json, a copy of the generator output
data/processed/lookup_schema_v1.json, so the copy follows schemas/lookup_v1.schema.json (checked in pytest).
Run from the repo root after lockout.cli.build_lookup: uv run python -m lockout.cli.build_public
"""

import json
import sys

from lockout.geo.lor import polygon_ids
from lockout.geo.simplify import simplify_ring
from lockout.lookup.schema import load
from lockout.paths import LOOKUP, POLYGONS, PUBLIC_AREAS, PUBLIC_LOOKUP


def main() -> None:
    src, lookup = load(POLYGONS), load(LOOKUP)

    features, dropped = [], 0
    for f in src["features"]:
        parts = [[simplify_ring(r) for r in poly] for poly in f["geometry"]["coordinates"]]
        # outer ring collapsed below 4 points: drop the part, holes included
        polys = [[r for r in rings if r] for rings in parts if rings[0]]
        dropped += len(parts) - len(polys)
        features.append(
            {
                "type": "Feature",
                "properties": {"id": f["properties"]["plr_id"]},
                "geometry": {"type": "MultiPolygon", "coordinates": polys},
            }
        )

    print(f"dropped {dropped} collapsed polygon parts")
    n_areas = len(polygon_ids())
    if not len(features) == len(lookup["areas"]) == n_areas:
        sys.exit(
            f"areas.geojson and the lookup must each hold {n_areas} areas, not {len(features)} and {len(lookup['areas'])}."
        )
    if {f["properties"]["id"] for f in features} != set(lookup["areas"]):
        sys.exit("areas.geojson and the lookup hold different area ids.")
    PUBLIC_AREAS.write_text(
        json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")), encoding="utf-8"
    )
    PUBLIC_LOOKUP.write_text(json.dumps(lookup, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()

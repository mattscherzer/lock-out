"""Place-search lookup: pure functions that turn street, postcode and station layers into planning-area shares."""

import geopandas as gpd
import numpy as np
import pandas as pd
import shapely

CRS = "EPSG:25833"
MIN_SHARE = 5  # percent; below this an overlap is a boundary sliver, not an area the place belongs to

# strabtypname -> display type; every entry stays searchable, unknown types are "Other"
TYPES = {
    "Strasse": "Street",
    "Verwaltungsweg": "Street",
    "fiktive Strasse Kreuzung1=Kreuzung2": "Square",
    "Gewässerabschnitt": "Water",
    "Autobahnabschnitt": "Motorway",
    "Forstamt/Jagenabschnitt": "Forest",
}


def with_keys(st: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Key every named entry by name, display type and Bezirk."""
    st = st.assign(name=st.strname.str.strip())
    st = st[st.name.ne("") & st.name.notna()].copy()
    st["key"] = st.name + "|" + st.strabtypname.map(TYPES).fillna("Other") + "|" + st.bezname
    return st


def nest(areas: dict[str, list[list]]) -> tuple[list[str], dict[str, dict[str, dict[str, list[list]]]]]:
    """{"name|type|bezirk": [[plr_id, pct], ...]} -> (ids, {bezirk: {type: {name: [[ids_index, pct], ...]}}})."""
    ids = sorted({i for v in areas.values() for i, _ in v})
    at = {i: n for n, i in enumerate(ids)}
    tree = {}
    for (bezirk, kind, name), v in sorted((key.split("|")[::-1], v) for key, v in areas.items()):
        tree.setdefault(bezirk, {}).setdefault(kind, {})[name] = [[at[i], pct] for i, pct in v]
    return ids, tree


def shares(layer: gpd.GeoDataFrame, lor: gpd.GeoDataFrame, key: str) -> dict[str, list[list]]:
    """key value -> [[plr_id, pct]] by overlapping area (polygons) or length (lines)."""
    size = shapely.area if layer.geom_type.iloc[0].endswith("Polygon") else shapely.length
    places, areas = np.asarray(layer.geometry), np.asarray(lor.geometry)
    at, i = layer.sindex.query(areas, predicate="intersects")
    # most streets lie inside one area: only the ones that cross a border need cutting
    whole = pd.MultiIndex.from_arrays(layer.sindex.query(areas, predicate="covers"))
    cross = ~pd.MultiIndex.from_arrays([at, i]).isin(whole)
    cut = places[i]
    cut[cross] = shapely.intersection(cut[cross], areas[at[cross]])
    w = pd.Series(size(cut)).groupby([layer[key].to_numpy()[i], lor["plr_id"].to_numpy()[at]]).sum()
    pct = (100 * w / w.groupby(level=0).transform("sum")).round().astype(int)
    out = {k: [] for k in pct.index.unique(level=0)}
    for (k, plr_id), share in pct[pct >= MIN_SHARE].sort_values(ascending=False).items():
        out[k].append([plr_id, share])
    return out


def stations(stops: pd.DataFrame, lor: gpd.GeoDataFrame) -> list[tuple[str, str, str, float, float]]:
    # parent stations in Berlin named "S Foo (Berlin)", "U Foo (Berlin)" or "S+U Foo (Berlin)"
    named = stops.stop_name.str.extract(r"^(?P<kind>S\+U|S|U) (?P<name>.*) \(Berlin\)$")
    s = stops.join(named)[(stops.location_type == 1) & named.kind.notna()]
    pts = gpd.GeoDataFrame(s, geometry=gpd.points_from_xy(s.stop_lon, s.stop_lat), crs="EPSG:4326").to_crs(CRS)
    hit = gpd.sjoin(pts, lor[["plr_id", "geometry"]], how="inner", predicate="within")
    return sorted({(r.name, r.kind, r.plr_id, round(r.stop_lat, 5), round(r.stop_lon, 5)) for r in hit.itertuples()})

import type { FeatureCollection, Position } from "geojson";

type Ring = Position[];

type Where = "outside" | "inside" | "edge";

const between = (v: number, a: number, b: number) => v >= Math.min(a, b) && v <= Math.max(a, b);

// Ray casting, plus an exact edge test: a point exactly on an edge is "edge", not left to the crossing count.
function inRing(ring: Ring, lon: number, lat: number): Where {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[j];
    const [x2, y2] = ring[i];
    const cross = (lon - x1) * (y2 - y1) - (lat - y1) * (x2 - x1);
    if (cross === 0 && between(lon, x1, x2) && between(lat, y1, y2)) return "edge";
    if (y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside ? "inside" : "outside";
}

// The outer ring (edge included) minus the inside of the holes: a hole's edge still belongs to the polygon.
const inPolygon = ([outer, ...holes]: Ring[], lon: number, lat: number) =>
  inRing(outer, lon, lat) !== "outside" && !holes.some((h) => inRing(h, lon, lat) === "inside");

/**
 * The id of the planning area that holds a position, or null for a position in none of them.
 * Built once from the polygons the map already loaded; a point on a shared border goes to the first area in the file.
 */
export function buildAreaFinder(
  areas: FeatureCollection,
): (lat: number, lon: number) => string | null {
  const shapes = areas.features.flatMap(({ properties, geometry }) => {
    const id: unknown = properties?.id;
    if (typeof id !== "string") return [];
    if (geometry?.type !== "Polygon" && geometry?.type !== "MultiPolygon") return [];
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    const outer = polygons.flatMap((p) => p[0]);
    const range = (axis: 0 | 1) => {
      const all = outer.map((p) => p[axis]);
      return [Math.min(...all), Math.max(...all)] as const;
    };
    return [{ id, polygons, lons: range(0), lats: range(1) }];
  });
  // NaN is between nothing, so an unreadable position finds no area
  return (lat, lon) =>
    shapes.find(
      ({ polygons, lons, lats }) =>
        between(lon, ...lons) &&
        between(lat, ...lats) &&
        polygons.some((p) => inPolygon(p, lon, lat)),
    )?.id ?? null;
}

#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "shapely>=2.0.0",
# ]
# ///
"""
Fetches major named lakes, reservoirs, and rivers inside the Banff & Kananaskis
study bbox from OpenStreetMap Overpass API, simplifies geometries for zero-lag
browser rendering, and saves a compact GeoJSON to src/data/rockies_water.json.
"""

from __future__ import annotations

import json
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import LineString, Polygon, mapping
from shapely.ops import linemerge, polygonize

# Study bbox: [west, south, east, north]
WEST, SOUTH, EAST, NORTH = -116.65, 50.60, -114.85, 51.65

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

QUERY = f"""
[out:json][timeout:60];
(
  way["natural"="water"]["name"]({SOUTH},{WEST},{NORTH},{EAST});
  relation["natural"="water"]["name"]({SOUTH},{WEST},{NORTH},{EAST});
  way["waterway"="river"]["name"~"^(Bow River|Spray River|Kananaskis River|Cascade River|Ghost River|Elbow River|Highwood River|Kicking Horse River)$"]({SOUTH},{WEST},{NORTH},{EAST});
);
out body;
>;
out skel qt;
"""


def fetch_overpass() -> dict:
    data = urllib.parse.urlencode({"data": QUERY}).encode("utf-8")
    last_err: Exception | None = None
    for url in OVERPASS_URLS:
        try:
            print(f"Querying Overpass API: {url}")
            req = urllib.request.Request(
                url,
                data=data,
                headers={"User-Agent": "rockies-geo-interactive-map/1.0"},
            )
            with urllib.request.urlopen(req, timeout=75) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as err:
            print(f"  Endpoint failed ({err}); trying fallback...")
            last_err = err
    raise RuntimeError(f"All Overpass endpoints failed: {last_err}")


def round_coords(obj):
    if isinstance(obj, list):
        if len(obj) == 2 and all(isinstance(v, (int, float)) for v in obj):
            return [round(float(obj[0]), 5), round(float(obj[1]), 5)]
        return [round_coords(x) for x in obj]
    return obj


def main() -> None:
    payload = fetch_overpass()
    elements = payload.get("elements", [])

    nodes: dict[int, tuple[float, float]] = {}
    ways: dict[int, dict] = {}
    relations: list[dict] = []

    for el in elements:
        t = el.get("type")
        if t == "node":
            nodes[el["id"]] = (float(el["lon"]), float(el["lat"]))
        elif t == "way":
            ways[el["id"]] = el
        elif t == "relation":
            relations.append(el)

    features: list[dict] = []
    used_way_ids: set[int] = set()

    # 1. Relation lakes (e.g., Lake Minnewanka, Spray Lakes, Kananaskis Lakes)
    for rel in relations:
        tags = rel.get("tags", {})
        name = tags.get("name", "").strip()
        if not name:
            continue
        lines = []
        for m in rel.get("members", []):
            if m.get("type") == "way" and m.get("ref") in ways:
                w = ways[m["ref"]]
                used_way_ids.add(w["id"])
                coords = [nodes[nid] for nid in w.get("nodes", []) if nid in nodes]
                if len(coords) >= 2:
                    lines.append(LineString(coords))
        if not lines:
            continue
        polys = list(polygonize(lines))
        for poly in polys:
            if poly.area < 0.000015:
                continue
            simp = poly.simplify(0.00018, preserve_topology=True)
            if not simp.is_empty:
                geom = mapping(simp)
                geom["coordinates"] = round_coords(geom["coordinates"])
                features.append(
                    {
                        "type": "Feature",
                        "properties": {"name": name, "kind": "lake"},
                        "geometry": geom,
                    }
                )

    # 2. Simple closed-way lakes and named rivers
    river_segments: dict[str, list[LineString]] = {}
    for wid, w in ways.items():
        if wid in used_way_ids:
            continue
        tags = w.get("tags", {})
        name = tags.get("name", "").strip()
        if not name:
            continue
        coords = [nodes[nid] for nid in w.get("nodes", []) if nid in nodes]
        if len(coords) < 2:
            continue

        if tags.get("natural") == "water" and len(coords) >= 4 and coords[0] == coords[-1]:
            poly = Polygon(coords)
            if poly.is_valid and poly.area >= 0.000015:
                simp = poly.simplify(0.00018, preserve_topology=True)
                if not simp.is_empty:
                    geom = mapping(simp)
                    geom["coordinates"] = round_coords(geom["coordinates"])
                    features.append(
                        {
                            "type": "Feature",
                            "properties": {"name": name, "kind": "lake"},
                            "geometry": geom,
                        }
                    )
        elif tags.get("waterway") == "river":
            river_segments.setdefault(name, []).append(LineString(coords))

    for river_name, segs in river_segments.items():
        merged = linemerge(segs)
        geoms = [merged] if merged.geom_type == "LineString" else list(merged.geoms)
        for g in geoms:
            simp = g.simplify(0.00025, preserve_topology=True)
            if not simp.is_empty:
                geom = mapping(simp)
                geom["coordinates"] = round_coords(geom["coordinates"])
                features.append(
                    {
                        "type": "Feature",
                        "properties": {"name": river_name, "kind": "river"},
                        "geometry": geom,
                    }
                )

    fc = {"type": "FeatureCollection", "features": features}
    out_path = Path("src/data/rockies_water.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(fc, separators=(",", ":")), encoding="utf-8")

    size_kb = out_path.stat().st_size / 1024.0
    lakes_n = sum(1 for f in features if f["properties"]["kind"] == "lake")
    rivers_n = sum(1 for f in features if f["properties"]["kind"] == "river")
    print(f"Saved {out_path} ({size_kb:.1f} KB) | {lakes_n} lake polygons, {rivers_n} river lines")


if __name__ == "__main__":
    main()

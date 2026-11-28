#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "numpy>=1.26.0",
#   "pyproj>=3.6.0",
#   "pystac-client>=0.8.0",
#   "rasterio>=1.3.10",
# ]
# ///
"""
Automated NRCan CanElevation (mrdem-30) DTM fetcher and Web Mercator preparation script.

Queries the public NRCan STAC API for the project bbox in project_spec.json,
streams only the intersecting COG windows via HTTP range requests, mosaics them,
and warps to a Web Mercator (EPSG:3857) tile-aligned Float32 GeoTIFF ready for
Terrarium RGB PMTiles encoding (`just to-terrarium`).
"""

from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path

# Prevent host PostgreSQL/PostGIS PROJ_DATA/PROJ_LIB env vars from overriding
# rasterio and pyproj's own bundled PROJ >= 9 databases on Windows.
os.environ.pop("PROJ_DATA", None)
os.environ.pop("PROJ_LIB", None)

import numpy as np
import pyproj
from pyproj import CRS as PyProjCRS, Transformer

_PYPROJ_DATA_DIR = pyproj.datadir.get_data_dir()

import rasterio
from pystac_client import Client
from rasterio.crs import CRS as RasterioCRS
from rasterio.fill import fillnodata
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds as rio_transform_bounds
from rasterio.windows import Window, bounds as window_bounds, from_bounds as window_from_bounds

STAC_API_URL = "https://datacube.services.geo.ca/stac/api"
COLLECTION_ID = "mrdem-30"
ASSET_KEY = "dtm"

WEB_MERCATOR_ORIGIN = 20037508.342789244
ALIGN_ZOOM = 10
TARGET_ZOOM = 12


def compute_tile_aligned_mercator_grid(
    bbox_wgs84: tuple[float, float, float, float],
    align_zoom: int = ALIGN_ZOOM,
    target_zoom: int = TARGET_ZOOM,
) -> tuple[tuple[float, float, float, float], int, int]:
    """
    Transforms a WGS84 bbox to EPSG:3857 and snaps outward to exact `align_zoom`
    Web Mercator tile boundaries at `target_zoom` pixel resolution (256 px/tile).
    This prevents partial-tile nodata cliffs at tile edges and eliminates RGB
    interpolation seams during `rio rgbify` -> `gdal_translate -of MBTILES`.
    """
    to_3857 = Transformer.from_crs("EPSG:4326", "EPSG:3857", always_xy=True)
    minx, miny, maxx, maxy = to_3857.transform_bounds(*bbox_wgs84, densify_pts=21)

    world_span = 2.0 * WEB_MERCATOR_ORIGIN
    align_tile_span = world_span / (2**align_zoom)
    pixels_per_align_tile = 256 * (2 ** (target_zoom - align_zoom))

    col_min = math.floor((minx + WEB_MERCATOR_ORIGIN) / align_tile_span)
    col_max = math.ceil((maxx + WEB_MERCATOR_ORIGIN) / align_tile_span)
    row_min = math.floor((WEB_MERCATOR_ORIGIN - maxy) / align_tile_span)
    row_max = math.ceil((WEB_MERCATOR_ORIGIN - miny) / align_tile_span)

    left = -WEB_MERCATOR_ORIGIN + col_min * align_tile_span
    right = -WEB_MERCATOR_ORIGIN + col_max * align_tile_span
    top = WEB_MERCATOR_ORIGIN - row_min * align_tile_span
    bottom = WEB_MERCATOR_ORIGIN - row_max * align_tile_span

    width = (col_max - col_min) * pixels_per_align_tile
    height = (row_max - row_min) * pixels_per_align_tile

    return (left, bottom, right, top), width, height


def resolve_dtm_href(item) -> str | None:
    if ASSET_KEY in item.assets:
        return item.assets[ASSET_KEY].href
    for key, asset in item.assets.items():
        if "dtm" in key.lower():
            return asset.href
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch and clip NRCan mrdem-30 DTM.")
    parser.add_argument("--spec", default="project_spec.json", help="Path to project_spec.json")
    parser.add_argument("--out", default="raw-data/rockies_dtm.tif", help="Output GeoTIFF path")
    args = parser.parse_args()

    spec_path = Path(args.spec)
    with spec_path.open("r", encoding="utf-8") as f:
        spec = json.load(f)

    bbox_wgs84 = tuple(float(x) for x in spec["bbox_wgs84"])
    if len(bbox_wgs84) != 4:
        raise ValueError(f"Expected 4-element bbox_wgs84, got {bbox_wgs84}")

    dst_bounds_3857, dst_width, dst_height = compute_tile_aligned_mercator_grid(bbox_wgs84)
    dst_transform = from_bounds(*dst_bounds_3857, width=dst_width, height=dst_height)

    to_wgs84 = Transformer.from_crs("EPSG:3857", "EPSG:4326", always_xy=True)
    aligned_wgs84 = to_wgs84.transform_bounds(*dst_bounds_3857, densify_pts=21)

    print(f"Requested WGS84 bbox : {[round(v, 5) for v in bbox_wgs84]}")
    print(f"Aligned z{ALIGN_ZOOM} WGS84 bbox: {[round(v, 5) for v in aligned_wgs84]}")
    print(f"Target EPSG:3857 grid: {dst_width}x{dst_height} px @ z{TARGET_ZOOM} resolution")

    print(f"Querying STAC API: {STAC_API_URL} (collection={COLLECTION_ID})...")
    client = Client.open(STAC_API_URL)
    search = client.search(collections=[COLLECTION_ID], bbox=list(aligned_wgs84))
    items = list(search.items())
    if not items:
        raise RuntimeError(f"No STAC items found in {COLLECTION_ID} for bbox {aligned_wgs84}")

    print(f"Found {len(items)} STAC item(s): {[item.id for item in items]}")

    dst_array = np.full((dst_height, dst_width), np.nan, dtype=np.float32)

    gdal_env = {
        "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
        "CPL_VSIL_CURL_ALLOWED_EXTENSIONS": ".tif,.tiff",
        "GDAL_HTTP_MERGE_CONSECUTIVE_RANGES": "YES",
        "GDAL_HTTP_MULTIPLEX": "YES",
        "VSI_CACHE": "TRUE",
        "VSI_CACHE_SIZE": "67108864",
        "AWS_NO_SIGN_REQUEST": "YES",
    }

    used_items = 0
    with rasterio.Env(**gdal_env):
        for item in items:
            href = resolve_dtm_href(item)
            if not href:
                print(f"  Skipping {item.id}: no '{ASSET_KEY}' asset")
                continue

            print(f"  Streaming window from {item.id} -> {href}")
            with rasterio.open(href) as src:
                if src.crs is None:
                    raise RuntimeError(f"Asset {href} has no CRS metadata.")

                # Extract horizontal 2D CRS if source uses a compound CRS (e.g. EPSG:3979 + CGVD2013)
                # so orthometric elevations in meters above sea level are preserved verbatim.
                pyproj.datadir.set_data_dir(_PYPROJ_DATA_DIR)
                parsed_crs = PyProjCRS.from_wkt(src.crs.to_wkt())
                horiz_pyproj = parsed_crs.sub_crs_list[0] if parsed_crs.is_compound else parsed_crs
                epsg_code = horiz_pyproj.to_epsg()
                src_horiz_crs = (
                    RasterioCRS.from_epsg(epsg_code)
                    if epsg_code
                    else RasterioCRS.from_wkt(horiz_pyproj.to_wkt())
                )
                print(f"    Source CRS: {parsed_crs.name} -> Horizontal 2D CRS: {src_horiz_crs}")

                s_left, s_bottom, s_right, s_top = rio_transform_bounds(
                    "EPSG:3857", src_horiz_crs, *dst_bounds_3857, densify_pts=21
                )
                # Pad by 1500 source units (meters in EPSG:3979) to avoid edge boundary gaps
                pad = 1500.0 if not src_horiz_crs.is_geographic else 0.02
                s_left -= pad
                s_bottom -= pad
                s_right += pad
                s_top += pad

                ix_left = max(s_left, src.bounds.left)
                ix_bottom = max(s_bottom, src.bounds.bottom)
                ix_right = min(s_right, src.bounds.right)
                ix_top = min(s_top, src.bounds.top)

                if ix_left >= ix_right or ix_bottom >= ix_top:
                    print(f"    Item {item.id} does not intersect target bounds; skipping.")
                    continue

                raw_win = window_from_bounds(
                    ix_left, ix_bottom, ix_right, ix_top, transform=src.transform
                )
                full_win = Window(0, 0, src.width, src.height)
                win = raw_win.round_offsets().round_lengths().intersection(full_win)
                if win.width <= 0 or win.height <= 0:
                    continue

                print(
                    f"    Reading source window: {int(win.width)}x{int(win.height)} px in {src_horiz_crs}"
                )
                src_data = src.read(1, window=win).astype(np.float32, copy=False)
                win_bounds = window_bounds(win, src.transform)
                win_transform = from_bounds(
                    *win_bounds, width=int(win.width), height=int(win.height)
                )

                # Mask source nodata or extreme sentinel values to NaN before bilinear warp
                src_clean = src_data.copy()
                if src.nodata is not None and np.isfinite(src.nodata):
                    src_clean[np.isclose(src_clean, float(src.nodata))] = np.nan
                src_clean[src_clean < -500.0] = np.nan
                src_clean[src_clean > 9000.0] = np.nan

                warped = np.full((dst_height, dst_width), np.nan, dtype=np.float32)
                reproject(
                    source=src_clean,
                    destination=warped,
                    src_transform=win_transform,
                    src_crs=src_horiz_crs,
                    src_nodata=np.nan,
                    dst_transform=dst_transform,
                    dst_crs="EPSG:3857",
                    dst_nodata=np.nan,
                    resampling=Resampling.bilinear,
                )

                write_mask = ~np.isfinite(dst_array) & np.isfinite(warped)
                dst_array[write_mask] = warped[write_mask]
                used_items += 1

    if used_items == 0 or not np.any(np.isfinite(dst_array)):
        raise RuntimeError("No valid elevation pixels were fetched for the requested bbox.")

    missing_count = int(np.sum(~np.isfinite(dst_array)))
    if missing_count > 0:
        print(f"Interpolating {missing_count} nodata pixel(s)...")
        dst_array = fillnodata(
            dst_array,
            mask=np.isfinite(dst_array).astype(np.uint8),
            max_search_distance=250.0,
        )
        still_missing = ~np.isfinite(dst_array)
        if np.any(still_missing):
            dst_array[still_missing] = float(np.nanmedian(dst_array))

    elev_min = float(np.min(dst_array))
    elev_max = float(np.max(dst_array))
    elev_mean = float(np.mean(dst_array))
    elev_std = float(np.std(dst_array))

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    profile = {
        "driver": "GTiff",
        "dtype": "float32",
        "width": dst_width,
        "height": dst_height,
        "count": 1,
        "crs": "EPSG:3857",
        "transform": dst_transform,
        "tiled": True,
        "blockxsize": 512,
        "blockysize": 512,
        "compress": "DEFLATE",
        "predictor": 3,
    }

    with rasterio.open(out_path, "w", **profile) as dst:
        dst.write(dst_array, 1)
        dst.update_tags(
            1,
            STATISTICS_MINIMUM=f"{elev_min:.3f}",
            STATISTICS_MAXIMUM=f"{elev_max:.3f}",
            STATISTICS_MEAN=f"{elev_mean:.3f}",
            STATISTICS_STDDEV=f"{elev_std:.3f}",
            AREA_OR_POINT="Area",
        )

    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(
        f"Saved {out_path} ({size_mb:.2f} MB) | "
        f"Elevation min={elev_min:.1f} m, max={elev_max:.1f} m, mean={elev_mean:.1f} m"
    )


if __name__ == "__main__":
    main()

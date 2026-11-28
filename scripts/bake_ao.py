#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "numpy>=1.26.0",
#   "rasterio>=1.3.10",
# ]
# ///
"""
Computes a multi-scale Sky-View Factor (SVF) / Ambient Occlusion (AO) shadow veil
from raw-data/rockies_dtm.tif for Blender-style cavity and valley shading.

Outputs an RGBA uint8 GeoTIFF (deep alpine-indigo shadow RGB with SVF-derived alpha)
aligned to the exact Web Mercator pixel grid of the input DEM, ready for WebP
MBTiles -> PMTiles packaging via `just to-ao-pmtiles`.
"""

from __future__ import annotations

import argparse
import math
import os
from pathlib import Path

os.environ.pop("PROJ_DATA", None)
os.environ.pop("PROJ_LIB", None)

import numpy as np
import rasterio


# 8 compass ray directions (dy, dx) in pixel grid coordinates
RAY_DIRS: list[tuple[int, int]] = [
    (-1, 0),
    (-1, 1),
    (0, 1),
    (1, 1),
    (1, 0),
    (1, -1),
    (0, -1),
    (-1, -1),
]

# Multi-scale sample radii in pixels (~50 m local gullies to ~1.5 km glacial cirques)
RADII_PX: list[int] = [2, 4, 8, 16, 32, 60]

# Deep cool alpine-indigo shadow color (R, G, B) for Blender-style studio fill
SHADOW_RGB = (5, 11, 24)


def shift_edge_clamped(arr: np.ndarray, dy: int, dx: int) -> np.ndarray:
    """Shifts a 2D array by (dy, dx) pixels with edge replication (zero wrap artifacts)."""
    h, w = arr.shape
    out = np.empty_like(arr)

    if dy >= 0:
        src_y0, src_y1 = 0, h - dy
        dst_y0, dst_y1 = dy, h
    else:
        src_y0, src_y1 = -dy, h
        dst_y0, dst_y1 = 0, h + dy

    if dx >= 0:
        src_x0, src_x1 = 0, w - dx
        dst_x0, dst_x1 = dx, w
    else:
        src_x0, src_x1 = -dx, w
        dst_x0, dst_x1 = 0, w + dx

    out[dst_y0:dst_y1, dst_x0:dst_x1] = arr[src_y0:src_y1, src_x0:src_x1]

    if dy > 0:
        out[:dy, :] = out[dy : dy + 1, :]
    elif dy < 0:
        out[h + dy :, :] = out[h + dy - 1 : h + dy, :]

    if dx > 0:
        out[:, :dx] = out[:, dx : dx + 1]
    elif dx < 0:
        out[:, w + dx :] = out[:, w + dx - 1 : w + dx]

    return out


def compute_sky_view_factor(dem: np.ndarray, ground_pixel_m: float) -> np.ndarray:
    """
    Computes Sky-View Factor (0..1) across 8 azimuths and 6 logarithmic radii.
    1.0 = fully open ridge/summit; lower values = deeply incised cirques and valleys.
    """
    sin_horizon_sum = np.zeros_like(dem, dtype=np.float32)

    for dy_unit, dx_unit in RAY_DIRS:
        step_scale = math.hypot(dy_unit, dx_unit) * ground_pixel_m
        max_slope = np.zeros_like(dem, dtype=np.float32)

        for r in RADII_PX:
            neighbor = shift_edge_clamped(dem, -dy_unit * r, -dx_unit * r)
            slope = (neighbor - dem) / (r * step_scale)
            np.maximum(max_slope, slope, out=max_slope)

        # sin(atan(s)) = s / sqrt(1 + s^2)
        sin_h = max_slope / np.sqrt(1.0 + max_slope * max_slope)
        sin_horizon_sum += sin_h

    svf = 1.0 - (sin_horizon_sum / float(len(RAY_DIRS)))
    return np.clip(svf, 0.0, 1.0)


def main() -> None:
    parser = argparse.ArgumentParser(description="Bake Sky-View Ambient Occlusion GeoTIFF.")
    parser.add_argument("--input", default="raw-data/rockies_dtm.tif", help="Input EPSG:3857 DEM")
    parser.add_argument("--output", default="raw-data/rockies_ao.tif", help="Output RGBA AO GeoTIFF")
    args = parser.parse_args()

    in_path = Path(args.input)
    out_path = Path(args.output)

    with rasterio.open(in_path) as src:
        dem = src.read(1).astype(np.float32)
        profile = src.profile.copy()
        # Convert EPSG:3857 pixel size at ~51.1 deg N to true ground meters
        merc_px = abs(src.transform.a)
        ground_pixel_m = merc_px * math.cos(math.radians(51.12))

    print(
        f"Computing 8-azimuth × {len(RADII_PX)}-radius Sky-View Factor on "
        f"{dem.shape[1]}×{dem.shape[0]} DEM (ground px ≈ {ground_pixel_m:.2f} m)..."
    )
    svf = compute_sky_view_factor(dem, ground_pixel_m)

    # Convert sky-view occlusion into a velvety alpha veil:
    # Open summits/ridges (SVF >= 0.90) stay crystal clear (alpha ~ 0);
    # Deep cirques & gorges (SVF ~ 0.40-0.65) receive rich indigo cavity shading.
    occlusion = np.clip((0.94 - svf) / 0.56, 0.0, 1.0)
    alpha = np.clip(np.power(occlusion, 1.25) * 215.0, 0.0, 215.0).astype(np.uint8)

    r_band = np.full(dem.shape, SHADOW_RGB[0], dtype=np.uint8)
    g_band = np.full(dem.shape, SHADOW_RGB[1], dtype=np.uint8)
    b_band = np.full(dem.shape, SHADOW_RGB[2], dtype=np.uint8)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    profile.update(
        driver="GTiff",
        dtype="uint8",
        count=4,
        nodata=None,
        compress="DEFLATE",
        predictor=2,
        tiled=True,
        blockxsize=512,
        blockysize=512,
    )

    with rasterio.open(out_path, "w", **profile) as dst:
        dst.write(r_band, 1)
        dst.write(g_band, 2)
        dst.write(b_band, 3)
        dst.write(alpha, 4)
        dst.colorinterp = (
            rasterio.enums.ColorInterp.red,
            rasterio.enums.ColorInterp.green,
            rasterio.enums.ColorInterp.blue,
            rasterio.enums.ColorInterp.alpha,
        )

    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(
        f"Saved {out_path} ({size_mb:.2f} MB) | "
        f"SVF min={float(svf.min()):.3f}, median={float(np.median(svf)):.3f}, "
        f"max={float(svf.max()):.3f} | Alpha max={int(alpha.max())}"
    )


if __name__ == "__main__":
    main()

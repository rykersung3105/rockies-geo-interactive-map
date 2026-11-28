# Canadian Rockies 3D Geo-Elevation Dashboard

**Live Deployment:** https://rockies-geo-interactive-map.mingyusung31.workers.dev

An interactive, cloud-native 3D terrain, bedrock geology, and alpine weather dashboard covering **Banff National Park and Kananaskis Country** (`[-116.65, 50.60, -114.85, 51.65]`) in the Alberta Cordillera.

Created by **Ryker Sung**.

---

## Overview

This project combines 30-meter orthometric digital terrain models from Natural Resources Canada with real-time WebGL hillshade illumination, cordilleran bedrock geology mapping, live alpine meteorological forecasts, and client-side elevation transect analysis—delivered through a zero-server static architecture backed by HTTP byte-range streaming on Cloudflare R2.

### Key Capabilities

- **3D WebGL Terrain, Sky-View Ambient Occlusion & Hypsometric Relief:** Streams Terrarium-encoded RGB elevation tiles (`z7–z12`) and a pre-baked multi-scale Sky-View Factor Ambient Occlusion WebP archive (`rockies_ao.pmtiles`) directly from Cloudflare R2 via HTTP `206 Partial Content` range requests, paired with an Imhof-inspired alpine `color-relief` ramp (`778 m – 3,545 m` ASL), dual-pass warm/cool hillshade lighting, and a dark-masked study-area frame with locked camera extent bounds.
- **Dynamic Sun Illumination & Vertical Exaggeration:** Real-time controls for vertical terrain exaggeration (`0.5×` to `2.5×`), Studio Ambient Occlusion cavity depth, solar azimuth (`0°–360°` compass orientation), and solar altitude (`5°–85°`) driving both directional `hillshade` shaders and 3D scene lighting.
- **Cordilleran Bedrock Geology Overlay & ICS Age Legend:** Toggleable Macrostrat Carto raster overlay with adjustable opacity (`10%–95%`) and an integrated **ICS Bedrock Age Key** in the sidebar explaining the NW–SE Rocky Mountain thrust sheets (with live row highlighting synced to clicked points).
- **Click-to-Inspect Peak & Valley Diagnostics:** Clicking any ridge, summit, or valley floor queries:
  - True unexaggerated orthometric elevation (`m` and `ft ASL`) sampled directly from the loaded DEM mesh.
  - **Macrostrat v2 API** for bedrock unit name, geologic age/interval (`Ma`), lithology, and stratigraphic description.
  - **Open-Meteo Forecast API** for live 2 m air temperature, 10 m wind speed, and WMO alpine weather conditions.
- **50-Sample Point-to-Point Elevation Transect:** Interactive two-point profile tool powered by `@turf/turf` (`lineString`, `length`, `along`) that samples 50 intervals across the 3D terrain mesh and renders a responsive SVG elevation profile with total distance, min/max elevation, cumulative elevation gain/loss, slope grade (`%`), and a synchronized 3D ridge scrub marker.

---

## System Architecture

```mermaid
flowchart LR
    subgraph ETL["Offline Geospatial ETL Pipeline"]
        STAC["NRCan CanElevation STAC API\n(mrdem-30 COG, EPSG:3979)"]
        PY["scripts/fetch_dem.py\n(uv, pystac-client, rasterio, pyproj)"]
        TIF["raw-data/rockies_dtm.tif\n(Tile-Aligned EPSG:3857 Float32)"]
        RGB["just to-terrarium\n(rio-rgbify + GDAL MBTiles + go-pmtiles)"]
        PMT["dist-data/rockies_terrain.pmtiles\n(97.3 MiB Terrarium PNG Archive)"]
        STAC --> PY --> TIF --> RGB --> PMT
    end

    subgraph EDGE["Zero-Server Cloud Edge"]
        R2["Cloudflare R2 Bucket\n(HTTP 206 Byte-Range CDN)"]
        PAGES["Cloudflare Pages\n(Static React + Vite Bundle)"]
    end

    subgraph CLIENT["Browser Runtime (WebGL2)"]
        ML["MapLibre GL JS v5 + pmtiles Protocol"]
        TURF["@turf/turf (Lazy Chunk)\n50-Point Transect Sampling"]
        MACRO["Macrostrat Carto Tiles & v2 API"]
        METEO["Open-Meteo Forecast API"]
    end

    PMT -- "rclone (sync_r2.ps1)" --> R2
    R2 -- "pmtiles:// Range Requests" --> ML
    PAGES --> ML
    ML <--> TURF
    MACRO --> ML
    METEO --> ML
```

### Engineering Design Decisions

1. **Zero-Server Byte-Range Tile Streaming (`PMTiles` + Cloudflare R2):** Rather than running a tile server or committing ~100 MB of raster pyramids to Git, the entire multi-zoom DEM pyramid (`778` tiles across `z7–z12`) is packed into a single clustered `rockies_terrain.pmtiles` archive served directly from Cloudflare R2 with immutable caching (`Cache-Control: public, max-age=31536000, immutable`).
2. **Web Mercator Tile-Grid Alignment Pre-Encoding:** In `scripts/fetch_dem.py`, windowed subsets streamed from NRCan's `EPSG:3979` (Canada Atlas Lambert) COG are warped in `float32` onto an exact `z10`-tile-aligned / `z12`-pixel-aligned `EPSG:3857` grid (`6144 × 6144` px) *before* Terrarium RGB quantization (`height = (R * 256 + G + B / 256) - 32768`). This eliminates partial-tile nodata cliffs at bounding-box edges and prevents RGB byte-averaging seams during tile generation.
3. **Code-Split Client Bundle:** `@turf/turf` and `maplibre-gl` are isolated into dedicated Rollup chunks in `vite.config.ts`, keeping initial application startup fast while loading spatial geometry utilities on demand.

---

## Technology Stack & Tools

| Layer | Tools & Libraries |
| :--- | :--- |
| **Front-End UI & Map Engine** | React 19, TypeScript 5.7, Vite 6, MapLibre GL JS 5.1, `pmtiles` 4.2 |
| **Client Spatial Analysis** | `@turf/turf` 7.2 (great-circle transect distance & 50-interval interpolation) |
| **Geospatial ETL & Tiling** | Python (`uv`, `pystac-client`, `rasterio`, `pyproj`, `numpy`), `rio-rgbify`, GDAL (`gdalinfo`, `gdal_translate`, `gdaladdo`), `go-pmtiles`, `just` |
| **Cloud Storage & Hosting** | Cloudflare R2 (`rclone` upload automation via PowerShell), Cloudflare Pages |

---

## Data Sources & Attribution

- **Digital Elevation Model:** [Natural Resources Canada (NRCan) — Medium Resolution Digital Elevation Model (`mrdem-30`)](https://datacube.services.geo.ca/stac/api/), accessed via the CanElevation STAC API (Open Government Licence – Canada). Covers `778.5 m` to `3,545.3 m` orthometric elevation (`CGVD2013`) across Banff & Kananaskis.
- **Bedrock Geology:** [Macrostrat](https://macrostrat.org/) (`tiles.macrostrat.org/carto` raster tiles and Macrostrat v2 `/api/v2/geologic_units/map` stratigraphic API, CC BY 4.0).
- **Live Mountain Weather:** [Open-Meteo Forecast API](https://open-meteo.com/) (`/v1/forecast` current 2 m temperature, 10 m wind speed, and WMO weather codes).
- **Basemap Cartography:** Esri, HERE, Garmin, and OpenStreetMap contributors (*World Dark Gray Canvas*).

---

## Reproducing the Data Pipeline & Local Setup

### Prerequisites

- **Node.js** 20+ and `npm`
- **Python / `uv`** (for automated STAC COG windowed download & reprojection)
- **`just`**, **`rio-rgbify`**, and WSL2 **`gdal-bin`** + **`pmtiles`** CLI (only required if regenerating PMTiles from raw DEM data)
- **`rclone`** configured with an `r2` remote (only required if syncing regenerated assets to Cloudflare R2)

### 1. Install & Run Front-End Locally

```powershell
npm install
Copy-Item .env.example .env.local
# Set VITE_R2_BASE_URL in .env.local (or leave blank to stream local dist-data/rockies_terrain.pmtiles)
npm run dev
```

Open `http://localhost:5173` in Chrome.

### 2. Re-run the Full Geospatial ETL Pipeline (Optional)

```powershell
# 1. Stream, clip, and warp NRCan mrdem-30 DTM to tile-aligned EPSG:3857 Float32 GeoTIFF
uv run scripts/fetch_dem.py

# 2. Verify CRS, bounds, and elevation statistics via GDAL
just inspect raw-data/rockies_dtm.tif

# 3. Encode Terrarium RGB tiles and package into PMTiles
just to-terrarium raw-data/rockies_dtm.tif dist-data/rockies_terrain.pmtiles

# 4. Sync processed PMTiles archive to Cloudflare R2
.\scripts\sync_r2.ps1 -ProjectSlug rockies-geo-interactive-map
```

### 3. Production Build & Cloudflare Deployment

```powershell
npm run build
npx wrangler deploy
```

### 4. Embedding in a Static Portfolio Site

Append `?embed=true` to collapse the sidebar by default and display a compact **Open Full App ↗** button (optionally combine with MapLibre's `#zoom/lat/lng/bearing/pitch` hash to lock a specific mountain angle):

```html
<iframe
  src="https://rockies-geo-interactive-map.mingyusung31.workers.dev/?embed=true"
  title="Canadian Rockies 3D Geo-Elevation Dashboard"
  loading="lazy"
  allow="fullscreen"
  style="width: 100%; height: 600px; border: 0; border-radius: 12px;"
></iframe>
```

---

## Author

**Ryker Sung**

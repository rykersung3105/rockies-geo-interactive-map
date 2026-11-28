# Parameterized geospatial pipeline (Windows host -> WSL2 geospatial CLIs)
#
# Prerequisites in WSL2:
#   - gdal-bin (gdalinfo, ogrinfo, gdal_translate, ogr2ogr, gdaladdo)
#   - duckdb (with spatial extension, for GeoParquet conversion/inspection)
#   - rio-rgbify (pip install rio-rgbify)
#   - tippecanoe (v2+ with native .pmtiles output)
#   - pmtiles CLI (https://github.com/protomaps/go-pmtiles)

set windows-shell := ["powershell.exe", "-NoLogo", "-NoProfile", "-Command"]

dist_dir := "dist-data"

# List available recipes
default:
    @just --list

# Inspect metadata, CRS, bounds, and schema for raster, vector, GeoParquet, or PMTiles
inspect input:
    $ErrorActionPreference = 'Stop'; \
    $wslIn = (wsl wslpath -a ('{{input}}' -replace '\\', '/')).Trim(); \
    $ext = [System.IO.Path]::GetExtension('{{input}}').ToLowerInvariant(); \
    if ($ext -eq '.pmtiles') { wsl pmtiles show "$wslIn" } \
    elseif ($ext -in '.parquet', '.geoparquet') { wsl duckdb -c "LOAD spatial; DESCRIBE SELECT * FROM read_parquet('$wslIn'); SELECT count(*) AS feature_count FROM read_parquet('$wslIn'); SELECT DISTINCT compression FROM parquet_metadata('$wslIn');" } \
    elseif ($ext -in '.tif', '.tiff', '.img', '.vrt', '.jp2', '.nc') { wsl gdalinfo "$wslIn" } \
    else { wsl ogrinfo -so -al "$wslIn" }

# Convert a raster to a Cloud-Optimized GeoTIFF (preserves source CRS)
to-cog input output='' compression='ZSTD' blocksize='512' resampling='AVERAGE':
    $ErrorActionPreference = 'Stop'; \
    New-Item -ItemType Directory -Force -Path '{{dist_dir}}' | Out-Null; \
    $base = [System.IO.Path]::GetFileNameWithoutExtension('{{input}}'); \
    $outPath = if ('{{output}}' -ne '') { '{{output}}' } else { Join-Path '{{dist_dir}}' "$base.tif" }; \
    $wslIn = (wsl wslpath -a ('{{input}}' -replace '\\', '/')).Trim(); \
    $wslOut = (wsl wslpath -a ($outPath -replace '\\', '/')).Trim(); \
    wsl gdal_translate -of COG -co "COMPRESS={{compression}}" -co "BLOCKSIZE={{blocksize}}" -co "OVERVIEW_RESAMPLING={{resampling}}" -co "NUM_THREADS=ALL_CPUS" "$wslIn" "$wslOut"

# Encode a single-band DEM raster to Terrarium RGB tiles and package as PMTiles
# Terrarium formula: height = (R * 256 + G + B / 256) - 32768
to-terrarium input output='' min_zoom='' max_zoom='' base_val='-32768' interval='0.00390625':
    $ErrorActionPreference = 'Stop'; \
    Remove-Item Env:PROJ_DATA -ErrorAction SilentlyContinue; \
    Remove-Item Env:PROJ_LIB -ErrorAction SilentlyContinue; \
    New-Item -ItemType Directory -Force -Path '{{dist_dir}}' | Out-Null; \
    $base = [System.IO.Path]::GetFileNameWithoutExtension('{{input}}'); \
    $outPath = if ('{{output}}' -ne '') { '{{output}}' } else { Join-Path '{{dist_dir}}' "$base-terrarium.pmtiles" }; \
    $tmpRgb = Join-Path ([System.IO.Path]::GetTempPath()) "$base-rgb.tif"; \
    $tmpMb = Join-Path ([System.IO.Path]::GetTempPath()) "$base-terrarium.mbtiles"; \
    $wslRgb = (wsl wslpath -a ($tmpRgb -replace '\\', '/')).Trim(); \
    $wslMb = (wsl wslpath -a ($tmpMb -replace '\\', '/')).Trim(); \
    $wslOut = (wsl wslpath -a ($outPath -replace '\\', '/')).Trim(); \
    try { \
        rio rgbify -b {{base_val}} -i {{interval}} '{{input}}' "$tmpRgb"; \
        $gdalArgs = @('-of', 'MBTILES', '-co', 'TILE_FORMAT=PNG'); \
        if ('{{min_zoom}}' -ne '') { $gdalArgs += @('-co', 'MINZOOM={{min_zoom}}') }; \
        if ('{{max_zoom}}' -ne '') { $gdalArgs += @('-co', 'MAXZOOM={{max_zoom}}') }; \
        wsl gdal_translate @gdalArgs "$wslRgb" "$wslMb"; \
        wsl gdaladdo -r nearest "$wslMb"; \
        wsl pmtiles convert "$wslMb" "$wslOut" \
    } finally { \
        Remove-Item -Force -ErrorAction SilentlyContinue $tmpRgb, $tmpMb \
    }

# Package an RGBA Ambient Occlusion / shaded-relief GeoTIFF into a lightweight WebP PMTiles archive
to-ao-pmtiles input output='' quality='82':
    $ErrorActionPreference = 'Stop'; \
    New-Item -ItemType Directory -Force -Path '{{dist_dir}}' | Out-Null; \
    $base = [System.IO.Path]::GetFileNameWithoutExtension('{{input}}'); \
    $outPath = if ('{{output}}' -ne '') { '{{output}}' } else { Join-Path '{{dist_dir}}' "$base.pmtiles" }; \
    $tmpMb = Join-Path ([System.IO.Path]::GetTempPath()) "$base-ao.mbtiles"; \
    $wslIn = (wsl wslpath -a ('{{input}}' -replace '\\', '/')).Trim(); \
    $wslMb = (wsl wslpath -a ($tmpMb -replace '\\', '/')).Trim(); \
    $wslOut = (wsl wslpath -a ($outPath -replace '\\', '/')).Trim(); \
    try { \
        wsl gdal_translate -of MBTILES -co TILE_FORMAT=WEBP -co QUALITY={{quality}} "$wslIn" "$wslMb"; \
        wsl gdaladdo -r average "$wslMb"; \
        wsl pmtiles convert "$wslMb" "$wslOut" \
    } finally { \
        Remove-Item -Force -ErrorAction SilentlyContinue $tmpMb \
    }

# Reproject vector data to EPSG:4326 and tile to vector PMTiles via tippecanoe
to-vector-pmtiles input output='' layer='' extra_args='':
    $ErrorActionPreference = 'Stop'; \
    New-Item -ItemType Directory -Force -Path '{{dist_dir}}' | Out-Null; \
    $base = [System.IO.Path]::GetFileNameWithoutExtension('{{input}}'); \
    $outPath = if ('{{output}}' -ne '') { '{{output}}' } else { Join-Path '{{dist_dir}}' "$base.pmtiles" }; \
    $layerName = if ('{{layer}}' -ne '') { '{{layer}}' } else { $base }; \
    $tmpGeojson = Join-Path ([System.IO.Path]::GetTempPath()) "$base.geojsonseq"; \
    $wslIn = (wsl wslpath -a ('{{input}}' -replace '\\', '/')).Trim(); \
    $wslTmp = (wsl wslpath -a ($tmpGeojson -replace '\\', '/')).Trim(); \
    $wslOut = (wsl wslpath -a ($outPath -replace '\\', '/')).Trim(); \
    try { \
        wsl ogr2ogr -f GeoJSONSeq -t_srs EPSG:4326 "$wslTmp" "$wslIn"; \
        $tippeArgs = @('-o', "$wslOut", '-l', "$layerName", '--force', '--read-parallel', '--drop-densest-as-needed', '--extend-zooms-if-still-dropping', '-zg'); \
        if ('{{extra_args}}' -ne '') { $tippeArgs += ('{{extra_args}}' -split '\s+') }; \
        wsl tippecanoe @tippeArgs "$wslTmp" \
    } finally { \
        Remove-Item -Force -ErrorAction SilentlyContinue $tmpGeojson \
    }

# Convert vector data to ZSTD-compressed GeoParquet (preserves source CRS)
to-geoparquet input output='' compression='ZSTD' row_group_size='65536':
    $ErrorActionPreference = 'Stop'; \
    New-Item -ItemType Directory -Force -Path '{{dist_dir}}' | Out-Null; \
    $base = [System.IO.Path]::GetFileNameWithoutExtension('{{input}}'); \
    $outPath = if ('{{output}}' -ne '') { '{{output}}' } else { Join-Path '{{dist_dir}}' "$base.parquet" }; \
    $wslIn = (wsl wslpath -a ('{{input}}' -replace '\\', '/')).Trim(); \
    $wslOut = (wsl wslpath -a ($outPath -replace '\\', '/')).Trim(); \
    wsl duckdb -c "LOAD spatial; COPY (SELECT * FROM ST_Read('$wslIn')) TO '$wslOut' (FORMAT PARQUET, COMPRESSION '{{compression}}', ROW_GROUP_SIZE {{row_group_size}});"

# Upload dist-data artifacts (.pmtiles, .tif, .parquet) to Cloudflare R2
sync-r2 project_slug dry_run='':
    if ('{{dry_run}}' -ne '') { .\scripts\sync_r2.ps1 -ProjectSlug '{{project_slug}}' -DryRun } else { .\scripts\sync_r2.ps1 -ProjectSlug '{{project_slug}}' }

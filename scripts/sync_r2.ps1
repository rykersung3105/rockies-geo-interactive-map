<#
.SYNOPSIS
    Uploads processed GIS assets (.pmtiles, .tif, .parquet) from dist-data/ to Cloudflare R2.

.EXAMPLE
    .\scripts\sync_r2.ps1 -ProjectSlug "urban-canopy"
    .\scripts\sync_r2.ps1 -ProjectSlug "urban-canopy" -DryRun
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-z0-9]+(?:-[a-z0-9]+)*$')]
    [string]$ProjectSlug,

    [string]$SourceDir = "dist-data",

    [string]$RemoteName = "r2",

    [string]$BucketName = "gis-portfolio-assets",

    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not (Get-Command rclone -ErrorAction SilentlyContinue)) {
    throw "rclone is not installed or not on PATH. Install it from https://rclone.org/downloads/."
}

if (-not (Test-Path -Path $SourceDir -PathType Container)) {
    throw "Source directory '$SourceDir' does not exist."
}

$destination = "${RemoteName}:${BucketName}/${ProjectSlug}/"

$rcloneArgs = @(
    "copy",
    $SourceDir,
    $destination,
    "--include", "*.pmtiles",
    "--include", "*.tif",
    "--include", "*.parquet",
    "--header-upload", "Cache-Control: public, max-age=31536000, immutable",
    "--progress"
)

if ($DryRun) {
    $rcloneArgs += "--dry-run"
}

Write-Host "Syncing GIS assets from '$SourceDir' to '$destination'..." -ForegroundColor Cyan
& rclone @rcloneArgs

if ($LASTEXITCODE -ne 0) {
    throw "rclone copy failed with exit code $LASTEXITCODE."
}

Write-Host "R2 sync complete." -ForegroundColor Green

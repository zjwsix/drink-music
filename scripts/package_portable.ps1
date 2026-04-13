param(
  [string]$Version = "",
  [switch]$SkipFrontendBuild,
  [switch]$SkipTauriBuild
)

$ErrorActionPreference = "Stop"

function Require-Command {
  param([string]$Name)
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "Required command not found: $Name"
  }
}

function Resolve-Version {
  param([string]$RepoRoot, [string]$ExplicitVersion)
  if ($ExplicitVersion) { return $ExplicitVersion }

  $tauriConfPath = Join-Path $RepoRoot "src-tauri/tauri.conf.json"
  if (-not (Test-Path $tauriConfPath)) {
    throw "Cannot find tauri config: $tauriConfPath"
  }
  $tauriConf = Get-Content -Path $tauriConfPath -Raw | ConvertFrom-Json
  if (-not $tauriConf.package.version) {
    throw "package.version is missing in $tauriConfPath"
  }
  return [string]$tauriConf.package.version
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = (Resolve-Path (Join-Path $scriptDir "..")).Path
$releaseRoot = Join-Path $repoRoot "release"
$tauriReleaseDir = Join-Path $repoRoot "src-tauri/target/release"

$resolvedVersion = Resolve-Version -RepoRoot $repoRoot -ExplicitVersion $Version
$portableName = "drink-music-portable-$resolvedVersion"
$portableDir = Join-Path $releaseRoot $portableName
$zipPath = Join-Path $releaseRoot "$portableName.zip"

Write-Host "Repo root: $repoRoot"
Write-Host "Version: $resolvedVersion"
Write-Host "Portable folder: $portableDir"

Require-Command "npm"
Require-Command "cargo"

if (-not $SkipFrontendBuild) {
  Write-Host "Building frontend..."
  Push-Location (Join-Path $repoRoot "frontend")
  try {
    npm run build
  } finally {
    Pop-Location
  }
}

if (-not $SkipTauriBuild) {
  Write-Host "Building tauri release (no bundle)..."
  Push-Location $repoRoot
  try {
    cargo tauri build --bundles none
  } finally {
    Pop-Location
  }
}

$appExe = Join-Path $tauriReleaseDir "drink-music.exe"
$sidecarExe = Join-Path $tauriReleaseDir "musicdl_worker.exe"

if (-not (Test-Path $appExe)) {
  throw "Missing app executable: $appExe"
}
if (-not (Test-Path $sidecarExe)) {
  throw "Missing sidecar executable: $sidecarExe"
}

if (Test-Path $portableDir) {
  Remove-Item -LiteralPath $portableDir -Recurse -Force
}
if (Test-Path $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}
New-Item -ItemType Directory -Path $portableDir | Out-Null

Copy-Item -Path $appExe -Destination (Join-Path $portableDir "drink-music.exe")
Copy-Item -Path $sidecarExe -Destination (Join-Path $portableDir "musicdl_worker.exe")

$readmePath = Join-Path $portableDir "README-PORTABLE.txt"
$readmeText = @"
Drink Music Portable
====================

1. Keep drink-music.exe and musicdl_worker.exe in the same folder.
2. Double-click drink-music.exe to run.
3. If Windows SmartScreen appears, choose More info -> Run anyway.
"@
Set-Content -Path $readmePath -Value $readmeText -Encoding UTF8

Compress-Archive -Path (Join-Path $portableDir "*") -DestinationPath $zipPath -Force

$zipInfo = Get-Item $zipPath
Write-Host ""
Write-Host "Done."
Write-Host "Portable dir: $portableDir"
Write-Host "Portable zip: $zipPath"
Write-Host ("Zip size: {0} bytes" -f $zipInfo.Length)

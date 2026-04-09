# Build sidecar executable for Windows and copy to Tauri bin.

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Sidecar = Join-Path $Root 'sidecar'
$OutExe = Join-Path $Sidecar 'dist\musicdl_worker.exe'
$TargetExe = Join-Path $Root 'src-tauri\bin\musicdl_worker-x86_64-pc-windows-msvc.exe'

Push-Location $Sidecar
try {
  python -m pip install -r requirements.txt
  pyinstaller --onefile --name musicdl_worker --collect-submodules Cryptodome musicdl_worker.py
  New-Item -ItemType Directory -Path (Split-Path -Parent $TargetExe) -Force | Out-Null
  Copy-Item -Path $OutExe -Destination $TargetExe -Force
  Write-Host "Copied sidecar to $TargetExe"
}
finally {
  Pop-Location
}

param(
  [switch]$SharedData,
  [string]$DataRoot = ''
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# Canonical sources live in ../src; refresh the runtime layout Electron loads.
$repoRoot = Split-Path -Parent $root
$src = Join-Path $repoRoot 'src'
$distElectron = Join-Path $root 'dist-electron'
$distServer = Join-Path $root 'dist-server'
New-Item -ItemType Directory -Force -Path $distElectron, $distServer | Out-Null
Copy-Item -LiteralPath (Join-Path $src 'main\main.cjs') -Destination (Join-Path $distElectron 'main.cjs') -Force
Copy-Item -LiteralPath (Join-Path $src 'preload\preload.cjs') -Destination (Join-Path $distElectron 'preload.cjs') -Force
Copy-Item -LiteralPath (Join-Path $src 'backend\server.cjs') -Destination (Join-Path $distServer 'server.cjs') -Force

# Some agent shells export ELECTRON_RUN_AS_NODE=1; generic Electron would then
# start as plain Node and fail to resolve the built-in 'electron' module.
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
# Must be a generic Electron 45.5.0 binary (not the packaged CatCut.exe, which
# ignores the app-directory argument and loads its own embedded app.asar).
$candidates = @(
  $env:CATCUT_ELECTRON,
  (Join-Path $root 'runtime\electron.exe')
)
$exe = $candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
if (-not $exe) {
  throw 'Generic Electron runtime not found. Set CATCUT_ELECTRON to Electron 45.5.0 electron.exe.'
}

if (-not $SharedData) {
  if (-not $DataRoot) { $DataRoot = Join-Path $root '.data' }
  $env:LOCALAPPDATA = Join-Path $DataRoot 'LocalAppData'
  $env:APPDATA = Join-Path $DataRoot 'Roaming'
  New-Item -ItemType Directory -Force -Path $env:LOCALAPPDATA, $env:APPDATA | Out-Null
  Write-Host "Isolated data: $DataRoot"
} else {
  Write-Host 'Using shared CatCut data and single-instance lock.'
}

$p = Start-Process -FilePath $exe -ArgumentList '.' -WorkingDirectory $root -PassThru
Write-Host "Started $exe (pid $($p.Id)) -> $root"
if ($env:CATCUT_WAIT -eq '1') { $p.WaitForExit(); exit $p.ExitCode }

# Reconstruit build/app.asar depuis catcut-clone et met à jour catcut-portable.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-portable.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$clone = Join-Path $root 'catcut-clone'
$src = Join-Path $root 'src'
$build = Join-Path $root 'build'
$stage = Join-Path $build 'app'
$portable = Join-Path $root 'catcut-portable'

# Nettoyage sûr du dossier de staging (uniquement sous build\app).
$stageFull = [IO.Path]::GetFullPath($stage)
$buildPrefix = [IO.Path]::GetFullPath($build) + [IO.Path]::DirectorySeparatorChar
if (-not $stageFull.StartsWith($buildPrefix, [StringComparison]::OrdinalIgnoreCase) -or $stageFull -eq [IO.Path]::GetFullPath($root)) {
  throw "Unsafe staging path: $stageFull"
}
if (Test-Path -LiteralPath $stageFull) {
  $count = @(Get-ChildItem -LiteralPath $stageFull -Recurse -Force -ErrorAction Stop).Count
  Write-Host "Refreshing $stageFull ($count entries)"
  Remove-Item -LiteralPath $stageFull -Recurse -Force -ErrorAction Stop
}

$dirs = @(
  $stageFull,
  (Join-Path $stageFull 'dist-electron'),
  (Join-Path $stageFull 'backend\data')
)
foreach ($d in $dirs) { New-Item -ItemType Directory -Force -Path $d | Out-Null }

Copy-Item -LiteralPath (Join-Path $clone 'dist') -Destination (Join-Path $stageFull 'ui') -Recurse
Copy-Item -LiteralPath (Join-Path $src 'main\main.cjs') -Destination (Join-Path $stageFull 'dist-electron\main.cjs')
Copy-Item -LiteralPath (Join-Path $src 'preload\preload.cjs') -Destination (Join-Path $stageFull 'dist-electron\preload.cjs')
Copy-Item -LiteralPath (Join-Path $src 'backend\server.cjs') -Destination (Join-Path $stageFull 'backend\server.cjs')
Copy-Item -LiteralPath (Join-Path $clone 'package.json') -Destination (Join-Path $stageFull 'package.json')
Copy-Item -LiteralPath (Join-Path $root 'extracted\backend\data\preview_scripts.dat'), (Join-Path $root 'extracted\backend\data\voices.dat') -Destination (Join-Path $stageFull 'backend\data')

$asarOut = Join-Path $build 'app.asar'
& node (Join-Path $PSScriptRoot 'pack-asar.mjs') $stageFull $asarOut
if ($LASTEXITCODE -ne 0) { throw "pack-asar failed: $LASTEXITCODE" }

$targetAsar = Join-Path $portable 'resources\app.asar'
if (-not (Test-Path -LiteralPath $portable)) {
  throw "Missing portable runtime at $portable. Copy catcut-clone\runtime, rename electron.exe to CatCut.exe, delete resources\default_app.asar, and add resources\app.asar."
}
Copy-Item -LiteralPath $asarOut -Destination $targetAsar -Force
Write-Host "Updated $targetAsar"

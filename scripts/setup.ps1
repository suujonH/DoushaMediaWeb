# DoushaMediaWeb dependency setup (Windows / PowerShell 7+).
# Ensures a Node.js version matching package.json "engines.node", then installs
# dependencies with the pnpm version pinned in "packageManager" (through corepack).
# If no suitable Node is on PATH, the official build from nodejs.org is downloaded,
# verified against SHASUMS256.txt and kept in a per-user tools folder (system Node is untouched).
[CmdletBinding()]
param(
    # Where a downloaded Node is kept
    [string]$ToolsDir = (Join-Path $env:LOCALAPPDATA 'DoushaMedia\tools'),
    # Only prepare Node/pnpm, skip "pnpm install"
    [switch]$SkipInstall
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$pkg = Get-Content (Join-Path $repoRoot 'package.json') -Raw | ConvertFrom-Json
$range = $pkg.engines.node

# Supports the ">=A.B.C <D.0.0" form used by package.json
if ($range -notmatch '>=\s*(\d+)\.(\d+)\.(\d+)') { throw "Unsupported engines.node range: $range" }
$minVersion = [version]"$($Matches[1]).$($Matches[2]).$($Matches[3])"
$major = [int]$Matches[1]
$maxMajor = if ($range -match '<\s*(\d+)') { [int]$Matches[1] } else { [int]::MaxValue }

function Test-NodeVersion([string]$nodeExe) {
    try { $v = (& $nodeExe -v 2>$null).Trim().TrimStart('v') } catch { return $false }
    if (-not $v) { return $false }
    $ver = [version]$v
    return ($ver -ge $minVersion) -and ($ver.Major -lt $maxMajor)
}

$node = Get-Command node -ErrorAction SilentlyContinue
if ($node -and (Test-NodeVersion $node.Source)) {
    Write-Host "Node $(node -v) satisfies $range"
} else {
    $arch = if ([Environment]::Is64BitOperatingSystem) {
        if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
    } else { throw 'A 64-bit Windows is required' }
    $base = "https://nodejs.org/dist/latest-v$major.x"
    Write-Host "Node matching $range not found, fetching latest v$major.x ($arch) from nodejs.org"
    $sums = (Invoke-WebRequest "$base/SHASUMS256.txt" -UseBasicParsing).Content -split "`n"
    $line = $sums | Where-Object { $_ -match "node-v[\d.]+-win-$arch\.zip$" } | Select-Object -First 1
    if (-not $line) { throw "No win-$arch zip listed in $base/SHASUMS256.txt" }
    $hash, $file = $line.Trim() -split '\s+'
    $dirName = $file -replace '\.zip$', ''
    $nodeDir = Join-Path $ToolsDir $dirName

    if (-not (Test-Path (Join-Path $nodeDir 'node.exe'))) {
        New-Item -ItemType Directory -Force $ToolsDir | Out-Null
        $zip = Join-Path $ToolsDir $file
        Invoke-WebRequest "$base/$file" -OutFile $zip -UseBasicParsing
        if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $hash.ToUpperInvariant()) {
            Remove-Item $zip -Force
            throw "Checksum mismatch for $file"
        }
        Expand-Archive $zip -DestinationPath $ToolsDir -Force
        Remove-Item $zip -Force
    }

    $env:PATH = "$nodeDir;$env:PATH"
    if (-not (Test-NodeVersion (Join-Path $nodeDir 'node.exe'))) { throw "Downloaded Node does not satisfy $range" }
    Write-Host "Using $(node -v) from $nodeDir (added to PATH for this session)."
    Write-Host "To use it in other shells: `$env:PATH = '$nodeDir;' + `$env:PATH"
}

# pnpm through corepack (bundled with Node 24); the version comes from "packageManager"
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
if (-not (Get-Command corepack -ErrorAction SilentlyContinue)) { throw 'corepack not found in this Node installation' }
Push-Location $repoRoot
try {
    Write-Host "pnpm $(corepack pnpm -v) (via corepack)"
    if (-not $SkipInstall) {
        corepack pnpm install
        if ($LASTEXITCODE -ne 0) { throw "pnpm install failed ($LASTEXITCODE)" }
    }
} finally {
    Pop-Location
}
Write-Host 'Done. Start the dev server with: corepack pnpm -C packages/frontend start'

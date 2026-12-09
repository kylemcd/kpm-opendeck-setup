$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$patchRoot = Join-Path $repo 'patches/masterhub-absolute-faders'
$buildRoot = Join-Path $patchRoot 'build'
$source = Join-Path $buildRoot 'source'
$revision = 'f8914f8e8c3dda5db21e4ae9dc7bcba54a4f3f18'
New-Item -ItemType Directory -Force -Path $buildRoot | Out-Null
if (-not (Test-Path -LiteralPath (Join-Path $source '.git'))) {
    git clone https://github.com/KamilKobylarek/opendeck-masterhub.git $source
    if ($LASTEXITCODE -ne 0) { throw 'Could not download the MasterHUB driver source.' }
}
Push-Location $source
try {
    $head = git rev-parse HEAD
    if ($head -ne $revision) {
        git checkout $revision
        if ($LASTEXITCODE -ne 0) { throw 'Could not select the pinned driver revision.' }
    }
    $savedPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    git apply --reverse --check (Join-Path $patchRoot 'absolute-positions.patch') 2>$null
    $alreadyApplied = $LASTEXITCODE -eq 0
    $ErrorActionPreference = $savedPreference
    if (-not $alreadyApplied) {
        git apply --check (Join-Path $patchRoot 'absolute-positions.patch')
        if ($LASTEXITCODE -ne 0) { throw 'The absolute-position patch does not apply cleanly.' }
        git apply (Join-Path $patchRoot 'absolute-positions.patch')
        if ($LASTEXITCODE -ne 0) { throw 'Could not apply the absolute-position patch.' }
    }
    cargo build --release --locked
    if ($LASTEXITCODE -ne 0) { throw 'The MasterHUB driver build failed.' }
    Copy-Item -LiteralPath 'target/release/opendeck-masterhub.exe' -Destination (Join-Path $buildRoot 'opendeck-masterhub.exe') -Force
} finally { Pop-Location }

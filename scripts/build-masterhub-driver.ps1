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
    function Test-DriverPatchApplied([string]$Path) {
        $ErrorActionPreference = 'Continue'
        git apply --reverse --check $Path 2>$null
        return ($LASTEXITCODE -eq 0)
    }

    # Recovery edits the polling patch's read call, so the earlier patch no longer
    # reverse-applies once recovery is installed. Check the dependent patch first.
    $patches = @('absolute-positions.patch')
    if (-not (Test-DriverPatchApplied (Join-Path $patchRoot 'websocket-recovery.patch'))) {
        $patches += @('windows-pending-io.patch', 'websocket-recovery.patch')
    }
    foreach ($patchName in $patches) {
        $patch = Join-Path $patchRoot $patchName
        if (-not (Test-DriverPatchApplied $patch)) {
            git apply --check $patch
            if ($LASTEXITCODE -ne 0) { throw "Patch does not apply cleanly: $patchName" }
            git apply $patch
            if ($LASTEXITCODE -ne 0) { throw "Could not apply patch: $patchName" }
        }
    }
    cargo test --release --locked host_socket
    if ($LASTEXITCODE -ne 0) { throw 'The MasterHUB socket regression tests failed.' }
    cargo build --release --locked
    if ($LASTEXITCODE -ne 0) { throw 'The MasterHUB driver build failed.' }
    $driverMetadata = cargo metadata --format-version 1 --no-deps --locked | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0) { throw 'Could not locate the MasterHUB build output.' }
    $driverBinary = Join-Path $driverMetadata.target_directory 'release/opendeck-masterhub.exe'
    Copy-Item -LiteralPath $driverBinary -Destination (Join-Path $buildRoot 'opendeck-masterhub.exe') -Force
} finally { Pop-Location }

# Build and test privately. Never install or restart the production host.
param([Parameter(Mandatory)][string]$Out, [string]$Tag, [string]$StockExe, [string]$Cache)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$Out=[IO.Path]::GetFullPath($Out)
if(Test-Path -LiteralPath $Out){throw 'Use a new private output directory'}
if(!$Tag){$Tag=(Invoke-RestMethod https://api.github.com/repos/Przemotar/hubdeck/releases/latest).tag_name}
if($Tag -notmatch '^v\d+\.\d+\.\d+$'){throw 'Expected a stable release tag'}
$version=$Tag.Substring(1)
New-Item -ItemType Directory $Out | Out-Null
$source=Join-Path $Out source
git clone --depth 1 --branch $Tag --filter=blob:none --sparse https://github.com/Przemotar/hubdeck.git $source
$previous=@{}
foreach($name in 'CARGO_TARGET_DIR','CARGO_PROFILE_RELEASE_LTO','CARGO_PROFILE_RELEASE_CODEGEN_UNITS'){
  $previous[$name]=[Environment]::GetEnvironmentVariable($name)
}
if($StockExe){$StockExe=(Resolve-Path -LiteralPath $StockExe).Path}
$env:CARGO_TARGET_DIR=if($Cache){[IO.Path]::GetFullPath($Cache)}else{Join-Path $Out target}
$env:CARGO_PROFILE_RELEASE_LTO='false'
$env:CARGO_PROFILE_RELEASE_CODEGEN_UNITS='16'
function Build-DeskHost([string]$Destination){
  cargo build --locked --release -p hubdeck --features tauri/custom-protocol
  Copy-Item "$env:CARGO_TARGET_DIR/release/hubdeck.exe" $Destination
}
Push-Location $source
try {
  git sparse-checkout set app crates docs server/insights
  $rev=git rev-parse HEAD
  if((Get-Content app/src-tauri/tauri.conf.json -Raw|ConvertFrom-Json).version -ne $version){throw 'Tag mismatch'}
  git apply --check "$PSScriptRoot/racing-host.patch"
  Push-Location app
  try {
    pnpm install --frozen-lockfile --ignore-scripts
    npm run build
  } finally {Pop-Location}
  if($StockExe){Copy-Item -LiteralPath $StockExe "$Out/stock.exe"}else{Build-DeskHost "$Out/stock.exe"}
  git apply "$PSScriptRoot/racing-host.patch"
  git diff --check
  git diff --output="$Out/rebased.patch"
  Build-DeskHost "$Out/hubdeck.exe"
  foreach($exe in 'stock.exe','hubdeck.exe'){
    if((Get-Item "$Out/$exe").VersionInfo.ProductVersion -ne $version){throw 'Host version mismatch'}
  }
  cargo test --locked --release -p hubdeck --lib --features tauri/custom-protocol
  Push-Location $PSScriptRoot
  try {
    node --test programs.test.cjs simkit.test.cjs racing.test.cjs
    foreach($flavor in 'stock','hubdeck'){
      & "$PSScriptRoot/test-racing.ps1" -Exe "$Out/$flavor.exe" -Data "$Out/test-$flavor" -Patched:($flavor -eq 'hubdeck')
    }
  } finally {Pop-Location}
  node "$PSScriptRoot/stage-racing.cjs" "$env:APPDATA/dev.hubdeck.app" "$Out/overlay"
  @{tag=$Tag; revision=$rev; hashes=(Get-FileHash "$Out/*.exe","$Out/rebased.patch"|Select-Object Path,Hash)} |
    ConvertTo-Json -Depth 5 | Set-Content "$Out/passed.json"
} finally {
  Pop-Location
  foreach($name in $previous.Keys){[Environment]::SetEnvironmentVariable($name,$previous[$name])}
}

param([Parameter(Mandatory)][string]$Source)
# Use a fresh working directory outside the setup repository.
$ErrorActionPreference='Stop'
if(Test-Path -LiteralPath $Source){throw 'Choose a new source directory'}
$rev='994004effa0e089669192f587193df25c1722b8e'
function Run-BuildStep([scriptblock]$Task){
  & $Task
  if($LASTEXITCODE -ne 0){throw "Build step failed: $Task"}
}
Run-BuildStep { git clone --depth 1 --branch v1.1.0 --filter=blob:none --sparse https://github.com/Przemotar/hubdeck.git $Source }
Push-Location -LiteralPath $Source
try{
 if((git rev-parse HEAD) -ne $rev){throw 'Unexpected HubDeck revision'}
 Run-BuildStep { git sparse-checkout set app crates docs server/insights }
 Run-BuildStep { git apply --check "$PSScriptRoot/hubdeck-1.1.0.patch" }
 Run-BuildStep { git apply "$PSScriptRoot/hubdeck-1.1.0.patch" }
 Push-Location app
 try{
   Run-BuildStep { pnpm install --frozen-lockfile --ignore-scripts }
   Run-BuildStep { npm run build }
 }finally{Pop-Location}
 $env:CARGO_PROFILE_RELEASE_LTO='false'
 $env:CARGO_PROFILE_RELEASE_CODEGEN_UNITS='16'
 Run-BuildStep { cargo build -p hubdeck --locked --release --features tauri/custom-protocol }
}finally{Pop-Location}

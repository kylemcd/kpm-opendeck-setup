param([switch]$IncludeFixtures)
$ErrorActionPreference = 'Stop'
$programRoot = Join-Path (Split-Path $PSScriptRoot) 'opendeck-xl-migration\programs-plugin'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /target:exe /reference:System.Web.Extensions.dll /reference:System.Core.dll "/out:$programRoot\ProgramControl.exe" (Join-Path $programRoot 'ProgramControl.cs')
if ($LASTEXITCODE -ne 0) { throw 'ProgramControl compilation failed' }
if ($IncludeFixtures) {
  & $compiler /nologo /target:winexe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "/out:$programRoot\ProgramFixture.exe" (Join-Path $programRoot 'ProgramFixture.cs')
  if ($LASTEXITCODE -ne 0) { throw 'Program fixture compilation failed' }
}

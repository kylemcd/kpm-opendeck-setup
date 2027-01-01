param([Parameter(Mandatory)][string]$Exe,[Parameter(Mandatory)][string]$Data,[switch]$Patched)
$ErrorActionPreference='Stop'
$Data=[IO.Path]::GetFullPath($Data)
$live=Join-Path $env:APPDATA dev.hubdeck.app
if(Test-Path -LiteralPath $Data){throw 'Use a fresh test folder'}
if((Resolve-Path $Exe).Path -eq "$env:LOCALAPPDATA\HubDeck\hubdeck.exe"){throw 'Use a separate executable'}
node "$PSScriptRoot/stage-racing.cjs" $live $Data --virtual
if($LASTEXITCODE){throw 'Virtual staging failed'}
function Invoke-VirtualApi($Route,$Payload=$null) {
  $opts=@{}
  if($null -ne $Payload){
    $opts.Method='Post'
    $opts.ContentType='application/json'
    $opts.Body=($Payload|ConvertTo-Json -Depth 6 -Compress)
  }
  Invoke-RestMethod "http://127.0.0.1:$port/api/$Route" -Headers $headers -MaximumRedirection 0 -TimeoutSec 4 @opts
}
function Wait-DeskCheck($Label,[scriptblock]$Check) {
  for($i=0;$i -lt 80;$i++){
    if(& $Check){return}
    Start-Sleep -Milliseconds 100
  }
  throw "Virtual check failed at $Label"
}
function Assert-DeskTurn([int]$Delta,[string]$Expected) {
  $null=Invoke-VirtualApi test/input @{kind='dial';index=0;gesture=$(if($Delta){'turn'}else{'press'});value=$Delta}
  Wait-DeskCheck "turn $Delta to [$Expected]" { [string](Invoke-VirtualApi state).page -eq $Expected }
}
function Save-DeskImage($Kind,$File){
  $jpeg=(Invoke-VirtualApi "deck/$Kind").jpeg
  [IO.File]::WriteAllBytes("$Data/$File.jpg",[Convert]::FromBase64String($jpeg))
}
$moduleList='base@6.1.4.4,keys@6.2.3,dial@6.1.3.4,knobs@6.1.4.3,faders@6.3.4'
$envTest=@{HUBDECK_AUTOMATION=$Data;HUBDECK_FILM_DECK=$null;HUBDECK_VIRTUAL_MODULES=$moduleList;HUBDECK_CDP_PORT=[string](Get-Random -Minimum 18000 -Maximum 29000)}
$instance=Start-Process -FilePath $Exe -WindowStyle Hidden -PassThru -Environment $envTest
$ready=$false
try {
  Wait-DeskCheck startup { (Test-Path "$Data/api-http-port") -and (Test-Path "$Data/events.ndjson") }
  $port=[int](Get-Content "$Data/api-http-port" -Raw)
  if($port -eq [int](Get-Content "$live/api-http-port" -Raw)){throw 'Shared port'}
  $headers=@{Authorization='Bearer '+(Get-Content "$Data/api-token" -Raw).Trim()}
  if((Invoke-VirtualApi state).active -ne 'racing-desk-masterhub'){throw 'Wrong profile'}
  $ready=$true
  foreach($page in 'rd04','rd02','rd03','rd05','rd06',''){Assert-DeskTurn 1 $page}
  foreach($page in 'rd06','rd05','rd03','rd02','rd04',''){Assert-DeskTurn -1 $page}
  $null=Invoke-VirtualApi run @{action='core.page';params=@{page='rd08'}}
  Wait-DeskCheck child { (Invoke-VirtualApi state).page -eq 'rd08' }
  Assert-DeskTurn 1 rd05
  Wait-DeskCheck indicators { Select-String -Quiet -Path "$Data/events.ndjson" -SimpleMatch '"id":"rd05/keys.14","on":true' }
  Start-Sleep -Milliseconds 650
  Save-DeskImage dial pages
  Save-DeskImage keys programs
  Add-Type -AssemblyName System.Drawing
  $frame=[Drawing.Bitmap]::new("$Data/programs.jpg")
  try {
    $green=$frame.GetPixel(464,208)
    if($green.G -lt 140 -or $green.G -lt ($green.R+50)){throw 'Running indicator did not render'}
  }finally{$frame.Dispose()}
  foreach($index in 0..4){
    $null=Invoke-VirtualApi test/input @{kind='faders';index=$index;gesture='slide';value=63}
  }
  Wait-DeskCheck slides { @(Select-String -Path "$Data/events.ndjson" -SimpleMatch '"percent":64').Count -ge 5 }
  $colors=(Invoke-VirtualApi leds).shown.'faders:VIRTUAL4'.color
  if(@($colors|Where-Object {$_ -eq '#ff5500'}).Count -ne 5){throw 'Fader LED mismatch'}
  $tap=@{kind='keys';index=14;gesture='press'}
  $null=Invoke-VirtualApi test/input $tap
  Wait-DeskCheck single { (Invoke-VirtualApi state).page -eq 'rd02' }
  Assert-DeskTurn 2 rd05
  $null=Invoke-VirtualApi test/input $tap
  Start-Sleep -Milliseconds 90
  $null=Invoke-VirtualApi test/input $tap
  Wait-DeskCheck double { (Invoke-VirtualApi state).page -eq 'rd03' }
  Assert-DeskTurn 2 rd06
  $binding=(Get-Content "$Data/profiles/racing-desk-masterhub.json" -Raw|ConvertFrom-Json -AsHashtable).controls['rd06/keys.14']
  if($binding.action -ne 'com.kylemcd.racingdesk/windows'){throw 'Expected a virtual Windows Mover sequence'}
  $null=Invoke-VirtualApi test/input @{kind='keys';index=14;gesture='press'}
  $moves="$Data/plugins/com.barraider.windowsmover/fixture.ndjson"
  Wait-DeskCheck windows { (Test-Path $moves) -and @(Select-String -Path $moves -SimpleMatch '"event":"keyDown"').Count -eq 3 }
  Assert-DeskTurn 0 ''
  Assert-DeskTurn 4 rd05
  $art=(Get-Content "$live/racing-canvases.json" -Raw|ConvertFrom-Json -AsHashtable)['rd03']
  @{id='test';image=$art}|ConvertTo-Json|Set-Content "$Data/masterhub-now-playing.json"
  @{id='test';active=$true;expiresAt=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()+9000}|ConvertTo-Json|Set-Content "$Data/masterhub-now-playing-lease.json"
  Wait-DeskCheck cover {Select-String -Quiet -Path "$Data/events.ndjson" -SimpleMatch '"overlay":true'}
  Start-Sleep -Milliseconds 350
  Save-DeskImage dial cover
  if((Get-FileHash "$Data/pages.jpg").Hash -eq (Get-FileHash "$Data/cover.jpg").Hash){throw 'Cover did not render'}
  if($Patched){
    $sim="$Data/plugins/net.simkit.streamdeck/fixture.ndjson"
    if(Select-String -Path $sim -SimpleMatch '"event":"willDisappear","action":"net.simkit.streamdeck.control"' -Quiet){throw 'Sim Kit key subscription dropped'}
    if(!(Select-String -Path $sim -SimpleMatch '"event":"willAppear","action":"net.simkit.streamdeck.control"' -Quiet)){throw 'No Sim Kit controls'}
    $null=Invoke-VirtualApi test/input @{kind='knobs';index=2;gesture='press'}
    Wait-DeskCheck feedback {Select-String -Quiet -Path "$Data/events.ndjson" -SimpleMatch '"event":"feedback"'}
    Start-Sleep -Milliseconds 300
    Save-DeskImage dial feedback
  }
  if(Select-String -Quiet -Path "$Data/events.ndjson" -SimpleMatch '"event":"error"'){throw 'Plugin API error'}
  "Passed virtual checks for $Exe"
} finally {
  if($ready -and !$instance.HasExited){try{$null=Invoke-VirtualApi quit @{}}catch{Write-Warning $_}}
  if(!$instance.WaitForExit(5000)){$instance.Kill($true)}
}

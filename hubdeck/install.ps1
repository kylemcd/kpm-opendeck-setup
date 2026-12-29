param([Parameter(Mandatory)] [string]$Stage,[Parameter(Mandatory)] [string]$Build,[Parameter(Mandatory)] [string]$Backup)
$ErrorActionPreference='Stop'
$homeDir=Join-Path $env:APPDATA 'dev.hubdeck.app'
$exe=Join-Path $env:LOCALAPPDATA 'HubDeck\hubdeck.exe'
$settings=Join-Path $homeDir 'settings.json'
$profile='racing-desk-masterhub'
if((Get-FileHash $exe).Hash -ne (Get-FileHash "$Backup\hubdeck.exe").Hash){throw 'Back up current HubDeck first'}
if(!(Test-Path "$Backup\data\settings.json") -or !(Test-Path "$Stage\profiles\$profile.json") -or !(Test-Path $Build)){throw 'Missing backup, profile or binary'}
if((Get-Content $settings -Raw|ConvertFrom-Json).profilesDir){throw 'This installer expects local profiles'}
$files=Get-ChildItem $Stage -Recurse -File
foreach($f in $files){if(Test-Path -LiteralPath (Join-Path $homeDir ([IO.Path]::GetRelativePath($Stage,$f.FullName)))){throw "Destination exists: $($f.Name)"}}
$port=[int](Get-Content "$homeDir\api-http-port")
$auth=@{Authorization='Bearer '+(Get-Content "$homeDir\api-token" -Raw).Trim()}
Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/quit" -Method Post -Headers $auth -MaximumRedirection 0|Out-Null
for($i=0;$i -lt 60 -and (Get-Process hubdeck -ErrorAction SilentlyContinue);$i++){Start-Sleep -Milliseconds 250}
if(Get-Process hubdeck -ErrorAction SilentlyContinue){throw 'HubDeck still running'}
try{
  Copy-Item $settings "$Backup\settings-at-exit.json"
  foreach($f in $files){
    $dest=Join-Path $homeDir ([IO.Path]::GetRelativePath($Stage,$f.FullName))
    [IO.Directory]::CreateDirectory((Split-Path $dest))|Out-Null
    [IO.File]::Copy($f.FullName,$dest,$false)
  }
  $cfg=Get-Content $settings -Raw|ConvertFrom-Json -AsHashtable
  $cfg['pinned']=$true
  $cfg['active']=$profile
  $cfg['fallback']=$profile
  $cfg|ConvertTo-Json -Depth 80|Set-Content $settings -Encoding utf8NoBOM
  Copy-Item $Build $exe -Force
  if((Get-FileHash $exe).Hash -ne (Get-FileHash $Build).Hash){throw 'Host verification failed'}
}catch{
  Copy-Item "$Backup\data\settings.json" $settings -Force
  Copy-Item "$Backup\hubdeck.exe" $exe -Force
  throw
}finally{
  Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe) -WindowStyle Hidden
}

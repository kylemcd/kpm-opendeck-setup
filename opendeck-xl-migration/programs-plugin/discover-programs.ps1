$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$shortcutByName=@{}
$shell=New-Object -ComObject WScript.Shell
foreach($dir in @((Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'),(Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs'))){
 Get-ChildItem -LiteralPath $dir -Filter '*.lnk' -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
  try{$link=$shell.CreateShortcut($_.FullName);if($link.TargetPath -and (Test-Path -LiteralPath $link.TargetPath -PathType Leaf)){$shortcutByName[$_.BaseName]=@{source=$_.FullName;executable=$link.TargetPath;arguments=$link.Arguments;processPaths=@($link.TargetPath)}}}catch{}
 }
}
$packages=@{}
Get-AppxPackage -ErrorAction SilentlyContinue | ForEach-Object {$packages[$_.PackageFamilyName]=$_}
$programs=@(Get-StartApps | ForEach-Object {
 $settings=@{name=$_.Name;appId=$_.AppID;arguments='';processPaths=@()};$iconPath=''
 if($shortcutByName.ContainsKey($_.Name)){foreach($k in $shortcutByName[$_.Name].Keys){$settings[$k]=$shortcutByName[$_.Name][$k]};$settings.Remove('appId')}
 elseif($_.AppID.Contains('!')){
  $parts=$_.AppID.Split('!');$package=$packages[$parts[0]]
  if($package){try{
   [xml]$manifest=Get-Content -LiteralPath (Join-Path $package.InstallLocation 'AppxManifest.xml') -Raw
   $app=@($manifest.Package.Applications.Application) | Where-Object Id -eq $parts[1] | Select-Object -First 1
   if($app.Executable){$exe=Join-Path $package.InstallLocation $app.Executable;if(Test-Path -LiteralPath $exe){$settings.executable=$exe;$settings.processPaths=@($exe)}}
   $visual=$app.SelectSingleNode('*[local-name()="VisualElements"]');$logo=$visual.GetAttribute('Square44x44Logo')
   if($logo){$base=Join-Path $package.InstallLocation $logo;$folder=Split-Path $base;$stem=[IO.Path]::GetFileNameWithoutExtension($base);$candidate=Get-ChildItem -LiteralPath $folder -Filter ($stem+'*.png') -ErrorAction SilentlyContinue | Sort-Object @{Expression={if($_.Name -match 'targetsize-256|scale-400'){0}elseif($_.Name -match 'scale-200'){1}else{2}}} | Select-Object -First 1;if($candidate){$iconPath=$candidate.FullName}}
  }catch{}}
 }
 [pscustomobject]@{id=('app:'+ $_.AppID);name=$_.Name;settings=$settings;iconPath=$iconPath}
})
ConvertTo-Json -InputObject $programs -Depth 5 -Compress

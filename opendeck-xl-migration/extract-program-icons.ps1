$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$destination = Join-Path $PSScriptRoot 'button-artwork\app-icons'
New-Item -ItemType Directory -Path $destination -Force | Out-Null
$apps = Get-Content -LiteralPath (Join-Path (Split-Path $PSScriptRoot) 'private\app-sources.json') -Raw | ConvertFrom-Json
$shell = New-Object -ComObject WScript.Shell
$results = foreach ($app in $apps) {
    $target = $app.path
    $iconFile = $null
    if ($app.name -eq 'SimPro Manager 3') { $target = $app.processPaths[0] }
    if ($app.source -and $app.source.EndsWith('.lnk') -and (Test-Path -LiteralPath $app.source)) {
        $shortcut = $shell.CreateShortcut($app.source)
        if ($shortcut.TargetPath -and (Test-Path -LiteralPath $shortcut.TargetPath)) { $target = $shortcut.TargetPath }
        $shortcutIcon = ($shortcut.IconLocation -replace ',\s*\d+$', '')
        if ($shortcutIcon.EndsWith('.ico') -and (Test-Path -LiteralPath $shortcutIcon)) { $iconFile = $shortcutIcon }
    }
    if ($app.appId) {
        $package = Get-AppxPackage -Name Elgato.WaveLink | Select-Object -First 1
        if ($package) { $target = Join-Path $package.InstallLocation 'Elgato.WaveLink.exe' }
    }
    if (!(Test-Path -LiteralPath $target)) { throw "Program icon target missing: $($app.name)" }
    $slug = ($app.name.ToLowerInvariant() -replace '[^a-z0-9]+', '-').Trim('-')
    $file = Join-Path $destination "$slug.png"
    $icon = if ($iconFile) { [System.Drawing.Icon]::new($iconFile, [System.Drawing.Size]::new(256, 256)) } else { [System.Drawing.Icon]::ExtractAssociatedIcon($target) }
    if (!$icon) { throw "Program icon extraction failed: $($app.name)" }
    $bitmap = $icon.ToBitmap()
    $bitmap.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
    $bitmap.Dispose(); $icon.Dispose()
    [pscustomobject]@{ Name = $app.name; File = $file; Target = $target }
}
$results | ConvertTo-Json -Depth 3 | Set-Content -LiteralPath (Join-Path $destination 'sources.json')
$results | Select-Object Name, File | ConvertTo-Json -Compress

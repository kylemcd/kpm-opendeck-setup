param(
  [Parameter(Mandatory)]
  [ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9 ._()-]*\.exe$')]
  [string]$Executable
)

# Request a normal window close in this login session. Leave prompts and
# background services alone. Never send keystrokes to the foreground window.
$name = [IO.Path]::GetFileNameWithoutExtension($Executable)
$session = [Diagnostics.Process]::GetCurrentProcess().SessionId
$plexamp = Join-Path $env:LOCALAPPDATA 'Plexamp\Plexamp.exe'
$original = @{}
foreach ($app in (Get-Process -Name $name -ErrorAction SilentlyContinue)) {
  try {
    if ($app.SessionId -ne $session) { continue }
    if ($Executable -eq 'Plexamp.exe' -and $app.Path -eq $plexamp) {
      $original[$app.Id] = $app.StartTime
    }
    if ($app.MainWindowHandle -eq 0) { continue }
    # The Sim Kit host, overlays and manager share an executable name.
    if ($name -eq 'KPM Sim Kit' -and $app.MainWindowTitle -ne 'Sim Kit') { continue }
    [void]$app.CloseMainWindow()
  } catch [InvalidOperationException] {
    # The window already exited.
  } finally {
    $app.Dispose()
  }
}

# Plexamp hides in the tray on close. Only finish the same installation and
# process instances, and abandon the fallback if a window or new process appears.
if ($Executable -ne 'Plexamp.exe' -or !$original.Count) { return }
Start-Sleep -Seconds 2
$remaining = @(Get-Process -Name Plexamp -ErrorAction SilentlyContinue |
  Where-Object { $_.SessionId -eq $session -and $_.Path -eq $plexamp })
foreach ($app in $remaining) {
  if ($app.MainWindowHandle -ne 0 -or $original[$app.Id] -ne $app.StartTime) { return }
}
foreach ($app in $remaining) {
  try {
    $app.Refresh()
    if (!$app.HasExited -and $app.MainWindowHandle -eq 0 -and $app.StartTime -eq $original[$app.Id]) {
      $app.Kill()
    }
  } catch [InvalidOperationException] {
    # The parent can exit before its child.
  }
}

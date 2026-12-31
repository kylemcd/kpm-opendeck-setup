param([Parameter(Mandatory)][string]$AutomationDir)
# Run against an isolated HUBDECK_AUTOMATION instance with Racing Desk and page motion off.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$port = [int](Get-Content "$AutomationDir/api-http-port" -Raw)
if ($port -eq [int](Get-Content "$env:APPDATA/dev.hubdeck.app/api-http-port" -Raw)) { throw 'Use a virtual deck' }
$headers = @{Authorization="Bearer $((Get-Content "$AutomationDir/api-token" -Raw).Trim())"}
$url = "http://127.0.0.1:$port/api"
function Read-DeckFrame([int]$Steps, [int]$Delay) {
    $body = @{kind='dial';index=0;gesture=$(if ($Steps) {'turn'} else {'press'});value=$Steps}
    $null = Invoke-RestMethod "$url/test/input" -Headers $headers -Method Post -ContentType application/json -Body ($body | ConvertTo-Json)
    Start-Sleep -Milliseconds $Delay
    $state = Invoke-RestMethod "$url/state" -Headers $headers
    $expected = if ($Steps) { 'rd03' } else { '' }
    for ($attempt=0; $attempt -lt 10 -and [string]$state.page -ne $expected; $attempt++) {
        Start-Sleep -Milliseconds 40
        $state = Invoke-RestMethod "$url/state" -Headers $headers
    }
    if ($state.active -ne 'racing-desk-masterhub' -or [string]$state.page -ne $expected) {
        throw "Expected page [$expected], got [$($state.page)]"
    }
    $frame = Invoke-RestMethod "$url/deck/keys" -Headers $headers
    $stream = [IO.MemoryStream]::new([Convert]::FromBase64String($frame.jpeg))
    $bitmap = [Drawing.Bitmap]::new($stream)
    try {
        # The Sim Kit control fallback has a bright cyan border above the TIRES label.
        foreach ($key in 0..13) {
            $x = 101 * ($key % 5)
            $y = 98 * [math]::Floor($key / 5)
            $hits = 0
            foreach ($dx in 15,25,35,45,55) {
                foreach ($dy in 2..5) {
                    $c = $bitmap.GetPixel($x+$dx,$y+$dy)
                    if ($c.B -gt 185 -and $c.G -gt 130 -and $c.R -lt 85) { $hits++; break }
                }
            }
            if ($hits -ge 4) { $key }
        }
    } finally { $bitmap.Dispose(); $stream.Dispose() }
}
$null = Read-DeckFrame 0 900
$null = Read-DeckFrame 3 900
$null = Read-DeckFrame 0 900
$wrong = @(foreach ($i in 1..8) {
    Read-DeckFrame 3 125
    Read-DeckFrame 0 125
})
if ($wrong.Count) { throw "Found $($wrong.Count) TIRES placeholders in 16 page changes" }
'No TIRES placeholders in 16 page changes'

param([int]$Port = 8765)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Url = "http://localhost:$Port/"

function Test-StudioAlive {
    try {
        $r = Invoke-WebRequest -Uri "${Url}api/ping" -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
        return ($r.StatusCode -eq 200)
    } catch {
        return $false
    }
}

# 1. Start local server silently in background (no black console window!)
if (-not (Test-StudioAlive)) {
    Start-Process -FilePath "powershell.exe" `
        -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Root\server.ps1`" -Port $Port -NoBrowser" `
        -WindowStyle Hidden

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 250
        if (Test-StudioAlive) { break }
    }
}

# 2. Launch Kindle for PC automatically if installed and not already running
$kindleRunning = Get-Process -Name "Kindle" -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero }
if (-not $kindleRunning) {
    $kindlePaths = @(
        "$env:LOCALAPPDATA\Amazon\Kindle\application\Kindle.exe",
        "C:\Program Files\Amazon\Kindle\Kindle.exe",
        "C:\Program Files (x86)\Amazon\Kindle\Kindle.exe"
    )
    $kExe = $kindlePaths | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($kExe) {
        Start-Process -FilePath $kExe
    }
}

# 3. Open Kindle English Book Studio in sleek Frameless App Window (right 50% of screen)
$area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$halfW = [int][math]::Floor($area.Width / 2)
$rightW = $area.Width - $halfW
$workH = $area.Height

$browserCandidates = @(
    "$env:ProgramFiles (x86)\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles (x86)\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$browserExe = $browserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($browserExe) {
    $appArgs = "--app=$Url --window-position=$($area.Left + $halfW),$($area.Top) --window-size=$rightW,$workH"
    Start-Process -FilePath $browserExe -ArgumentList $appArgs
} else {
    Start-Process $Url
}

# 4. Snap Kindle (Left 50%) & Studio App Window (Right 50%) cleanly after windows appear
Start-Sleep -Milliseconds 1600
try {
    Invoke-WebRequest -Uri "${Url}api/arrange-windows" -Method POST -UseBasicParsing -TimeoutSec 5 | Out-Null
} catch {}

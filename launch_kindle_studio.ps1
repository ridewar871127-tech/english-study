param([int]$Port = 8765)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms

# Enable Per-Monitor DPI awareness so screen halves are exact on 125% / 150% Windows scaling
$DpiCode = @"
using System;
using System.Runtime.InteropServices;
public static class LauncherDpi {
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);
    public static void Enable() { try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch {} }
}
"@
try { Add-Type -TypeDefinition $DpiCode -ErrorAction SilentlyContinue; [LauncherDpi]::Enable() } catch {}

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Url = "http://localhost:$Port/"

function Get-StudioPing {
    try {
        $r = Invoke-WebRequest -Uri "${Url}api/ping" -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
        if ($r.StatusCode -eq 200) {
            try { return ($r.Content | ConvertFrom-Json) } catch { return @{ ok = $true; interactive = $false } }
        }
    } catch {}
    return $null
}

# 1. Start local server silently in background on the user's real interactive desktop
$ping = Get-StudioPing
if ($ping -and (-not $ping.interactive)) {
    # Gracefully replace non-interactive background server so window snapping works cleanly
    try { Invoke-WebRequest -Uri "${Url}api/shutdown" -Method POST -UseBasicParsing -TimeoutSec 2 | Out-Null } catch {}
    Start-Sleep -Milliseconds 400
    $ping = Get-StudioPing
}

if (-not $ping) {
    Start-Process -FilePath "powershell.exe" `
        -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Root\server.ps1`" -Port $Port -NoBrowser" `
        -WindowStyle Hidden

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 250
        if (Get-StudioPing) { break }
    }
}

# 2. Launch the NEW upgraded Amazon Kindle Reading App (MSIX / WindowsApps) first; fallback to Legacy Kindle
$newPkg = Get-AppxPackage -Name "AMZNKindle.AmazonKindleReadingApp*" -ErrorAction SilentlyContinue | Select-Object -First 1
$kindleAlreadyRunning = $false
$justLaunchedKindle = $false

$runningKindles = @(Get-Process -Name "Kindle" -ErrorAction SilentlyContinue)
if ($newPkg) {
    $newRunning = $runningKindles | Where-Object {
        try { $_.Path -match 'WindowsApps|KatxopoApp|AMZNKindle' } catch { $false }
    }
    if ($newRunning) {
        $kindleAlreadyRunning = $true
    } else {
        Start-Process -FilePath "explorer.exe" -ArgumentList "shell:AppsFolder\$($newPkg.PackageFamilyName)!App"
        $justLaunchedKindle = $true
    }
} elseif ($runningKindles.Count -gt 0) {
    $kindleAlreadyRunning = $true
} else {
    $kindlePaths = @(
        "$env:LOCALAPPDATA\Amazon\Kindle\application\Kindle.exe",
        "C:\Program Files\Amazon\Kindle\Kindle.exe",
        "C:\Program Files (x86)\Amazon\Kindle\Kindle.exe"
    )
    $kExe = $kindlePaths | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($kExe) {
        Start-Process -FilePath $kExe
        $justLaunchedKindle = $true
    }
}

# 3. Open Kindle English Book Studio in sleek Frameless App Window (right 50% of screen)
$area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$halfW = [int][math]::Floor($area.Width / 2)
$rightW = $area.Width - $halfW
$workH = $area.Height

$browserCandidates = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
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
Start-Sleep -Milliseconds $(if ($justLaunchedKindle) { 2600 } else { 1400 })
try {
    Invoke-WebRequest -Uri "${Url}api/arrange-windows" -Method POST -UseBasicParsing -TimeoutSec 6 | Out-Null
} catch {}

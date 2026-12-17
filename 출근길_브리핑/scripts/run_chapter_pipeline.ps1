param(
    [Parameter(Mandatory=$true)][string]$SpecPath,
    [string]$BookDir = "c:\Users\User_PC\Desktop\영어 듣기\출근길_브리핑\The_Housemaid",
    [switch]$SkipAudio,
    [switch]$SkipGitPush
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$env:PYTHONUTF8 = "1"
$env:PYTHONUNBUFFERED = "1"

$RepoRoot = "c:\Users\User_PC\Desktop\영어 듣기"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ScratchTools = "C:\Users\User_PC\.gemini\antigravity\brain\049e0bfb-a544-4824-b21e-5f42d575ee21\scratch\tools"
$Py = Join-Path $ScratchTools "tts_venv\Scripts\python.exe"
$Git = Join-Path $ScratchTools "mingit\cmd\git.exe"
$GhExe = (Get-ChildItem (Join-Path $ScratchTools "gh") -Recurse -Filter "gh.exe" -ErrorAction SilentlyContinue | Select-Object -First 1).FullName

function Invoke-Logged([string]$Exe, [string[]]$ArgList, [string]$Label) {
    $tmpLog = Join-Path $env:TEMP ("commute_" + [Guid]::NewGuid().ToString("N") + ".log")
    try {
        & $Exe @ArgList *> $tmpLog
        $ec = $LASTEXITCODE
        if (Test-Path $tmpLog) {
            $content = [System.IO.File]::ReadAllText($tmpLog, [System.Text.Encoding]::UTF8)
            if ($content) { Write-Output $content.TrimEnd() }
        }
        if ($ec -ne 0) {
            Write-Output "ERROR: $Label failed with exit code $ec"
            exit $ec
        }
    } finally {
        Remove-Item $tmpLog -Force -ErrorAction SilentlyContinue
    }
}

$spec = Get-Content -Path $SpecPath -Raw -Encoding UTF8 | ConvertFrom-Json
$chNum = [int]$spec.chapter
$chTag = "Ch{0:D2}" -f $chNum
$bookSlug = Split-Path -Leaf $BookDir
$mp3Name = "${chTag}_출근길_오디오.mp3"
$mp3Path = Join-Path $BookDir $mp3Name
$wavTemp = Join-Path $env:TEMP "${chTag}_supertonic_tmp.wav"

if (-not $SkipAudio -or -not (Test-Path $mp3Path)) {
    Write-Output "=== [1/3] Synthesizing Supertonic 44.1kHz WAV ($chTag) ==="
    Invoke-Logged $Py @((Join-Path $ScriptDir "generate_chapter_audio.py"), "--spec", $SpecPath, "--out-wav", $wavTemp) "Audio synthesis"

    Write-Output "=== [1b/3] Encoding 128kbps MP3 ==="
    Invoke-Logged "powershell.exe" @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $ScriptDir "encode_mp3.ps1"), "-WavPath", $wavTemp, "-Mp3Path", $mp3Path, "-Quality", "Medium") "MP3 encoding"
    Remove-Item $wavTemp -Force -ErrorAction SilentlyContinue
}

# Read duration from MP3 metadata
$shell = New-Object -ComObject Shell.Application
$folder = $shell.Namespace($BookDir)
$item = $folder.ParseName($mp3Name)
$rawDur = if ($item) { $folder.GetDetailsOf($item, 27) } else { "00:08:00" }
$durShort = ($rawDur -replace '^00:', '').Trim()
if (-not $durShort) { $durShort = "08:00" }
Write-Output "MP3 Duration: $durShort"

function Invoke-SafeGitPush([string]$CommitMsg) {
    if (-not (Test-Path $Git) -or -not $GhExe) { Write-Output "SKIP_PUSH: git/gh not found"; return }
    Push-Location $RepoRoot
    try {
        $secretHits = Get-ChildItem -Recurse -File -Exclude *.png,*.jpg,*.gif,*.ico,*.mp3,*.wav,*.m4a |
            Where-Object { $_.FullName -notmatch '\\\.git\\' } |
            Select-String -Pattern '(AIzaSy[0-9A-Za-z_-]{20,}|ntn_[0-9A-Za-z]{20,}|secret_[0-9A-Za-z]{20,}|sk-[0-9A-Za-z]{20,}|AQ\.[0-9A-Za-z_-]{20,})'
        if ($secretHits) {
            Write-Output "ERROR: Secret pattern detected in repository! Aborting git push."
            exit 1
        }
        & $Git add -A
        $status = & $Git status --porcelain
        if ($status) {
            & $Git commit -m $CommitMsg 2>&1 | ForEach-Object { "$_" }
            $tok = (& $GhExe auth token).Trim()
            if ($tok) {
                $out = & $Git push "https://x-access-token:$tok@github.com/ridewar871127-tech/english-study.git" main:main 2>&1
                $ec = $LASTEXITCODE
                $out | ForEach-Object { ([string]$_ -replace [regex]::Escape($tok), '***') }
                if ($ec -ne 0) { Write-Output "ERROR: Git push failed ($ec)"; exit $ec }
            }
        }
    } finally {
        Pop-Location
    }
}

# Collect durations for all MP3s in BookDir and regenerate sticky mobile player HTML + index.html
$durPairs = New-Object System.Collections.Generic.List[string]
Get-ChildItem -Path $BookDir -Filter "Ch*_출근길_오디오.mp3" -ErrorAction SilentlyContinue | ForEach-Object {
    if ($_.Name -match '^Ch(\d+)_') {
        $n = [int]$matches[1]
        $it = $folder.ParseName($_.Name)
        $rd = if ($it) { ($folder.GetDetailsOf($it, 27) -replace '^00:', '').Trim() } else { "" }
        if ($rd) { $durPairs.Add("$n=$rd") }
    }
}
$durArg = $durPairs -join ","
Write-Output "=== [1c/3] Rendering sticky mobile player HTML & chapter index ==="
Invoke-Logged $Py @((Join-Path $ScriptDir "render_player_html.py"), "--book-dir", $BookDir, "--durations", $durArg) "Render HTML player"

if (-not $SkipGitPush) {
    Write-Output "=== [2/3] Pushing MP3, player HTML & spec to GitHub ==="
    Invoke-SafeGitPush "Add $bookSlug $chTag morning commute briefing"
}

$encRoot = [System.Uri]::EscapeDataString("출근길_브리핑")
$encBook = [System.Uri]::EscapeDataString($bookSlug)
$encFile = [System.Uri]::EscapeDataString($mp3Name)
$chHtmlName = "ch{0:D2}.html" -f $chNum
$audioUrl = "https://raw.githubusercontent.com/ridewar871127-tech/english-study/main/$encRoot/$encBook/$encFile"
$playerUrl = "https://ridewar871127-tech.github.io/english-study/$encRoot/$encBook/$chHtmlName"

Write-Output "=== [3/3] Publishing to Notion ($playerUrl) ==="
$progPath = Join-Path $BookDir "progress.json"
Invoke-Logged $Py @((Join-Path $ScriptDir "publish_to_notion.py"), "--spec", $SpecPath, "--audio-url", $audioUrl, "--player-url", $playerUrl, "--duration", $durShort, "--progress", $progPath) "Notion publish"

if (-not $SkipGitPush) {
    Invoke-SafeGitPush "Update $bookSlug progress tracker after publishing $chTag"
}
Write-Output "PIPELINE_COMPLETE|$chTag"

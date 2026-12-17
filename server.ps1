param(
    [int]$Port = 8765,
    [switch]$NoBrowser
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.Web
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$Script:LastImgHash = ""
$Script:LastImgOcrText = ""
$Script:LastImgB64 = ""
$Script:OcrReady = $false
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
    $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
    $null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Foundation, ContentType = WindowsRuntime]
    $Script:AsTaskMethod = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]
    $Script:OcrEngine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    if ($null -ne $Script:OcrEngine -and $null -ne $Script:AsTaskMethod) {
        $Script:OcrReady = $true
    }
} catch {}

function Invoke-WinRtAwait($WinRtTask, $ResultType) {
    $generic = $Script:AsTaskMethod.MakeGenericMethod($ResultType)
    $netTask = $generic.Invoke($null, @($WinRtTask))
    $netTask.Wait(4000) | Out-Null
    return $netTask.Result
}

function Get-QuickSha256([byte[]]$Bytes) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $hashBytes = $sha.ComputeHash($Bytes)
    $sha.Dispose()
    return ([BitConverter]::ToString($hashBytes) -replace '-', '').Substring(0, 20)
}

function Get-KindleClipboardSnapshot() {
    try {
        if ([System.Windows.Forms.Clipboard]::ContainsText()) {
            $txt = ([System.Windows.Forms.Clipboard]::GetText()).Trim()
            if ($txt.Length -ge 2 -and $txt.Length -le 4500) {
                # Ignore URLs, API tokens, file paths, or non-English snippets
                if ($txt -notmatch '^(https?://|ntn_|secret_|AIza|sk-|[A-Za-z]:\\)' -and $txt -match '[a-zA-Z]{2,}') {
                    $h = Get-QuickSha256 ([System.Text.Encoding]::UTF8.GetBytes($txt))
                    return @{ ok = $true; kind = "text"; hash = "txt_$h"; text = $txt }
                }
            }
        }
        elseif ([System.Windows.Forms.Clipboard]::ContainsImage()) {
            $img = [System.Windows.Forms.Clipboard]::GetImage()
            if ($null -ne $img) {
                $ms = New-Object System.IO.MemoryStream
                $img.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
                $pngBytes = $ms.ToArray()
                $ms.Dispose()
                $img.Dispose()

                $imgHash = "img_" + (Get-QuickSha256 $pngBytes)
                if ($imgHash -ne $Script:LastImgHash) {
                    $Script:LastImgHash = $imgHash
                    $Script:LastImgB64 = [Convert]::ToBase64String($pngBytes)
                    $Script:LastImgOcrText = ""
                    if ($Script:OcrReady) {
                        try {
                            $ras = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
                            $dw = New-Object Windows.Storage.Streams.DataWriter($ras.GetOutputStreamAt(0))
                            $dw.WriteBytes($pngBytes)
                            $null = $dw.StoreAsync().GetResults()
                            $dec = Invoke-WinRtAwait ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($ras)) ([Windows.Graphics.Imaging.BitmapDecoder])
                            $sbmp = Invoke-WinRtAwait ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
                            $ocrRes = Invoke-WinRtAwait ($Script:OcrEngine.RecognizeAsync($sbmp)) ([Windows.Media.Ocr.OcrResult])
                            $Script:LastImgOcrText = ([string]$ocrRes.Text).Trim()
                        } catch {}
                    }
                }
                if ($Script:LastImgOcrText.Length -ge 4 -or $Script:LastImgB64.Length -gt 100) {
                    return @{
                        ok          = $true
                        kind        = "image"
                        hash        = $Script:LastImgHash
                        text        = $Script:LastImgOcrText
                        imageBase64 = $Script:LastImgB64
                    }
                }
            }
        }
    } catch {}
    return @{ ok = $true; kind = "empty"; hash = "" }
}

$Win32HelperCode = @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

public static class KindleWin32 {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left, Top, Right, Bottom; }

    public static void EnablePerMonitorDpi() {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch {}
    }

    public static bool HasInteractiveDesktop() {
        int visibleCount = 0;
        EnumWindows((h, l) => {
            if (IsWindowVisible(h)) {
                visibleCount++;
                if (visibleCount >= 1) return false;
            }
            return true;
        }, IntPtr.Zero);
        return visibleCount > 0;
    }

    // Finds the best visible top-level Kindle window, prioritizing the new MSIX Kindle Reading App (KatxopoApp / WindowsApps)
    // over UWP ApplicationFrameHost and Legacy Kindle.exe.
    public static IntPtr FindKindleWindow(out string detectedKind) {
        IntPtr bestNewMsix = IntPtr.Zero;
        IntPtr bestUwp = IntPtr.Zero;
        IntPtr bestLegacy = IntPtr.Zero;

        EnumWindows((h, l) => {
            if (!IsWindowVisible(h)) return true;
            RECT r;
            if (!GetWindowRect(h, out r)) return true;
            bool isMin = IsIconic(h);
            int w = r.Right - r.Left;
            int ht = r.Bottom - r.Top;
            if (!isMin && (w < 180 || ht < 120)) return true;

            uint pid;
            GetWindowThreadProcessId(h, out pid);
            string pname = "";
            string ppath = "";
            try {
                var p = Process.GetProcessById((int)pid);
                pname = p.ProcessName ?? "";
                try { ppath = p.MainModule != null ? (p.MainModule.FileName ?? "") : ""; } catch {}
            } catch { return true; }

            var sb = new StringBuilder(512);
            GetWindowText(h, sb, 512);
            string title = sb.ToString().Trim();

            if (pname.Equals("Kindle", StringComparison.OrdinalIgnoreCase)) {
                if (ppath.IndexOf("WindowsApps", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    ppath.IndexOf("KatxopoApp", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    ppath.IndexOf("AMZNKindle", StringComparison.OrdinalIgnoreCase) >= 0) {
                    if (bestNewMsix == IntPtr.Zero) bestNewMsix = h;
                } else {
                    if (bestLegacy == IntPtr.Zero) bestLegacy = h;
                }
            } else if (pname.Equals("ApplicationFrameHost", StringComparison.OrdinalIgnoreCase) &&
                       title.IndexOf("Kindle", StringComparison.OrdinalIgnoreCase) >= 0) {
                if (bestUwp == IntPtr.Zero) bestUwp = h;
            }
            return true;
        }, IntPtr.Zero);

        if (bestNewMsix != IntPtr.Zero) { detectedKind = "new_msix"; return bestNewMsix; }
        if (bestUwp != IntPtr.Zero)     { detectedKind = "uwp";      return bestUwp; }
        if (bestLegacy != IntPtr.Zero)  { detectedKind = "legacy";   return bestLegacy; }
        detectedKind = "none";
        return IntPtr.Zero;
    }

    public static IntPtr FindStudioWindow() {
        IntPtr found = IntPtr.Zero;
        EnumWindows((h, l) => {
            if (!IsWindowVisible(h)) return true;
            var sb = new StringBuilder(512);
            GetWindowText(h, sb, 512);
            string title = sb.ToString();
            if (title.IndexOf("Kindle English Book Studio", StringComparison.OrdinalIgnoreCase) >= 0) {
                found = h;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }
}
"@
try { Add-Type -TypeDefinition $Win32HelperCode -ErrorAction SilentlyContinue } catch {}
try { [KindleWin32]::EnablePerMonitorDpi() } catch {}

function Start-PreferredKindleApp() {
    # 1. Prefer newly upgraded MSIX Amazon Kindle Reading App (v1.2+ / WindowsApps)
    try {
        $pkg = Get-AppxPackage -Name "AMZNKindle.AmazonKindleReadingApp*" -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($pkg -and $pkg.PackageFamilyName) {
            Start-Process -FilePath "explorer.exe" -ArgumentList "shell:AppsFolder\$($pkg.PackageFamilyName)!App"
            return "new_msix"
        }
    } catch {}

    # 2. Fallback to Legacy Kindle for PC exe paths
    $candidates = @(
        "$env:LOCALAPPDATA\Amazon\Kindle\application\Kindle.exe",
        "C:\Program Files\Amazon\Kindle\Kindle.exe",
        "C:\Program Files (x86)\Amazon\Kindle\Kindle.exe"
    )
    $kExe = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($kExe) {
        Start-Process -FilePath $kExe
        return "legacy"
    }
    return "none"
}

function Invoke-ArrangeKindleWindows() {
    if (-not [KindleWin32]::HasInteractiveDesktop()) {
        return @{
            ok             = $false
            nonInteractive = $true
            kindleMoved    = $false
            studioMoved    = $false
            kindleType     = "none"
            message        = "창 반반 정렬은 폴더의 '킨들_공부_시작.bat'을 더블클릭해 실행했을 때 작동합니다! (Ctrl+C 복사 감지와 단어 사전은 현재 창에서도 정상 작동 중)"
        }
    }

    $area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    $halfW = [int][math]::Floor($area.Width / 2)
    $rightW = $area.Width - $halfW
    $workH = $area.Height
    $kindleMoved = $false
    $studioMoved = $false

    $detectedKind = "none"
    $kindleHwnd = [KindleWin32]::FindKindleWindow([ref]$detectedKind)
    if ($kindleHwnd -eq [IntPtr]::Zero) {
        $launched = Start-PreferredKindleApp
        if ($launched -ne "none") {
            for ($i = 0; $i -lt 14; $i++) {
                Start-Sleep -Milliseconds 300
                $kindleHwnd = [KindleWin32]::FindKindleWindow([ref]$detectedKind)
                if ($kindleHwnd -ne [IntPtr]::Zero) { break }
            }
        }
    }

    if ($kindleHwnd -ne [IntPtr]::Zero) {
        [KindleWin32]::ShowWindow($kindleHwnd, 9) | Out-Null
        [KindleWin32]::MoveWindow($kindleHwnd, $area.Left, $area.Top, $halfW, $workH, $true) | Out-Null
        $kindleMoved = $true
    }

    $studioHwnd = [KindleWin32]::FindStudioWindow()
    if ($studioHwnd -ne [IntPtr]::Zero) {
        [KindleWin32]::ShowWindow($studioHwnd, 9) | Out-Null
        [KindleWin32]::MoveWindow($studioHwnd, $area.Left + $halfW, $area.Top, $rightW, $workH, $true) | Out-Null
        [KindleWin32]::SetForegroundWindow($studioHwnd) | Out-Null
        $studioMoved = $true
    }

    return @{
        ok          = $true
        kindleMoved = $kindleMoved
        studioMoved = $studioMoved
        kindleType  = $detectedKind
    }
}

function Invoke-FreeKoreanTranslate([string]$Text) {
    if (-not $Text) { return "" }
    try {
        $q = [System.Uri]::EscapeDataString($Text.Trim())
        $uri = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ko&dt=t&q=$q"
        $resp = Invoke-WebRequest -Uri $uri -Headers @{"User-Agent"="Mozilla/5.0"} -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
        $raw = [System.Text.Encoding]::UTF8.GetString($resp.RawContentStream.ToArray())
        $arr = $raw | ConvertFrom-Json
        $sb = New-Object System.Text.StringBuilder
        foreach ($seg in $arr[0]) {
            if ($seg -and $seg[0]) { [void]$sb.Append([string]$seg[0]) }
        }
        return $sb.ToString().Trim()
    } catch {
        return ""
    }
}

function Invoke-FreeDictLookup([string]$Word) {
    $cleanW = ($Word -replace '[^a-zA-Z'' -]', '').Trim().ToLower()
    if (-not $cleanW) { return @{ ok = $false; error = "조회할 영어 단어가 비어 있습니다." } }

    $koMeaning = ""
    $posMap = @{ "noun"="명사"; "verb"="동사"; "adjective"="형용사"; "adverb"="부사"; "preposition"="전치사"; "conjunction"="접속사"; "interjection"="감탄사"; "pronoun"="대명사" }
    $pos = "단어"

    # Fetch rich bilingual dictionary meanings (dt=bd) + fallback translation (dt=t)
    try {
        $q = [System.Uri]::EscapeDataString($cleanW)
        $uriGt = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ko&dt=t&dt=bd&q=$q"
        $respGt = Invoke-WebRequest -Uri $uriGt -Headers @{"User-Agent"="Mozilla/5.0"} -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
        $rawGt = [System.Text.Encoding]::UTF8.GetString($respGt.RawContentStream.ToArray())
        $arrGt = $rawGt | ConvertFrom-Json

        $bdParts = New-Object System.Collections.Generic.List[string]
        if ($arrGt.Count -gt 1 -and $arrGt[1]) {
            foreach ($group in $arrGt[1]) {
                if (-not $group -or $group.Count -lt 2) { continue }
                $gPosRaw = ([string]$group[0]).ToLower()
                $gPosKo = if ($posMap.ContainsKey($gPosRaw)) { $posMap[$gPosRaw] } else { $gPosRaw }
                if ($pos -eq "단어" -and $gPosKo) { $pos = $gPosKo }
                $terms = @($group[1] | Select-Object -First 3)
                if ($terms.Count -gt 0) {
                    $bdParts.Add("[$gPosKo] $($terms -join ', ')")
                }
                if ($bdParts.Count -ge 2) { break }
            }
        }
        if ($bdParts.Count -gt 0) {
            $koMeaning = ($bdParts -join " · ")
        } elseif ($arrGt[0]) {
            $sbGt = New-Object System.Text.StringBuilder
            foreach ($seg in $arrGt[0]) {
                if ($seg -and $seg[0]) { [void]$sbGt.Append([string]$seg[0]) }
            }
            $koMeaning = $sbGt.ToString().Trim()
        }
    } catch {
        $koMeaning = Invoke-FreeKoreanTranslate $cleanW
    }

    $phonetic = ""
    $defs = New-Object System.Collections.Generic.List[string]
    $syns = New-Object System.Collections.Generic.List[string]
    $ants = New-Object System.Collections.Generic.List[string]
    $examples = New-Object System.Collections.Generic.List[object]

    try {
        $uri = "https://api.dictionaryapi.dev/api/v2/entries/en/$([System.Uri]::EscapeDataString($cleanW))"
        $resp = Invoke-WebRequest -Uri $uri -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
        $raw = [System.Text.Encoding]::UTF8.GetString($resp.RawContentStream.ToArray())
        $entries = $raw | ConvertFrom-Json
        $first = if ($entries -is [System.Array]) { $entries[0] } else { $entries }

        if ($first.phonetic) {
            $phonetic = [string]$first.phonetic
        } elseif ($first.phonetics) {
            foreach ($ph in $first.phonetics) {
                if ($ph.text) { $phonetic = [string]$ph.text; break }
            }
        }

        if ($first.meanings) {
            if ($pos -eq "단어") {
                $firstPos = [string]$first.meanings[0].partOfSpeech
                if ($posMap.ContainsKey($firstPos)) { $pos = $posMap[$firstPos] } elseif ($firstPos) { $pos = $firstPos }
            }

            foreach ($m in $first.meanings) {
                $mPos = if ($posMap.ContainsKey([string]$m.partOfSpeech)) { $posMap[[string]$m.partOfSpeech] } else { [string]$m.partOfSpeech }
                if ($m.synonyms) {
                    foreach ($s in $m.synonyms) { if ($syns.Count -lt 5 -and -not $syns.Contains([string]$s)) { $syns.Add([string]$s) } }
                }
                if ($m.antonyms) {
                    foreach ($a in $m.antonyms) { if ($ants.Count -lt 4 -and -not $ants.Contains([string]$a)) { $ants.Add([string]$a) } }
                }
                if ($m.definitions) {
                    foreach ($d in $m.definitions) {
                        if ($defs.Count -lt 3 -and $d.definition) {
                            $defs.Add("[$mPos] $($d.definition)")
                        }
                        if ($examples.Count -lt 2 -and $d.example) {
                            $exEn = [string]$d.example
                            $exKo = Invoke-FreeKoreanTranslate $exEn
                            $examples.Add(@{ en = $exEn; ko = $exKo })
                        }
                    }
                }
            }
        }
    } catch {}

    return @{
        ok       = $true
        word     = $cleanW
        phonetic = $phonetic
        pos      = $pos
        ko       = $koMeaning
        defs     = $defs
        synonyms = $syns
        antonyms = $ants
        examples = $examples
    }
}

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

$MimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".svg"  = "image/svg+xml"
    ".png"  = "image/png"
    ".ico"  = "image/x-icon"
    ".mp3"  = "audio/mpeg"
    ".m4a"  = "audio/mp4"
    ".wav"  = "audio/wav"
}

function Get-YouTubeClipCaptions([string]$VideoId) {
    $body = @{
        context = @{
            client = @{
                clientName = "ANDROID"
                clientVersion = "20.10.38"
                androidSdkVersion = 34
                hl = "en"
                gl = "US"
            }
        }
        videoId = $VideoId
    } | ConvertTo-Json -Depth 5

    $headers = @{
        "User-Agent" = "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip"
        "Content-Type" = "application/json"
    }

    $resp = Invoke-RestMethod -Method Post -Uri "https://www.youtube.com/youtubei/v1/player?prettyPrint=false" -Headers $headers -Body $body -ErrorAction Stop
    if (-not $resp.playabilityStatus.playableInEmbed) {
        return @{ error = "이 유튜브 영상은 업로더 설정에 의해 외부 플레이어 임베드가 제한되어 있습니다." }
    }
    $tracks = $resp.captions.playerCaptionsTracklistRenderer.captionTracks
    $selected = $tracks | Where-Object { $_.languageCode -like "en*" -and -not $_.kind } | Select-Object -First 1
    if (-not $selected) {
        $selected = $tracks | Where-Object { $_.languageCode -like "en*" } | Select-Object -First 1
    }
    if (-not $selected) {
        return @{ error = "영어 자막 트랙이 없는 영상입니다." }
    }

    $xmlRaw = (Invoke-WebRequest -Uri $selected.baseUrl -Headers @{"User-Agent"="com.google.android.youtube/20.10.38 (Linux; U; Android 14)"} -UseBasicParsing).Content
    [xml]$doc = $xmlRaw
    $lines = New-Object System.Collections.Generic.List[object]

    $ps = $doc.SelectNodes("//p")
    if ($ps -and $ps.Count -gt 0) {
        foreach ($node in $ps) {
            $tMs = $node.GetAttribute("t")
            $dMs = $node.GetAttribute("d")
            if (-not $tMs) { continue }
            $st = [math]::Round(([double]$tMs) / 1000.0, 2)
            $dur = if ($dMs) { ([double]$dMs) / 1000.0 } else { 2.5 }
            $end = [math]::Round($st + [math]::Min($dur, 6.0), 2)
            $txt = ([System.Web.HttpUtility]::HtmlDecode($node.InnerText) -replace '\[.*?\]|\(.*?\)', '' -replace '^\s*-\s*', '' -replace '\s+', ' ').Trim()
            if ($txt.Length -ge 3) {
                $lines.Add(@{
                    start = $st
                    end = $end
                    speaker = "Speaker"
                    en = $txt
                    ko = "(직접 추가한 유튜브 클립 대사입니다)"
                    vocab = @()
                    grammar = @{ title = "실전 청취 연습"; desc = "임포트된 자막으로 대사 구간 반복 및 받아쓰기를 연습해 보세요." }
                })
            }
        }
    } else {
        foreach ($node in $doc.SelectNodes("//text")) {
            $st = [math]::Round([double]$node.GetAttribute("start"), 2)
            $dur = [double]$node.GetAttribute("dur")
            $end = [math]::Round($st + [math]::Min($dur, 6.0), 2)
            $txt = ([System.Web.HttpUtility]::HtmlDecode($node.InnerText) -replace '\[.*?\]|\(.*?\)', '' -replace '^\s*-\s*', '' -replace '\s+', ' ').Trim()
            if ($txt.Length -ge 3) {
                $lines.Add(@{
                    start = $st
                    end = $end
                    speaker = "Speaker"
                    en = $txt
                    ko = "(직접 추가한 유튜브 클립 대사입니다)"
                    vocab = @()
                    grammar = @{ title = "실전 청취 연습"; desc = "임포트된 자막으로 대사 구간 반복 및 받아쓰기를 연습해 보세요." }
                })
            }
        }
    }

    # Clamp overlapping rolling caption durations so each line stops cleanly before the next line starts
    for ($i = 0; $i -lt ($lines.Count - 1); $i++) {
        $nextStart = [double]$lines[$i + 1].start
        if ([double]$lines[$i].end -gt $nextStart) {
            $lines[$i].end = [math]::Round([math]::Max([double]$lines[$i].start + 0.5, $nextStart - 0.03), 2)
        }
    }

    return @{
        videoId = $VideoId
        title = $resp.videoDetails.title
        channel = $resp.videoDetails.author
        isManualCaption = (-not [bool]$selected.kind)
        lines = $lines
    }
}

$listener = New-Object System.Net.HttpListener
$url = "http://localhost:$Port/"
$listener.Prefixes.Add($url)
$listener.Start()

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "  📖 킨들 영어원서 정독 & 노션 단어장 스튜디오 실행됨!" -ForegroundColor Green
Write-Host "  접속 주소: $url" -ForegroundColor Yellow
Write-Host "  종료하려면 이 창을 닫거나 Ctrl+C를 누르세요." -ForegroundColor Gray
Write-Host "=====================================================" -ForegroundColor Cyan

if (-not $NoBrowser) {
    Start-Process $url
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $req = $context.Request
        $res = $context.Response
        $res.Headers.Add("Referrer-Policy", "strict-origin-when-cross-origin")
        $res.Headers.Add("Cache-Control", "no-store")

        $path = $req.Url.LocalPath
        if ($path -eq "/api/ping") {
            $isInter = $false
            try { $isInter = [KindleWin32]::HasInteractiveDesktop() } catch {}
            $pingObj = @{ ok = $true; interactive = $isInter }
            $okBytes = [System.Text.Encoding]::UTF8.GetBytes(($pingObj | ConvertTo-Json -Compress))
            $res.ContentType = "application/json; charset=utf-8"
            $res.ContentLength64 = $okBytes.Length
            $res.OutputStream.Write($okBytes, 0, $okBytes.Length)
            $res.OutputStream.Close()
            continue
        }

        if ($path -eq "/api/shutdown" -and $req.HttpMethod -eq "POST") {
            $byeBytes = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true}')
            $res.ContentType = "application/json; charset=utf-8"
            $res.ContentLength64 = $byeBytes.Length
            $res.OutputStream.Write($byeBytes, 0, $byeBytes.Length)
            $res.OutputStream.Close()
            break
        }

        if ($path -eq "/api/arrange-windows" -and $req.HttpMethod -eq "POST") {
            $arrRes = Invoke-ArrangeKindleWindows
            $arrBytes = [System.Text.Encoding]::UTF8.GetBytes(($arrRes | ConvertTo-Json -Compress))
            $res.ContentType = "application/json; charset=utf-8"
            $res.ContentLength64 = $arrBytes.Length
            $res.OutputStream.Write($arrBytes, 0, $arrBytes.Length)
            $res.OutputStream.Close()
            continue
        }

        if ($path -eq "/api/dict-lookup" -and $req.HttpMethod -eq "GET") {
            $w = $req.QueryString["w"]
            $dictRes = Invoke-FreeDictLookup -Word $w
            $dictBytes = [System.Text.Encoding]::UTF8.GetBytes(($dictRes | ConvertTo-Json -Depth 6 -Compress))
            $res.ContentType = "application/json; charset=utf-8"
            $res.ContentLength64 = $dictBytes.Length
            $res.OutputStream.Write($dictBytes, 0, $dictBytes.Length)
            $res.OutputStream.Close()
            continue
        }

        if ($path -eq "/api/translate-ko" -and $req.HttpMethod -eq "POST") {
            try {
                $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
                $rawB = $reader.ReadToEnd()
                $reader.Close()
                $pObj = $rawB | ConvertFrom-Json
                $tr = Invoke-FreeKoreanTranslate ([string]$pObj.text)
                $tBytes = [System.Text.Encoding]::UTF8.GetBytes((@{ ok = $true; ko = $tr } | ConvertTo-Json -Compress))
            } catch {
                $tBytes = [System.Text.Encoding]::UTF8.GetBytes('{"ok":false,"ko":""}')
            }
            $res.ContentType = "application/json; charset=utf-8"
            $res.ContentLength64 = $tBytes.Length
            $res.OutputStream.Write($tBytes, 0, $tBytes.Length)
            $res.OutputStream.Close()
            continue
        }

        if ($path -eq "/api/kindle-clipboard" -and $req.HttpMethod -eq "GET") {
            $snap = Get-KindleClipboardSnapshot
            $snapBytes = [System.Text.Encoding]::UTF8.GetBytes(($snap | ConvertTo-Json -Depth 6 -Compress))
            $res.ContentType = "application/json; charset=utf-8"
            $res.ContentLength64 = $snapBytes.Length
            $res.OutputStream.Write($snapBytes, 0, $snapBytes.Length)
            $res.OutputStream.Close()
            continue
        }

        if ($path -eq "/api/notion-proxy" -and $req.HttpMethod -eq "POST") {
            try {
                $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
                $rawBody = $reader.ReadToEnd()
                $reader.Close()
                $payload = $rawBody | ConvertFrom-Json

                $nToken = ([string]$payload.token).Trim()
                $nMethod = if ($payload.method) { [string]$payload.method } else { "GET" }
                $nPath = [string]$payload.path
                $nUri = "https://api.notion.com/v1$nPath"

                $nHeaders = @{
                    "Authorization"  = "Bearer $nToken"
                    "Notion-Version" = "2022-06-28"
                }

                $iwrParams = @{
                    Uri             = $nUri
                    Method          = $nMethod
                    Headers         = $nHeaders
                    UseBasicParsing = $true
                    ErrorAction     = "Stop"
                }

                if ($null -ne $payload.body -and $nMethod -ne "GET") {
                    $bodyJson = $payload.body | ConvertTo-Json -Depth 12 -Compress
                    $iwrParams["Body"] = [System.Text.Encoding]::UTF8.GetBytes($bodyJson)
                    $iwrParams["ContentType"] = "application/json; charset=utf-8"
                }

                try {
                    $nResp = Invoke-WebRequest @iwrParams
                    $respText = [System.Text.Encoding]::UTF8.GetString($nResp.RawContentStream.ToArray())
                    $parsedData = if ($respText) { $respText | ConvertFrom-Json } else { @{} }
                    $outObj = @{ ok = $true; status = [int]$nResp.StatusCode; data = $parsedData }
                } catch [System.Net.WebException] {
                    $wResp = $_.Exception.Response
                    $code = if ($wResp) { [int]$wResp.StatusCode } else { 500 }
                    $errObj = @{ message = $_.Exception.Message }
                    if ($wResp) {
                        $sReader = New-Object System.IO.StreamReader($wResp.GetResponseStream(), [System.Text.Encoding]::UTF8)
                        $errStr = $sReader.ReadToEnd()
                        $sReader.Close()
                        if ($errStr) { try { $errObj = $errStr | ConvertFrom-Json } catch {} }
                    }
                    $outObj = @{ ok = $false; status = $code; data = $errObj }
                }

                $outBytes = [System.Text.Encoding]::UTF8.GetBytes(($outObj | ConvertTo-Json -Depth 12))
                $res.ContentType = "application/json; charset=utf-8"
                $res.ContentLength64 = $outBytes.Length
                $res.OutputStream.Write($outBytes, 0, $outBytes.Length)
            } catch {
                $errBytes = [System.Text.Encoding]::UTF8.GetBytes((@{ ok = $false; status = 500; data = @{ message = $_.Exception.Message } } | ConvertTo-Json))
                $res.StatusCode = 500
                $res.ContentType = "application/json; charset=utf-8"
                $res.ContentLength64 = $errBytes.Length
                $res.OutputStream.Write($errBytes, 0, $errBytes.Length)
            }
            $res.OutputStream.Close()
            continue
        }

        if ($path -eq "/api/import") {
            $vid = $req.QueryString["v"]
            try {
                $data = Get-YouTubeClipCaptions -VideoId $vid
                $json = $data | ConvertTo-Json -Depth 8
                $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
                $res.ContentType = "application/json; charset=utf-8"
                $res.ContentLength64 = $bytes.Length
                $res.OutputStream.Write($bytes, 0, $bytes.Length)
            } catch {
                $errJson = @{ error = "유튜브 자막을 불러오는 중 오류가 발생했습니다: $($_.Exception.Message)" } | ConvertTo-Json
                $bytes = [System.Text.Encoding]::UTF8.GetBytes($errJson)
                $res.StatusCode = 500
                $res.ContentType = "application/json; charset=utf-8"
                $res.ContentLength64 = $bytes.Length
                $res.OutputStream.Write($bytes, 0, $bytes.Length)
            }
            $res.OutputStream.Close()
            continue
        }

        if ($path -eq "/") { $path = "/index.html" }
        $safeRel = $path.TrimStart('/') -replace '/', '\'
        $filePath = Join-Path $Root $safeRel

        if ((Test-Path $filePath -PathType Leaf)) {
            $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
            $res.ContentType = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { "application/octet-stream" }
            $bytes = [System.IO.File]::ReadAllBytes($filePath)
            $res.ContentLength64 = $bytes.Length
            $res.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $res.StatusCode = 404
            $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $res.OutputStream.Write($msg, 0, $msg.Length)
        }
        $res.OutputStream.Close()
    }
} finally {
    $listener.Stop()
}

param(
    [string]$RepoZipUrl = "https://github.com/ridewar871127-tech/english-study/archive/refs/heads/main.zip"
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$TempDir = Join-Path $env:TEMP ("kindle_studio_update_" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
$ZipFile = Join-Path $TempDir "main.zip"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  🔄 GitHub 최신 버전 자동 업데이트를 시작합니다..." -ForegroundColor Yellow
Write-Host "  저장소: $RepoZipUrl" -ForegroundColor Gray
Write-Host "============================================================" -ForegroundColor Cyan

try {
    New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
    Write-Host "[1/3] 깃허브에서 최신 소스 파일 내려받는 중..." -ForegroundColor White
    Invoke-WebRequest -Uri $RepoZipUrl -OutFile $ZipFile -UseBasicParsing -ErrorAction Stop

    Write-Host "[2/3] 압축 해제 중..." -ForegroundColor White
    $ExtractDir = Join-Path $TempDir "extracted"
    Expand-Archive -Path $ZipFile -DestinationPath $ExtractDir -Force
    $InnerRoot = (Get-ChildItem -Path $ExtractDir -Directory | Select-Object -First 1).FullName
    if (-not $InnerRoot) { throw "압축 파일 내부 폴더를 찾지 못했습니다." }

    Write-Host "[3/3] 프로그램 파일 덮어쓰기 반영 중 (기존 설정·단어장은 그대로 유지)..." -ForegroundColor White
    Get-ChildItem -Path $InnerRoot -Force | ForEach-Object {
        if ($_.Name -eq ".git") { return }
        $destPath = Join-Path $Root $_.Name
        if ($_.PSIsContainer) {
            Copy-Item -Path $_.FullName -Destination $Root -Recurse -Force
        } else {
            Copy-Item -Path $_.FullName -Destination $destPath -Force
        }
    }

    Write-Host ""
    Write-Host "✓ 최신 버전으로 업데이트가 완료되었습니다!" -ForegroundColor Green
    Write-Host "  • 킨들 원서 스튜디오: '킨들_공부_시작.bat'을 실행하거나 브라우저에서 Ctrl+F5를 눌러주세요." -ForegroundColor Cyan
    Write-Host "  • 넷플릭스 확장앱도 업데이트됐다면 chrome://extensions 에서 🔄 새로고침을 눌러주세요." -ForegroundColor Cyan
} catch {
    Write-Host ""
    Write-Host "⚠️ 업데이트 중 오류가 발생했습니다: $($_.Exception.Message)" -ForegroundColor Red
} finally {
    if (Test-Path $TempDir) {
        Remove-Item -Path $TempDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

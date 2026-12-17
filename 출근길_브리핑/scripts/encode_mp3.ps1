param(
    [Parameter(Mandatory=$true)][string]$WavPath,
    [Parameter(Mandatory=$true)][string]$Mp3Path,
    [ValidateSet("Low","Medium","High")][string]$Quality = "Medium"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
function Await-WinRtOp($op, [type]$resultType) {
    $netTask = $asTaskGeneric.MakeGenericMethod($resultType).Invoke($null, @($op))
    $netTask.Wait(-1) | Out-Null
    return $netTask.Result
}
$asTaskProg = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress`1'
})[0]
function Await-WinRtAction($action, [type]$progType) {
    $netTask = $asTaskProg.MakeGenericMethod($progType).Invoke($null, @($action))
    $netTask.Wait(-1) | Out-Null
}

$outDir = Split-Path -Parent $Mp3Path
$fileName = Split-Path -Leaf $Mp3Path
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Storage.StorageFolder, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Media.Transcoding.MediaTranscoder, Windows.Media.Transcoding, ContentType=WindowsRuntime]
$null = [Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media.MediaProperties, ContentType=WindowsRuntime]

$srcFile = Await-WinRtOp ([Windows.Storage.StorageFile]::GetFileFromPathAsync($WavPath)) ([Windows.Storage.StorageFile])
$dstFolder = Await-WinRtOp ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($outDir)) ([Windows.Storage.StorageFolder])
$dstFile = Await-WinRtOp ($dstFolder.CreateFileAsync($fileName, [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])

$qEnum = [Windows.Media.MediaProperties.AudioEncodingQuality]::$Quality
$profile = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateMp3($qEnum)
$transcoder = New-Object Windows.Media.Transcoding.MediaTranscoder
$prep = Await-WinRtOp ($transcoder.PrepareFileTranscodeAsync($srcFile, $dstFile, $profile)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
if (-not $prep.CanTranscode) { throw "Cannot transcode WAV to MP3: $($prep.FailureReason)" }
Await-WinRtAction ($prep.TranscodeAsync()) ([double])

$mp3Info = Get-Item $Mp3Path
$shell = New-Object -ComObject Shell.Application
$folder = $shell.Namespace($outDir)
$item = $folder.ParseName($fileName)
Write-Output "MP3_OK|$Mp3Path|$([math]::Round($mp3Info.Length/1MB,2))MB|$($folder.GetDetailsOf($item, 27))|$($folder.GetDetailsOf($item, 28))"

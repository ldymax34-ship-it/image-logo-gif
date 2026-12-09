$ErrorActionPreference = "Stop"

# Pinned Windows x64 build with NVENC 11.1. Verify the archive and both sidecars.
$archiveUrl = "https://github.com/ldymax34-ship-it/image-logo-gif/releases/download/windows-ffmpeg-n9.0.1-nvenc11.1/ffmpeg-9d4ca21220-nvenc11.1-win64-gpl-sidecars.zip"
$archiveSha256 = "f0dfcd33a38c5a6aed2c8e6907879f38d13ae212c4b72dc141294cc6d5e341f3"
$root = Split-Path -Parent $PSScriptRoot
$binaryDirectory = Join-Path $root "src-tauri\binaries"
$temporaryDirectory = Join-Path $env:TEMP "brand-material-ffmpeg-9d4ca21220-nvenc11.1"
$archivePath = Join-Path $temporaryDirectory "ffmpeg-9d4ca21220-nvenc11.1-win64-gpl-sidecars.zip"
$extractDirectory = Join-Path $temporaryDirectory "unpacked"

New-Item -ItemType Directory -Force $temporaryDirectory | Out-Null
New-Item -ItemType Directory -Force $binaryDirectory | Out-Null

Invoke-WebRequest -Uri $archiveUrl -OutFile $archivePath
$actualSha256 = (Get-FileHash -Algorithm SHA256 $archivePath).Hash.ToLowerInvariant()
if ($actualSha256 -ne $archiveSha256) {
  throw "FFmpeg archive checksum mismatch. Expected $archiveSha256, got $actualSha256"
}

if (Test-Path $extractDirectory) {
  Remove-Item -Recurse -Force $extractDirectory
}
Expand-Archive -Path $archivePath -DestinationPath $extractDirectory

$ffmpeg = Get-ChildItem $extractDirectory -Recurse -Filter "ffmpeg.exe" | Select-Object -First 1
$ffprobe = Get-ChildItem $extractDirectory -Recurse -Filter "ffprobe.exe" | Select-Object -First 1
if ($null -eq $ffmpeg -or $null -eq $ffprobe) {
  throw "FFmpeg archive did not contain ffmpeg.exe and ffprobe.exe"
}

$ffmpegHash = (Get-FileHash -Algorithm SHA256 $ffmpeg.FullName).Hash.ToLowerInvariant()
$ffprobeHash = (Get-FileHash -Algorithm SHA256 $ffprobe.FullName).Hash.ToLowerInvariant()
if ($ffmpegHash -ne "e88dafa9f286f089d8f964b4eff2efd058b358cedd837cbf94540941131ca076") {
  throw "Unexpected ffmpeg.exe checksum: $ffmpegHash"
}
if ($ffprobeHash -ne "3d588ed048e6bddc5b7f40fff79c235b7152a27c45f2f92304ca9fd8ed43d955") {
  throw "Unexpected ffprobe.exe checksum: $ffprobeHash"
}

Copy-Item $ffmpeg.FullName (Join-Path $binaryDirectory "ffmpeg-x86_64-pc-windows-msvc.exe") -Force
Copy-Item $ffprobe.FullName (Join-Path $binaryDirectory "ffprobe-x86_64-pc-windows-msvc.exe") -Force

Write-Host "Installed audited Windows FFmpeg sidecars (NVENC 11.1)."

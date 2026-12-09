# Windows 视频水印与硬件编码测试

## 目标

确认 Windows 测试包能静默完成首次环境检测，正确识别 NVIDIA NVENC、AMD AMF 或 Intel QSV，并验证新的单层水印合成、三种文字样式与完整导出链路。

## 0.9.6 的 RTX 3060 排查

RTX 3060 支持 H.264 NVENC。0.9.6 随包 Windows FFmpeg `n9.0.1-6-g9d4ca21220` 使用 NVENC API 13.1，二进制报告的最低 NVIDIA 驱动版本为 **610.00**。实际安装版本请在故障机上核对。

1. 在工作台程序所在的文件夹打开 PowerShell，确认同目录里有 `ffmpeg.exe` 和 `ffprobe.exe`。
2. 执行下面的命令。测试图由 FFmpeg 本地生成，只会在临时目录写入一个 MP4。

```powershell
nvidia-smi --query-gpu=name,driver_version --format=csv
.\ffmpeg.exe -version | Select-Object -First 1
$nvencProbe = Join-Path $env:TEMP ("bmw-nvenc-probe-{0}.mp4" -f [guid]::NewGuid())
.\ffmpeg.exe -hide_banner -loglevel error -nostats -nostdin -f lavfi -i "testsrc2=size=1280x720:rate=30" -frames:v 120 -vf format=nv12 -c:v h264_nvenc -rc vbr -cq 23 -b:v 0 -preset p4 -pix_fmt nv12 -f mp4 "$nvencProbe"
if ($LASTEXITCODE -eq 0) {
  .\ffprobe.exe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,pix_fmt,nb_frames -of default=noprint_wrappers=1 "$nvencProbe"
}
```

3. 若出现 `Driver does not support the required nvenc API version`，按 FFmpeg 打印的最低版本安装受支持的 NVIDIA 驱动，重启电脑后复测。若出现 DLL 加载失败或编码会话初始化失败，保留驱动版本和最前面的几行 FFmpeg 错误，供进一步定位。驱动暂时无法更新时可继续用 CPU 兼容模式。
4. 复测成功应得到 H.264、1280×720、yuv420p、120 帧。完全退出工作台再打开，进入「设置 → 重新检测」，再用一段短视频确认导出使用 NVENC。

[NVIDIA GPU 编解码支持列表](https://developer.nvidia.com/video-encode-decode-gpu-support-matrix) · [NVIDIA Video Codec SDK 13.1 驱动要求](https://docs.nvidia.com/video-technologies/video-codec-sdk/13.1/read-me/index.html) · [项目固定的 FFmpeg NVENC 源码](https://github.com/FFmpeg/FFmpeg/blob/9d4ca21220/libavcodec/nvenc.c) · [Windows FFmpeg 版本与校验值](MEDIA_RUNTIME_SOURCES.md)

## NVENC 11.1 兼容候选

在「Build Windows hardware encoder test package」启用 `older_nvidia_driver`，生成面向 **471.41 及以上**驱动的 Windows 测试包。候选保留当前 FFmpeg 源码版本，复用 BtbN 固定镜像中的工具链和依赖，针对 NVENC 11.1 重新编译配对的 FFmpeg 和 FFprobe。编译阶段验证 NVENC、AMF、QSV、libx264 和 drawtext，Windows CI 再测软件编码、文字水印及 GIF。0.9.7 正式包从固定发行地址取回这对已校验的文件。

候选使用独立安装标识和名称，并关闭更新源。先在故障机记下 `nvidia-smi` 的驱动版本，再验证「设置 → 重新检测」、一段带水印的 NVENC 导出，以及视频转 GIF。真实导出需显示 NVENC 并可正常播放。本次由故障机在安装正式 0.9.7 后完成显卡验收；请记录驱动版本、选中的后端、视频能否播放，以及失败时的第一条错误。

[BtbN 构建说明](https://github.com/FFmpeg-Builds/FFmpeg-Builds#how-to-make-a-build) · [NVENC 11.1 驱动要求](https://github.com/FFmpeg/nv-codec-headers/blob/833faee5f7b8d3f56444347c587f4aed11ee213f/README)

## 测试素材

- 安装包：`BrandMaterialWorkbench_0.9.2_windows-x64_watermark-test.exe`
- 真实视频：`哀莫cg0821_lo_r.mp4`（6 分 38 秒，2340×1080，30 fps）
- 可选脚本：`windows-hardware-encoder-smoke.ps1`

## 1. 首次启动与静默检测

1. 如已安装旧测试版，先正常卸载，再安装新包。
2. 首次启动应只看到应用内的「正在检查本机环境」Loading 页。
3. 检查启动和检测期间是否出现 CMD、PowerShell、FFmpeg 或 FFprobe 黑窗/弹窗。
4. 检测成功后应自动进入工具箱；关闭并再次启动，不应重复显示 Loading 页。
5. 在「设置 → 重新检测」中手动启动一次检测，确认当前工具内容不会被清空。

## 2. 文字水印样式

1. 进入「视频水印」并导入测试视频。
2. 依次选择「白色」、「黑色」、「描边」，确认预览立即变化。
3. 「描边」应为白色填充＋黑色边线，不应出现空心、错位或字体异常。
4. 每种样式至少导出一段短测试，确认输出与预览一致。

## 3. 密集水印性能

1. 使用默认「密集」平铺、硬件优先和高质量开始完整导出。
2. 记录导出用时、界面显示的编码后端和任务管理器的 GPU Video Encode 占用。
3. 新版会先生成一张完整透明水印层，视频每帧只叠加一次；导出速度应明显优于上一版约 31 层 overlay 的实现。
4. 确认进度持续前进，不长时停留在 99%，全程不出现控制台窗口。
5. 完成后使用「在文件夹中显示」，播放完整输出，检查时长、声音、画面和水印。

## 自动 smoke test

1. 找到安装目录中随应用分发的 `ffmpeg.exe` 和 `ffprobe.exe`。
2. 在 PowerShell 执行：

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\windows-hardware-encoder-smoke.ps1 `
  -FfmpegPath "C:\path\to\ffmpeg.exe" `
  -FfprobePath "C:\path\to\ffprobe.exe" `
  -InputPath "C:\path\to\哀莫cg0821_lo_r.mp4"
```

脚本会分别对 `h264_nvenc`、`h264_amf`、`h264_qsv` 执行 `1280x720 / 30 fps / 120 帧` 真实编码，保存驱动信息、FFmpeg 构建信息、完整 stderr 和 `ffprobe` 结果。如果某个后端可用，再对真实素材执行 30 秒带可见水印滤镜的转码。

## 通过标准

- 首启只显示一次应用内检测页，无外部命令行弹窗。
- N 卡机器首选 NVENC；A 卡机器可选 AMF；Intel 核显机器可选 QSV。
- 可用后端导出成功，输出可被 `ffprobe` 读取。
- 硬件不可用时可回退 CPU，界面保留具体原因。
- 白色、黑色、描边三种文字样式的预览与输出一致。
- 密集水印完整导出无黑窗、无 99% 卡死、无 `signal 15`。
- 不得再出现无原因的“硬件编码不支持”或 `signal 15` 作为唯一错误信息。

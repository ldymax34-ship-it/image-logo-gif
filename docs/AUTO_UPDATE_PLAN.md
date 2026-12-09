# Preview 自动更新发布与签名边界

## 当前频道

当前 `0.9.6` 客户端按顺序读取 Preview：

```text
https://cnb.cool/YTT_mgbox/brand-material-workbench-releases/-/releases/download/preview/latest-preview.json
https://github.com/ldymax34-ship-it/ldymax34-ship-it-brand-material-workbench-releases/releases/download/preview/latest-preview.json
```

`0.1.30` 本身仍由 GitHub 清单与 GitHub 安装包完整桥接交付；CNB 不参与 `0.1.29 → 0.1.30` 的下载。

不会读取 `latest.json`；Stable 频道尚未启用。源码与二进制分发仓库分别维护；分发仓库只存安装包、updater artifacts、`.sig`、清单和 Release notes。

## 签名边界

Tauri Updater 使用独立更新密钥：客户端内置公钥，构建时以 `TAURI_SIGNING_PRIVATE_KEY` 和 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` 签名更新包。私钥、密码、PAT、用户素材和内部配置不得进入源码、日志、Release 或 JSON。

Updater 签名只验证更新包的完整性和来源；它**不是** Windows Authenticode，也不是 macOS Developer ID 或 Apple 公证。Preview 未配置这些平台级商业签名时，Windows SmartScreen 或 macOS 安全提示仍可能出现。

## 发布流程

发布前必须遵守 [Preview 自动更新发布门禁](UPDATE_RELEASE_GATES.md)：CI 可并行构建双平台，但客户端可见更新必须经历“macOS 候选实机验证 → 正式双平台 Preview 放行 → Windows 实机验证”。公共 `preview/latest-preview.json` 不得在 macOS 验证通过前暴露 Windows 可安装更新。

1. 在私有源码仓库触发 `Publish signed Preview updater`。
2. 构建 `darwin-aarch64` 和 `windows-x86_64`，并生成签名 updater artifact、`.sig` 与人工安装包。
3. 用 `.sig` 的实际文本生成 `latest-preview.json`。
4. 以固定 tag `preview` 覆盖公开二进制仓库 Release。
5. 发布前 Actions 必须拥有：
   - `TAURI_SIGNING_PRIVATE_KEY`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
   - `RELEASE_REPOSITORY_TOKEN`

`RELEASE_REPOSITORY_TOKEN` 必须是 fine-grained PAT，只授权公开二进制仓库 `ldymax34-ship-it/ldymax34-ship-it-brand-material-workbench-releases` 的 **Contents: Read and write**。

## 清单规范

Preview 清单仅有两个平台：

```json
{
  "version": "0.1.27",
  "notes": "Preview 0.1.27",
  "pub_date": "ISO-8601",
  "platforms": {
    "darwin-aarch64": { "signature": "actual .sig text", "url": "https://…" },
    "windows-x86_64": { "signature": "actual .sig text", "url": "https://…" }
  }
}
```

不得包含 Intel macOS、Linux、`latest.json` 或签名 URL。发布后必须匿名验证清单和所有资产 URL。

## 客户端行为

- 仅桌面 Tauri 运行时启用；Web 开发模式不加载 Updater。
- 首屏后延迟约 10 秒检查，不阻塞启动；自动检查失败静默降级。
- 用户主动下载；不自动下载、安装或重启。
- 安装前重新检查 `AppActivity`：导出、聚焦编辑、未保存草稿、设置未保存状态和确认弹窗都会阻止安装。
- 0.9.7 下载完成后点击「重启更新」即可安装。活动状态阻止安装时，按钮会在阻塞解除后恢复。

## 实机回归状态

- 2026-12-09：0.9.7 已发布。双平台 updater 签名核对通过，隔离 Mac 0.9.6 经候选清单实际下载、验签、安装并重启到 0.9.7，安装后的 codesign 与 H.264/文字水印/GIF 转换通过。GitHub/CNB 双平台清单和匿名 Range 通过。Windows 交互式安装与 RTX 3060 硬件编码由用户安装后验证。

- 2026-10-20：0.9.6 已发布；隔离 macOS 0.9.4 副本实际完成候选检查、下载、验签、安装与重启，安装后版本/签名/进程确认；重启后窗口自动化句柄失效，未追加窗口点验。GitHub/CNB 清单、Range 与签名一致性通过；Windows 实机安装/交互仍未完成。GitHub 主仓库 Latest 另同步为 v0.9.6，不新增 Stable 更新地址。

- macOS Apple Silicon：已完成 `0.1.26 → 0.1.27` 的发现、提示、下载、签名包、安装和重启验证。
- Windows x64：CI 构建、Preview 资产/清单和 `0.1.26` 测试基线包均已验证；仍需在真实 Windows 设备执行完整更新回归，步骤见 [Windows updater test](WINDOWS_UPDATER_TEST.md)。

从 `0.1.30` 起，Windows 实机验证在 macOS 候选验证通过并正式放行 Windows 条目后执行；不得以旧版、占位或不匹配签名的 Windows 包提前暴露更新。

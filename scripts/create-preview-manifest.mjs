import { realpathSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function previewReleaseNotes(version) {
  if (version === '1.0.0') return '支持导入五语种新版 Logo，原版可随时切回。新增四套渐变和自定义配色，拖动 Logo 就能看到适合当前位置的配色建议。请在「设置 → Logo 与语种」中导入亮色版素材。更新前请保存工作。';
  if (version === '0.9.7') return "改善 RTX 3060 等显卡的视频导出兼容性，显卡加速不可用时提示原因更清楚。新版支持一键重启更新。本次需要下载完整安装包，更新前请保存工作。";
  return `${version}：新增单图压缩与细节缩放，重排视频转 GIF 工作区，修复 GIF 计算参数、取消与保存状态。`;
}

export function assertUpdaterSignature(signature) {
  const value = signature.trim();
  if (!value || /^https?:\/\//i.test(value)) throw new Error('Updater signature must be trimmed signature content, not a URL');
  return value;
}

export function buildPreviewManifest({ version, notes, pubDate, macUrl, macSignature, windowsUrl, windowsSignature }) {
  for (const url of [macUrl, windowsUrl]) if (!/^https:\/\//.test(url)) throw new Error('Updater asset URL must be HTTPS');
  return {
    version,
    notes,
    pub_date: pubDate,
    platforms: {
      'darwin-aarch64': { signature: assertUpdaterSignature(macSignature), url: macUrl },
      'windows-x86_64': { signature: assertUpdaterSignature(windowsSignature), url: windowsUrl }
    }
  };
}

async function main() {
  const [version, macPackage, macSig, windowsPackage, windowsSig, output] = process.argv.slice(2);
  if (!version || !macPackage || !macSig || !windowsPackage || !windowsSig || !output) {
    throw new Error('Usage: create-preview-manifest <version> <mac-package> <mac-sig> <windows-package> <windows-sig> <output>');
  }
  const releaseRepository = process.env.PREVIEW_RELEASE_REPOSITORY || 'ldymax34-ship-it/ldymax34-ship-it-brand-material-workbench-releases';
  const releaseBase = `https://github.com/${releaseRepository}/releases/download/preview`;
  const pubDate = new Date().toISOString();
  const manifest = buildPreviewManifest({
    version,
    notes: process.env.PREVIEW_RELEASE_NOTES || previewReleaseNotes(version),
    pubDate,
    macUrl: `${releaseBase}/${encodeURIComponent(basename(macPackage))}`,
    macSignature: await readFile(resolve(macSig), 'utf8'),
    windowsUrl: `${releaseBase}/${encodeURIComponent(basename(windowsPackage))}`,
    windowsSignature: await readFile(resolve(windowsSig), 'utf8')
  });
  await writeFile(resolve(output), `${JSON.stringify(manifest, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();

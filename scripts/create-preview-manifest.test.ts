import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertUpdaterSignature, buildPreviewManifest, previewReleaseNotes } from './create-preview-manifest.mjs';

describe('Preview updater manifest', () => {
  it('contains exactly the two preview platforms and signature contents', () => {
    const result = buildPreviewManifest({ version: '0.1.26', notes: 'notes', pubDate: '2026-07-19T00:00:00.000Z', macUrl: 'https://example.com/macos.tar.gz', macSignature: 'mac-signature\n', windowsUrl: 'https://example.com/windows.exe', windowsSignature: 'win-signature\n' });
    expect(Object.keys(result.platforms)).toEqual(['darwin-aarch64', 'windows-x86_64']);
    expect(result.platforms['darwin-aarch64'].signature).toBe('mac-signature');
    expect(result.platforms['windows-x86_64'].signature).toBe('win-signature');
  });
  it('rejects URLs in signature fields', () => expect(() => assertUpdaterSignature('https://example.com/file.sig')).toThrow(/not a URL/));

  it('uses the concise Chinese Preview release note', () => {
    expect(previewReleaseNotes('1.0.0')).toContain('内置五语种新版 Logo');
    expect(previewReleaseNotes('1.0.0')).toContain('自定义配色');
    expect(previewReleaseNotes('0.9.7')).toContain('RTX 3060');
    expect(previewReleaseNotes('0.9.6')).toBe('0.9.6：新增单图压缩与细节缩放，重排视频转 GIF 工作区，修复 GIF 计算参数、取消与保存状态。');
  });
});

it.each(['create-preview-manifest.mjs', 'create-mac-candidate-manifest.mjs'])(
  'runs %s from a directory with spaces and Unicode',
  (script) => {
    const directory = mkdtempSync(join(tmpdir(), '发布清单 # '));
    try {
      for (const name of ['create-preview-manifest.mjs', 'create-mac-candidate-manifest.mjs']) {
        copyFileSync(resolve('scripts', name), join(directory, name));
      }
      const signature = join(directory, 'package.sig');
      const output = join(directory, 'manifest.json');
      writeFileSync(signature, 'signature-content');
      const args = ['0.9.7', 'mac.tar.gz', signature];
      if (script === 'create-preview-manifest.mjs') args.push('windows.exe', signature);
      const result = spawnSync(process.execPath, [join(directory, script), ...args, output], { encoding: 'utf8' });
      expect(result.status, result.stderr).toBe(0);
      expect(JSON.parse(readFileSync(output, 'utf8')).version).toBe('0.9.7');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
);

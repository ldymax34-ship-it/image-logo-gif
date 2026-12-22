import { DEFAULT_BRAND_ASSETS, createRasterBrandAsset, getBrandLanguageLabel, type BrandAsset } from './brandAsset';
import { logoPng } from './logoMapping';

const languages = { zh: 'zh-CN', tw: 'zh-TW', jr: 'ja-JP', kr: 'ko-KR', en: 'en-US' } as const;

export function groupLogoFiles(files: File[]) {
  const groups = new Map<typeof languages[keyof typeof languages], File>();
  for (const file of files) {
    const name = file.name.toLowerCase();
    const code = Object.keys(languages).find(key => name === key + '.png') as keyof typeof languages | undefined;
    if (!code) throw new Error('请选择深色底使用版本中的 zh、tw、jr、kr、en 五张 PNG');
    const language = languages[code];
    if (groups.has(language)) throw new Error(`重复的文件 ${file.name}`);
    groups.set(language, file);
  }
  for (const [code, language] of Object.entries(languages)) {
    if (!groups.has(language)) throw new Error(`缺少 ${getBrandLanguageLabel(language)} ${code}.png，请一次选择全部五张亮色版 PNG`);
  }
  return groups;
}

function validateLogoHeader(file: File, header: DataView) {
  if (header.byteLength < 24 || header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a ||
      header.getUint32(12) !== 0x49484452 || header.getUint32(16) !== 1000 || header.getUint32(20) !== 1000) {
    throw new Error(`${file.name} 应为缩小版 1000 × 1000 PNG`);
  }
}

async function readLogo(source: File | string) {
  const image = new Image();
  if (typeof source === 'string') {
    image.src = source;
  } else {
    validateLogoHeader(source, new DataView(await source.slice(0, 24).arrayBuffer()));
    image.src = URL.createObjectURL(source);
  }
  try {
    await image.decode();
    if (image.naturalWidth !== 1000 || image.naturalHeight !== 1000) throw new Error('Logo 尺寸应为 1000 × 1000');
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('无法读取 Logo 图像');
    context.drawImage(image, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    let top = height, bottom = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (!data[i]) continue;
      const y = Math.floor(i / (4 * width));
      top = Math.min(top, y);
      bottom = y + 1;
    }
    if (bottom <= top) throw new Error(`${typeof source === 'string' ? '内置 Logo' : source.name} 没有可见图形`);
    return context.getImageData(0, top, width, bottom - top);
  } finally {
    if (typeof source !== 'string') URL.revokeObjectURL(image.src);
  }
}

export async function importLogoSet(files: File[]) {
  return loadLogos(groupLogoFiles(files));
}

export async function loadBundledBrandAssets() {
  const urls = import.meta.glob<string>('./bundled/*.png', { eager: true, query: '?url', import: 'default' });
  if (!Object.keys(urls).length) return DEFAULT_BRAND_ASSETS;
  const sources = Object.entries(languages).map(([code, language]) => {
    const url = urls[`./bundled/${code}.png`];
    if (!url) throw new Error(`缺少内置 Logo ${code}.png`);
    return [language, url] as const;
  });
  const games = await loadLogos(sources);
  return [...DEFAULT_BRAND_ASSETS.filter(asset => asset.language === 'custom'), ...games];
}

async function loadLogos(sources: Iterable<readonly [typeof languages[keyof typeof languages], File | string]>) {
  const assets: BrandAsset[] = [];
  for (const [language, file] of sources) {
    const logoPixels = await readLogo(file);
    assets.push({
      ...createRasterBrandAsset({
        id: typeof file === 'string' ? `bundled-${language}` : crypto.randomUUID(), type: 'logo', language,
        name: `新版游戏 Logo · ${getBrandLanguageLabel(language)}`, sourceUrl: logoPng(logoPixels),
        width: logoPixels.width, height: logoPixels.height
      }),
      logoPixels
    });
  }
  return assets;
}

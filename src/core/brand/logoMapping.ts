export const LOGO_GRADIENTS = [
  { id: 'ice', label: '冰蓝', colors: ['#09142e', '#528abe', '#effcff'] },
  { id: 'gold', label: '鎏金', colors: ['#281711', '#bf8041', '#fff5d6'] },
  { id: 'jade', label: '青玉', colors: ['#071e26', '#2c9c91', '#e5fff6'] },
  { id: 'rose', label: '霞紫', colors: ['#231632', '#b36c99', '#fff2fa'] }
] as const;

type Gradient = typeof LOGO_GRADIENTS[number];
export type LogoStops = readonly [string, string, string];
export type LogoLook = {
  variant: 'light' | 'dark';
  gradient?: Gradient['id'] | 'custom';
  custom?: LogoStops;
};

export function logoStops(look: LogoLook): LogoStops {
  if (look.gradient === 'custom' && look.custom?.length === 3 && look.custom.every(color => /^#[0-9a-f]{6}$/i.test(color))) {
    return look.custom;
  }
  return LOGO_GRADIENTS.find(item => item.id === look.gradient)?.colors ?? ['#000000', '#808080', '#ffffff'];
}

export function mapLogoPixels(pixels: Uint8ClampedArray, look: LogoLook) {
  const colors = logoStops(look);
  const stops = colors.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
  const ramp = Array.from({ length: 256 }, (_, value) => {
    const left = value < 128 ? 0 : 1;
    const t = left === 0 ? value / 128 : (value - 128) / 127;
    return stops[left].map((channel, i) => Math.round(channel + (stops[left + 1][i] - channel) * t));
  });
  const output = pixels.slice();
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    const tone = Math.round(.2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2]);
    // The background graphic is at 60% opacity, below the opaque wordmark. Use one master for both.
    const ink = tone <= 166 ? tone * 40 / 166 : 40 + (tone - 166) * 128 / 89;
    const foreground = Math.max(0, (pixels[i + 3] - 153) / 102);
    const level = look.variant === 'dark' ? Math.round(ink + (tone - ink) * foreground) : tone;
    const rgb = ramp[level];
    output[i] = rgb[0];
    output[i + 1] = rgb[1];
    output[i + 2] = rgb[2];
  }
  return output;
}

// Color picker drags can produce hundreds of temporary looks. Keep only live snapshots.
const rendered = new WeakMap<ImageData, WeakMap<LogoLook, string>>();
const original: LogoLook = { variant: 'light' };

export function logoPng(pixels: ImageData, look: LogoLook = original) {
  const cache = rendered.get(pixels) ?? new WeakMap<LogoLook, string>();
  const cached = cache.get(look);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法创建 Logo 画布');
  context.putImageData(look.gradient || look.variant === 'dark' ? new ImageData(mapLogoPixels(pixels.data, look), pixels.width, pixels.height) : pixels, 0, 0);
  const url = canvas.toDataURL('image/png');
  if (url === 'data:,') throw new Error('无法生成 Logo 图像');
  cache.set(look, url);
  rendered.set(pixels, cache);
  return url;
}

export function recommendLogo(pixels: Uint8ClampedArray): LogoLook | undefined {
  let weight = 0, red = 0, green = 0, blue = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3] / 255;
    weight += alpha;
    red += pixels[i] * alpha;
    green += pixels[i + 1] * alpha;
    blue += pixels[i + 2] * alpha;
  }
  if (!weight) return;
  const r = red / weight, g = green / weight, b = blue / weight;
  const light = .2126 * r + .7152 * g + .0722 * b >= 140;
  const gradient = Math.max(r, g, b) - Math.min(r, g, b) < 12 ? (light ? 'ice' : 'gold')
    : g > r && g > b * .9 ? 'jade'
    : r > g + 10 && b > g + 8 ? 'rose'
    : r > b ? 'gold' : 'ice';
  return { variant: light ? 'dark' : 'light', gradient };
}

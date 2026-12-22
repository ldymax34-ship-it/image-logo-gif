import { describe, expect, it } from 'vitest';
import { LOGO_GRADIENTS, mapLogoPixels, recommendLogo, logoStops } from './logoMapping';
import { groupLogoFiles } from './logoSet';
import { DEFAULT_BRAND_ASSETS } from './brandAsset';
import { DEFAULT_BRAND_EFFECT, createDefaultLogoGroup } from './brandDefaults';
import { buildBrandRenderPlan, getLogoManualOffset } from './brandLayout';
import { snapLogoGroupPosition } from './brandSnap';
import { getBrandAssetUrl } from './brandStore';

const files = ['en', 'kr', 'zh', 'jr', 'tw'].map(code => ({ name: code + '.png' } as File));

describe('PNG Logo import', () => {
  it('matches local PNGs by locale, including jr, independent of order', () => {
    const group = groupLogoFiles(files);
    expect([...group.keys()]).toEqual(['en-US', 'ko-KR', 'zh-CN', 'ja-JP', 'zh-TW']);
    expect(group.get('ja-JP')).toBe(files[3]);
  });

  it('rejects wrong artwork, missing and duplicate locales before replacing any asset', () => {
    expect(() => groupLogoFiles(files.slice(1))).toThrow('en.png');
    expect(() => groupLogoFiles([...files, files[0]])).toThrow('重复');
    expect(() => groupLogoFiles([{ name: 'zh -白.png' } as File])).toThrow('深色底');
  });
});

describe('game Logo gradient mapping', () => {
  it('maps by tone, leaving transparent pixels, edge alpha, and source untouched', () => {
    const original = [255, 0, 0, 0, 0, 0, 0, 54, 128, 128, 128, 153, 255, 255, 255, 255];
    const input = new Uint8ClampedArray(original);
    const mapped = mapLogoPixels(input, { variant: 'light', gradient: 'gold' });
    expect([...mapped.slice(0, 8)]).toEqual([255, 0, 0, 0, 40, 23, 17, 54]);
    expect([...mapped.slice(-4)]).toEqual([255, 245, 214, 255]);
    expect([...input]).toEqual(original);
    for (const { id } of LOGO_GRADIENTS) {
      for (const variant of ['light', 'dark'] as const) {
        const pixels = mapLogoPixels(input, { variant, gradient: id });
        expect([...pixels.filter((_, i) => i % 4 === 3)]).toEqual([0, 54, 153, 255]);
      }
    }
  });

  it('darkens the graphic using reference tones in place without moving or dimming the white lettering', () => {
    const input = new Uint8ClampedArray([166, 166, 166, 153, 255, 255, 255, 153, 255, 255, 255, 255]);
    expect([...mapLogoPixels(input, { variant: 'dark' })]).toEqual([40, 40, 40, 153, 168, 168, 168, 153, 255, 255, 255, 255]);
  });

  it('keeps legacy, company and CPR assets under their existing color rules', () => {
    for (const asset of DEFAULT_BRAND_ASSETS) {
      const effect = { ...DEFAULT_BRAND_EFFECT, logoLook: { variant: 'dark', gradient: 'ice' } as const };
      expect(getBrandAssetUrl(asset, effect.logoLook).url).toBe(asset.sourceUrl);
    }
  });

  it.each([
    ['zh-CN', 289, 229, 422, 275],
    ['zh-TW', 289, 229, 422, 275],
    ['ja-JP', 289, 229, 422, 275],
    ['ko-KR', 304, 239, 402, 265],
    ['en-US', 221, 280, 558, 183]
  ] as const)('matches the original %s lettering and keeps its position on a version change', (language, x, y, w, h) => {
    const asset = DEFAULT_BRAND_ASSETS.find(a => a.language === language)!;
    const updated = { ...asset, logoPixels: {} as ImageData, aspectRatio: 1000 / (language === 'en-US' ? 536 : 547) };
    for (const canvas of [{ width: 1600, height: 1000 }, { width: 1080, height: 1920 }]) {
      for (const placement of ['custom', 'center', 'corner-right'] as const) {
        const group = { ...createDefaultLogoGroup(asset.language), placement, manualOffset: { x: 225, y: 250 } };
        const before = buildBrandRenderPlan(canvas, group, { gameLogo: asset }).logoGroupRect!;
        const after = buildBrandRenderPlan(canvas, group, { gameLogo: updated }).logoGroupRect!;
        const unit = after.width / 1000;
        expect(w * unit).toBeCloseTo(before.width);
        expect(Math.abs(h * unit / before.height - 1)).toBeLessThan(.01);
        if (placement === 'corner-right') {
          expect(after.x + after.width).toBeCloseTo(before.x + before.width);
          expect(after.y).toBeCloseTo(before.y);
        } else {
          expect(after.x + x * unit).toBeCloseTo(before.x);
          expect(Math.abs(after.y + y * unit - before.y)).toBeLessThan(1);
        }
        if (placement === 'center') {
          const snap = snapLogoGroupPosition(canvas, after, { x: after.x - 2, y: after.y + 2 }, 4, 'safe-area', updated);
          expect(snap.x).toBeCloseTo(after.x);
          expect(snap.y).toBeCloseTo(after.y);
        }
        const manualOffset = getLogoManualOffset(updated, { x: after.x - 1, y: after.y + 2 }, after.width);
        const dragged = buildBrandRenderPlan(canvas, {
          ...group, placement: 'custom', customSizingPlacement: placement === 'center' ? 'center' : 'corner-right', manualOffset
        }, { gameLogo: updated }).logoGroupRect!;
        expect(dragged.x).toBeCloseTo(after.x - 1);
        expect(dragged.y).toBeCloseTo(after.y + 2);
      }
    }
  });

  it('fits the decoration, including on a portrait board with an oversized centered mark', () => {
    const canvas = { width: 1080, height: 1920 };
    const gameLogo = { ...DEFAULT_BRAND_ASSETS[3], logoPixels: {} as ImageData, aspectRatio: 1000 / 547 };
    const group = { ...createDefaultLogoGroup(), placement: 'center' as const, scale: 8 };
    const plan = buildBrandRenderPlan(canvas, group, { gameLogo });
    expect(plan.logoGroupRect!.width).toBeCloseTo(plan.safeArea.width);
    expect(plan.logoGroupRect!.x).toBeCloseTo(plan.safeArea.x);
  });

  it('only overrides the solid tint for the imported game artwork in a pair', () => {
    const gameLogo = { ...DEFAULT_BRAND_ASSETS[3], logoPixels: {} as ImageData, aspectRatio: 1000 / 547 };
    const companyLogo = DEFAULT_BRAND_ASSETS[1];
    const group = { ...createDefaultLogoGroup(), mode: 'company-and-game' as const };
    const plan = buildBrandRenderPlan({ width: 1200, height: 600 }, group, { gameLogo, companyLogo });
    expect(plan.logoItems.map(item => item.effect.colorEnabled)).toEqual([true, false]);
    const old = buildBrandRenderPlan({ width: 1200, height: 600 }, group, { gameLogo: DEFAULT_BRAND_ASSETS[3], companyLogo });
    const [company, game] = plan.logoItems.map(item => item.rect);
    expect(company.width / old.logoItems[0].rect.width).toBeCloseTo(1, 2);
    expect(game.width * .422 / old.logoItems[1].rect.width).toBeCloseTo(1, 2);
    expect(company.y + company.height / 2).toBeCloseTo(game.y + game.width * .3665);
  });

  it('uses the three custom stops exactly and falls back to neutral on invalid HEX', () => {
    const input = new Uint8ClampedArray([0, 0, 0, 77, 128, 128, 128, 188, 255, 255, 255, 250]);
    const look = { variant: 'light', gradient: 'custom', custom: ['#112233', '#44aabb', '#ccddff'] } as const;
    expect([...mapLogoPixels(input, look)]).toEqual([17, 34, 51, 77, 68, 170, 187, 188, 204, 221, 255, 250]);
    expect(logoStops({ ...look, gradient: 'ice' })).toEqual(LOGO_GRADIENTS[0].colors);
    expect(mapLogoPixels(input, { ...look, custom: ['bad', 'hex', ''] })).toEqual(input);
  });

  it('recommends by local visible color and brightness, ignoring uncovered pixels', () => {
    expect(recommendLogo(new Uint8ClampedArray([255, 255, 255, 0]))).toBeUndefined();
    expect(recommendLogo(new Uint8ClampedArray([20, 40, 96, 255, 255, 240, 180, 0]))).toEqual({ variant: 'light', gradient: 'ice' });
    expect(recommendLogo(new Uint8ClampedArray([254, 223, 172, 216]))).toEqual({ variant: 'dark', gradient: 'gold' });
    expect(recommendLogo(new Uint8ClampedArray([25, 161, 135, 240]))?.gradient).toBe('jade');
    expect(recommendLogo(new Uint8ClampedArray([151, 80, 167, 230]))?.gradient).toBe('rose');
  });
});

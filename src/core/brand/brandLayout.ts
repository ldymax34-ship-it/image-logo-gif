import type { BrandAsset } from './brandAsset';
import { DEFAULT_BRAND_EFFECT, normalizeLogoGroup, resolveColorEffect } from './brandDefaults';
import { createBrandGrid, getBrandGuideLines, getGridSafeArea } from './brandGrid';
import { CPR_PRESET } from './cprPreset';
import type { BrandRenderPlan, BrandPlacement, CprConstraintMode, CprState, LogoConstraintMode, LogoGroupState } from './brandTypes';
import { classifyAspect, type CanvasSize, type LayoutRect } from '../layout/layoutProfile';

export const LOGO_SCALE_MIN = 0.1;
export const LOGO_SCALE_MAX = 10;

export function getLogoLanguageScale(canvas: CanvasSize, group: LogoGroupState, game?: BrandAsset): number {
  if (group.mode === 'company-only' || game?.language !== 'en-US') return 1;
  return classifyAspect(canvas) === 'portrait' ? 1.15 : 1.1;
}

// Lettering bounds in the imported artwork after trimming the 232 transparent rows. All units are fractions of artwork width.
function getGameWordmark(game?: BrandAsset) {
  if (!game?.logoPixels) return;
  if (game.language === 'en-US') return { x: .221, y: .280, width: .558, height: .183 };
  if (game.language === 'ko-KR') return { x: .304, y: .239, width: .402, height: .265 };
  return { x: .289, y: .229, width: .422, height: .275 };
}

// Fabric moves the whole artwork. Save the lettering origin so replacing the artwork keeps the type in place.
export function getLogoManualOffset(game: BrandAsset | undefined, origin: { x: number; y: number }, width: number) {
  const mark = getGameWordmark(game);
  return { x: origin.x + (mark?.x ?? 0) * width, y: origin.y + (mark?.y ?? 0) * width };
}

export function getCenteredLogoPosition(canvas: CanvasSize, size: CanvasSize, game?: BrandAsset) {
  const mark = getGameWordmark(game);
  return {
    x: canvas.width / 2 - (mark ? (mark.x + mark.width / 2) * size.width : size.width / 2),
    y: canvas.height / 2 - (mark ? (mark.y + mark.height / 2) * size.width : size.height / 2)
  };
}

function getCompanyHeightMultiplier(group: LogoGroupState): number {
  const preset = group.companyLogoScale === 'small' ? 0.7 : group.companyLogoScale === 'large' ? 0.86 : 0.78;
  return preset * (group.companyLogoScaleFactor ?? 1);
}

function getGroupWidth(canvas: CanvasSize, gridUnit: number, group: LogoGroupState, game?: BrandAsset, allowOverflow = false): number {
  const languageScale = getLogoLanguageScale(canvas, group, game);
  // Every preset shares the same base geometry. This keeps a drag-slider
  // continuous: changing scale never switches to a different sizing formula.
  const presetScale = group.sizePreset === 'small' ? .85 : group.sizePreset === 'large' ? 1.15 : group.sizePreset === 'xl' ? 1.45 : group.sizePreset === 'xxl' ? 2 : 1;
  // A first drag turns a preset into custom placement. Keep the preset's
  // explicit geometry for that transition; otherwise a centered group would
  // switch from the 4U center width to the 2U corner width mid-gesture.
  const sizingPlacement = group.placement === 'custom'
    ? group.customSizingPlacement ?? 'corner-right'
    : group.placement;
  const width = gridUnit * (sizingPlacement === 'center' ? 4 : 2) * presetScale * (group.scale ?? 1) * languageScale;
  // Standard layout keeps its historical preset behavior. The custom
  // workbench resolves its own geometric scale before building this plan.
  // Canvas constraint means the full canvas is the sizing domain even before
  // a live gesture changes placement to custom. Keeping this uncapped avoids
  // a boundary jump when a centered Logo is first dragged.
  return allowOverflow || group.constraintMode === 'canvas'
    ? width
    : Math.min(canvas.width - gridUnit * 2, width);
}

function groupDimensions(canvas: CanvasSize, gridUnit: number, group: LogoGroupState, company?: BrandAsset, game?: BrandAsset, allowOverflow = false) {
  const width = getGroupWidth(canvas, gridUnit, group, game, allowOverflow);
  const mark = group.mode === 'company-only' ? undefined : getGameWordmark(game);
  if (group.mode !== 'company-and-game' || !company || !game) {
    const aspect = (group.mode === 'company-only' ? company?.aspectRatio : game?.aspectRatio) ?? 3;
    // Keep the standalone company mark aligned with the same visual hierarchy
    // used by the paired logo group. Previously the selected company size
    // preset was ignored whenever only the company mark was enabled.
    const visualScale = group.mode === 'company-only'
      ? getCompanyHeightMultiplier(group)
      : group.gameLogoScale ?? 1;
    const contentWidth = width * visualScale / (mark?.width ?? 1);
    return { width: contentWidth, height: contentWidth / aspect };
  }
  const gap = gridUnit * group.gapUnits;
  const companyHeightMultiplier = getCompanyHeightMultiplier(group);
  const gameAspect = mark ? mark.width / mark.height : game.aspectRatio ?? 1.5;
  const companyAspect = company.aspectRatio ?? 4;
  const wordHeight = Math.max(1, (width - gap) / (gameAspect * (group.gameLogoScale ?? 1) + companyAspect * companyHeightMultiplier));
  const wordWidth = wordHeight * gameAspect * (group.gameLogoScale ?? 1);
  const gameWidth = wordWidth / (mark?.width ?? 1);
  const height = mark ? gameWidth / (game.aspectRatio ?? 1.5) : wordHeight;
  const companyCenterY = mark ? gameWidth * (mark.y + mark.height / 2) : height / 2;
  return { width: width + (gameWidth - wordWidth), height, gameWidth, companyHeight: wordHeight * companyHeightMultiplier, companyCenterY, gap };
}

export type LogoScaleLimits = { minScale: number; maxScale: number };

/**
 * Returns the absolute scale range for the current Logo geometry. The upper
 * bound is both the product hard limit and the selected safe-area/canvas
 * boundary, so controls cannot enter a numeric range where the Render Plan
 * is already clamped and the preview no longer grows.
 */
export function getLogoScaleLimits(
  canvas: CanvasSize,
  group: LogoGroupState,
  assets: { companyLogo?: BrandAsset; gameLogo?: BrandAsset } = {}
): LogoScaleLimits {
  const grid = createBrandGrid(canvas);
  const emptyBounds = getLogoPlacementBounds(canvas, { width: 0, height: 0 }, group.constraintMode);
  const availableWidth = Math.max(0, emptyBounds.maxX - emptyBounds.minX);
  const availableHeight = Math.max(0, emptyBounds.maxY - emptyBounds.minY);
  const upperBound = Math.max(LOGO_SCALE_MAX, group.scale ?? 1);
  const fits = (scale: number) => {
    const dimensions = groupDimensions(canvas, grid.unit, { ...group, scale }, assets.companyLogo, assets.gameLogo, true);
    return dimensions.width <= availableWidth + Number.EPSILON && dimensions.height <= availableHeight + Number.EPSILON;
  };

  if (!fits(LOGO_SCALE_MIN)) return { minScale: LOGO_SCALE_MIN, maxScale: LOGO_SCALE_MIN };
  if (fits(upperBound)) return { minScale: LOGO_SCALE_MIN, maxScale: upperBound };

  let low = LOGO_SCALE_MIN;
  let high = upperBound;
  for (let index = 0; index < 40; index += 1) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return { minScale: LOGO_SCALE_MIN, maxScale: Math.max(LOGO_SCALE_MIN, low) };
}

/** Keeps persisted/control state aligned with the current Logo geometry. */
export function normalizeLogoGroupScale(
  canvas: CanvasSize,
  group: LogoGroupState,
  assets: { companyLogo?: BrandAsset; gameLogo?: BrandAsset } = {}
): LogoGroupState {
  const limits = getLogoScaleLimits(canvas, group, assets);
  const currentScale = Number.isFinite(group.scale) ? group.scale! : 1;
  const scale = Math.min(limits.maxScale, Math.max(limits.minScale, currentScale));
  return scale === group.scale ? group : { ...group, scale };
}

/** Fit the full decoration even when a language or asset is changed at export time. */
function constrainLogoGroup(
  canvas: CanvasSize,
  group: LogoGroupState,
  company?: BrandAsset,
  game?: BrandAsset
): LogoGroupState {
  const decorated = game?.logoPixels && group.mode !== 'company-only';
  if (!decorated && (group.placement !== 'custom' || group.constraintMode !== 'canvas')) return group;
  const maxScale = getLogoScaleLimits(canvas, group, { companyLogo: company, gameLogo: game }).maxScale;
  return (group.scale ?? 1) > maxScale ? { ...group, scale: maxScale } : group;
}

export type LogoPlacementBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  mode: LogoConstraintMode;
};

export function getLogoPlacementBounds(
  canvas: CanvasSize,
  rect: Pick<LayoutRect, 'width' | 'height'>,
  constraintMode: LogoConstraintMode = 'safe-area'
): LogoPlacementBounds {
  const grid = createBrandGrid(canvas);
  if (constraintMode === 'canvas') {
    return {
      minX: 0,
      minY: 0,
      maxX: Math.max(0, canvas.width - rect.width),
      maxY: Math.max(0, canvas.height - rect.height),
      mode: 'canvas'
    };
  }
  return {
    minX: grid.unit,
    minY: grid.unit,
    maxX: Math.max(grid.unit, canvas.width - grid.unit - rect.width),
    maxY: Math.max(grid.unit, canvas.height - grid.unit - rect.height),
    mode: 'safe-area'
  };
}

function clampPosition(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function placeGroup(
  canvas: CanvasSize,
  width: number,
  height: number,
  placement: BrandPlacement,
  offset?: { x: number; y: number },
  constraintMode?: LogoConstraintMode
): LayoutRect {
  const grid = createBrandGrid(canvas); const margin = grid.unit;
  if (placement === 'center') return { x: (canvas.width - width) / 2, y: (canvas.height - height) / 2, width, height };
  if (placement === 'corner-left') return { x: margin, y: margin, width, height };
  if (placement === 'custom' && offset) {
    const bounds = getLogoPlacementBounds(canvas, { width, height }, constraintMode ?? 'safe-area');
    return { x: clampPosition(offset.x, bounds.minX, bounds.maxX), y: clampPosition(offset.y, bounds.minY, bounds.maxY), width, height };
  }
  return { x: canvas.width - width - margin, y: margin, width, height };
}

export type BuildBrandRenderOptions = {
  companyLogo?: BrandAsset;
  gameLogo?: BrandAsset;
  /** 0.1.16+：CPR 独立状态。提供时按其 placement/colorMode/effect 渲染，不继承 Logo 坐标。 */
  cpr?: CprState;
  /** 旧入口兼容：仅当未提供 cpr 时回退为默认底部居中、白色、无效果的 CPR。 */
  cprEnabled?: boolean;
  /** Logo 组合效果（保留旧入口）。 */
  effect?: typeof DEFAULT_BRAND_EFFECT;
};

/**
 * 计算 CPR 独立位置：固定尺寸、固定 SVG，底部三档对齐，均离底边和侧边 1 格。
 * 此函数为纯函数，预览与导出共用，确保结果一致。
 */
export function computeCprPlacementRect(
  canvas: CanvasSize,
  transform: CprState['transform'],
  scale = 1,
  constraintMode: CprConstraintMode = 'safe-area'
): LayoutRect {
  const grid = createBrandGrid(canvas);
  const safeMargin = constraintMode === 'canvas' ? 0 : grid.unit * .25;
  const cprWidth = grid.unit * 5.5 * scale;
  const cprHeight = cprWidth / (CPR_PRESET.viewBox.width / CPR_PRESET.viewBox.height);
  const recommendedMargin = grid.unit * .5;
  const placement = transform.placement === 'custom' ? 'bottom-right' : transform.placement;
  const baseY = canvas.height - recommendedMargin - cprHeight;
  const baseX = placement === 'bottom-left'
    ? recommendedMargin
    : placement === 'bottom-right'
      ? canvas.width - recommendedMargin - cprWidth
      : (canvas.width - cprWidth) / 2;
  return {
    x: Math.max(safeMargin, Math.min(canvas.width - safeMargin - cprWidth, baseX + transform.offsetX)),
    y: Math.max(safeMargin, Math.min(canvas.height - safeMargin - cprHeight, baseY + transform.offsetY)),
    width: cprWidth,
    height: cprHeight
  };
}

function buildCprItem(canvas: CanvasSize, cpr: CprState): NonNullable<BrandRenderPlan['cpr']> {
  const rect = computeCprPlacementRect(canvas, cpr.transform, cpr.scale ?? 1, cpr.constraintMode ?? 'safe-area');
  const effect = resolveColorEffect(cpr.colorMode, cpr.effect);
  return { id: 'cpr:fixed', kind: 'cpr', rect, color: effect.colorEnabled ? effect.color : '#ffffff', effect };
}

export function buildBrandRenderPlan(canvas: CanvasSize, group: LogoGroupState, options: BuildBrandRenderOptions = {}): BrandRenderPlan {
  group = normalizeLogoGroup(group);
  const grid = createBrandGrid(canvas);
  group = constrainLogoGroup(canvas, group, options.companyLogo, options.gameLogo);
  const logoEffect = resolveColorEffect(group.colorMode, options.effect ?? DEFAULT_BRAND_EFFECT);
  const color = logoEffect.colorEnabled ? logoEffect.color : '#ffffff';
  const gameEffect = options.gameLogo?.logoPixels ? resolveColorEffect('original', logoEffect) : logoEffect;
  const hasCompany = group.mode !== 'game-only' && options.companyLogo; const hasGame = group.mode !== 'company-only' && options.gameLogo;
  const cprState = options.cpr ?? (options.cprEnabled ? { enabled: true, scale: 1, transform: { placement: 'bottom-right' as const, offsetX: 0, offsetY: 0 }, colorMode: 'white' as const, effect: { ...DEFAULT_BRAND_EFFECT, strokeEnabled: false, glowEnabled: false, shadowEnabled: false } } : undefined);
  const cpr = cprState?.enabled ? buildCprItem(canvas, cprState) : undefined;
  if (!hasCompany && !hasGame) return { grid, logoItems: [], cpr, safeArea: getGridSafeArea(grid), guideLines: getBrandGuideLines(grid) };
  const dimensions = groupDimensions(canvas, grid.unit, group, options.companyLogo, options.gameLogo);
  const mark = group.mode === 'game-only' ? getGameWordmark(options.gameLogo) : undefined;
  let { placement, manualOffset } = group;
  if (mark && placement === 'center') {
    placement = 'custom';
    manualOffset = getCenteredLogoPosition(canvas, dimensions, options.gameLogo);
  } else if (mark && placement === 'custom' && manualOffset) {
    manualOffset = { x: manualOffset.x - mark.x * dimensions.width, y: manualOffset.y - mark.y * dimensions.width };
  }
  const rect = placeGroup(canvas, dimensions.width, dimensions.height, placement, manualOffset, group.constraintMode);
  const items = [] as BrandRenderPlan['logoItems'];
  if (hasCompany && hasGame) {
    const gap = dimensions.gap ?? grid.unit * group.gapUnits;
    const companyHeight = dimensions.companyHeight ?? rect.height * getCompanyHeightMultiplier(group);
    const companyWidth = companyHeight * (options.companyLogo!.aspectRatio ?? 4);
    const gameWidth = dimensions.gameWidth!;
    const actualWidth = companyWidth + gap + gameWidth;
    const offsetX = rect.x + Math.max(0, (rect.width - actualWidth) / 2);
    items.push({ id: `logo:${options.companyLogo!.id}`, kind: 'logo', rect: { x: offsetX, y: rect.y + dimensions.companyCenterY! - companyHeight / 2, width: companyWidth, height: companyHeight }, color, effect: logoEffect });
    items.push({ id: `logo:${options.gameLogo!.id}`, kind: 'logo', rect: { x: offsetX + companyWidth + gap, y: rect.y, width: gameWidth, height: rect.height }, color, effect: gameEffect });
  } else {
    const asset = hasCompany ? options.companyLogo! : options.gameLogo!;
    items.push({ id: `logo:${asset.id}`, kind: 'logo', rect, color, effect: hasCompany ? logoEffect : gameEffect });
  }
  return { grid, logoGroupRect: rect, logoItems: items, cpr, safeArea: getGridSafeArea(grid), guideLines: getBrandGuideLines(grid) };
}

export { CPR_PRESET };

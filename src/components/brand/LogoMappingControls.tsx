import { useEffect, useState } from 'react';
import { LOGO_GRADIENTS, logoStops, recommendLogo, type BoardRenderPlan, type LogoLook } from '../../core';

const variantLabels = { light: '亮色', dark: '暗色' };

function useLogoRecommendation(plan?: BoardRenderPlan) {
  const [result, setResult] = useState<LogoLook>();
  const layer = plan?.layers.find(item => item.asset.logoPixels);
  const mask = layer?.asset.sourceUrl;
  const source = plan?.image.src;
  const { x, y, width, height } = layer?.rect ?? {};
  const { x: left, y: top, width: w, height: h } = plan?.image.rect ?? {};

  useEffect(() => {
    setResult(undefined);
    if (!source || !mask || !width || !height || !w || !h || x == null || y == null || left == null || top == null) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const background = new Image();
      const logo = new Image();
      background.src = source;
      logo.src = mask;
      try {
        await Promise.all([background.decode(), logo.decode()]);
        if (cancelled) return;
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 36;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const sx = canvas.width / width, sy = canvas.height / height;
        ctx.drawImage(background, (left - x) * sx, (top - y) * sy, w * sx, h * sy);
        // Sample the visible graphic only, before any Logo, guides or CPR are composited.
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(logo, 0, 0, canvas.width, canvas.height);
        setResult(recommendLogo(ctx.getImageData(0, 0, canvas.width, canvas.height).data));
      } catch {
        if (!cancelled) setResult(undefined);
      }
    }, 120);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [source, mask, x, y, width, height, left, top, w, h]);
  return result;
}

function StopInput({ label, color, change }: { label: string; color: string; change: (color: string) => void }) {
  const [draft, setDraft] = useState(color);
  useEffect(() => setDraft(color), [color]);
  return <div className="logo-stop">
    <span>{label}</span>
    <input type="color" className="color-input" aria-label={label + '颜色'} value={color} onChange={e => change(e.target.value)} />
    <input type="text" aria-label={label + ' HEX'} value={draft} spellCheck={false}
      aria-invalid={!/^#?[0-9a-f]{6}$/i.test(draft)}
      onFocus={e => e.currentTarget.select()}
      onChange={e => {
        const text = e.target.value.trim();
        setDraft(text);
        if (/^#?[0-9a-f]{6}$/i.test(text)) change('#' + text.replace('#', '').toLowerCase());
      }}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
      }}
      onBlur={() => setDraft(color)}
    />
  </div>;
}

export function LogoMappingControls({ plan, look = { variant: 'light' }, onChange }: {
  plan?: BoardRenderPlan;
  look?: LogoLook;
  onChange: (look: LogoLook) => void;
}) {
  const recommendation = useLogoRecommendation(plan);
  const stops = logoStops(look);
  const editing = look.gradient === 'custom';
  function changeStop(index: number, color: string) {
    const custom: [string, string, string] = [...stops];
    custom[index] = color;
    onChange({ ...look, gradient: 'custom', custom });
  }
  const suggested = LOGO_GRADIENTS.find(item => item.id === recommendation?.gradient);
  const selected = recommendation?.variant === look.variant && recommendation.gradient === look.gradient;
  return <div className="logo-mapping">
    <div className="control-row">
      <span>明暗</span>
      <div className="segmented-control" role="group" aria-label="游戏 Logo 明暗">
        {(['light', 'dark'] as const).map(variant => <button type="button" key={variant}
          aria-pressed={look.variant === variant} className={look.variant === variant ? 'active' : ''}
          onClick={() => onChange({ ...look, variant })}>{variantLabels[variant]}</button>)}
      </div>
    </div>
    <div className="logo-mapping-heading">
      <span>渐变映射</span>
      <button type="button" aria-pressed={editing} className={editing ? 'active' : ''}
        onClick={() => onChange({ ...look, gradient: 'custom', custom: look.custom ?? stops })}>自定义</button>
    </div>
    <div className="logo-swatches" role="group" aria-label="游戏 Logo 渐变映射">
      <button type="button" aria-pressed={!look.gradient} onClick={() => onChange({ ...look, gradient: undefined })}>
        <span style={{ background: 'linear-gradient(90deg, #000, #fff)' }} />原色
      </button>
      {LOGO_GRADIENTS.map(item => <button key={item.id} type="button" aria-pressed={look.gradient === item.id}
        onClick={() => onChange({ ...look, gradient: item.id })}>
        <span style={{ background: 'linear-gradient(90deg, ' + item.colors.join(',') + ')' }} />{item.label}
      </button>)}
    </div>
    {editing && <>
      <div className="logo-ramp" style={{ background: 'linear-gradient(90deg, ' + stops.join(',') + ')' }} />
      {['暗部', '中间调', '高光'].map((label, index) => <StopInput key={label}
        label={label} color={stops[index]} change={color => changeStop(index, color)} />)}
    </>}
    <div className="logo-recommendation" role="status">
      {recommendation && suggested ? <>
        <span>此处推荐 {variantLabels[recommendation.variant]} · {suggested.label}</span>
        <button type="button" disabled={selected} onClick={() => onChange({ ...look, ...recommendation })}>{selected ? '已应用' : '应用'}</button>
      </> : <span>{plan?.layers.some(layer => layer.asset.logoPixels) ? '按标志下方的可见底图推荐' : '显示游戏 Logo 后按位置推荐'}</span>}
    </div>
  </div>;
}

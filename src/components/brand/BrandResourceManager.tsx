import { useRef, useState } from 'react';
import { importLogoSet } from '../../core/brand/logoSet';
import { getBrandAssetUrl, getBrandLanguageLabel, type BrandAsset, type BrandLanguage } from '../../core';
import { trackPointerHighlight } from '../ui';

const GAME_LANGUAGES: BrandLanguage[] = ['zh-CN', 'zh-TW', 'ja-JP', 'ko-KR', 'en-US'];

function ResourcePreview({ asset }: { asset?: BrandAsset }) {
  if (!asset) return <span className="resource-preview-empty">未设置</span>;
  const source = getBrandAssetUrl(asset);
  return <img src={source.url} alt={asset.name} onLoad={() => source.revoke && URL.revokeObjectURL(source.url)} onError={() => source.revoke && URL.revokeObjectURL(source.url)} />;
}

export function BrandResourceManager({
  assets,
  selectedLogoId,
  selectedCompanyLogoId,
  onSelect,
  onReplace,
  onImportSet,
  onSwitchVersion,
  onRestore
}: {
  assets: BrandAsset[];
  selectedLogoId?: string;
  selectedCompanyLogoId?: string;
  onSelect: (asset: BrandAsset) => void;
  onReplace: (asset: BrandAsset | undefined, language: BrandLanguage) => void;
  onSwitchVersion?: () => void;
  onImportSet: (assets: BrandAsset[]) => void;
  onRestore: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  async function loadSet(files: File[]) {
    if (!files.length) return;
    setReading(true);
    setError('');
    try {
      const next = await importLogoSet(files);
      if (input.current) onImportSet(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '读取失败，请检查五张 PNG');
    } finally {
      setReading(false);
    }
  }
  const logos = assets.filter((asset) => asset.type === 'logo');
  const company = logos.find((asset) => asset.id === selectedCompanyLogoId)
    ?? logos.find((asset) => asset.language === 'custom');
  const games = GAME_LANGUAGES.map((language) => ({ language, asset: logos.find((asset) => asset.language === language) }));

  return <section className="brand-resource-manager" aria-label="Logo 资源">
    <div className="brand-resource-manager-heading"><div><h3>Logo 资源</h3><small>替换后仅保存在当前工作区</small></div><button type="button" disabled={reading} onClick={() => { setError(''); onRestore(); }}>恢复内置资源</button></div>
    <div className="brand-resource-manager-heading">
      <div><strong>新版游戏 Logo</strong><small>在「深色底使用版本」中选中全部 5 张 PNG</small></div>
      <button type="button" disabled={reading} onClick={() => input.current?.click()}>{reading ? '正在读取…' : '导入亮色版'}</button>
      <input type="file" hidden multiple accept=".png,image/png" ref={input} aria-label="新版五语种 PNG" onChange={event => {
        void loadSet(Array.from(event.target.files ?? []));
        event.target.value = '';
      }} />
    </div>
    {onSwitchVersion && <button type="button" disabled={reading} onClick={onSwitchVersion}>
      {logos.some(asset => asset.logoPixels) ? '切换至原版 Logo' : '切换至新版 Logo'}
    </button>}
    {error && <small role="alert">{error}</small>}
    <div className="brand-resource-row pointer-highlight" onPointerMove={trackPointerHighlight}>
      <ResourcePreview asset={company} />
      <div><strong>公司 Logo</strong><small>{company?.name ?? '未设置'}</small></div>
      <button type="button" disabled={reading} onClick={() => onReplace(company, 'custom')}>替换</button>
    </div>
    {games.map(({ language, asset }) => <div key={language} className={`brand-resource-row pointer-highlight ${asset?.id === selectedLogoId ? 'active' : ''}`} onPointerMove={trackPointerHighlight}>
      <button type="button" className="resource-select" onClick={() => asset && onSelect(asset)} disabled={!asset} aria-label={`选择${getBrandLanguageLabel(language)}游戏 Logo`}><ResourcePreview asset={asset} /></button>
      <div><strong>{getBrandLanguageLabel(language)}游戏 Logo</strong><small>{asset?.name ?? '未设置'}</small></div>
      <button type="button" disabled={reading} onClick={() => onReplace(asset, language)}>替换</button>
    </div>)}
  </section>;
}

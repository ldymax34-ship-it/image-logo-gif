import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app/App';
import { loadBundledBrandAssets } from './core/brand/logoSet';
import { ErrorBoundary, installGlobalErrorHandlers } from './diagnostics';
import './styles/tokens.css';
import './styles/theme.css';
import './styles.css';
import './styles/components.css';

installGlobalErrorHandlers();

// Resolve the complete catalog before the first board can be created or exported.
loadBundledBrandAssets().catch(() => {
  console.warn('新版 Logo 加载失败，已回退至原版。');
  return undefined;
}).then(initialAssets => {
  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <ErrorBoundary><App initialAssets={initialAssets} /></ErrorBoundary>
    </React.StrictMode>
  );
});

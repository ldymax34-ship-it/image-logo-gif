// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { AppActivityContext, createAppActivity } from '../app/appActivity';
import { UpdateDialog } from './UpdateDialog';
import { UpdateProvider, useUpdate } from './UpdateProvider';

function UpdateTestControls() {
  const { checkForUpdate } = useUpdate();
  return <><button onClick={() => void checkForUpdate(true)}>检查更新</button><UpdateDialog /></>;
}

it('enables one-click restart after the active export completes', async () => {
  const install = vi.fn(async () => {});
  const restart = vi.fn(async () => {});
  const adapter = {
    isAvailable: () => true,
    check: async () => ({ version: '0.9.7', download: async () => {}, install }),
    restart
  };
  const container = document.createElement('div');
  const root = createRoot(container);
  const render = (exporting: boolean) => root.render(
    <AppActivityContext.Provider value={createAppActivity({ exporting })}>
      <UpdateProvider adapter={adapter}><UpdateTestControls /></UpdateProvider>
    </AppActivityContext.Provider>
  );
  const button = (label: string) => {
    const match = [...container.querySelectorAll('button')].find(node => node.textContent === label);
    if (!match) throw new Error(`Missing button: ${label}`);
    return match;
  };
  try {
    await act(async () => render(true));
    await act(async () => button('检查更新').click());
    await act(async () => button('下载更新').click());
    expect(button('重启更新').disabled).toBe(true);
    expect(container.textContent).toContain('正在导出');
    await act(async () => button('重启更新').click());
    expect(install).not.toHaveBeenCalled();

    await act(async () => render(false));
    expect(button('重启更新').disabled).toBe(false);
    await act(async () => button('重启更新').click());
    expect(install).toHaveBeenCalledTimes(1);
    expect(restart).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
  }
});

// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import type { LogoLook } from '../../core';
import { LogoMappingControls } from './LogoMappingControls';

function Editor() {
  const [look, setLook] = useState<LogoLook>({ variant: 'light', gradient: 'gold' });
  return <LogoMappingControls look={look} onChange={setLook} />;
}

it('seeds custom stops from the preset and keeps valid edits when switching palettes', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const click = (text: string) => act(() => {
    Array.from(container.querySelectorAll('button')).find(button => button.textContent === text)!.click();
  });
  const middle = () => container.querySelector<HTMLInputElement>('[aria-label="中间调 HEX"]')!;
  const enter = (value: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(middle(), value);
    middle().dispatchEvent(new Event('input', { bubbles: true }));
  });
  try {
    act(() => root.render(<Editor />));
    click('自定义');
    expect(middle().value).toBe('#bf8041');
    enter('AE357D');
    expect(container.querySelector<HTMLInputElement>('[aria-label="中间调颜色"]')!.value).toBe('#ae357d');
    enter('invalid');
    act(() => { middle().dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    expect(middle().value).toBe('#ae357d');
    click('青玉');
    click('暗色');
    click('自定义');
    expect(middle().value).toBe('#ae357d');
  } finally {
    act(() => root.unmount());
  }
});

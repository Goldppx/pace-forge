import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ThemeProvider, useTheme } from '@/lib/theme';

afterEach(() => {
  delete window.pfShell;
  localStorage.removeItem('pace_forge_theme');
  document.documentElement.classList.remove('dark');
});

it.each(['dark', 'system', 'light'] as const)(
  'restores %s before the first Android save',
  (mode) => {
    localStorage.setItem('pace_forge_theme', mode);
    window.pfShell = { getMode: () => null, requestThemePort: vi.fn() };
    const { result, unmount } = renderHook(useTheme, { wrapper: ThemeProvider });
    expect(result.current.mode).toBe(mode);
    unmount();
  },
);

it('uses a dedicated native port for system bar changes', () => {
  const postMessage = vi.fn();
  const close = vi.fn();
  const port = { postMessage, close } as unknown as MessagePort;
  localStorage.setItem('pace_forge_theme', 'light');
  window.pfShell = { getMode: () => 'dark', requestThemePort: vi.fn() };
  const { result, unmount } = renderHook(useTheme, { wrapper: ThemeProvider });
  const connect = (source: Window | null) =>
    window.dispatchEvent(new MessageEvent('message', { source, data: 'pf-theme', ports: [port] }));
  act(() => {
    connect(window);
  });
  expect(postMessage).not.toHaveBeenCalled();
  act(() => {
    connect(null);
  });
  expect(postMessage).toHaveBeenLastCalledWith('dark:dark');
  act(() => result.current.setMode('light'));
  expect(postMessage).toHaveBeenLastCalledWith('light:light');
  act(() => result.current.setMode('system'));
  expect(postMessage).toHaveBeenLastCalledWith(`system:${result.current.resolved}`);
  unmount();
  expect(close).toHaveBeenCalled();
});

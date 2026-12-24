import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ThemeProvider, useTheme } from '@/lib/theme';

it('restores the Android theme and synchronizes system bars on changes', () => {
  const setTheme = vi.fn();
  window.pfShell = { getMode: () => 'dark', setTheme };
  try {
    const { result, unmount } = renderHook(useTheme, { wrapper: ThemeProvider });
    expect(setTheme).toHaveBeenLastCalledWith('dark', 'dark');
    act(() => result.current.setMode('light'));
    expect(setTheme).toHaveBeenLastCalledWith('light', 'light');
    act(() => result.current.setMode('system'));
    expect(setTheme).toHaveBeenLastCalledWith(result.current.resolved, 'system');
    unmount();
  } finally {
    delete window.pfShell;
    localStorage.removeItem('pace_forge_theme');
    document.documentElement.classList.remove('dark');
  }
});

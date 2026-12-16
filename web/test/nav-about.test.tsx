import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { ToastProvider } from '@/components/ui';
import { ThemeProvider } from '@/lib/theme';

function jsonBody(body: unknown, status = 200): Response {
  return new Response(JSON.stringify({ ok: true, data: body }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const CURRENT = {
  id: 'a1',
  uid: 'u1',
  username: 'preview',
  label: '预览账号',
  name: '预览账号',
  school: '预览学校',
  loggedIn: true,
  enabled: true,
  current: true,
  cooldownLeftSec: 0,
  lastLoginMs: 0,
  lastSubmitMs: 0,
  model: null,
  cpuModel: '',
};

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/me')) return jsonBody({ ...CURRENT, unid: '' });
      if (url.includes('/api/overview')) {
        return jsonBody({
          version: '0.2.1',
          authEnabled: false,
          proxy: null,
          proxyDesc: null,
          accounts: { total: 1, ready: 1, needLogin: 0, disabled: 0, cooling: 0 },
          current: CURRENT,
        });
      }
      if (url.includes('/api/accounts')) {
        return jsonBody({ count: 1, ready: 1, current: 'a1', accounts: [CURRENT] });
      }
      if (url.includes('/api/gates')) {
        return jsonBody({
          ignoreDailyLimit: false,
          ignoreCheatFlag: false,
          fromConfig: { ignoreDailyLimit: false, ignoreCheatFlag: false },
        });
      }
      if (url.includes('/api/health')) return jsonBody({ ok: true, version: '0.2.1' });
      return jsonBody({ ok: true, proxy: null });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname}</div>;
}

function renderApp(at: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[at]}>
            <App />
            <LocationProbe />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

/**
 * 「关于」is a top-level page now: its own nav entry, its own route, and the
 * old settings sub-route kept alive as a redirect for bookmarks.
 */
describe('about navigation', () => {
  it('redirects the legacy /settings/about bookmark to /about', async () => {
    renderApp('/settings/about');
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/about'));
    expect(await screen.findByText('关于 pace-forge')).toBeTruthy();
  });

  it('gives 关于 its own sidebar entry without a seventh bottom tab', async () => {
    renderApp('/about');
    await screen.findByText('关于 pace-forge');

    // Sidebar (and the mobile drawer, which reuses it) carries the entry.
    const sideLinks = screen.getAllByRole('link', { name: '关于' });
    expect(sideLinks.length).toBeGreaterThan(0);
    expect(sideLinks[0].getAttribute('href')).toBe('/about');

    // The mobile tab bar keeps exactly six entries.
    const tabbar = screen.getByRole('navigation', { name: '主导航' });
    expect(within(tabbar).getAllByRole('link')).toHaveLength(6);
    expect(within(tabbar).queryByRole('link', { name: '关于' })).toBeNull();
  });

  it('puts a full-card 关于 entry at the bottom of the settings page', async () => {
    renderApp('/settings?tab=appearance');
    // The bottom card exists on every tab (the security tab has its own slim card
    // too, so match the explicit label rather than a generic link name).
    const entry = await screen.findByRole('link', { name: '关于 pace-forge · 免费开源' });
    expect(entry.getAttribute('href')).toBe('/about');
    // Whole row is clickable and it is not a settings control.
    expect(within(entry).queryByRole('checkbox')).toBeNull();
    expect(within(entry).getByText('免费开源', { exact: false })).toBeTruthy();
  });

  it('keeps a slim settings card whose entry jumps to /about', async () => {
    renderApp('/settings?tab=security');
    const entry = await screen.findByRole('link', { name: /查看详情/ });
    expect(entry.getAttribute('href')).toBe('/about');
    // The card stays slim: badges only, no duplicated long-form blocks.
    expect(screen.queryByText('链接与致谢')).toBeNull();
    expect(screen.queryByText('安全说明')).toBeNull();
  });
});

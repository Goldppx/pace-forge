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

  it('lands on 关于 for the root path and for unknown paths', async () => {
    renderApp('/');
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/about'));
    expect(await screen.findByText('关于 pace-forge')).toBeTruthy();
    cleanup();

    renderApp('/this-path-does-not-exist');
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/about'));
  });

  it('puts 关于 first in the sidebar and first in the seven-slot tab bar', async () => {
    renderApp('/about');
    await screen.findByText('关于 pace-forge');

    // Sidebar (and the mobile drawer, which reuses it) carries the entry first.
    const sideLinks = screen.getAllByRole('link', { name: '关于' });
    expect(sideLinks.length).toBeGreaterThan(0);
    // The first 关于 link is the sidebar entry; the top-bar ⓘ shortcut matches too.
    expect(sideLinks[0].getAttribute('href')).toBe('/about');
    expect(sideLinks.some((a) => a.getAttribute('aria-label') === '关于')).toBe(true);

    // Seven tabs, 关于 leading, 设置 trailing; nothing collapsed into 「更多」.
    const tabbar = screen.getByRole('navigation', { name: '主导航' });
    const tabs = within(tabbar).getAllByRole('link');
    expect(tabs).toHaveLength(7);
    expect(tabs[0].getAttribute('href')).toBe('/about');
    expect(tabs[0].textContent).toContain('关于');
    expect(tabs[tabs.length - 1].getAttribute('href')).toBe('/settings');
    expect(within(tabbar).queryByRole('link', { name: /更多/ })).toBeNull();

    // The six main pages are all still reachable from the tab bar.
    const hrefs = tabs.map((t) => t.getAttribute('href'));
    for (const path of ['/dashboard', '/run', '/accounts', '/audit', '/schedule', '/settings']) {
      expect(hrefs).toContain(path);
    }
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

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { ToastProvider } from '@/components/ui';
import { ThemeProvider } from '@/lib/theme';

/**
 * issue #134：控制台访问权限（`PACE_FORGE_TOKEN`，失败是
 * `401 + kind: console_auth`）与受控运动账号登录态曾经混成一个入口判断，
 * 结果是「退出一个账号 ⇒ 整个控制台被锁在登录页」。
 */

function jsonBody(body: unknown, status = 200): Response {
  return new Response(JSON.stringify({ ok: true, data: body }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function errorBody(body: unknown, status: number): Response {
  return new Response(JSON.stringify({ ok: false, ...(body as object) }), {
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

function PathProbe() {
  const location = useLocation();
  return <div data-testid="pathname">{location.pathname}</div>;
}

function renderApp(path = '/about') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[path]}>
            <App />
            <PathProbe />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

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
      if (url.includes('/api/health')) return jsonBody({ ok: true, version: '0.2.1' });
      return jsonBody({ ok: true });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('控制台入口闸', () => {
  it('没有受控账号时留在控制台，不跳登录页，并提示去账号管理', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        // 没有 current 账号时后端回 200 + ok:false（不是 401）
        if (url.includes('/api/me')) return errorBody({ error: '未登录' }, 200);
        if (url.includes('/api/accounts')) {
          return jsonBody({ count: 0, ready: 0, current: '', accounts: [] });
        }
        if (url.includes('/api/overview')) {
          return jsonBody({
            version: '0.2.1',
            authEnabled: false,
            proxy: null,
            proxyDesc: null,
            accounts: { total: 0, ready: 0, needLogin: 0, disabled: 0, cooling: 0 },
            current: null,
          });
        }
        if (url.includes('/api/health')) return jsonBody({ ok: true, version: '0.2.1' });
        return jsonBody({ ok: true });
      }),
    );

    renderApp('/about');

    await waitFor(() => {
      expect(screen.getByTestId('pathname').textContent).toBe('/about');
    });
    expect(screen.queryByText('登录运动世界校园账号')).toBeNull();
    expect(await screen.findByText('当前没有受控账号')).toBeTruthy();
    expect(screen.getByRole('link', { name: /去账号管理登录/ })).toBeTruthy();
  });

  it('当前账号退出后仍在控制台，横幅说明会话失效', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/me')) return errorBody({ error: '未登录' }, 200);
        if (url.includes('/api/accounts')) {
          const offline = { ...CURRENT, loggedIn: false };
          return jsonBody({ count: 1, ready: 0, current: 'a1', accounts: [offline] });
        }
        if (url.includes('/api/overview')) {
          return jsonBody({
            version: '0.2.1',
            authEnabled: false,
            proxy: null,
            proxyDesc: null,
            accounts: { total: 1, ready: 0, needLogin: 1, disabled: 0, cooling: 0 },
            current: { ...CURRENT, loggedIn: false },
          });
        }
        if (url.includes('/api/health')) return jsonBody({ ok: true, version: '0.2.1' });
        return jsonBody({ ok: true });
      }),
    );

    renderApp('/accounts');

    await waitFor(() => {
      expect(screen.getByTestId('pathname').textContent).toBe('/accounts');
    });
    expect(await screen.findByText(/当前账号「预览账号」的会话已失效/)).toBeTruthy();
  });

  it('控制台口令缺失（401 + console_auth）才回登录页', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/me')) {
          return errorBody({ error: '控制台口令无效', kind: 'console_auth' }, 401);
        }
        if (url.includes('/api/health')) return jsonBody({ ok: true, version: '0.2.1' });
        return jsonBody({ ok: true });
      }),
    );

    renderApp('/about');

    await waitFor(() => {
      expect(screen.getByTestId('pathname').textContent).toBe('/login');
    });
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTHOR_URL, PROJECT_URL } from '@/lib/links';
import { AboutPage } from '@/pages/AboutPage';

function jsonBody(body: unknown, status = 200): Response {
  return new Response(JSON.stringify({ ok: true, data: body }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/overview')) {
        return jsonBody({ version: '0.2.1', proxy: false, authEnabled: false });
      }
      return jsonBody({});
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAbout() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/about']}>
        <AboutPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/**
 * The about page is the only place the author/project links live once there is
 * no sidebar entry for them, so both the copy and the two URLs are pinned here.
 */
describe('AboutPage', () => {
  it('states the project identity, version, protocol baseline and stack', async () => {
    const { container } = renderAbout();
    // Version comes from the overview query, so wait for it to resolve.
    await screen.findByText(/版本 0\.2\.1/, undefined, { timeout: 3000 });
    const text = container.textContent ?? '';

    expect(text).toContain('关于 pace-forge');
    expect(text).toContain('无遥测、无中转');
    expect(text).toContain('协议基线');
    expect(text).toContain('7.4.30');
    expect(text).toContain('React 19');
    expect(text).toContain('安卓 WebView');
    // Version and build fingerprint come from the shared buildInfo helpers.
    expect(text).toContain('版本 0.2.1');
    expect(text).toContain('构建');

    // The licence boundary must name the four CC BY-NC files.
    for (const file of ['gt4', 'gt4image', 'cheat', 'guard']) {
      expect(text).toContain(file);
    }
    expect(text).toContain('THIRD-PARTY.md');
  });

  it('says up front that it is free and open source, and where the code lives', async () => {
    const { container } = renderAbout();
    await screen.findByText(/版本 0\.2\.1/, undefined, { timeout: 3000 });
    const text = container.textContent ?? '';

    // 免费/开源/不销售 是这一块的三个关键词，少一个这块就白写了。
    expect(text).toContain('完全免费');
    expect(text).toContain('完全开源');
    expect(text).toContain('作者不销售本项目');
    expect(text).toContain('没有付费版');
    expect(text).toContain('Release');

    // 仓库地址得能点，而且不是新窗口打开。
    const repo = screen.getByRole('link', { name: PROJECT_URL.replace('https://', '') });
    expect(repo.getAttribute('href')).toBe(PROJECT_URL);
    expect(repo.hasAttribute('target')).toBe(false);
  });

  it('links the author and project pages without opening a new window', () => {
    renderAbout();
    const author = screen.getByRole('link', { name: '作者主页' });
    const project = screen.getByRole('link', { name: '项目主页' });

    expect(author.getAttribute('href')).toBe(AUTHOR_URL);
    expect(project.getAttribute('href')).toBe(PROJECT_URL);
    expect(author.hasAttribute('target')).toBe(false);
    expect(project.hasAttribute('target')).toBe(false);
  });

  it('points at the acknowledgements and spells out the token requirement', () => {
    const { container } = renderAbout();
    const thanks = screen.getByRole('link', { name: '致谢名单' });

    expect(thanks.getAttribute('href')).toBe(
      'https://github.com/IRmsk/pace-forge/blob/main/docs/ACKNOWLEDGEMENTS.md',
    );

    const text = container.textContent ?? '';
    expect(text).toContain('PACE_FORGE_TOKEN');
    expect(text).toContain('HTTPS');
    expect(text).toContain('accounts.json');
    expect(text).toContain('session.json');
  });
});

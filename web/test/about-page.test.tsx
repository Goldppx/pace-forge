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
      <MemoryRouter initialEntries={['/settings/about']}>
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

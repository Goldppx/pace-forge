import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui';
import { AccountsPage } from '@/pages/AccountsPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('saves and clears the selected account remark without touching the original name', async () => {
  let remark = '';
  const writes: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      writes.push(url);
      remark = JSON.parse(String(init.body)).remark;
    }
    const accounts = ['a', 'b'].map((id) => ({
      id,
      username: id,
      school: '',
      name: id,
      enabled: true,
      loggedIn: false,
      label: id === 'b' && remark ? remark : id,
      remark: id === 'b' ? remark : '',
    }));
    return new Response(JSON.stringify({ ok: true, data: { accounts, count: 2, ready: 0 } }));
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <AccountsPage />
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  for (const value of ['  晚跑  ', '']) {
    fireEvent.click((await screen.findAllByRole('button', { name: '修改备注' }))[1]);
    const input = screen.getByLabelText('账号备注') as HTMLInputElement;
    expect(input.value).toBe(remark);
    fireEvent.change(input, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: '保存备注' }));
    await vi.waitFor(() => expect(screen.queryByLabelText('账号备注')).toBeNull());
    await vi.waitFor(() => expect(screen.queryAllByText('晚跑').length > 0).toBe(!!value));
    expect(remark).toBe(value.trim());
  }
  expect(writes).toEqual(['/api/accounts/b/remark', '/api/accounts/b/remark']);
});

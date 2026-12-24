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

function setup(pending?: Promise<void>) {
  let remark = '';
  const writes: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      writes.push(url);
      await pending;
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
  return { writes, read: () => remark };
}

it('saves and clears the selected account remark without touching the original name', async () => {
  const { writes, read } = setup();
  for (const value of ['  晚跑  ', '']) {
    fireEvent.click((await screen.findAllByRole('button', { name: '修改备注' }))[1]);
    const input = screen.getByLabelText('账号备注') as HTMLInputElement;
    expect(input.value).toBe(read());
    fireEvent.change(input, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: '保存备注' }));
    await vi.waitFor(() => expect(screen.queryByLabelText('账号备注')).toBeNull());
    await vi.waitFor(() => expect(screen.queryAllByText('晚跑').length > 0).toBe(!!value));
    expect(read()).toBe(value.trim());
  }
  expect(writes).toEqual(['/api/accounts/b/remark', '/api/accounts/b/remark']);
});

it('counts trimmed Unicode code points and keeps the next editor open', async () => {
  let finish = () => {};
  const { read } = setup(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  const open = () => screen.getAllByRole('button', { name: '修改备注' });
  const input = () => screen.getByLabelText<HTMLInputElement>('账号备注');
  const save = () => screen.getByRole('button', { name: '保存备注' });
  await screen.findAllByText('修改备注');
  fireEvent.click(open()[0]);
  fireEvent.change(input(), { target: { value: '🏃'.repeat(41) } });
  expect(save().hasAttribute('disabled')).toBe(true);
  fireEvent.change(input(), { target: { value: `  ${'🏃'.repeat(40)}  ` } });
  fireEvent.click(save());
  fireEvent.click(screen.getByRole('button', { name: '关闭' }));
  fireEvent.click(open()[1]);
  fireEvent.change(input(), { target: { value: '另一个账号' } });
  finish();
  await vi.waitFor(() => expect(save().hasAttribute('disabled')).toBe(false));
  expect(read()).toBe('🏃'.repeat(40));
  expect(input().value).toBe('另一个账号');
});

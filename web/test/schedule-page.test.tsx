import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AccountItem, SchedulePlan, SchedulesResponse, SpreadPreview } from '@/api/types';
import { ToastProvider } from '@/components/ui';
import { SchedulePage } from '@/pages/SchedulePage';

function jsonBody(body: unknown, status = 200): Response {
  return new Response(JSON.stringify({ ok: true, data: body }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makePlan(uid: string, label: string, enabled: boolean): SchedulePlan {
  return {
    uid,
    enabled,
    slot: '07:00',
    daysOfWeek: '1-5',
    startDate: '',
    endDate: '',
    targetKm: 0,
    minKm: 0,
    minMin: 0,
    distanceLo: 2,
    distanceHi: 3,
    durationLo: 12,
    durationHi: 20,
    mode: 'free',
    lane: 1,
    runMode: 1,
    sportType: 1,
    paceMin: 5,
    paceMax: 8,
    account: { id: uid, label, name: label, loggedIn: true },
    today: null,
  };
}

const PLANS: SchedulePlan[] = [makePlan('acc-1', '一号', true), makePlan('acc-2', '二号', false)];

const SCHEDULES: SchedulesResponse = {
  today: '2026-12-16',
  gapMin: 5,
  graceMin: 0,
  dryRun: true,
  plans: PLANS,
  windows: {},
  windowsDay: '',
  loadError: null,
  commonWindow: { start: '06:30', end: '22:00' },
  spreadStart: { suggested: '06:30', lo: '06:00', hi: '22:00', need: 2, have: 300, feasible: true },
};

const ACCOUNTS: AccountItem[] = [
  {
    id: 'acc-1',
    username: '13800000000',
    label: '一号',
    name: '一号',
    school: 'A 校',
    uid: 'u1',
    unid: 'n1',
    loggedIn: true,
    enabled: true,
    hasPassword: true,
    lastLoginMs: 0,
    lastSubmitMs: 0,
    current: true,
  },
  {
    id: 'acc-3',
    username: '13900000000',
    label: '三号',
    name: '三号',
    school: 'B 校',
    uid: 'u3',
    unid: 'n3',
    loggedIn: true,
    enabled: true,
    hasPassword: true,
    lastLoginMs: 0,
    lastSubmitMs: 0,
    current: false,
  },
];

const SPREAD: SpreadPreview = {
  gapMin: 5,
  commonWindow: { start: '06:30', end: '22:00' },
  placed: [],
  dropped: [],
  first: null,
  last: null,
  capacity: 300,
  startMin: null,
  start: null,
};

function setupFetch() {
  const bodies: Record<string, unknown[]> = {};
  const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const path = String(input).split('?')[0];
    const method = init?.method ?? 'GET';
    if (init?.body) {
      const list = bodies[path] ?? [];
      list.push(JSON.parse(String(init.body)));
      bodies[path] = list;
    }
    if (path === '/api/schedules' && method === 'GET') return jsonBody(SCHEDULES);
    if (path === '/api/accounts') {
      return jsonBody({
        count: ACCOUNTS.length,
        ready: ACCOUNTS.length,
        current: 'acc-1',
        accounts: ACCOUNTS,
      });
    }
    if (path === '/api/schedules/spread') return jsonBody(SPREAD);
    if (path === '/api/schedules') return jsonBody({ ok: true, plans: 2, gapMin: 5 });
    return jsonBody(null);
  });
  vi.stubGlobal('fetch', fetchMock);
  return bodies;
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <SchedulePage />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

function mobileSection(scope: ParentNode): HTMLElement {
  return Array.from(scope.querySelectorAll('div')).find((el) =>
    el.classList.contains('md:hidden'),
  ) as HTMLElement;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SchedulePage（issue #127）', () => {
  it('gives every mobile card input a unique id so labels focus the right row', async () => {
    setupFetch();
    const { container } = renderPage();
    await screen.findByText('一号');

    const mobileCards = mobileSection(container);
    expect(mobileCards).toBeTruthy();
    const ids = Array.from(mobileCards.querySelectorAll('[id]')).map((el) => el.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('sends the unsaved table plans to the spread preview endpoint', async () => {
    const bodies = setupFetch();
    renderPage();
    await screen.findByText('一号');

    const mobileCards = mobileSection(document);
    const slotInput = mobileCards.querySelector('input[id$="-slot"]') as HTMLInputElement;
    fireEvent.change(slotInput, { target: { value: '08:15' } });

    fireEvent.click(screen.getByRole('button', { name: /一键分散/ }));
    await vi.waitFor(() => expect(bodies['/api/schedules/spread']?.length).toBe(1));

    const payload = bodies['/api/schedules/spread'][0] as { plans: SchedulePlan[] };
    expect(payload.plans).toHaveLength(2);
    expect(payload.plans[0].slot).toBe('08:15');
  });

  it('adds an available account, batch-disables all plans, then removes a plan', async () => {
    setupFetch();
    renderPage();
    await screen.findByText('一号');

    const select = screen.getByRole('combobox', { name: /添加账号到计划/ });
    fireEvent.change(select, { target: { value: 'acc-3' } });
    fireEvent.click(screen.getByRole('button', { name: /加入计划/ }));

    let mobileCards = mobileSection(document);
    expect(within(mobileCards).getByText('三号')).toBeTruthy();
    expect(mobileCards.querySelectorAll('input[type="checkbox"]')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: '全部停用' }));
    mobileCards = mobileSection(document);
    for (const box of Array.from(mobileCards.querySelectorAll('input[type="checkbox"]'))) {
      expect((box as HTMLInputElement).checked).toBe(false);
    }

    const removeButtons = Array.from(mobileCards.querySelectorAll('button')).filter((b) =>
      b.textContent?.includes('移除这条计划'),
    );
    expect(removeButtons).toHaveLength(3);
    fireEvent.click(removeButtons[0]);

    mobileCards = mobileSection(document);
    expect(mobileCards.querySelectorAll('input[type="checkbox"]')).toHaveLength(2);
  });
});

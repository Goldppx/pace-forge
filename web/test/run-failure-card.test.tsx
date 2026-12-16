import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunFailureCard } from '../src/components/RunFailureCard';
import { splitErrorPayload, summarizeError } from '../src/lib/apiError';

const HEAD = '提交失败：服务端校验未通过';
afterEach(cleanup);

const LOGS = ['[verify] 里程 12.40/12.35 km', '[submit] 记录未入库', '[block] 围栏边界校验失败'];

describe('RunFailureCard', () => {
  it('renders the reason and hands the log to LogView', () => {
    const { container, getByText } = render(
      <RunFailureCard head={HEAD} logs={LOGS} onDismiss={() => {}} />,
    );
    expect(getByText('提交失败')).toBeTruthy();
    expect(getByText(HEAD)).toBeTruthy();
    // Every log line lands in a LogView row, none of it stays in the reason.
    const rows = container.querySelectorAll('span.log-text');
    expect(rows.length).toBeGreaterThanOrEqual(LOGS.length);
    const body = container.textContent ?? '';
    for (const line of LOGS) expect(body).toContain(line.replace(/^\[[^\]]+\]\s?/, '').slice(0, 8));
    expect(container.querySelector('span.log-text')?.className).toContain('log-text');
  });

  it('closes through the dismiss handler', () => {
    const onDismiss = vi.fn();
    const { getByRole } = render(<RunFailureCard head={HEAD} logs={LOGS} onDismiss={onDismiss} />);
    getByRole('button', { name: '关闭' }).click();
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('keeps the log out of the toast summary', () => {
    const { head, logs } = splitErrorPayload(`${HEAD}\n---\n${LOGS.join('\n')}`);
    const toast = summarizeError(head);
    expect(toast).toBe(HEAD);
    expect(toast.length).toBeLessThanOrEqual(120);
    for (const line of logs) expect(toast).not.toContain(line);
  });
});

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LogView } from '@/components/LogView';

const BLOCKED = [
  '[plan] 目标 2120m → 实测 2111m (-0.4%)',
  '[preflight] 全部通过',
  '[verify] 本月未被抽中核验',
  '[cheat] 状态：服务端已标记违规；违规 37 次；原因：服务端未提供原因',
  '[freeze] 无冻结',
];

afterEach(cleanup);

describe('LogView', () => {
  it('lifts a blocking line above the fold instead of burying it at the end', () => {
    render(<LogView lines={BLOCKED} />);
    const alert = screen
      .getAllByRole('button')
      .find((el) => /违规 37 次/.test(el.textContent ?? ''));
    expect(alert).toBeTruthy();
  });

  it('shows no alert strip when every check passed', () => {
    render(<LogView lines={['[preflight] 全部通过', '[freeze] 无冻结']} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('renders nothing for an empty log', () => {
    const { container } = render(<LogView lines={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('keeps chinese stage labels readable instead of the raw grep tags', () => {
    render(<LogView lines={['[point-order] 顺序正确']} />);
    expect(screen.getByText('通过顺序')).toBeTruthy();
    expect(screen.queryByText('point-order')).toBeNull();
  });
});

describe('LogView horizontal overflow contract', () => {
  const LINES = ['[plan] 第一行规划', '[plan] 第二行规划', '[verify] 核验通过'];

  it('root and scroll body carry min-w-0 / w-full plus a horizontal overflow guard', () => {
    const { container } = render(<LogView lines={LINES} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain('w-full');
    expect(root.className).toContain('min-w-0');
    const body = container.querySelector('[class*="overflow-y-auto"]') as HTMLElement;
    expect(body.className).toContain('min-w-0');
    expect(body.className).toContain('overflow-x-hidden');
  });

  it('row text column keeps min-w-0 so long tokens wrap instead of stretching the row', () => {
    const { container } = render(<LogView lines={LINES} />);
    const rowText = container.querySelectorAll('span.log-text');
    expect(rowText.length).toBeGreaterThan(0);
    for (const el of rowText) expect(el.className).toContain('min-w-0');
  });

  it('section label in the summary row can truncate instead of pushing the summary offscreen', () => {
    const { container } = render(<LogView lines={LINES} />);
    const summary = container.querySelector('summary');
    expect(summary).toBeTruthy();
    const label = summary?.querySelector('span:nth-child(3)');
    expect(label).toBeTruthy();
    expect(label?.className).toContain('truncate');
    expect(label?.className).toContain('max-w-[35%]');
  });
});

describe('LogView tone colours', () => {
  it('keeps neutral rows on --ink so a passing log never reads as a failure', () => {
    const { container } = render(
      <LogView lines={['[plan] 目标 2120m → 实测 2111m', '[plan] 采样 195 点']} />,
    );
    const bodies = container.querySelectorAll('span.log-text');
    expect(bodies.length).toBeGreaterThan(0);
    for (const el of bodies) {
      expect(el.className).toContain('text-[var(--ink)]');
      expect(el.className).not.toContain('text-[var(--danger-text)]');
    }
  });

  it('still paints a genuinely failing line in --danger-text', () => {
    const { container } = render(<LogView lines={['[cheat] 状态：服务端已标记违规']} />);
    const html = container.innerHTML;
    expect(html).toContain('text-[var(--danger-text)]');
  });
});

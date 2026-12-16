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

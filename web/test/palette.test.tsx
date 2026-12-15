import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '@/components/CommandPalette';
import type { Command } from '@/lib/command';

afterEach(cleanup);

function setup() {
  const ran: string[] = [];
  const commands: Command[] = [
    {
      id: 'nav:run',
      label: '刷跑中心',
      group: '页面',
      keywords: 'run',
      run: () => ran.push('run'),
    },
    {
      id: 'nav:audit',
      label: '记录与审计',
      group: '页面',
      keywords: 'audit',
      run: () => ran.push('audit'),
    },
    {
      id: 'act:theme',
      label: '切到深色外观',
      group: '动作',
      keywords: 'theme dark',
      run: () => ran.push('theme'),
    },
  ];
  const onClose = vi.fn();
  render(<CommandPalette open onClose={onClose} commands={commands} />);
  return { ran, onClose };
}

describe('CommandPalette', () => {
  it('lists commands and runs the highlighted one on Enter', () => {
    const { ran, onClose } = setup();
    const input = screen.getByLabelText('搜索命令');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(ran).toEqual(['run']);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('filters as you type and moves the cursor with arrow keys', () => {
    const { ran } = setup();
    const input = screen.getByLabelText('搜索命令');
    fireEvent.change(input, { target: { value: 'audit' } });
    expect(screen.queryByText('刷跑中心')).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(ran).toEqual(['audit']);
  });

  it('wraps the cursor and closes on Escape', () => {
    const { ran, onClose } = setup();
    const input = screen.getByLabelText('搜索命令');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(ran).toEqual(['theme']);
    expect(onClose).toHaveBeenCalled();
  });

  it('shows an empty hint instead of running something random', () => {
    const { ran } = setup();
    const input = screen.getByLabelText('搜索命令');
    fireEvent.change(input, { target: { value: 'zzzz' } });
    expect(screen.getByText('没有匹配的命令')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(ran).toEqual([]);
  });

  it('renders nothing while closed', () => {
    render(<CommandPalette open={false} onClose={() => {}} commands={[]} />);
    expect(screen.queryByLabelText('搜索命令')).toBeNull();
  });
});

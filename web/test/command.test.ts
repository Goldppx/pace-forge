import { describe, expect, it } from 'vitest';
import { type Command, filterCommands, scoreCommand } from '@/lib/command';

const noop = () => {};
const cmds: Command[] = [
  { id: 'nav:run', label: '刷跑中心', group: '页面', keywords: 'run /run', run: noop },
  { id: 'nav:audit', label: '记录与审计', group: '页面', keywords: 'audit /audit', run: noop },
  {
    id: 'act:refresh',
    label: '刷新全部数据',
    group: '动作',
    keywords: 'refresh shuaxin',
    run: noop,
  },
  { id: 'act:theme', label: '切到深色外观', group: '动作', keywords: 'theme dark', run: noop },
];

describe('command scoring', () => {
  it('matches everything on an empty query', () => {
    expect(filterCommands(cmds, '   ')).toHaveLength(4);
  });

  it('ranks exact, prefix, substring, keyword in that order', () => {
    const label = (c: Command) => c.label;
    expect(scoreCommand(cmds[0], '刷跑中心')).toBeGreaterThan(scoreCommand(cmds[0], '刷跑'));
    expect(scoreCommand(cmds[0], '刷跑')).toBeGreaterThan(scoreCommand(cmds[0], '中心'));
    expect(scoreCommand(cmds[0], 'run')).toBeGreaterThan(scoreCommand(cmds[0], '页面'));
    expect(filterCommands(cmds, '刷').map(label)[0]).toBe('刷跑中心');
  });

  it('finds commands by english keywords and by initials', () => {
    expect(filterCommands(cmds, 'audit').map((c) => c.id)).toEqual(['nav:audit']);
    expect(filterCommands(cmds, 'shx').map((c) => c.id)).toContain('act:refresh');
    expect(filterCommands(cmds, 'dark').map((c) => c.id)).toEqual(['act:theme']);
  });

  it('drops non-matches and honours the limit', () => {
    expect(filterCommands(cmds, 'zzzz')).toEqual([]);
    expect(filterCommands(cmds, '', 2)).toHaveLength(2);
  });

  it('is case and whitespace insensitive', () => {
    expect(filterCommands(cmds, '  AUDIT ').map((c) => c.id)).toEqual(['nav:audit']);
  });
});

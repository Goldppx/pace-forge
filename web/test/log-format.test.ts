import { describe, expect, it } from 'vitest';
import { buildLogSections, labelFor, lineTone, parseLogLine } from '@/lib/logFormat';

describe('parseLogLine', () => {
  it('splits the [tag] prefix from the message', () => {
    const line = parseLogLine('[preflight] 全部通过');
    expect(line.tag).toBe('preflight');
    expect(line.text).toBe('全部通过');
    expect(line.tone).toBe('success');
  });

  it('keeps a long chinese message intact so the cell can wrap it', () => {
    const raw = '[sample] GPS 定位抖动注入 192 点（OU σ0.9m/轴，逐点位移 d≈1m）';
    const line = parseLogLine(raw);
    expect(line.tag).toBe('sample');
    expect(line.text).toContain('逐点位移 d≈1m');
  });

  it('splits chinese tags the backend really emits', () => {
    const cases = [
      ['[配速] 配速区间 2.0~12.0 分/km', '配速'],
      ['[采样] 等时间采样 5.0s → 195 点', '采样'],
      ['[里程] 今日已跑 0m', '里程'],
      ['[发现] 服务端已标记违规', '发现'],
    ] as const;
    for (const [raw, tag] of cases) {
      const line = parseLogLine(raw);
      expect(line.tag).toBe(tag);
      expect(line.text.startsWith('[')).toBe(false);
      expect(line.text).toBe(raw.slice(tag.length + 2).trimStart());
    }
  });

  it('labels chinese tags with themselves instead of 日志', () => {
    expect(labelFor('配速')).toBe('配速');
  });

  it('treats untagged lines as their own group', () => {
    const line = parseLogLine('  服务端流程返回失败');
    expect(line.tag).toBe('');
    expect(line.text).toBe('  服务端流程返回失败');
    expect(line.tone).toBe('danger');
  });
});

describe('lineTone', () => {
  it('flags blocking outcomes before anything else', () => {
    expect(lineTone('未通过')).toBe('danger');
    expect(lineTone('状态：服务端已标记违规；违规 37 次')).toBe('danger');
  });

  it('marks recoverable notes as warnings', () => {
    expect(lineTone('拿不到学校时段（不影响提交）')).toBe('warn');
  });

  it('marks clean checks as success', () => {
    expect(lineTone('全部通过')).toBe('success');
    expect(lineTone('无冻结')).toBe('success');
  });

  it('leaves plain numbers neutral', () => {
    expect(lineTone('目标 2120m → 实测 2111m (-0.4%)')).toBe('neutral');
  });
});

describe('buildLogSections', () => {
  const lines = [
    '[plan] 目标 2120m → 实测 2111m (-0.4%)',
    '[sample] GPS 定位抖动注入 192 点',
    '[simulate] 2314 步，平均步频 142.0 步/分',
    '[preflight] 全部通过',
    '[verify] 从报文反解：197 点 / 2111m',
    '[cheat] 状态：服务端已标记违规；违规 37 次',
    '[freeze] 无冻结',
  ];

  it('groups consecutive lines that share a tag', () => {
    const sections = buildLogSections(['[points] a', '[points] b', '[preflight] 全部通过']);
    expect(sections).toHaveLength(2);
    expect(sections[0].lines).toHaveLength(2);
    expect(sections[0].label).toBe('点位');
  });

  it('keeps two passes of the same stage apart', () => {
    const sections = buildLogSections(lines);
    const verify = sections.filter((s) => s.tag === 'verify');
    expect(verify).toHaveLength(1);
    expect(sections.map((s) => s.tag)).toEqual([
      'plan',
      'sample',
      'simulate',
      'preflight',
      'verify',
      'cheat',
      'freeze',
    ]);
  });

  it('lifts the worst tone of a section to its header', () => {
    const sections = buildLogSections(lines);
    const cheat = sections.find((s) => s.tag === 'cheat');
    expect(cheat?.tone).toBe('danger');
    const preflight = sections.find((s) => s.tag === 'preflight');
    expect(preflight?.tone).toBe('success');
  });

  it('summarises a section by its first line and caps the length', () => {
    const sections = buildLogSections([`[track] ${'长'.repeat(80)}`]);
    expect(sections[0].summary.length).toBeLessThanOrEqual(47);
    expect(sections[0].summary.endsWith('…')).toBe(true);
  });
});

describe('labelFor', () => {
  it('maps known tags and falls back to the raw tag', () => {
    expect(labelFor('point-order')).toBe('通过顺序');
    expect(labelFor('brand-new-tag')).toBe('brand-new-tag');
  });
});

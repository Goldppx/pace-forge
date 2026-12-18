import { describe, expect, it } from 'vitest';
import { pickActivePolicy, type RulePolicy, ruleQueryStatus } from '@/lib/ruleStatus';

function policy(minDistance: number): RulePolicy {
  return {
    minDistance,
    minRunTime: 900,
    dailyCapM: 5000,
    validTime: 0,
    paceFast: 4,
    paceSlow: 10,
    stepBottom: 40,
    stepTop: 300,
    frozen: false,
  };
}

const live = policy(1500);
const applied = policy(2000);

describe('pickActivePolicy（issue #138）', () => {
  it('最近一次查询压过上次应用的快照', () => {
    expect(pickActivePolicy(live, applied)).toEqual(live);
  });

  it('查询没结果时才退回上次应用的参数', () => {
    expect(pickActivePolicy(null, applied)).toEqual(applied);
    expect(pickActivePolicy(undefined, applied)).toEqual(applied);
  });

  it('两边都没有就是 null，不凭空造规则', () => {
    expect(pickActivePolicy(null, null)).toBeNull();
  });
});

describe('ruleQueryStatus（issue #138）', () => {
  it('拿到实时规则时标 live 并带查询时间', () => {
    const s = ruleQueryStatus({
      latest: { policySource: 'live', policyNote: '实时学校规则' },
      checkedAt: 1_700_000_000_000,
    });
    expect(s).toEqual({
      live: true,
      failed: false,
      note: '实时学校规则',
      at: 1_700_000_000_000,
    });
  });

  it('退回保守默认时不算 live，提示照后端原话显示', () => {
    const s = ruleQueryStatus({
      latest: { policySource: 'default', policyNote: '实时规则暂不可用，已使用保守默认规则' },
      checkedAt: 42,
    });
    expect(s?.live).toBe(false);
    expect(s?.failed).toBe(false);
    expect(s?.note).toContain('保守默认');
  });

  it('查询报错时单独成一条失败状态，不被旧结果盖住', () => {
    const s = ruleQueryStatus({
      latest: null,
      error: { message: '会话已失效，去账号管理重新登录该账号' },
    });
    expect(s?.failed).toBe(true);
    expect(s?.live).toBe(false);
    expect(s?.note).toContain('重新登录');
  });

  it('还没查过就是 null', () => {
    expect(ruleQueryStatus({})).toBeNull();
  });
});

/**
 * 规则查询状态与「上次应用的参数」分家（issue #138）。
 *
 * 原来刷跑中心把草稿里存的智能配参结果排在实时查询前面，于是查询失败一次之后，
 * 旧结果永远盖着新状态：界面挂着旧报错，或者拿旧的「已应用」掩盖后来的失败。
 * 这里把两件事拆成纯函数：仪表用哪套规则、以及最近一次查询到底是什么状态。
 */
import type { RecommendResponse } from '../api/types';

/** 规则参数（只取仪表要用的那部分，避免和整份响应耦合）。 */
export type RulePolicy = RecommendResponse['policy'];

/** 最近一次规则查询的状态。`live` 表示真拿到了学校实时规则。 */
export interface RuleQueryStatus {
  live: boolean;
  failed: boolean;
  note: string;
  /** 查询完成的时刻（毫秒，0 表示还没成功过）。 */
  at: number;
}

/**
 * 仪表该用哪套规则：**最近一次查询优先**，查询没结果时才退回上次应用的快照。
 *
 * 反过来（快照优先）就是 #138 的老毛病：换了账号、服务端改了规则、或者查询失败，
 * 界面都还在按上一次应用的参数算安全区。
 */
export function pickActivePolicy(
  latest: RulePolicy | null | undefined,
  applied: RulePolicy | null | undefined,
): RulePolicy | null {
  return latest ?? applied ?? null;
}

/**
 * 最近一次查询的状态；没有任何结果也没有报错时返回 null（还没查过）。
 *
 * 失败只带后端给的错误文案，不拼账号、手机号一类身份信息。
 */
export function ruleQueryStatus(input: {
  latest?: Pick<RecommendResponse, 'policySource' | 'policyNote'> | null;
  error?: { message?: string } | null;
  checkedAt?: number;
}): RuleQueryStatus | null {
  const { latest, error, checkedAt = 0 } = input;
  if (latest) {
    return {
      live: latest.policySource === 'live',
      failed: false,
      note: latest.policyNote,
      at: checkedAt,
    };
  }
  if (error) {
    return { live: false, failed: true, note: error.message ?? '规则查询失败', at: 0 };
  }
  return null;
}

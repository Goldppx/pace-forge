/** 后端连通性状态机：一次失败先降级，连续两次才算失联，避免抖动闪烁。 */
export type ConnectionStatus = 'online' | 'degraded' | 'offline';

export interface ConnectionState {
  status: ConnectionStatus;
  failures: number;
  /** 最近一次成功的时间戳（毫秒），0 表示还没成功过 */
  lastOkMs: number;
}

export const INITIAL_CONNECTION: ConnectionState = {
  status: 'online',
  failures: 0,
  lastOkMs: 0,
};

export function reduceHealth(state: ConnectionState, ok: boolean, nowMs: number): ConnectionState {
  if (ok) return { status: 'online', failures: 0, lastOkMs: nowMs };
  const failures = state.failures + 1;
  return {
    status: failures >= 2 ? 'offline' : 'degraded',
    failures,
    lastOkMs: state.lastOkMs,
  };
}

/** 从状态变化推出该不该提示，以及提示什么。 */
export function connectionNotice(
  prev: ConnectionState,
  next: ConnectionState,
): { message: string; tone: 'success' | 'warn' } | null {
  if (prev.status !== 'online' && next.status === 'online' && prev.failures > 0) {
    return { message: '后端已恢复连接', tone: 'success' };
  }
  if (prev.status !== 'offline' && next.status === 'offline') {
    return { message: '后端失联，页面数据可能已过期', tone: 'warn' };
  }
  return null;
}

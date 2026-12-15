import { describe, expect, it } from 'vitest';
import { connectionNotice, INITIAL_CONNECTION, reduceHealth } from '@/lib/connection';

describe('connection state machine', () => {
  it('needs two consecutive failures before declaring offline', () => {
    const first = reduceHealth(INITIAL_CONNECTION, false, 1000);
    expect(first.status).toBe('degraded');
    expect(first.failures).toBe(1);
    const second = reduceHealth(first, false, 2000);
    expect(second.status).toBe('offline');
    expect(second.failures).toBe(2);
  });

  it('resets on success and remembers the last good time', () => {
    const ok = reduceHealth(INITIAL_CONNECTION, true, 500);
    const down = reduceHealth(ok, false, 900);
    expect(down.lastOkMs).toBe(500);
    const back = reduceHealth(down, true, 1200);
    expect(back).toEqual({ status: 'online', failures: 0, lastOkMs: 1200 });
  });

  it('notifies once on loss and once on recovery, never on a single blip', () => {
    const degraded = reduceHealth(INITIAL_CONNECTION, false, 1);
    expect(connectionNotice(INITIAL_CONNECTION, degraded)).toBeNull();
    const offline = reduceHealth(degraded, false, 2);
    expect(connectionNotice(degraded, offline)?.tone).toBe('warn');
    const online = reduceHealth(offline, true, 3);
    expect(connectionNotice(offline, online)?.tone).toBe('success');
    expect(connectionNotice(online, reduceHealth(online, true, 4))).toBeNull();
  });
});

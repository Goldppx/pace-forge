import { describe, expect, it } from 'vitest';
import type { SchedulePlan } from '@/api/types';
import { buildTimeline, formatHhMm, parseHhMm, runsOnDay } from '@/lib/timeline';

function plan(uid: string, slot: string, over: Partial<SchedulePlan> = {}): SchedulePlan {
  return {
    uid,
    enabled: true,
    slot,
    daysOfWeek: '*',
    startDate: '',
    endDate: '',
    targetKm: 2,
    minKm: 1,
    minMin: 20,
    distanceLo: 1.5,
    distanceHi: 2.5,
    durationLo: 15,
    durationHi: 25,
    mode: 'free',
    lane: 1,
    runMode: 0,
    sportType: 1,
    paceMin: 5.5,
    paceMax: 6.6,
    account: { id: uid, label: `账号${uid}`, name: uid, loggedIn: true },
    today: { status: 'pending', atMs: 0, reason: '', summary: '', attempts: 0, nextRetryMs: 0 },
    ...over,
  };
}

const WINDOW = { start: '06:00', end: '22:00' };

describe('time helpers', () => {
  it('parses HH:MM and rejects nonsense', () => {
    expect(parseHhMm('06:30')).toBe(390);
    expect(parseHhMm('6:05')).toBe(365);
    expect(parseHhMm('24:00')).toBeNull();
    expect(parseHhMm('07:60')).toBeNull();
    expect(parseHhMm('abc')).toBeNull();
    expect(parseHhMm(undefined)).toBeNull();
    expect(formatHhMm(390)).toBe('06:30');
  });

  it('understands cron day-of-week fields', () => {
    expect(runsOnDay('*', 3)).toBe(true);
    expect(runsOnDay('1-5', 6)).toBe(false);
    expect(runsOnDay('1-5', 5)).toBe(true);
    expect(runsOnDay('0', 0)).toBe(true);
    expect(runsOnDay('7', 0)).toBe(true);
    expect(runsOnDay('*/2', 3)).toBe(true);
    expect(runsOnDay('*/2', 2)).toBe(false);
    expect(runsOnDay('1,3,5', 3)).toBe(true);
    expect(runsOnDay('', 2)).toBe(true);
  });
});

describe('buildTimeline', () => {
  const opts = { window: WINDOW, gapMin: 5, nowMin: 12 * 60, dayOfWeek: 3 };

  it('orders slots and maps them into the visible band', () => {
    const t = buildTimeline([plan('b', '09:00'), plan('a', '07:00')], opts);
    expect(t.slots.map((s) => s.uid)).toEqual(['a', 'b']);
    expect(t.startMin).toBeLessThanOrEqual(6 * 60);
    expect(t.endMin).toBeGreaterThanOrEqual(22 * 60);
    expect(t.slots[0].leftPct).toBeGreaterThanOrEqual(0);
    expect(t.slots[1].leftPct).toBeLessThanOrEqual(100);
    expect(t.slots[0].widthPct).toBeGreaterThan(0);
    expect(t.conflicts).toBe(0);
  });

  it('flags neighbours closer than the configured gap', () => {
    const t = buildTimeline([plan('a', '07:00'), plan('b', '07:03'), plan('c', '08:00')], opts);
    expect(t.conflicts).toBe(1);
    expect(t.slots.find((s) => s.uid === 'b')?.conflict).toBe(true);
    expect(t.slots.find((s) => s.uid === 'c')?.conflict).toBe(false);
  });

  it('ignores disabled and off-day plans when judging gaps', () => {
    const t = buildTimeline(
      [plan('a', '07:00'), plan('b', '07:03', { enabled: false }), plan('c', '07:04')],
      opts,
    );
    expect(t.slots.find((s) => s.uid === 'b')?.offToday).toBe(true);
    expect(t.conflicts).toBe(1);
    const off = buildTimeline([plan('a', '07:00'), plan('b', '07:03', { daysOfWeek: '6' })], opts);
    expect(off.conflicts).toBe(0);
  });

  it('skips malformed slots instead of throwing', () => {
    const t = buildTimeline([plan('bad', 'xx:yy'), plan('ok', '07:00')], opts);
    expect(t.slots.map((s) => s.uid)).toEqual(['ok']);
  });

  it('expands the band for slots outside the school window and clamps to a day', () => {
    const t = buildTimeline([plan('early', '05:00'), plan('late', '23:40')], opts);
    expect(t.startMin).toBeLessThan(5 * 60);
    expect(t.endMin).toBeLessThanOrEqual(1440);
    expect(t.slots[1].endMin).toBeLessThanOrEqual(1440);
  });

  it('shows the now marker only inside the band, and emits ticks', () => {
    const inside = buildTimeline([plan('a', '07:00')], opts);
    expect(inside.nowPct).not.toBeNull();
    expect(inside.ticks.length).toBeGreaterThan(3);
    expect(inside.ticks[0].label).toMatch(/^\d{2}:\d{2}$/);
    const outside = buildTimeline([plan('a', '07:00')], { ...opts, nowMin: 23 * 60 + 59 });
    expect(outside.nowPct).toBeNull();
    const noNow = buildTimeline([plan('a', '07:00')], { ...opts, nowMin: null });
    expect(noNow.nowPct).toBeNull();
  });

  it('still renders a band with no plans', () => {
    const t = buildTimeline([], opts);
    expect(t.slots).toEqual([]);
    expect(t.endMin).toBeGreaterThan(t.startMin);
  });
});

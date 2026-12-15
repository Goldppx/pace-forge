import type { SchedulePlan } from '@/api/types';

/** 定时任务时间轴的纯计算：把槽位摆到一条时间带上，并标出违反间隔的相邻两条。 */
export interface TimelineSlot {
  uid: string;
  label: string;
  slot: string;
  startMin: number;
  endMin: number;
  leftPct: number;
  widthPct: number;
  status: string;
  /** 与上一条的间隔小于配置间隔 */
  conflict: boolean;
  /** 计划今天不跑（星期不匹配或已停用） */
  offToday: boolean;
}

export interface TimelineTick {
  min: number;
  label: string;
  pct: number;
}

export interface Timeline {
  startMin: number;
  endMin: number;
  slots: TimelineSlot[];
  ticks: TimelineTick[];
  nowPct: number | null;
  conflicts: number;
}

/** 'HH:MM' → 分钟；非法值返回 null（不抛，界面要能带着脏数据渲染）。 */
export function parseHhMm(text: string | undefined | null): number | null {
  if (!text) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function formatHhMm(min: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(min)));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

/**
 * cron 星期字段：支持星号、`1-5` 区间、`/2` 步进与逗号列表，周日 0 与 7 等价。
 * 与后端 `schedule import` 的口径一致；解析不了就当作每天都跑，宁可多显示。
 */
export function runsOnDay(field: string | undefined, dayOfWeek: number): boolean {
  const raw = (field ?? '').trim();
  if (!raw || raw === '*') return true;
  const target = dayOfWeek === 0 ? 7 : dayOfWeek;
  for (const part of raw.split(',')) {
    const piece = part.trim();
    if (!piece) continue;
    const [range, stepText] = piece.split('/');
    const step = stepText ? Number(stepText) : 1;
    if (!Number.isFinite(step) || step < 1) continue;
    let lo: number;
    let hi: number;
    if (range === '*') {
      lo = 1;
      hi = 7;
    } else if (range.includes('-')) {
      const [a, b] = range.split('-');
      lo = Number(a);
      hi = Number(b);
    } else {
      lo = Number(range);
      hi = stepText ? 7 : lo;
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) continue;
    lo = lo === 0 ? 7 : lo;
    hi = hi === 0 ? 7 : hi;
    for (let d = lo; d <= hi; d += step) {
      if (d === target) return true;
    }
  }
  return false;
}

function tickStep(spanMin: number): number {
  if (spanMin <= 240) return 30;
  if (spanMin <= 720) return 60;
  return 120;
}

export function buildTimeline(
  plans: SchedulePlan[],
  opts: {
    window: { start: string; end: string };
    gapMin: number;
    nowMin: number | null;
    /** 今天是周几，0=周日 */
    dayOfWeek: number;
  },
): Timeline {
  const rows = plans
    .map((plan) => {
      const startMin = parseHhMm(plan.slot);
      if (startMin === null) return null;
      const span = Math.max(10, Math.round(plan.durationHi || 0));
      return {
        plan,
        startMin,
        endMin: Math.min(1440, startMin + span),
        offToday: !plan.enabled || !runsOnDay(plan.daysOfWeek, opts.dayOfWeek),
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => a.startMin - b.startMin);

  const winStart = parseHhMm(opts.window.start) ?? 6 * 60;
  const winEnd = parseHhMm(opts.window.end) ?? 22 * 60;
  const first = rows.length ? rows[0].startMin : winStart;
  const last = rows.length ? rows[rows.length - 1].endMin : winEnd;
  const startMin = Math.max(0, Math.min(winStart, first) - 15);
  const endMin = Math.min(1440, Math.max(winEnd, last) + 15);
  const span = Math.max(30, endMin - startMin);
  const pct = (min: number) => ((min - startMin) / span) * 100;

  let prevStart: number | null = null;
  let conflicts = 0;
  const slots: TimelineSlot[] = rows.map((row) => {
    const conflict =
      !row.offToday && prevStart !== null && row.startMin - prevStart < Math.max(1, opts.gapMin);
    if (!row.offToday) prevStart = row.startMin;
    if (conflict) conflicts += 1;
    return {
      uid: row.plan.uid,
      label: row.plan.account?.label || row.plan.account?.name || row.plan.uid,
      slot: row.plan.slot,
      startMin: row.startMin,
      endMin: row.endMin,
      leftPct: pct(row.startMin),
      widthPct: Math.max(1.2, pct(row.endMin) - pct(row.startMin)),
      status: row.plan.today?.status ?? 'pending',
      conflict,
      offToday: row.offToday,
    };
  });

  const step = tickStep(span);
  const ticks: TimelineTick[] = [];
  for (let m = Math.ceil(startMin / step) * step; m <= endMin; m += step) {
    ticks.push({ min: m, label: formatHhMm(m), pct: pct(m) });
  }

  const nowPct =
    opts.nowMin !== null && opts.nowMin >= startMin && opts.nowMin <= endMin
      ? pct(opts.nowMin)
      : null;

  return { startMin, endMin, slots, ticks, nowPct, conflicts };
}

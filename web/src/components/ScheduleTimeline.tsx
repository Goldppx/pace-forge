import { useMemo } from 'react';
import type { SchedulePlan } from '@/api/types';
import { cn } from '@/components/ui';
import { buildTimeline, formatHhMm } from '@/lib/timeline';

const STATUS_BAR: Record<string, string> = {
  pending: 'bg-[var(--muted)]/45',
  running: 'bg-[var(--brand)]',
  done: 'bg-[var(--brand)]',
  failed: 'bg-[var(--danger)]',
  skipped: 'bg-[var(--warn)]',
  missed: 'bg-[var(--warn)]',
};

const STATUS_LABEL: Record<string, string> = {
  pending: '待执行',
  running: '执行中',
  done: '已完成',
  failed: '失败',
  skipped: '已跳过',
  missed: '错过',
};

/** 今日槽位时间轴：一眼看出挤在哪、哪两条间隔不够、现在走到哪。 */
export function ScheduleTimeline({
  plans,
  window,
  gapMin,
  today,
}: {
  plans: SchedulePlan[];
  window: { start: string; end: string };
  gapMin: number;
  today: string;
}) {
  const { timeline, nowLabel } = useMemo(() => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    return {
      timeline: buildTimeline(plans, { window, gapMin, nowMin, dayOfWeek }),
      nowLabel: formatHhMm(nowMin),
    };
    // today 变化（跨天）时重算，避免时间轴停在昨天。
  }, [plans, window, gapMin, today]);

  if (!timeline.slots.length) return null;

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--subtle)]/40 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
        <span>
          今日槽位 {formatHhMm(timeline.startMin)}–{formatHhMm(timeline.endMin)} · 共{' '}
          {timeline.slots.filter((s) => !s.offToday).length} 条
        </span>
        {timeline.conflicts > 0 ? (
          <span className="font-medium text-[var(--danger-text)]">
            {timeline.conflicts} 处间隔不足 {gapMin} 分钟，点「一键分散」重排
          </span>
        ) : (
          <span className="text-[var(--brand-text)]">间隔满足 {gapMin} 分钟</span>
        )}
      </div>

      <div className="relative h-16 w-full overflow-hidden rounded-lg bg-[var(--surface)]">
        {timeline.ticks.map((tick, index) => (
          <div
            key={tick.min}
            className="absolute top-0 bottom-0 border-l border-[var(--border)]/70"
            style={{ left: `${tick.pct}%` }}
          >
            <span
              className={cn(
                'font-mono-num absolute top-0.5 left-1 text-[9px] text-[var(--muted)]',
                // 手机上一格只有 20px 宽，隔一个刻度显示标签；贴右墙的最后一个必然被裁掉
                index % 2 === 1 && 'hidden sm:inline',
                tick.pct > 92 && 'hidden sm:inline',
              )}
            >
              {tick.label}
            </span>
          </div>
        ))}

        {timeline.slots.map((slot, index) => (
          <div
            key={slot.uid}
            title={`${slot.label} · ${slot.slot} · ${STATUS_LABEL[slot.status] ?? slot.status}${
              slot.conflict ? ' · 与上一条间隔不足' : ''
            }${slot.offToday ? ' · 今天不跑' : ''}`}
            className={cn(
              'absolute h-4 rounded-md',
              slot.offToday
                ? 'bg-[var(--muted)]/25'
                : (STATUS_BAR[slot.status] ?? 'bg-[var(--muted)]/45'),
              slot.conflict && 'ring-2 ring-[var(--danger)]',
            )}
            style={{
              left: `${slot.leftPct}%`,
              width: `${slot.widthPct}%`,
              top: `${18 + (index % 3) * 14}px`,
            }}
          />
        ))}

        {timeline.nowPct !== null && (
          <div
            className="absolute top-0 bottom-0 w-px bg-[var(--brand)]"
            style={{ left: `${timeline.nowPct}%` }}
            title={`现在 ${nowLabel}`}
          >
            <span className="absolute -top-0.5 -left-[3px] size-[7px] rounded-full bg-[var(--brand)]" />
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[var(--muted)]">
        {timeline.slots.map((slot) => (
          <span
            key={slot.uid}
            className={cn('max-w-[46%] truncate', slot.offToday && 'line-through opacity-60')}
          >
            <span className="font-mono-num">{slot.slot}</span> {slot.label}
            {slot.conflict ? ' ⚠' : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

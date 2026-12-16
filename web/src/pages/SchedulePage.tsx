import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Play, Plus, RefreshCw, SkipForward, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/api/client';
import type { AccountItem, SchedulePlan } from '@/api/types';
import { ScheduleTimeline } from '@/components/ScheduleTimeline';
import { Badge, Button, Card, EmptyState, Spinner, useToast } from '@/components/ui';

const STATUS_TONE: Record<string, 'neutral' | 'success' | 'warn' | 'danger' | 'info'> = {
  pending: 'neutral',
  running: 'info',
  done: 'success',
  failed: 'danger',
  skipped: 'warn',
  missed: 'warn',
};

const STATUS_TEXT: Record<string, string> = {
  pending: '待执行',
  running: '执行中',
  done: '已完成',
  failed: '失败',
  skipped: '已跳过',
  missed: '错过',
};

/** 内置定时调度：每个账号一条计划，槽位串行提交（主干 #125）。 */
export function SchedulePage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isPending, refetch, isFetching } = useQuery({
    queryKey: ['schedules'],
    queryFn: api.schedules,
    refetchInterval: 30_000,
  });

  const [plans, setPlans] = useState<SchedulePlan[]>([]);
  const [gapMin, setGapMin] = useState(5);
  const [graceMin, setGraceMin] = useState(0);
  const [dryRun, setDryRun] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [spreadStart, setSpreadStart] = useState('');
  // 加计划要选账号：计划是按账号一条，uid 就是账号 id。
  const [addUid, setAddUid] = useState('');
  const { data: accountsData } = useQuery({
    queryKey: ['accounts'],
    queryFn: api.accounts,
    staleTime: 30_000,
  });

  // 首次加载成功前不让保存：否则会把空表格当成「删光所有计划」写回去。
  useEffect(() => {
    if (!data) return;
    setPlans(data.plans);
    setGapMin(data.gapMin);
    setGraceMin(data.graceMin);
    setDryRun(data.dryRun);
    setSpreadStart(data.spreadStart?.suggested ?? '');
    setDirty(false);
  }, [data]);

  const patch = (uid: string, next: Partial<SchedulePlan>) => {
    setPlans((prev) => prev.map((p) => (p.uid === uid ? { ...p, ...next } : p)));
    setDirty(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      await api.saveSchedules({ plans, gapMin, graceMin, dryRun });
      toast.push('计划已保存', 'success');
      setDirty(false);
      await refetch();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : '保存失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const spread = async () => {
    setBusy(true);
    try {
      const r = await api.spreadSchedules({
        gapMin,
        ...(spreadStart ? { start: spreadStart } : {}),
        plans,
      });
      if (r.plansError) toast.push(r.plansError, 'warn');
      const slotOf = new Map(r.placed.map((p) => [p.uid, p.slot]));
      setPlans((prev) => prev.map((p) => ({ ...p, slot: slotOf.get(p.uid) ?? p.slot })));
      setDirty(true);
      const dropped = r.dropped.length ? `，${r.dropped.length} 条放不下` : '';
      toast.push(
        `已排 ${r.placed.length} 条（${r.first ?? '—'} ~ ${r.last ?? '—'}）${dropped}，确认后点保存`,
        r.dropped.length ? 'warn' : 'success',
      );
    } catch (err) {
      toast.push(err instanceof Error ? err.message : '一键分散失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const resample = async () => {
    setBusy(true);
    try {
      await api.resampleSchedules();
      await queryClient.invalidateQueries({ queryKey: ['schedules'] });
      toast.push('已按历史记录重采样距离与时长', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : '重采样失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  /** 新加的一条：保守默认值，槽位和区间留给用户改，保存后才生效。 */
  const draftPlan = (account: AccountItem): SchedulePlan => ({
    uid: account.id,
    enabled: false,
    slot: '07:00',
    daysOfWeek: '1-5',
    startDate: '',
    endDate: '',
    targetKm: 0,
    minKm: 0,
    minMin: 0,
    distanceLo: 2,
    distanceHi: 3,
    durationLo: 12,
    durationHi: 20,
    mode: 'free',
    lane: 1,
    runMode: 1,
    sportType: 1,
    paceMin: 5,
    paceMax: 8,
    account: {
      id: account.id,
      label: account.label,
      name: account.name,
      loggedIn: account.loggedIn,
    },
    today: null,
  });

  const available = (accountsData?.accounts ?? []).filter(
    (a) => !plans.some((p) => p.uid === a.id),
  );

  const addPlan = () => {
    const account = available.find((a) => a.id === addUid);
    if (!account) {
      toast.push('先选一个还没加进计划的账号', 'warn');
      return;
    }
    setPlans((prev) => [...prev, draftPlan(account)]);
    setAddUid('');
    setDirty(true);
    toast.push(`已加入 ${account.label || account.name || account.id}，填好槽位再保存`, 'success');
  };

  const removePlan = (uid: string) => {
    const target = plans.find((p) => p.uid === uid);
    setPlans((prev) => prev.filter((p) => p.uid !== uid));
    setDirty(true);
    toast.push(
      `已移除 ${target?.account?.label || target?.account?.name || uid}，点「保存计划」后生效`,
      'info',
    );
  };

  const setAllEnabled = (enabled: boolean) => {
    setPlans((prev) => prev.map((p) => ({ ...p, enabled })));
    setDirty(true);
    toast.push(enabled ? '已全部启用，保存后生效' : '已全部停用，保存后生效', 'info');
  };

  const rowAction = async (uid: string, action: 'run' | 'skip') => {
    setBusy(true);
    try {
      if (action === 'run') await api.runScheduleNow(uid);
      else await api.skipScheduleToday(uid);
      await refetch();
      toast.push(action === 'run' ? '已触发立即执行' : '今天已跳过', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : '操作失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (isPending) return <Spinner label="正在读取定时计划…" />;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold text-[var(--ink)]">
            <CalendarClock className="size-5" /> 定时任务
          </h1>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            今天 {data.today} · 学校共同窗口 {data.commonWindow.start}–{data.commonWindow.end}
            {data.windowsDay ? `（${data.windowsDay} 拉取）` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className="size-3.5" /> 刷新
          </Button>
          <Button variant="outline" size="sm" onClick={resample} disabled={busy}>
            按历史重采样
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAllEnabled(true)}
            disabled={busy || plans.length === 0 || plans.every((p) => p.enabled)}
          >
            全部启用
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAllEnabled(false)}
            disabled={busy || plans.length === 0 || plans.every((p) => !p.enabled)}
          >
            全部停用
          </Button>
          <Button variant="primary" size="sm" onClick={save} disabled={busy || !dirty}>
            {dirty ? '保存计划' : '已保存'}
          </Button>
        </div>
      </div>

      {data.loadError ? (
        <Card className="border-[var(--danger-border)] bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger-text)]">
          计划文件读取失败：{data.loadError}（自动调度已暂停，修好文件后刷新）
        </Card>
      ) : null}

      <ScheduleTimeline
        plans={plans}
        window={data.commonWindow}
        gapMin={gapMin}
        today={data.today}
      />

      <Card className="p-3">
        <div className="flex flex-wrap items-end gap-2">
          <label
            htmlFor="f-schedulepage-254"
            className="min-w-0 flex-1 text-xs text-[var(--muted)]"
          >
            添加账号到计划
            <select
              id="f-schedulepage-254"
              value={addUid}
              onChange={(e) => setAddUid(e.target.value)}
              className="mt-1 h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
            >
              <option value="">
                {available.length > 0
                  ? `选择账号（还有 ${available.length} 个没加）`
                  : '所有账号都已在计划里'}
              </option>
              {available.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label || a.name || a.id}
                  {a.loggedIn ? '' : '（未登录）'}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="primary"
            size="sm"
            onClick={addPlan}
            disabled={busy || !addUid}
            className="h-8"
          >
            <Plus className="size-3.5" /> 加入计划
          </Button>
        </div>
      </Card>

      <Card className="p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label htmlFor="f-schedulepage-288" className="text-xs text-[var(--muted)]">
            相邻间隔（分钟）
            <input
              id="f-schedulepage-288"
              type="number"
              min={1}
              value={gapMin}
              onChange={(e) => {
                setGapMin(Number(e.target.value) || 1);
                setDirty(true);
              }}
              className="mt-1 h-8 w-24 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
            />
          </label>
          <label htmlFor="f-schedulepage-301" className="text-xs text-[var(--muted)]">
            宽限（分钟）
            <input
              id="f-schedulepage-301"
              type="number"
              min={0}
              value={graceMin}
              onChange={(e) => {
                setGraceMin(Number(e.target.value) || 0);
                setDirty(true);
              }}
              className="mt-1 h-8 w-24 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
            />
          </label>
          <label htmlFor="f-schedulepage-314" className="text-xs text-[var(--muted)]">
            分散起点
            <input
              id="f-schedulepage-314"
              value={spreadStart}
              onChange={(e) => setSpreadStart(e.target.value)}
              placeholder="06:30"
              className="mt-1 h-8 w-24 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 font-mono-num text-sm text-[var(--ink)]"
            />
          </label>
          <Button variant="outline" size="sm" onClick={spread} disabled={busy}>
            <Wand2 className="size-3.5" /> 一键分散
          </Button>
          <label
            htmlFor="f-schedulepage-326"
            className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink)]"
          >
            <input
              id="f-schedulepage-326"
              type="checkbox"
              checked={dryRun}
              onChange={(e) => {
                setDryRun(e.target.checked);
                setDirty(true);
              }}
            />
            干跑（只记日志不提交）
          </label>
          {data.spreadStart && !data.spreadStart.feasible ? (
            <Badge tone="warn">
              窗口放不下：需要 {data.spreadStart.need} 分钟，只有 {data.spreadStart.have} 分钟
            </Badge>
          ) : null}
        </div>
      </Card>

      {plans.length === 0 ? (
        <EmptyState
          title="还没有定时计划"
          description="在上面选一个账号加入计划，填好槽位与距离时长区间再保存；也可以用 `pace-forge schedule import` 从 crontab 生成草稿。"
        />
      ) : (
        <>
          {/* 手机：一条计划一张卡，改槽位不用横向拖动 */}
          <div className="space-y-2.5 md:hidden">
            {plans.map((p) => {
              // Per-row ids must be unique: a fixed sample id would make every
              // card's label jump to the first input once there are two plans.
              const sid = p.uid.replace(/[^a-zA-Z0-9_-]/g, '');
              return (
                <Card key={p.uid} className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--ink)]">
                        {p.account?.label || p.account?.name || p.uid}
                      </div>
                      <div className="font-mono-num mt-0.5 text-[11px] text-[var(--muted)]">
                        {p.distanceLo.toFixed(1)}–{p.distanceHi.toFixed(1)} km ·{' '}
                        {p.durationLo.toFixed(0)}–{p.durationHi.toFixed(0)} min · {p.mode}
                        {p.mode.startsWith('stadium') ? ` · ${p.lane} 道` : ''}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {p.today ? (
                        <Badge tone={STATUS_TONE[p.today.status] ?? 'neutral'}>
                          {STATUS_TEXT[p.today.status] ?? p.today.status}
                        </Badge>
                      ) : null}
                      <label
                        htmlFor={`f-schedule-${sid}-enabled`}
                        className="flex items-center gap-1 text-[11px] text-[var(--muted)]"
                      >
                        <input
                          id={`f-schedule-${sid}-enabled`}
                          type="checkbox"
                          checked={p.enabled}
                          onChange={(e) => patch(p.uid, { enabled: e.target.checked })}
                          aria-label={`启用 ${p.uid}`}
                          className="size-4"
                        />
                        启用
                      </label>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <label
                      htmlFor={`f-schedule-${sid}-slot`}
                      className="text-[11px] text-[var(--muted)]"
                    >
                      槽位
                      <input
                        id={`f-schedule-${sid}-slot`}
                        value={p.slot}
                        onChange={(e) => patch(p.uid, { slot: e.target.value })}
                        className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono-num text-[var(--ink)]"
                      />
                    </label>
                    <label
                      htmlFor={`f-schedule-${sid}-days`}
                      className="text-[11px] text-[var(--muted)]"
                    >
                      星期
                      <input
                        id={`f-schedule-${sid}-days`}
                        value={p.daysOfWeek}
                        onChange={(e) => patch(p.uid, { daysOfWeek: e.target.value })}
                        className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono-num text-[var(--ink)]"
                      />
                    </label>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void rowAction(p.uid, 'run')}
                      className="h-10"
                    >
                      <Play className="size-3.5" /> 立即
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void rowAction(p.uid, 'skip')}
                      className="h-10"
                    >
                      <SkipForward className="size-3.5" /> 跳过
                    </Button>
                  </div>
                  <div className="mt-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => removePlan(p.uid)}
                      className="h-9 w-full text-[var(--danger-text)]"
                    >
                      <Trash2 className="size-3.5" /> 移除这条计划
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>

          <Card className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] text-[var(--muted)]">
                <tr className="border-b border-[var(--border)]">
                  <th className="px-3 py-2">账号</th>
                  <th className="px-3 py-2">槽位</th>
                  <th className="px-3 py-2">星期</th>
                  <th className="px-3 py-2">距离 km</th>
                  <th className="px-3 py-2">时长 min</th>
                  <th className="px-3 py-2">跑法</th>
                  <th className="px-3 py-2">今日</th>
                  <th className="px-3 py-2">启用</th>
                  <th className="px-3 py-2">操作</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((p) => (
                  <tr key={p.uid} className="border-b border-[var(--border)] last:border-0">
                    <td className="px-3 py-2 text-[var(--ink)]">
                      {p.account?.label || p.account?.name || p.uid}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        value={p.slot}
                        onChange={(e) => patch(p.uid, { slot: e.target.value })}
                        className="h-7 w-20 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 font-mono-num text-[var(--ink)]"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        value={p.daysOfWeek}
                        onChange={(e) => patch(p.uid, { daysOfWeek: e.target.value })}
                        className="h-7 w-20 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 font-mono-num text-[var(--ink)]"
                      />
                    </td>
                    <td className="px-3 py-2 font-mono-num text-[var(--muted)]">
                      {p.distanceLo.toFixed(1)}–{p.distanceHi.toFixed(1)}
                    </td>
                    <td className="px-3 py-2 font-mono-num text-[var(--muted)]">
                      {p.durationLo.toFixed(0)}–{p.durationHi.toFixed(0)}
                    </td>
                    <td className="px-3 py-2 text-[var(--muted)]">
                      {p.mode}
                      {p.mode.startsWith('stadium') ? ` · ${p.lane} 道` : ''}
                    </td>
                    <td className="px-3 py-2">
                      {p.today ? (
                        <Badge tone={STATUS_TONE[p.today.status] ?? 'neutral'}>
                          {STATUS_TEXT[p.today.status] ?? p.today.status}
                        </Badge>
                      ) : (
                        <span className="text-[var(--muted)]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={p.enabled}
                        onChange={(e) => patch(p.uid, { enabled: e.target.checked })}
                        aria-label={`启用 ${p.uid}`}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => void rowAction(p.uid, 'run')}
                        >
                          <Play className="size-3.5" /> 立即
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => void rowAction(p.uid, 'skip')}
                        >
                          <SkipForward className="size-3.5" /> 跳过
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => removePlan(p.uid)}
                          title="从计划里移除（保存后生效）"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}

      <p className="text-[11px] leading-relaxed text-[var(--muted)]">
        内置调度与系统 crontab
        不能同时开着，否则一天提交两次。迁移时先导入并干跑对照一天，确认无误再启用、删掉 cron
        行。网页上的手动提交不经过这把调度闸门，迁移期间别同时手动提交同一账号。
      </p>
    </div>
  );
}

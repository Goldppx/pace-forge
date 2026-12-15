import { useQuery } from '@tanstack/react-query';
import { PlugZap, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/api/client';
import { Button, useToast } from '@/components/ui';
import {
  type ConnectionState,
  connectionNotice,
  INITIAL_CONNECTION,
  reduceHealth,
} from '@/lib/connection';

/** 每 15 秒探一次 /api/health；连续两次失败才判失联，恢复时提示一次。 */
export function useConnection(): ConnectionState {
  const toast = useToast();
  const { dataUpdatedAt, errorUpdatedAt, refetch } = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    retry: 0,
  });
  const [state, setState] = useState<ConnectionState>(INITIAL_CONNECTION);
  const stateRef = useRef<ConnectionState>(INITIAL_CONNECTION);

  useEffect(() => {
    if (!dataUpdatedAt && !errorUpdatedAt) return;
    const ok = dataUpdatedAt >= errorUpdatedAt;
    const nowMs = Math.max(dataUpdatedAt, errorUpdatedAt);
    const prev = stateRef.current;
    const next = reduceHealth(prev, ok, nowMs);
    if (next.status === prev.status && next.failures === prev.failures) return;
    stateRef.current = next;
    setState(next);
    const notice = connectionNotice(prev, next);
    if (notice) toast.push(notice.message, notice.tone);
  }, [dataUpdatedAt, errorUpdatedAt, toast]);

  useEffect(() => {
    if (state.status !== 'offline') return;
    // 失联时把窗口重新聚焦的动作也变成一次探测，不用等下一个 15 秒。
    const onFocus = () => void refetch();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [state.status, refetch]);

  return state;
}

export function ConnectionBanner() {
  const state = useConnection();
  if (state.status !== 'offline') return null;
  const since = state.lastOkMs ? new Date(state.lastOkMs).toLocaleTimeString('zh-CN') : '本次会话';
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-2 text-xs text-[var(--danger-text)] sm:px-6">
      <PlugZap className="size-3.5 shrink-0" />
      <span className="font-medium">后端失联（连续 {state.failures} 次探测失败）</span>
      <span className="text-[var(--muted)]">
        页面显示的是缓存数据，最后一次成功 {since}；请确认 pace-forge 进程还在运行。
      </span>
      <Button
        variant="outline"
        size="sm"
        className="ml-auto"
        onClick={() => window.location.reload()}
      >
        <RefreshCw className="size-3.5" /> 重新加载
      </Button>
    </div>
  );
}

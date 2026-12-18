import { useQuery } from '@tanstack/react-query';
import { LogIn, UserRoundX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '@/api/client';

/**
 * 没有受控账号、或当前账号会话失效时的顶部横幅（issue #134）。
 *
 * 控制台本身不因为账号状态锁死——只有控制台口令（`PACE_FORGE_TOKEN`）缺失
 * 才回登录页。没账号时留在控制台里是能用的（设置、关于、账号管理都读本地），
 * 但跑刷、记录、定时这些要账号的页面会是空的，所以这里明说是缺哪一步。
 */
export function AccountBanner() {
  const { data } = useQuery({
    queryKey: ['accounts'],
    queryFn: api.accounts,
    refetchInterval: 30_000,
  });
  if (!data) return null;

  const current = data.accounts.find((a) => a.id === data.current);
  if (current?.loggedIn) return null;

  const reason = current ? `当前账号「${current.label}」的会话已失效` : '当前没有受控账号';

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-[var(--warn-border)] bg-[var(--warn-soft)] px-4 py-2 text-xs text-[var(--warn-text)] sm:px-6">
      <UserRoundX className="size-3.5 shrink-0" />
      <span className="font-medium">{reason}</span>
      <span className="text-[var(--muted)]">
        控制台本身可以继续用，但刷跑、记录与审计、定时任务这些要账号的页面是空的。
      </span>
      <Link
        to="/accounts"
        className="ml-auto inline-flex items-center gap-1 rounded-md border border-[var(--warn-border)] px-2 py-1 font-medium hover:bg-[var(--surface)]"
      >
        <LogIn className="size-3" />
        去账号管理登录
      </Link>
    </div>
  );
}

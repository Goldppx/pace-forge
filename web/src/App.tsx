import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, api, CONSOLE_AUTH_EVENT } from '@/api/client';
import { Layout } from '@/components/Layout';
import { Spinner } from '@/components/ui';
import { AboutPage } from '@/pages/AboutPage';
import { AccountsPage } from '@/pages/AccountsPage';
import { AuditPage } from '@/pages/AuditPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { LoginPage } from '@/pages/LoginPage';
import { RunStudioPage } from '@/pages/RunStudioPage';
import { SchedulePage } from '@/pages/SchedulePage';
import { SettingsPage } from '@/pages/SettingsPage';

/**
 * 控制台入口闸：只管**控制台口令**（`PACE_FORGE_TOKEN`，缺/错是
 * `401 + kind: console_auth`）。
 *
 * 受控运动账号的登录态**不在这里拦**（issue #134）：`/api/me` 在没有 current
 * 账号时回 `{ok:false}`、`loggedIn:false` 时回 false，这些都属于「某个账号自己
 * 的事」——退出一个账号不该把整个控制台锁在登录页，否则账号管理、设置、关于
 * 都进不去。没有账号时由 Layout 顶部横幅提示去账号管理页登录/切换。
 */
function AuthGate({ children }: { children: ReactNode }) {
  const { isPending, error } = useQuery({
    queryKey: ['me'],
    queryFn: () => api.me(),
    retry: false,
  });

  if (isPending) {
    return (
      <div className="flex min-h-full items-center justify-center bg-[var(--canvas)]">
        <Spinner label="正在检查会话状态…" />
      </div>
    );
  }

  if (error instanceof ApiError && error.status === 401 && error.kind === 'console_auth') {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  useEffect(() => {
    const onConsoleAuth = () => {
      queryClient.clear();
      if (location.pathname !== '/login') {
        navigate('/login', { replace: true });
      }
    };
    window.addEventListener(CONSOLE_AUTH_EVENT, onConsoleAuth);
    return () => window.removeEventListener(CONSOLE_AUTH_EVENT, onConsoleAuth);
  }, [navigate, location.pathname, queryClient]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <AuthGate>
            <Layout />
          </AuthGate>
        }
      >
        {/* 打开就落「关于」：根路径和拼错的深链都停在 /about，第一条内容就是
            免费开源的说明，不用再翻菜单。监控总览挪到 /dashboard。 */}
        <Route path="/" element={<Navigate to="/about" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/run" element={<RunStudioPage />} />
        <Route path="/accounts" element={<AccountsPage />} />
        <Route path="/audit" element={<AuditPage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/about" element={<AboutPage />} />
        {/* 旧书签防失效：关于页已从设置子路由独立成 /about。 */}
        <Route path="/settings/about" element={<Navigate to="/about" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/about" replace />} />
    </Routes>
  );
}

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BookOpen, Github, Info, Shield, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '@/api/client';
import { Badge, Card } from '@/components/ui';
import { buildLabel } from '@/lib/buildInfo';
import { AUTHOR_URL, PROJECT_URL } from '@/lib/links';

/**
 * 「关于」详情页：项目定位、版本与构建指纹、协议基线、技术栈、许可边界、
 * 对外链接与安全说明。
 *
 * 路由是 `/settings/about`，入口在设置页「关于 pace-forge」卡片里，不占侧栏
 * 条目——手机上根本没有侧栏，两个外链必须有一个离开侧栏也能到达的地方。
 *
 * 外链一律不加 `target="_blank"`：安卓壳只在同窗口导航时走
 * `shouldOverrideUrlLoading` 把它交给系统浏览器，`_blank` 可能开不出页面。
 */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-t border-[var(--border)] py-2 first:border-t-0 first:pt-0 sm:flex-row sm:items-baseline sm:gap-3">
      <dt className="w-20 shrink-0 text-[var(--muted)]">{label}</dt>
      <dd className="min-w-0 flex-1 break-words font-medium text-[var(--ink)]">{children}</dd>
    </div>
  );
}

export function AboutPage() {
  const { data: overview } = useQuery({
    queryKey: ['overview'],
    queryFn: api.overview,
  });

  return (
    <div className="min-w-0 space-y-5">
      <div className="min-w-0">
        <Link
          to="/settings?tab=security"
          className="inline-flex items-center gap-1 text-xs text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
        >
          <ArrowLeft className="size-3.5" />
          返回系统设置
        </Link>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-[var(--ink)]">关于 pace-forge</h1>
        <p className="break-words text-xs leading-relaxed text-[var(--muted)]">
          本地运行的协议研究客户端：所有请求由本机直发官方域名，无遥测、无中转。
        </p>
      </div>

      <Card className="min-w-0 space-y-2 p-6 text-xs">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
          <Info className="size-4" />
          版本与协议
        </div>
        <dl className="min-w-0">
          <Row label="版本">
            <span className="font-mono-num">{buildLabel(overview?.version)}</span>
          </Row>
          <Row label="协议基线">7.4.30</Row>
          <Row label="后端">Rust</Row>
          <Row label="前端">React 19 / TypeScript / Tailwind v4</Row>
          <Row label="客户端">安卓 WebView 壳（前后端同进程内嵌，仅监听回环）</Row>
        </dl>
      </Card>

      <Card className="min-w-0 space-y-2 p-6 text-xs">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
          <BookOpen className="size-4" />
          许可边界
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="neutral">主体 MIT</Badge>
          <Badge tone="warn">4 个核心文件 CC BY-NC 4.0（禁止商用）</Badge>
        </div>
        <p className="break-words leading-relaxed text-[var(--muted)]">
          <code>gt4</code> / <code>gt4image</code> / <code>cheat</code> / <code>guard</code>{' '}
          四个文件按 CC BY-NC 4.0 分发，其余代码为 MIT；逐文件的来源、改动范围与许可见仓库{' '}
          <code>THIRD-PARTY.md</code> 与 <code>THIRD-PARTY-LICENSES/</code>。
        </p>
      </Card>

      <Card className="min-w-0 space-y-2 p-6 text-xs">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
          <Github className="size-4" />
          链接与致谢
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <a
            href={AUTHOR_URL}
            title="作者主页"
            aria-label="作者主页"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] transition-colors hover:text-[var(--ink)] hover:underline hover:underline-offset-2"
          >
            <User className="size-3.5 shrink-0" />
            作者主页
          </a>
          <a
            href={PROJECT_URL}
            title="项目主页"
            aria-label="项目主页"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] transition-colors hover:text-[var(--ink)] hover:underline hover:underline-offset-2"
          >
            <Github className="size-3.5 shrink-0" />
            项目主页
          </a>
          <a
            href={`${PROJECT_URL}/blob/main/docs/ACKNOWLEDGEMENTS.md`}
            title="致谢名单"
            aria-label="致谢名单"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] transition-colors hover:text-[var(--ink)] hover:underline hover:underline-offset-2"
          >
            <BookOpen className="size-3.5 shrink-0" />
            致谢名单
          </a>
        </div>
        <p className="break-words leading-relaxed text-[var(--muted)]">
          协议字段、报文形状与若干实现细节来自社区逆向工作的公开记录，逐条署名与分工见{' '}
          <code>docs/ACKNOWLEDGEMENTS.md</code>。
        </p>
      </Card>

      <Card className="min-w-0 space-y-2 p-6 text-xs">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
          <Shield className="size-4 text-[var(--brand)]" />
          安全说明
        </div>
        <dl className="min-w-0">
          <Row label="账号库">
            <code>~/.pace-forge/accounts.json</code>
            <span className="ml-1 text-[var(--muted)]">
              （机器绑定密钥加密后的密码，文件权限 0600）
            </span>
          </Row>
          <Row label="会话">
            <code>~/.pace-forge/session.json</code>
            <span className="ml-1 text-[var(--muted)]">（登录态；退出即清）</span>
          </Row>
          <Row label="提交台账">
            <code>~/.pace-forge/submit-ledger/</code>
            <span className="ml-1 text-[var(--muted)]">（按账号分文件，含 rrid 与时间窗）</span>
          </Row>
        </dl>
        <p className="break-words leading-relaxed text-[var(--muted)]">
          默认只监听 <code>127.0.0.1</code>，不做任何外发。若要暴露到局域网或公网，必须先设置强{' '}
          <code>PACE_FORGE_TOKEN</code> 并套用 HTTPS 反向代理，切勿在明文 HTTP 下暴露给不可信网络。
        </p>
      </Card>
    </div>
  );
}

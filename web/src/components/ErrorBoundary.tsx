import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Card } from '@/components/ui';

interface Props {
  children: ReactNode;
  /** 变化时自动复位（例如切换路由），避免一个页面崩了把整站钉死 */
  resetKey?: string;
}

interface State {
  error: Error | null;
}

/**
 * 页面级错误边界：单页渲染抛错时只塌这一块，侧栏与顶栏仍在，
 * 用户能换页面或重试，而不是整屏白。
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // 控制台留一份完整栈，界面上只给用户看得懂的摘要。
    console.error('[pace-forge] 页面渲染出错', error, info.componentStack);
  }

  componentDidUpdate(prev: Props): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <Card className="border-[var(--danger-border)] bg-[var(--danger-soft)] p-5">
        <h2 className="text-base font-semibold text-[var(--danger-text)]">这个页面渲染出错了</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">
          其余页面不受影响，可以从左侧切换；重试前先看一眼报错，必要时把它贴进 issue。
        </p>
        <pre className="thin-scrollbar mt-3 max-h-40 overflow-auto rounded-lg bg-[var(--surface)] p-3 text-[11px] leading-relaxed text-[var(--ink)]">
          {error.message || String(error)}
        </pre>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="primary" size="sm" onClick={() => this.setState({ error: null })}>
            重试这个页面
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void navigator.clipboard?.writeText(
                `${error.name}: ${error.message}\n${error.stack ?? ''}`,
              );
            }}
          >
            复制报错详情
          </Button>
        </div>
      </Card>
    );
  }
}

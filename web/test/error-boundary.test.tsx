import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/components/ErrorBoundary';

afterEach(cleanup);

function Boom({ fail }: { fail: boolean }) {
  if (fail) throw new Error('炸了：读不到 fence');
  return <div>页面正常</div>;
}

describe('ErrorBoundary', () => {
  it('renders children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <Boom fail={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText('页面正常')).toBeTruthy();
  });

  it('catches a render error and keeps the message visible', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Boom fail />
      </ErrorBoundary>,
    );
    expect(screen.getByText('这个页面渲染出错了')).toBeTruthy();
    expect(screen.getByText(/炸了：读不到 fence/)).toBeTruthy();
    spy.mockRestore();
  });

  it('recovers on retry once the cause is gone', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const view = render(
      <ErrorBoundary>
        <Boom fail />
      </ErrorBoundary>,
    );
    view.rerender(
      <ErrorBoundary>
        <Boom fail={false} />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByText('重试这个页面'));
    expect(screen.getByText('页面正常')).toBeTruthy();
    spy.mockRestore();
  });

  it('clears the error when the route key changes', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const view = render(
      <ErrorBoundary resetKey="/run">
        <Boom fail />
      </ErrorBoundary>,
    );
    expect(screen.getByText('这个页面渲染出错了')).toBeTruthy();
    view.rerender(
      <ErrorBoundary resetKey="/audit">
        <Boom fail={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText('页面正常')).toBeTruthy();
    spy.mockRestore();
  });
});

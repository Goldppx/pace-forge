import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/components/ui';
import { type Command, filterCommands } from '@/lib/command';

/** ⌘K / Ctrl+K 命令面板：跳页面、切账号、常用动作一个入口。 */
export function CommandPalette({
  open,
  onClose,
  commands,
}: {
  open: boolean;
  onClose: () => void;
  commands: Command[];
}) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => filterCommands(commands, query), [commands, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCursor(0);
    // 面板是覆盖层，焦点必须自己抢过来，否则键盘落在页面输入框里。
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    setCursor((prev) => (results.length ? Math.min(prev, results.length - 1) : 0));
  }, [results.length]);

  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`);
    // 老 WebView / jsdom 没有这个方法，滚动只是锦上添花，不能因此崩掉面板。
    node?.scrollIntoView?.({ block: 'nearest' });
  }, [cursor]);

  if (!open) return null;

  const runAt = (index: number) => {
    const cmd = results[index];
    if (!cmd) return;
    onClose();
    cmd.run();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-black/45 p-4 pt-[12vh] backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="命令面板"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setCursor((prev) => (results.length ? (prev + 1) % results.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setCursor((prev) =>
              results.length ? (prev - 1 + results.length) % results.length : 0,
            );
          } else if (e.key === 'Enter') {
            e.preventDefault();
            runAt(cursor);
          }
        }}
      >
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-3.5 py-3">
          <Search className="size-4 shrink-0 text-[var(--muted)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜页面、账号或动作…"
            aria-label="搜索命令"
            className="h-6 w-full bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--muted)]"
          />
          <kbd className="shrink-0 rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] text-[var(--muted)]">
            Esc
          </kbd>
        </div>

        <div ref={listRef} className="thin-scrollbar max-h-[52vh] overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-[var(--muted)]">没有匹配的命令</div>
          ) : (
            results.map((cmd, index) => (
              <button
                key={cmd.id}
                type="button"
                data-index={index}
                onMouseEnter={() => setCursor(index)}
                onClick={() => runAt(index)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-colors',
                  index === cursor
                    ? 'bg-[var(--brand-soft)] text-[var(--ink)]'
                    : 'text-[var(--muted)] hover:bg-[var(--subtle)]',
                )}
              >
                <span className="w-16 shrink-0 text-[10px] tracking-wide text-[var(--muted)] uppercase">
                  {cmd.group}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-[var(--ink)]">
                  {cmd.label}
                </span>
                {cmd.hint && (
                  <span className="shrink-0 text-[11px] text-[var(--muted)]">{cmd.hint}</span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

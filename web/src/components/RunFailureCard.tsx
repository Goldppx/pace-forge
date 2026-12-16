import { XCircle } from 'lucide-react';
import { LogView } from '@/components/LogView';
import { Card } from '@/components/ui';

/**
 * A failed run used to paste the entire CLI log into a toast, which on a phone
 * overflowed the viewport and painted a wall of red text. The toast now only
 * carries the reason; the log lives here, foldable and closable.
 */
export function RunFailureCard({
  head,
  logs,
  onDismiss,
  title = '提交失败',
}: {
  head: string;
  logs: string[];
  onDismiss: () => void;
  title?: string;
}) {
  return (
    <Card className="border-[var(--danger-border)] p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--danger-text)]">
          <XCircle className="size-4 shrink-0" />
          {title}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 cursor-pointer text-xs text-[var(--muted)] hover:text-[var(--ink)]"
        >
          关闭
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed break-words text-[var(--danger-text)]">
        {head || '服务端没给出原因，详见下方日志'}
      </p>
      {logs.length > 0 && <LogView lines={logs} className="mt-3" maxHeightClass="max-h-80" />}
    </Card>
  );
}

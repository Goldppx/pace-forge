import { AlertTriangle, ChevronRight } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { cn } from '@/components/ui';
import { buildLogSections, type LogLine, type LogTone, labelFor } from '@/lib/logFormat';

const TONE_TEXT: Record<LogTone, string> = {
  neutral: 'text-[var(--ink)]',
  success: 'text-[var(--ink)]',
  warn: 'text-[var(--warn-text)]',
  danger: 'text-[var(--danger-text)]',
};

const TONE_DOT: Record<LogTone, string> = {
  neutral: 'bg-[var(--border)]',
  success: 'bg-[var(--brand)]',
  warn: 'bg-[var(--warn-text)]',
  danger: 'bg-[var(--danger-text)]',
};

function LogRow({ line, indent }: { line: LogLine; indent?: boolean }) {
  return (
    <div className={cn('flex w-full min-w-0 items-start gap-2 py-0.5', indent && 'pl-3')}>
      <span
        title={line.tag}
        className="mt-[1px] w-14 shrink-0 truncate text-[10px] leading-4 text-[var(--muted)]"
      >
        {line.tag ? labelFor(line.tag) : '日志'}
      </span>
      <span className={cn('log-text min-w-0 flex-1 text-[11px] leading-4', TONE_TEXT[line.tone])}>
        {line.text}
      </span>
    </div>
  );
}

/**
 * Fold the CLI's `[tag] line` dump into per-stage sections. Short logs stay flat;
 * once a run prints dozens of lines only the sections that need attention are
 * open, so the blocking reason is not buried under the numbers that passed.
 */
export function LogView({
  lines,
  className,
  maxHeightClass = 'max-h-72',
}: {
  lines: string[];
  className?: string;
  maxHeightClass?: string;
}) {
  const sections = useMemo(() => buildLogSections(lines), [lines]);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const bodyRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<number, HTMLElement | null>>({});
  const flat = sections.length <= 3;
  const errors = sections.filter((s) => s.tone === 'danger').length;

  if (lines.length === 0) return null;

  const isOpen = (i: number) => open[i] ?? (flat || sections[i].tone === 'danger');
  const allOpen = sections.every((_, i) => isOpen(i));

  const dangerSections = sections
    .map((section, i) => ({ section, i }))
    .filter(({ section }) => section.tone === 'danger');

  const reveal = (i: number) => {
    setOpen((prev) => ({ ...prev, [i]: true }));
    requestAnimationFrame(() => {
      sectionRefs.current[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  };

  return (
    <div className={cn('w-full min-w-0 rounded-xl bg-[var(--subtle)] p-3', className)}>
      {dangerSections.length > 0 && (
        <div className="mb-2 space-y-1 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-2 py-1.5">
          {dangerSections.map(({ section, i }) => (
            <button
              key={section.start}
              type="button"
              onClick={() => reveal(i)}
              className="log-text flex w-full min-w-0 items-start gap-1.5 text-left text-[11px] leading-4 text-[var(--danger-text)]"
            >
              <AlertTriangle className="mt-[2px] size-3 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{section.label}</span>
                <span className="mx-1 text-[var(--danger-text)]/70">·</span>
                {section.lines[0].text}
              </span>
            </button>
          ))}
        </div>
      )}

      {sections.length > 3 && (
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] text-[var(--muted)]">
          <span>
            {sections.length} 段{errors > 0 ? ` · ${errors} 段需处理` : ''}
          </span>
          <button
            type="button"
            className="rounded px-1.5 py-0.5 hover:text-[var(--ink)]"
            onClick={() => {
              const next: Record<number, boolean> = {};
              for (let i = 0; i < sections.length; i += 1) next[i] = !allOpen;
              setOpen(next);
            }}
          >
            {allOpen ? '全部收起' : '全部展开'}
          </button>
        </div>
      )}

      <div
        ref={bodyRef}
        className={cn('w-full min-w-0 overflow-x-hidden overflow-y-auto', maxHeightClass)}
      >
        {sections.map((section, i) =>
          section.lines.length === 1 && section.tone !== 'danger' ? (
            <LogRow key={section.start} line={section.lines[0]} />
          ) : (
            <details
              key={section.start}
              ref={(el) => {
                sectionRefs.current[i] = el;
              }}
              open={isOpen(i)}
              onToggle={(e) => {
                const next = e.currentTarget.open;
                setOpen((prev) => ({ ...prev, [i]: next }));
              }}
              className="group"
            >
              <summary className="flex cursor-pointer list-none items-center gap-1.5 py-0.5 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-3 shrink-0 text-[var(--muted)] transition-transform group-open:rotate-90" />
                <span className={cn('size-1.5 shrink-0 rounded-full', TONE_DOT[section.tone])} />
                <span className={cn('max-w-[35%] truncate text-[10px]', TONE_TEXT[section.tone])}>
                  {section.label}
                </span>
                <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--muted)]">
                  {section.summary}
                </span>
                <span className="shrink-0 text-[10px] text-[var(--muted)]">
                  ×{section.lines.length}
                </span>
              </summary>
              <div className="mt-0.5 ml-1.5 min-w-0 border-l border-[var(--border)]">
                {section.lines.map((line, j) => (
                  // Log lines are append-only and may repeat verbatim, so the
                  // offset inside the section is the only stable identity.
                  // biome-ignore lint/suspicious/noArrayIndexKey: append-only log rows
                  <LogRow key={`${section.start}-${j}`} line={line} indent />
                ))}
              </div>
            </details>
          ),
        )}
      </div>
    </div>
  );
}

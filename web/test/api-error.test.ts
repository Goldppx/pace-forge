import { describe, expect, it } from 'vitest';
import { splitErrorPayload, summarizeError } from '../src/lib/apiError';

describe('splitErrorPayload', () => {
  const head = '提交失败：服务端校验未通过（围栏不符）';
  const logs = ['[verify] 里程 12.40/12.35 km', '[submit] 记录未入库', '[block] 围栏边界校验失败'];

  it('splits reason and log on the --- separator', () => {
    const { head: gotHead, logs: gotLogs } = splitErrorPayload(`${head}\n---\n${logs.join('\n')}`);
    expect(gotHead).toBe(head);
    expect(gotLogs).toEqual(logs);
  });

  it('keeps the whole message as head when there is no separator', () => {
    const { head: gotHead, logs: gotLogs } = splitErrorPayload(head);
    expect(gotHead).toBe(head);
    expect(gotLogs).toEqual([]);
  });

  it('only splits on the first separator, even when a log line is itself ---', () => {
    const noisy = ['[verify] 分段统计', '---', '[verify] 合计 12.40 km'];
    const { head: gotHead, logs: gotLogs } = splitErrorPayload(`${head}\n---\n${noisy.join('\n')}`);
    expect(gotHead).toBe(head);
    expect(gotLogs).toEqual(noisy);
    expect(gotLogs[1]).toBe('---');
  });

  it('drops blank log lines and tolerates a missing message', () => {
    expect(splitErrorPayload(`${head}\n---\n\n[verify] x\n\n`).logs).toEqual(['[verify] x']);
    expect(splitErrorPayload('')).toEqual({ head: '', logs: [] });
  });
});

describe('summarizeError', () => {
  it('collapses newlines so the toast stays one line', () => {
    expect(summarizeError('第一行\n第二行\t第三行')).toBe('第一行 第二行 第三行');
  });

  it('caps a long reason', () => {
    const long = '错'.repeat(400);
    const out = summarizeError(long);
    expect(out.length).toBe(120);
    expect(out.endsWith('…')).toBe(true);
  });

  it('never leaks log lines into the toast message', () => {
    const { head, logs } = splitErrorPayload(
      `提交失败\n---\n${'[verify] 明细'.concat('\n[verify] 明细')}`,
    );
    const toast = summarizeError(head);
    expect(toast).toBe('提交失败');
    for (const line of logs) expect(toast).not.toContain(line);
  });
});

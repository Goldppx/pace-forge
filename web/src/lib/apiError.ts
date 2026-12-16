/**
 * The backend folds the whole CLI log into the `error` field after a `---`
 * line (see `json_err_kind_with_logs` in `src/web/http.rs`). A toast can only
 * carry the summary, so split the payload: the head becomes the toast message
 * and the log goes to a LogView, where it can be folded.
 */

export interface SplitErrorPayload {
  /** Human-readable failure reason, no log lines. */
  head: string;
  /** Log lines that followed the `---` separator, verbatim. */
  logs: string[];
}

const LOG_SEPARATOR = '\n---\n';
const HEAD_LIMIT = 120;

export function splitErrorPayload(message: string): SplitErrorPayload {
  const text = message ?? '';
  // Only the first separator counts: a log line may itself be `---`.
  const at = text.indexOf(LOG_SEPARATOR);
  if (at < 0) return { head: text.trim(), logs: [] };
  const head = text.slice(0, at).trim();
  const rest = text.slice(at + LOG_SEPARATOR.length);
  const logs = rest.split('\n').filter((line) => line.trim().length > 0);
  return { head, logs };
}

/** Toasts are one line: collapse whitespace and cap the summary. */
export function summarizeError(head: string, limit: number = HEAD_LIMIT): string {
  const one = (head || '').replace(/\s+/g, ' ').trim();
  if (one.length <= limit) return one;
  return `${one.slice(0, limit - 1)}…`;
}

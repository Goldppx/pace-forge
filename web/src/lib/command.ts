/** 命令面板的纯逻辑：打分与排序与 DOM 无关，便于单测。 */
export interface Command {
  id: string;
  label: string;
  group: string;
  hint?: string;
  /** 额外的检索词（英文/拼音首字母），不进界面 */
  keywords?: string;
  run: () => void;
}

function normalize(text: string): string {
  return text.trim().toLowerCase();
}

/** 子序列匹配：'sjh' 能命中 'shua ji hua'，返回紧凑度（越小越好），不命中返回 -1。 */
function subsequenceSpan(haystack: string, needle: string): number {
  let i = 0;
  let first = -1;
  for (let j = 0; j < haystack.length && i < needle.length; j += 1) {
    if (haystack[j] === needle[i]) {
      if (first < 0) first = j;
      if (i === needle.length - 1) return j - first + 1;
      i += 1;
    }
  }
  return -1;
}

/** 0 表示不命中；分数越高越靠前。 */
export function scoreCommand(cmd: Command, rawQuery: string): number {
  const q = normalize(rawQuery);
  if (!q) return 1;
  const label = normalize(cmd.label);
  const keywords = normalize(cmd.keywords ?? '');
  const group = normalize(cmd.group);
  if (label === q) return 120;
  if (label.startsWith(q)) return 100;
  if (label.includes(q)) return 80;
  if (keywords.includes(q)) return 60;
  if (group.includes(q)) return 40;
  const span = subsequenceSpan(keywords || label, q);
  if (span < 0) return 0;
  // 越紧凑越靠前，最低 1 分，保证与「不命中」区分开。
  return Math.max(1, 30 - span);
}

export function filterCommands(commands: Command[], query: string, limit = 12): Command[] {
  const scored = commands
    .map((cmd, index) => ({ cmd, index, score: scoreCommand(cmd, query) }))
    .filter((row) => row.score > 0);
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, limit).map((row) => row.cmd);
}

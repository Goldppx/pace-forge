/**
 * Parse the `[tag] message` log lines emitted by the Rust side into sections the
 * console can fold. The backend prints these prefixes for grepping; on a phone
 * a flat `pre` dump is unreadable, so the UI regroups consecutive lines that
 * share a tag and lets the user collapse everything that passed.
 */

export type LogTone = 'neutral' | 'success' | 'warn' | 'danger';

export interface LogLine {
  tag: string;
  text: string;
  tone: LogTone;
}

export interface LogSection {
  tag: string;
  label: string;
  lines: LogLine[];
  tone: LogTone;
  summary: string;
  /** Index of the first line of this section; stable while the log only grows. */
  start: number;
}

/** Chinese labels for the tags the CLI emits; unknown tags fall back to the raw name. */
const LABELS: Record<string, string> = {
  plan: '规划',
  sample: '采样',
  reference: '真机参照',
  simulate: '仿真',
  checkpoints: '打卡点',
  points: '点位',
  'point-dist': '点位距离',
  'point-order': '通过顺序',
  'fixed-point': '固定点',
  preflight: '自检',
  verify: '核验',
  submit: '提交',
  obs: '对象存储',
  cheat: '违规状态',
  freeze: '冻结',
  daily: '每日里程',
  window: '有效时段',
  quota: '配额',
  policy: '策略',
  track: '轨迹',
  tiles: '路网瓦片',
  roads: '道路',
  fence: '围栏',
  snap: '吸附',
  walk: '步行',
  length: '里程',
  reversal: '折返',
  startup: '起步',
  timing: '耗时',
  login: '登录',
  guard: '防护',
  block: '阻断',
  egress: '出口',
  device: '设备',
  detect: '检测',
  pace: '配速',
  schedule: '调度',
  fixture: '夹具',
  avoid: '避让',
  closing: '收尾',
  debug: '调试',
  gt4: '加密',
  client: '客户端',
  flow: '流程',
  web: '网页',
};

const DANGER = /失败|错误|驳回|阻断|违规|未通过|异常|超时|拒绝|不一致|不符|致命/;
const WARN = /警告|提示|注意|兜底|回落|跳过|拿不到|未知|未提供|不影响|忽略/;
const SUCCESS = /全部通过|通过|成功|正常|未被抽中|无冻结|无阻断/;

/** Classify one line by what it says, not by which stage printed it. */
export function lineTone(text: string): LogTone {
  if (DANGER.test(text)) return 'danger';
  if (WARN.test(text)) return 'warn';
  if (SUCCESS.test(text)) return 'success';
  return 'neutral';
}

export function labelFor(tag: string): string {
  return LABELS[tag] ?? tag;
}

// Tags are not always ASCII: the backend also emits Chinese ones such as
// [配速] / [采样] / [里程]. The old [a-z] pattern only matched the ASCII form,
// so those lines were never split: the raw prefix stayed in the message and the
// tag fell into the empty group, silently disabling folding and relabelling.
// Accept any non-blank run inside the brackets instead.
const TAG_RE = /^\[([^\]\s]{1,32})\]\s?(.*)$/;

export function parseLogLine(raw: string): LogLine {
  const line = raw.replace(/\s+$/, '');
  const m = TAG_RE.exec(line);
  if (!m) return { tag: '', text: line, tone: lineTone(line) };
  const text = m[2];
  return { tag: m[1], text, tone: lineTone(text) };
}

function sectionTone(lines: LogLine[]): LogTone {
  if (lines.some((l) => l.tone === 'danger')) return 'danger';
  if (lines.some((l) => l.tone === 'warn')) return 'warn';
  if (lines.length > 0 && lines.every((l) => l.tone === 'success')) return 'success';
  return 'neutral';
}

/** Keep section headers short: the first line is the most representative one. */
function summarize(lines: LogLine[]): string {
  const first = lines[0]?.text ?? '';
  return first.length > 48 ? `${first.slice(0, 46)}…` : first;
}

/**
 * Merge consecutive lines that share a tag. Distinct passes of the same stage
 * stay separate sections, which is what the reader expects when the log has two
 * `[verify]` blocks (plan-time and submit-time).
 */
export function buildLogSections(rawLines: string[]): LogSection[] {
  const sections: LogSection[] = [];
  for (const [index, raw] of rawLines.entries()) {
    const line = parseLogLine(raw);
    const last = sections[sections.length - 1];
    if (last && last.tag === line.tag) {
      last.lines.push(line);
    } else {
      sections.push({
        tag: line.tag,
        label: labelFor(line.tag),
        lines: [line],
        tone: line.tone,
        summary: '',
        start: index,
      });
    }
  }
  for (const s of sections) {
    s.tone = sectionTone(s.lines);
    s.summary = summarize(s.lines);
  }
  return sections;
}

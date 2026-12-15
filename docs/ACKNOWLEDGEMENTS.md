# 致谢与贡献者

pace-forge 的协议结论、轨迹模型和控制台，绝大多数来自外部贡献者的实测样本与 PR。这份清单按贡献形式分类，尽量列全——如果漏了谁，直接开 issue 或 PR 补上。

证据分级（**真机样本 > 线上探测 > APK 静态分析 > 推断**）决定了这个项目的可信度上限，而真机样本基本都来自下面这些人。

## 一、代码贡献（已合并 PR）

### [@heimenkyou](https://github.com/heimenkyou) — 21 个 PR

项目之外贡献最多的人。主要方向是控制台与提交链路：

- 控制台响应式重构（#100）、浅色主题与系统跟随（#105）、无账号状态下可用（#108）、中栏合并为单一对象面板（#119）、记录详情逐点配速曲线（#113）。
- 前端工程化：`index.html` 拆成 html/css/js 静态资源、Vue 3 + TypeScript + Vite 迁移（#118）、会话改为单一来源（#104）。
- 后端拆分与修正：`submit.rs` 按职责拆模块（#116）、`flow.rs` 拆模块（#115）、`run_once` 从 `handle_run` 里独立出来供非 HTTP 调用（#114）、`device_id` 作用域在登录与提交之间统一（#102）。
- 轨迹口径：点位速度夹取到真机最慢配速（#112）、固定 40 秒起步窗口（#122）。
- 功能：控制台内置定时计划与一键分散排程（#125）、起点坐标不再预填某个校区（#129）。
- 文档：四类任务导向重构（#107）、中心锚点坐标系（#106）、写作规范（#110）。

### [@windy664](https://github.com/windy664)（Torine） — 4 个 PR

轨道几何与自检口径：外框「太圆」改走闭合样条环并附服务端 `type=0` 实测（#75）、打卡点外框长宽比补下限与小场形状一致性（#66）、点位自检的证据等级标注（#72）、日上限统计读的是对象响应导致「今日已跑」恒为 0（#69）。

### [@fxb666fdfds](https://github.com/fxb666fdfds) — 5 个 PR

安全与本地数据一致性：提交前扫描暂存凭据（#33）、控制台凭据不再出现在 URL（#32）、非法离线记录诊断与日历日计数（#31）、只清理选中的账号会话（#30）、并发导出互斥（#29）。

### [@AptS-1547](https://github.com/AptS-1547) — 3 个 PR + 11 条 issue

工程结构改造：`ErrorKind` 类型化并统一厂商码分类（#64）、TOML 配置类型化 + `PACE_*` 环境变量覆盖层（#57）、`index.html` 拆分为静态资源（#56）。issue 侧提了 11 条，覆盖 lint 基线、类型化错误、数字强转收敛、每文件测试模块等长期工程债。

### [@freefrozen](https://github.com/freefrozen) — 3 个 PR

打卡点外框长宽比 > 2.5 时放弃操场拟合（#28）、`review` 命令逐条查审核状态（#27）、`tracks` 加 `--top N`（#26）。

### [@Xia111111line](https://github.com/Xia111111line) — 2 个 PR

主体配速与 10 秒桶平滑（#92）、操场打卡点的可选空间顺序（#91）。

### [@QIQI-hub-eng](https://github.com/QIQI-hub-eng) — 1 个 PR

区分「本地提交开关」与「账号违规名单自查结果」（#124）——这两个以前共用一个绿点，会让人误判账号状态。

### [@Qziky](https://github.com/Qziky) — 1 个 PR + 10 个提交

Windows / Linux 预编译包与自动发布工作流（#5），三端发版链路的起点。

### Dependabot

依赖升级 PR 由 Dependabot 自动发起，累计 10 个提交（`aes`、`cbc`、`sha1`、`sha2`、`webpki-roots`、`flate2` 与若干 Actions 版本）。

## 二、未走 PR、直接移植进主干的

这两份工作没有走 PR，是核对 fork 之后移植进主干，因此单独列出。

### [@r3vonutto-g](https://github.com/r3vonutto-g)

第五代真机模板回放引擎：把真机截图逐像素数字化成配速 / 停步 / 海拔模板（`src/track/replay.rs`、`src/track/replay_data.rs`），生成时按目标时长与里程拉伸，采样侧与仿真侧对同一条连续曲线取样；另有按 2026-12 设备做的步频与步幅重标定（34.4/44.5 → 65.4/37.4）、GPS 掉点改为哈希挑选、`PACE_CHECK_DUMP` 逐点导出。

原型见其 fork `r3vonutto-g/pace-forge` 的提交 `a7f25dd`、`eb91287`、`ad7c955`。移植时保留了主干的 40 秒起步窗口口径，步频仍走回归标定。

### [@Lvaxy-dup](https://github.com/Lvaxy-dup)

整套网页控制台（React 19 + React Router + TanStack Query + Tailwind v4，`web/src`）、常用路线预设的数据模型、迁移包思路。原型见其 fork `Lvaxy-dup/pace-forge` 的提交 `ce8eb28`（MIT）。

主干保留了原有引擎、调度与 Android/CI，补齐了前端所需的后端接口，另加了定时计划页与桌面外壳。后续 #130 的三个修复（账号字段、地图视野稳定性、操场切向自适应）也来自他。

## 三、Issue 与真机样本

按提出条数排序（仅统计已提出的 issue，不含 PR 讨论）：

| 贡献者 | issue 数 | 主要方向 |
|---|---|---|
| [@AptS-1547](https://github.com/AptS-1547) | 11 | 工程结构、lint 基线、类型化错误、数字强转 |
| [@heimenkyou](https://github.com/heimenkyou) | 8 | 控制台交互、点位命中、起步窗口、文档结构 |
| [@Zeno367](https://github.com/Zeno367) | 3 | 协议与判定口径 |
| [@Xia111111line](https://github.com/Xia111111line) | 2 | 配速平滑、空间顺序 |
| [@zap068ywt-dotcom](https://github.com/zap068ywt-dotcom) | 2 | 使用反馈 |
| [@2421746310](https://github.com/2421746310) | 2 | 使用反馈 |
| [@qingjin0132](https://github.com/qingjin0132) | 2 | 使用反馈 |
| [@Bosslihaoyang](https://github.com/Bosslihaoyang) | 2 | 使用反馈 |
| [@Fmm296](https://github.com/Fmm296) | 2 | 使用反馈 |
| [@ChenYuXinALL](https://github.com/ChenYuXinALL) | 2 | 使用反馈 |

另有 [@freefrozen](https://github.com/freefrozen)、[@002137com](https://github.com/002137com)、[@Luvwww](https://github.com/Luvwww)、[@nmyjj-web](https://github.com/nmyjj-web)、[@Genius-BAN](https://github.com/Genius-BAN)、[@fA9ao](https://github.com/fA9ao)、[@notabear114](https://github.com/notabear114) 各提出 1 条。

**真机样本的价值高于代码。** 带 `[track]` 日志的实测反馈、逐点配速曲线截图、提交被驳回时的完整响应体，这些东西无法从静态分析里得到，`docs/` 下大部分「现行结论」都靠它们才站得住。

## 四、依赖与许可

- 运行时依赖与其许可证清单见 [THIRD-PARTY.md](../THIRD-PARTY.md)，全文在 `THIRD-PARTY-LICENSES/`。
- `src/api/gt4.rs`、`src/api/gt4image.rs`、`src/api/cheat.rs`、`src/api/guard.rs` 四个文件衍生自 NekoSportsWorldTool（CC BY-NC 4.0），按该协议分发，禁止商业使用；引用范围见 THIRD-PARTY.md。
- 控制台运行时依赖（Naive UI 及其传递依赖、ECharts 与内含的 d3）的许可文本随 `app.js` 一起打包，`THIRD-PARTY-LICENSES/WebConsole-Runtime.txt` 是逐项核对后的版本。

## 五、怎么算被致谢

- 合并进主干的 PR：列在第一节，写明方向。
- 被采纳的 issue 或实测样本：列在第三节。
- 核对后移植的外部实现：列在第二节，并注明原型提交，便于回溯。
- 只提了 PR 但没合并、或 issue 未被采纳的，不列——不是否定，是这份清单只记已落地的部分。

# 致谢

pace-forge 不是我一个人写出来的。协议结论、轨迹模型和控制台，相当一部分来自别人的代码、issue 和真机样本——而真机样本恰恰是最难得的：没有它们，`docs/` 里那些「现行结论」只能算推测。

## 代码

[@heimenkyou](https://github.com/heimenkyou) 是项目之外出力最多的人。控制台的响应式重构、浅色主题、会话改成单一来源、`device_id` 在登录和提交之间统一、`submit.rs` 和 `flow.rs` 各自拆成模块，这些结构上的活儿大半是他干的；控制台里的定时计划与一键分散排程也是他做的。起步窗口为什么必须是固定 40 秒，是他带着实测数据说清楚的。

[@windy664](https://github.com/windy664) 一直在跟几何较劲。操场外框「太圆」这个问题，最后是他改成闭合样条环、附上服务端实测才收掉；打卡点外框的长宽比下限、小场地的形状一致性，还有点位自检该标什么证据等级，也是他补的。

[@fxb666fdfds](https://github.com/fxb666fdfds) 盯的是安全和本地数据这块容易出事的地方：提交前扫描暂存凭据、控制台凭据别出现在 URL 里、并发导出不能互相覆盖、切账号只清掉该清的那份会话。

[@AptS-1547](https://github.com/AptS-1547) 把工程的底子垫了一遍——`ErrorKind` 类型化、厂商码统一分类、TOML 配置带环境变量覆盖层，都是那种改的时候不显眼、后面天天受益的活。他还最早把 lint 基线和类型化错误这些长期债摆到台面上。

[@freefrozen](https://github.com/freefrozen) 补了 `review` 和 `tracks --top` 两个用起来很顺手的命令，也参与了操场拟合的边界判断。[@Xia111111line](https://github.com/Xia111111line) 做了主体配速和十秒桶的平滑，以及操场打卡点的空间顺序。[@QIQI-hub-eng](https://github.com/QIQI-hub-eng) 把「本地提交开关」和「账号违规名单」这两个以前共用一个绿点、容易看串的状态分开了。[@Qziky](https://github.com/Qziky) 最早搭起 Windows / Linux 预编译包和自动发布，三端发版是从他那儿起步的。

依赖升级那些 PR 是 Dependabot 自动提的，省了不少盯着版本号的时间。

## 移植

有两份工作没走 PR，是核对了 fork 之后移植进主干的，这里单独说清楚。

[@r3vonutto-g](https://github.com/r3vonutto-g) 做了第五代的真机模板回放——把真机截图逐像素数字化成配速、停步和海拔模板，生成时按目标时长与里程拉伸，采样侧和仿真侧对同一条连续曲线取样。步频和步幅按 2026-12 设备重新标定（34.4/44.5 改成 65.4/37.4）、GPS 掉点换成哈希挑选、`PACE_CHECK_DUMP` 逐点导出，也都是他的。原型见 `r3vonutto-g/pace-forge` 的 `a7f25dd`、`eb91287`、`ad7c955`；移植时保留了主干的起步窗口口径，步频仍走回归标定。

[@Lvaxy-dup](https://github.com/Lvaxy-dup) 写了现在这套 React 控制台（`web/src`），常用路线预设的数据模型和迁移包的思路也来自他。原型见 `Lvaxy-dup/pace-forge` 的 `ce8eb28`（MIT）。主干保留了原有引擎、调度和 Android/CI，补齐了前端需要的后端接口，另加了定时计划页和桌面外壳；后来的账号字段、地图视野稳定性、操场切向自适应三个修复也是他提的。

## 样本

提 issue 的人比写代码的人多，这很正常，因为这个项目最缺的从来不是代码。

@AptS-1547、@heimenkyou、@Zeno367、@Xia111111line、@zap068ywt-dotcom、@qingjin0132、@Bosslihaoyang、@Fmm296、@ChenYuXinALL、@2421746310、@freefrozen、@002137com、@Luvwww、@nmyjj-web、@Genius-BAN、@fA9ao、@notabear114——带 `[track]` 日志的实测反馈、逐点配速曲线截图、提交被驳回时的完整响应体，这些东西没法从静态分析里得到。很多结论是拿他们的样本反复对出来的。

## 许可

运行时依赖和许可证清单在 [THIRD-PARTY.md](../THIRD-PARTY.md)，全文在 `THIRD-PARTY-LICENSES/`。

`src/api/gt4.rs`、`src/api/gt4image.rs`、`src/api/cheat.rs`、`src/api/guard.rs` 四个文件衍生自 NekoSportsWorldTool（CC BY-NC 4.0），按该协议分发，禁止商业使用，引用范围见 THIRD-PARTY.md。

控制台运行时依赖（Naive UI 及其传递依赖、ECharts 与它内含的 d3）的许可文本随 `app.js` 一起打包，`THIRD-PARTY-LICENSES/WebConsole-Runtime.txt` 是逐项核对后的版本。

---

名字有漏的，直接开 issue 说一声，我补上。

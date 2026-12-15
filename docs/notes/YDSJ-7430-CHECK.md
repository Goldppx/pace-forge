# 官方客户端 7.4.30 脱壳包对照结果

`REVERSE-BASELINE.md` 的基线是 `7.4.20 / code 411`。7.4.30 的脱壳资料到手后，
按「签名链路 → 报文字段 → 反作弊判定」三条线逐类核对了一遍，覆盖 6 个类：

| 类 | 作用 |
|---|---|
| `com.zjwh...core.net.HttpUtil` | 请求头构造、`signRunRecord` 入口 |
| `...entity.UploadFormatEntity` | 提交报文实体（47 字段） |
| `...entity.UploadSignEntity` | 签名实体（31 字段，反射取值） |
| `...entity.database.AnalysisStateDB` | 本地分段反作弊结果（不上传） |
| `...core.rundata.CreditRunPIml` | 成绩组装与提交编排 |
| `o00O0O0O`（混淆类） | 排序 + 拼串 + MD5 |

本文只记「它证实了什么、和仓库现有结论冲突了什么、它没有覆盖什么」。

## 一、证实了的

**签名链路与 `crypto/sign.rs` 一致。** `UploadSignEntity` 31 个字段与
`tests/golden/submit_payload.txt` 的 canonical 串逐个对上：

```
address avgPower avgStepFreq calorie complete errorCode faceCheck geeToken
getPrize goalId policy selDistance selRunTime selectedUnid speed sportType
startTime status stopTime themeId totalAscent totalDis totalSteps totalTime
uid unCompleteReason unauthorized useMobilityTools uuid validDis validTime
```

两种排序也一致：`signature` 用 `compareToIgnoreCase` 拼串后接盐 MD5，
`originalSign` 用自然序（区分大小写）拼串**不接盐**。过滤规则是丢 `null` 值、
丢 `signature` 键。`goalId` 在签名侧走 `String.valueOf(Integer)`，无值时为
字面量 `"null"`；`getPrize` 走 `String.valueOf(boolean)`，即 `"false"`。

**盐值未变。** 长度 33 字符，`getSecretKey(5)` 的返回值与 `SIGN_SALT` 哈希比对一致。

**报文 47 字段未增删。** 与 7.4.21 的清单逐项相同，`more` 仍然是
`private boolean more = true`。

**`segmentJson` 仍然恒清空。** `setSegmentJson(String, int, boolean)` 末行
`this.segmentJson = ""`。也就是说客户端算完反作弊结果就地丢弃，上报的是空串——
它上传的是**桶**，不是分段结论。

**请求头五个硬件标识仍然是空串。** `IMEI`、`androidId`、`blMac`、`wifiMac`、
`CustomDeviceId` 在 `getHeaderMap` 里都写 `""`；机型字段取自本地缓存。

## 二、唯一一处真实差异：`speed` 的尾数口径

```java
public void setSpeed(double d) {
    this.speed = (long) (AppExtendKt.OooOoo0(d, 2) * 1000.0);
}
```

真机是**先把配速留两位小数，再乘 1000**，所以线上报文的 `speed` 恒为 10 的
整数倍（配速 6.736 → 6.74 → `6740`）。本仓库此前直接
`(配速 × 1000).round()`，同样的跑会发 `6736`。

签名不会因此出错（两边用同一个值算），但服务端 `avg_speed` 是两位小数口径，
差这 0.004 会在那边对不上；而且「末位恒 0」本身就是官方客户端的可辨特征。
已在 `src/api/submit/speed.rs` 改为 `(配速 × 100).round() × 10`，并补了
`speed_is_rounded_to_two_decimals_like_device`。

## 三、两处修正既有认知

**1. `is131017()` 名字是笔误，比较的确实是 `131072`。**

```java
public boolean is131017() { return this.state == 131072; }
```

排查时按方法名去找 `131017` 会找不到东西。

**2. `useMobilityTools` 在客户端基本不会触发。**

```java
int i3 = 未达标段数;
if (((int) ((i3 / listOooO0OO.size()) * 100.0f)) >= i && z) { i2 = 1; }
```

`i3` 与 `size()` 都是 int，`i3 / size()` 是**整数除法**：只要不是全部段都未达标
就恒为 0，乘 100 仍是 0，永远小于任何非 0 的 `unqualifiedRate`。只有「每一段都
未达标」才会 `setStatus(1)` 并置 `useMobilityTools=1`。

这条推翻了一个隐含假设：**服务端不是靠这个字段判代步工具的**。桶数据（`speedPerTenSec`
/ `stepsPerTenSec`）才是服务端的判据，客户端这个标记近乎恒 0。本地自检因此不需要
复刻客户端那套分段判定，桶级合理性检查（`track/preflight.rs` 的 `check_buckets`）
才是对的方向。

顺带记两处实现细节，将来若要实现 `segmentJson` 时必须知道：

- `AnalysisStateDB.state` 取值：`0` 有效、`256` 步频未达标、`512` / `65536` 排除、
  `131072` 平均速度低于 `speedStandard / 60`。
- `openTimeInterval && stepBottom > 0` 时，客户端会把 `avgStep <= 0` 的分段补成
  `stepBottom` 并改写 `state = 0`，再送进未达标率计算。这是「洗数据」，洗完的分段
  永远达标。

## 四、没有覆盖的

- **服务端逻辑**：桶怎么判、`unqualifiedRate` 到底怎么用，仍然只能靠线上样本反推。
- **`speedTop` / `speedBottom` 的下发时机**：本次只看到客户端读取，没看到服务端按
  什么条件改这两值。
- **人脸抽查与蓝牙信标**：`faceCheck` 恒发 0 的路径成立，但「什么条件会要求抽查」
  没在本次资料里。
- **`AnalysisStateDB` 的上传路径**：确认它不进报文，但它是否进 OBS 明细未核。

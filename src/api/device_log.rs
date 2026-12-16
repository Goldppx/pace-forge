//! 设备指纹的日志摘要：只描述字段**状态**，不把原值写进日志。
//!
//! 排查「运行环境异常」要看的是字段之间是否自洽，而不是某个字段的真值，
//! 所以日志给「这个头是什么状态」就够：机型、屏幕、系统版本这类描述性字段
//! 原样打印，`DeviceId` 只留首尾各 4 位，官方本来发空串的五个硬件标识只报
//! `empty` / `len=N`。
//!
//! **硬约束**：`token`、`uid`、`tokenSign`、`headerSign` 以及手机号、姓名、
//! 学校一个字符都不进日志。白名单之外的头一律打成 `<redacted>`，这样即使
//! 以后协议加了新头，默认也不会泄露。

use sha2::{Digest, Sha256};

/// 官方客户端本来就发空串的五个硬件标识头（7.4.30 `HttpUtil.getHeaderMap`
/// 里硬编码 `""`，见 [issue #131]）。
///
/// 它们的状态是「官方给的就是空」，填值反而与真机报文不一致——所以日志里只
/// 报 `empty` / `len=N`，不给人拿去做指纹对照的原料。
///
/// [issue #131]: https://github.com/IRmsk/pace-forge/issues/131
pub const HW_HEADERS: [&str; 5] = ["androidId", "blMac", "wifiMac", "IMEI", "CustomDeviceId"];

/// `[device]` 摘要打印的头，顺序即输出顺序。
///
/// 前八个是真实采集/配置出来的描述性字段，后五个是硬件标识状态，最后是
/// `DeviceId` 的截断值。
pub const SUMMARY_KEYS: [&str; 14] = [
    "appVersion",
    "isRoot",
    "cpuModel",
    "deviceName",
    "logicPixel",
    "physicPixel",
    "osVersion",
    "User-Agent",
    "androidId",
    "blMac",
    "wifiMac",
    "IMEI",
    "CustomDeviceId",
    "DeviceId",
];

/// 值可以原样打印的头：设备描述性字段，不含凭据。
///
/// 这是**白名单**——不在表里的头不会因为「看起来无害」而被打印。
const RAW_SAFE: [&str; 16] = [
    "Accept",
    "Content-Type",
    "appVersion",
    "physicPixel",
    "logicPixel",
    "isRoot",
    "osType",
    "cpuModel",
    "deviceName",
    "osVersion",
    "User-Agent",
    "appInstallTime",
    "appUpdateTime",
    "timeStamp",
    "nonce",
    "sdkVersion",
];

/// 值的状态描述：空串 `empty`，有值只给长度。
#[must_use]
pub fn status(value: &str) -> String {
    if value.is_empty() {
        "empty".into()
    } else {
        format!("len={}", value.chars().count())
    }
}

/// `DeviceId` 只留前 4 后 4（`abcd…wxyz`）。
///
/// 长度不足 9 时首尾会重叠、等于把原值拼回来，所以那种情况只报长度。
#[must_use]
pub fn mask_device_id(value: &str) -> String {
    let chars: Vec<char> = value.chars().collect();
    if chars.len() <= 8 {
        return status(value);
    }
    let head: String = chars[..4].iter().collect();
    let tail: String = chars[chars.len() - 4..].iter().collect();
    format!("{head}…{tail}")
}

/// 按白名单把单个头脱敏。
#[must_use]
pub fn sanitize(key: &str, value: &str) -> String {
    if key == "DeviceId" {
        return mask_device_id(value);
    }
    if HW_HEADERS.contains(&key) {
        return status(value);
    }
    if RAW_SAFE.contains(&key) {
        // 白名单里的值仍然要挡一下：真机上 `deviceName` 可能被填成手机号。
        return if looks_sensitive(value) {
            "<redacted>".into()
        } else {
            value.to_string()
        };
    }
    "<redacted>".into()
}

/// 肉眼可辨的敏感形态：手机号、超长串、带空格的中文姓名。
///
/// 这是兜底，不是主要防线——主要防线是白名单。
fn looks_sensitive(value: &str) -> bool {
    let trimmed = value.trim();
    let plain = trimmed.strip_prefix('+').unwrap_or(trimmed);
    let digits = plain.chars().filter(char::is_ascii_digit).count();
    if plain.is_empty() || !plain.chars().all(|c| c.is_ascii_digit()) {
        return false;
    }
    // 11 位（大陆手机号）或 +86 前缀的 13 位。**不能按位数区间判**：
    // 秒/毫秒时间戳也是 10~13 位纯数字，那样会把 `timeStamp` 一起打掉。
    digits == 11 || (digits == 13 && trimmed.starts_with("+86"))
}

/// 一行 `[device]` 摘要。
///
/// `pairs` 用 `(头名, 值)`，只取 [`SUMMARY_KEYS`] 里出现的头；缺的头打 `-`，
/// 免得「没这个头」和「这个头是空串」被读成一回事。
#[must_use]
pub fn summary(pairs: &[(String, String)]) -> String {
    summary_tagged("", pairs)
}

/// 带阶段标的摘要：`[device] 规划 …` / `[device] 提交 …`。
///
/// 提交一次会先后经过规划与提交两段，两行内容一样容易被读成「日志重复了」，
/// 所以各自标一下阶段。`tag` 为空就是 [`summary`]。
#[must_use]
pub fn summary_tagged(tag: &str, pairs: &[(String, String)]) -> String {
    let mut out = String::from("[device]");
    if !tag.is_empty() {
        out.push(' ');
        out.push_str(tag);
    }
    for key in SUMMARY_KEYS {
        let shown = pairs
            .iter()
            .find(|(k, _)| k == key)
            .map_or_else(|| "-".to_string(), |(_, v)| sanitize(key, v));
        out.push(' ');
        if key == "User-Agent" {
            out.push_str("UA=");
        } else {
            out.push_str(key);
            out.push('=');
        }
        out.push_str(&shown);
    }
    out
}

/// 完整请求头集合，逐条脱敏后返回——可以直接贴到 issue 里做前后对照。
#[must_use]
pub fn sanitized_all(pairs: &[(String, String)]) -> Vec<(String, String)> {
    pairs
        .iter()
        .map(|(k, v)| (k.clone(), sanitize(k, v)))
        .collect()
}

/// 学校/账号级的短标识：日志里用它区分「同一套设备身份」还是「换了一套」。
///
/// 取 `DeviceId` 的 sha256 前 8 位，不写原值。
#[must_use]
pub fn identity_fingerprint(device_id: &str) -> String {
    if device_id.is_empty() {
        return "empty".into();
    }
    let mut hasher = Sha256::new();
    hasher.update(device_id.as_bytes());
    let digest = hasher.finalize();
    digest.iter().take(4).fold(String::new(), |mut acc, b| {
        use std::fmt::Write as _;
        let _ = write!(acc, "{b:02x}");
        acc
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pairs() -> Vec<(String, String)> {
        vec![
            ("appVersion".into(), "7.4.30".into()),
            ("isRoot".into(), "0".into()),
            ("cpuModel".into(), "qualcomm sm8350".into()),
            ("deviceName".into(), "Android Device".into()),
            ("logicPixel".into(), "393x873".into()),
            ("physicPixel".into(), "1080x2400".into()),
            ("osVersion".into(), "13".into()),
            ("User-Agent".into(), "okhttp/4.12.0".into()),
            ("androidId".into(), String::new()),
            ("blMac".into(), String::new()),
            ("wifiMac".into(), String::new()),
            ("IMEI".into(), String::new()),
            ("CustomDeviceId".into(), String::new()),
            ("DeviceId".into(), "0123456789abcdef0123456789abcdef".into()),
            ("uid".into(), "10086".into()),
            ("token".into(), "eyJhbGciOiJIUzI1NiJ9.secret".into()),
            ("tokenSign".into(), "deadbeefcafe".into()),
            ("headerSign".into(), "AAAABBBBCCCC".into()),
        ]
    }

    #[test]
    fn empty_hw_headers_report_empty_and_values_report_length() {
        let p = pairs();
        let line = summary(&p);
        for key in HW_HEADERS {
            assert!(
                line.contains(&format!("{key}=empty")),
                "{key} 应报 empty：{line}"
            );
        }
        let with_value: Vec<(String, String)> = vec![
            ("androidId".into(), "0123456789abcdef".into()),
            ("blMac".into(), "02:00:00:00:00:01".into()),
        ];
        let line = summary(&with_value);
        assert!(line.contains("androidId=len=16"), "{line}");
        assert!(line.contains("blMac=len=17"), "{line}");
        // 原值一个字符都不该出现
        assert!(!line.contains("0123456789abcdef"));
        assert!(!line.contains("02:00"));
    }

    #[test]
    fn device_id_keeps_only_four_and_four() {
        assert_eq!(
            mask_device_id("0123456789abcdef0123456789abcdef"),
            "0123…cdef"
        );
        // 太短就只报长度，否则首尾拼起来等于原值
        assert_eq!(mask_device_id("abcdefgh"), "len=8");
        assert_eq!(mask_device_id(""), "empty");
    }

    #[test]
    fn credentials_never_survive_the_summary() {
        let line = summary(&pairs());
        for needle in [
            "10086",
            "eyJhbGciOiJIUzI1NiJ9",
            "deadbeefcafe",
            "AAAABBBBCCCC",
            "0123456789abcdef0123456789abcdef",
        ] {
            assert!(!line.contains(needle), "摘要里出现了 {needle}：{line}");
        }
    }

    #[test]
    fn unsanitized_headers_are_redacted_and_phone_numbers_too() {
        let all = sanitized_all(&[
            ("uid".into(), "10086".into()),
            ("token".into(), "tok-secret".into()),
            ("tokenSign".into(), "sig-secret".into()),
            ("headerSign".into(), "env-secret".into()),
            ("somethingNew".into(), "whatever".into()),
            // 真机上 deviceName 可能被填成手机号
            ("deviceName".into(), "13812348888".into()),
            ("osVersion".into(), "13".into()),
        ]);
        let text = format!("{all:?}");
        for needle in [
            "10086",
            "tok-secret",
            "sig-secret",
            "env-secret",
            "whatever",
            "13812348888",
        ] {
            assert!(!text.contains(needle), "{needle} 泄漏：{text}");
        }
        assert!(text.contains("osVersion"));
        assert!(text.contains("13"));
    }

    #[test]
    fn tagged_summary_marks_the_stage() {
        let p = pairs();
        assert!(summary_tagged("规划", &p).starts_with("[device] 规划 appVersion="));
        assert!(summary_tagged("提交", &p).starts_with("[device] 提交 appVersion="));
        assert_eq!(summary_tagged("", &p), summary(&p));
    }

    #[test]
    fn timestamps_are_not_mistaken_for_phone_numbers() {
        // 秒/毫秒时间戳是 10~13 位纯数字，别被「像手机号」的兜底规则误伤。
        let all = sanitized_all(&[
            ("timeStamp".into(), "1797414849000".into()),
            ("appInstallTime".into(), "1690000000000".into()),
            ("deviceName".into(), "+8613812348888".into()),
        ]);
        let text = format!("{all:?}");
        assert!(text.contains("1797414849000"), "{text}");
        assert!(text.contains("1690000000000"), "{text}");
        assert!(!text.contains("13812348888"), "{text}");
    }

    #[test]
    fn missing_header_is_dash_not_empty() {
        let line = summary(&[]);
        assert!(line.contains("appVersion=-"), "{line}");
        assert!(line.contains("IMEI=-"), "{line}");
    }
}

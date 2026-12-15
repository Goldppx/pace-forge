#![allow(
    clippy::cast_precision_loss,
    reason = "公里/分钟是界面口径，值域远小于 2^53"
)]

//! 常用路线预设：把「同一所学校、同一条路线」的参数存下来复用。
//!
//! 需求来自两条：
//!
//! 1. 每晚跑的路线其实就那几条，每次重填距离/时长/道次/手绘轨迹是纯机械劳动；
//! 2. 连续多天跑同一条线，**同向**重合度会上去（`tracks` 的审计口径），而真人
//!    会来回换方向跑。所以预设自带「反向」：把手绘轨迹首尾倒过来，几何不变、
//!    方向相反。
//!
//! 存盘在 `<数据目录>/presets.json`，最多 [`MAX_PRESETS`] 条。手绘轨迹按
//! **BD-09** 存（与 [`crate::api::flow::RunParams::custom_path`] 同口径）：
//! 命令行直接喂给 [`RunParams`]，中间不再做坐标换算，避免「存的时候是 GCJ-02、
//! 用的时候当 BD-09」这类错位。
//!
//! [`RunParams`]: crate::api::flow::RunParams

use crate::api::session::{data_dir, ensure_dir};
use crate::error::{Error, ErrorKind};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// 最多存多少条预设。再多就不是「常用路线」而是路网备份了。
pub const MAX_PRESETS: usize = 50;

/// 单条预设的手绘控制点上限。真机一次规划也就几百个点，5000 足够兜住。
pub const MAX_PRESET_POINTS: usize = 5_000;

/// 一条路线预设。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Preset {
    /// 名字（唯一键，也是命令行里用的那个）。
    pub name: String,
    /// 目标里程（公里）。
    pub distance_km: f64,
    /// 目标时长（分钟）。
    pub duration_min: f64,
    /// `stadium` = 操场绕圈，`route` = 自由路线。
    #[serde(default = "default_mode")]
    pub mode: String,
    /// 道次（1~8，仅操场用）。
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lane: Option<i64>,
    /// 海拔区间（米），`None` 表示交给程序按地理高程推算。
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alt_min: Option<f64>,
    /// 海拔区间上界。
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alt_max: Option<f64>,
    /// 手绘轨迹（**BD-09** 经纬度对）；空表示交给规划器自动选路。
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub points: Vec<(f64, f64)>,
    /// 是否优先沿真实道路规划，默认 `true`。
    #[serde(default = "default_true")]
    pub prefer_roads: bool,
}

fn default_mode() -> String {
    "route".into()
}

fn default_true() -> bool {
    true
}

/// 预设文件：`<数据目录>/presets.json`。
#[must_use]
pub fn presets_path() -> PathBuf {
    data_dir().join("presets.json")
}

/// 同 [`presets_path`]，但目录由调用方指定（测试注入隔离目录用）。
fn presets_path_in(dir: &Path) -> PathBuf {
    dir.join("presets.json")
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct Store {
    #[serde(default)]
    presets: Vec<Preset>,
}

/// 读全部预设。文件不存在 = 空；损坏时返回错误而不是当成空库（否则下一次
/// 保存就把别人的预设整批覆盖掉）。
///
/// # Errors
///
/// 文件存在但读不动、或 JSON 不合法时返回 [`Error`]。
pub fn load_in(dir: &Path) -> Result<Vec<Preset>, Error> {
    let path = presets_path_in(dir);
    let text = match std::fs::read_to_string(&path) {
        Ok(t) => t,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => {
            return Err(ErrorKind::client(format!(
                "读预设失败 {}: {e}",
                path.display()
            )));
        }
    };
    let store: Store = serde_json::from_str(&text)
        .map_err(|e| ErrorKind::client(format!("预设文件不是合法 JSON {}: {e}", path.display())))?;
    Ok(store.presets)
}

/// 读全部预设（生产路径）。
///
/// # Errors
///
/// 同 [`load_in`]。
pub fn load() -> Result<Vec<Preset>, Error> {
    load_in(&data_dir())
}

/// 写全部预设（先校验，再原子落盘）。
///
/// # Errors
///
/// 任何一条不合法、或超过 [`MAX_PRESETS`] 条、或落盘失败时返回 [`Error`]。
pub fn save_in(dir: &Path, list: &[Preset]) -> Result<(), Error> {
    if list.len() > MAX_PRESETS {
        return Err(ErrorKind::client(format!(
            "预设最多 {MAX_PRESETS} 条，当前 {}",
            list.len()
        )));
    }
    let mut seen = std::collections::BTreeSet::new();
    for p in list {
        validate(p)?;
        if !seen.insert(p.name.as_str()) {
            return Err(ErrorKind::client(format!("预设名重复：{}", p.name)));
        }
    }
    ensure_dir(dir)?;
    let store = Store {
        presets: list.to_vec(),
    };
    let text = serde_json::to_string_pretty(&store)?;
    // 与账号库同一手法：先写临时文件再改名，写一半断电不会留下半份 JSON。
    let path = presets_path_in(dir);
    let tmp = dir.join(format!("presets.json.tmp{}", std::process::id()));
    std::fs::write(&tmp, text.as_bytes())?;
    std::fs::rename(&tmp, &path)?;
    Ok(())
}

/// 写全部预设（生产路径）。
///
/// # Errors
///
/// 同 [`save_in`]。
pub fn save(list: &[Preset]) -> Result<(), Error> {
    save_in(&data_dir(), list)
}

/// 校验一条预设：名字、里程、时长、道次、海拔与手绘点。
fn validate(p: &Preset) -> Result<(), Error> {
    let name = p.name.trim();
    if name.is_empty() {
        return Err(ErrorKind::client("预设名不能为空".into()));
    }
    if name.chars().count() > 32 {
        return Err(ErrorKind::client(format!("预设名最长 32 个字符：{name}")));
    }
    if !(0.5..=20.0).contains(&p.distance_km) {
        return Err(ErrorKind::client(format!(
            "预设「{name}」里程 {:.2} km 超出 0.5~20 km",
            p.distance_km
        )));
    }
    if !(5.0..=180.0).contains(&p.duration_min) {
        return Err(ErrorKind::client(format!(
            "预设「{name}」时长 {:.0} 分钟超出 5~180",
            p.duration_min
        )));
    }
    if p.mode != "route" && p.mode != "stadium" {
        return Err(ErrorKind::client(format!(
            "预设「{name}」mode 只能是 route 或 stadium，收到 {}",
            p.mode
        )));
    }
    if let Some(lane) = p.lane
        && !(1..=8).contains(&lane)
    {
        return Err(ErrorKind::client(format!(
            "预设「{name}」道次 {lane} 超出 1~8"
        )));
    }
    match (p.alt_min, p.alt_max) {
        (Some(lo), Some(hi)) if hi < lo => {
            return Err(ErrorKind::client(format!(
                "预设「{name}」海拔上界 {hi:.0} 低于下界 {lo:.0}"
            )));
        }
        (Some(v), _) | (_, Some(v)) if !(-500.0..=9000.0).contains(&v) => {
            return Err(ErrorKind::client(format!(
                "预设「{name}」海拔 {v:.0} m 不合理"
            )));
        }
        _ => {}
    }
    if p.points.len() > MAX_PRESET_POINTS {
        return Err(ErrorKind::client(format!(
            "预设「{name}」手绘点 {} 个，超过上限 {MAX_PRESET_POINTS}",
            p.points.len()
        )));
    }
    for (lat, lng) in &p.points {
        if !(-90.0..=90.0).contains(lat) || !(-180.0..=180.0).contains(lng) {
            return Err(ErrorKind::client(format!(
                "预设「{name}」手绘点 ({lat}, {lng}) 超出经纬度范围"
            )));
        }
    }
    Ok(())
}

/// 把手绘轨迹倒过来跑（几何不变、方向相反）。
///
/// 没有手绘点（自动选路）时返回 `false`：自动路线的方向由规划器定，
/// 这里不假装能控制它。
pub fn reverse_in_place(p: &mut Preset) -> bool {
    if p.points.len() < 2 {
        return false;
    }
    p.points.reverse();
    true
}

/// 按名字取一条。
#[must_use]
pub fn get<'a>(list: &'a [Preset], name: &str) -> Option<&'a Preset> {
    list.iter().find(|p| p.name == name)
}

/// 插入或覆盖一条，返回是否为覆盖。超过上限时报错。
///
/// # Errors
///
/// 新增会超过 [`MAX_PRESETS`] 条、或这条本身不合法时返回 [`Error`]。
pub fn upsert(list: &mut Vec<Preset>, preset: Preset) -> Result<bool, Error> {
    validate(&preset)?;
    if let Some(slot) = list.iter_mut().find(|p| p.name == preset.name) {
        *slot = preset;
        return Ok(true);
    }
    if list.len() >= MAX_PRESETS {
        return Err(ErrorKind::client(format!(
            "预设已满 {MAX_PRESETS} 条，先删几条"
        )));
    }
    list.push(preset);
    Ok(false)
}

/// 按名字删除，返回是否真的删了一条。
pub fn remove(list: &mut Vec<Preset>, name: &str) -> bool {
    let n = list.len();
    list.retain(|p| p.name != name);
    list.len() != n
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TestDir;

    fn sample(name: &str) -> Preset {
        Preset {
            name: name.into(),
            distance_km: 3.0,
            duration_min: 25.0,
            mode: "route".into(),
            lane: None,
            alt_min: Some(245.0),
            alt_max: Some(306.0),
            points: vec![(30.5, 104.0), (30.5001, 104.0), (30.5001, 104.0001)],
            prefer_roads: true,
        }
    }

    /// 存 → 读：字段原样回来，路径落在注入目录下。
    #[test]
    fn save_and_load_roundtrip() {
        let t = TestDir::new("presets-roundtrip");
        let dir = crate::api::session::data_dir_in(t.home());
        save_in(&dir, &[sample("操场")]).unwrap();
        let back = load_in(&dir).unwrap();
        assert_eq!(back.len(), 1);
        assert_eq!(back[0], sample("操场"));
        assert!(presets_path_in(&dir).exists());
    }

    /// 文件不存在 = 空库；文件坏掉要报错，不能静默当成空库（下一次保存会覆盖）。
    #[test]
    fn missing_file_is_empty_and_broken_file_is_an_error() {
        let t = TestDir::new("presets-broken");
        let dir = crate::api::session::data_dir_in(t.home());
        assert_eq!(load_in(&dir).unwrap(), Vec::new());

        ensure_dir(&dir).unwrap();
        std::fs::write(presets_path_in(&dir), b"{not json").unwrap();
        assert!(load_in(&dir).is_err());
    }

    /// 反向：点倒序、其余字段不动；没画点时如实返回 false。
    #[test]
    fn reverse_flips_points_only() {
        let mut p = sample("线");
        let before = p.points.clone();
        assert!(reverse_in_place(&mut p));
        let mut want = before.clone();
        want.reverse();
        assert_eq!(p.points, want);
        assert_eq!(p.distance_km, 3.0);

        let mut auto = sample("自动");
        auto.points.clear();
        assert!(!reverse_in_place(&mut auto));
    }

    /// 校验：名字空、里程/时长越界、道次越界、海拔反了、点超范围都要拒。
    #[test]
    fn validation_rejects_bad_values() {
        let mut p = sample("x");
        p.name = "  ".into();
        assert!(validate(&p).is_err());

        let mut p = sample("x");
        p.distance_km = 0.1;
        assert!(validate(&p).is_err());

        let mut p = sample("x");
        p.duration_min = 600.0;
        assert!(validate(&p).is_err());

        let mut p = sample("x");
        p.mode = "swim".into();
        assert!(validate(&p).is_err());

        let mut p = sample("x");
        p.lane = Some(9);
        assert!(validate(&p).is_err());

        let mut p = sample("x");
        p.alt_min = Some(300.0);
        p.alt_max = Some(200.0);
        assert!(validate(&p).is_err());

        let mut p = sample("x");
        p.points = vec![(200.0, 104.0)];
        assert!(validate(&p).is_err());
    }

    /// 同名覆盖算「已存在」，不同名到上限后拒绝新增。
    #[test]
    fn upsert_overwrites_and_respects_the_cap() {
        let mut list = Vec::new();
        assert!(!upsert(&mut list, sample("a")).unwrap());
        assert!(upsert(&mut list, sample("a")).unwrap());
        assert_eq!(list.len(), 1);

        let mut full: Vec<Preset> = (0..MAX_PRESETS).map(|i| sample(&format!("p{i}"))).collect();
        assert!(upsert(&mut full, sample("new")).is_err());
        assert!(remove(&mut full, "p0"));
        assert_eq!(full.len(), MAX_PRESETS - 1);
    }

    /// 重名与超量在落盘层也要挡：手改 JSON 塞两条同名进来不该静默通过。
    #[test]
    fn save_rejects_duplicates_and_oversize() {
        let t = TestDir::new("presets-dupes");
        let dir = crate::api::session::data_dir_in(t.home());
        assert!(save_in(&dir, &[sample("a"), sample("a")]).is_err());

        let many: Vec<Preset> = (0..=MAX_PRESETS)
            .map(|i| sample(&format!("p{i}")))
            .collect();
        assert!(save_in(&dir, &many).is_err());
    }
}

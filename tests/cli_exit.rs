#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    reason = "集成测试里的断言与夹具，失败就该 panic"
)]
//! 命令行退出码约定的端到端回归：起真实的二进制，看它退几。

// Integration tests panic on purpose; the workspace lints deny that only in production code.

use std::{fs, process::Command};

/// An empty data dir, so the command sees no saved session and never touches the network.
fn empty_data_dir(tag: &str) -> std::path::PathBuf {
    let directory = std::env::temp_dir().join(format!(
        "pace-forge-exit-{tag}-{}-{:016x}",
        std::process::id(),
        rand::random::<u64>(),
    ));
    fs::create_dir(&directory).unwrap();
    directory
}

fn run(args: &[&str], data_dir: &std::path::Path) -> (i32, String) {
    let output = Command::new(env!("CARGO_BIN_EXE_pace-forge"))
        .args(args)
        .env("PACE_FORGE_DATA_DIR", data_dir)
        .output()
        .unwrap();
    (
        output.status.code().expect("terminated by signal"),
        String::from_utf8_lossy(&output.stderr).into_owned(),
    )
}

/// Missing login is the `auth` category (4), not the catch-all 1, so scripts know to re-login.
#[test]
fn not_logged_in_exits_with_the_auth_code() {
    let (code, stderr) = run(&["semester"], &empty_data_dir("auth"));
    assert_eq!(code, 4, "{stderr}");
    assert!(stderr.contains("未登录"), "{stderr}");
}

/// A usage error keeps the conventional 2.
#[test]
fn usage_error_exits_with_two() {
    let (code, stderr) = run(&["no-such-subcommand"], &empty_data_dir("usage"));
    assert_eq!(code, 2, "{stderr}");
}

/// A bad `review` count must exit with an error instead of silently falling
/// back to the default 10 (same silent-fallback class as issue #23).
#[test]
fn review_invalid_count_exits_with_two() {
    let (code, stderr) = run(&["review", "abc"], &empty_data_dir("review"));
    assert_eq!(code, 2, "{stderr}");
    assert!(stderr.contains("不是整数"), "{stderr}");
}

/// `backup export` must not clobber an existing file without `--force`
/// (same contract as `export-records`, issue #23). The old code wrote
/// straight over the target before even asking for a passphrase.
#[test]
fn backup_export_refuses_existing_file_without_force() {
    let dir = empty_data_dir("backup-export");
    let target = dir.join("migrate.pfbackup");
    fs::write(&target, b"sentinel").unwrap();
    let (code, stderr) = run(&["backup", "export", target.to_str().unwrap()], &dir);
    assert_eq!(code, 2, "{stderr}");
    assert!(stderr.contains("已存在"), "{stderr}");
    assert_eq!(fs::read(&target).unwrap(), b"sentinel");
}

//! Watch a PC folder and emit ready events for outbound phone sync.

use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use parking_lot::Mutex;
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::mpsc;
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant, SystemTime};
use tauri::{AppHandle, Emitter};

const DEBOUNCE: Duration = Duration::from_millis(750);
const STABLE_CHECKS: u32 = 2;

#[derive(Default)]
pub struct FolderSyncState {
    inner: Mutex<Option<WatcherInner>>,
}

struct WatcherInner {
    _watcher: RecommendedWatcher,
    /// Kept so the watch root stays owned for the watcher lifetime.
    _root: PathBuf,
    stop: Arc<std::sync::atomic::AtomicBool>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderSyncReady {
    pub path: String,
    /// Flattened ledger key (`notes__2026__a.pdf`).
    pub relative_name: String,
    /// Real relative path with `/` (`notes/2026/a.pdf`).
    pub relative_path: String,
    pub size: u64,
    pub mtime_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncFileInfo {
    pub path: String,
    /// Flattened ledger key (`notes__2026__a.pdf`).
    pub relative_name: String,
    /// Real relative path with `/` (`notes/2026/a.pdf`).
    pub relative_path: String,
    pub size: u64,
    pub mtime_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncFilePayload {
    /// Basename only (`a.pdf`).
    pub name: String,
    pub mime_type: String,
    pub data_base64: String,
    pub size: u64,
    pub mtime_ms: u64,
    /// Flattened ledger key (`notes__2026__a.pdf`).
    pub relative_name: String,
    /// Real relative path with `/` (`notes/2026/a.pdf`).
    pub relative_path: String,
}

fn is_ignored_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    if name.starts_with('.') {
        return true;
    }
    // Two-way conflict copies stay local for review; never sync them back.
    if is_conflict_copy_name(name) {
        return true;
    }
    lower.ends_with(".tmp")
        || lower.ends_with(".temp")
        || lower.ends_with(".partial")
        || lower.ends_with(".crdownload")
        || lower.ends_with(".download")
        || name.ends_with('~')
        || lower == "thumbs.db"
        || lower == "desktop.ini"
}

fn path_segments(rel: &Path) -> Vec<String> {
    rel.components()
        .filter_map(|c| match c {
            Component::Normal(s) => Some(s.to_string_lossy().into_owned()),
            _ => None,
        })
        .collect()
}

fn flatten_relative(rel: &Path) -> String {
    path_segments(rel).join("__")
}

fn slash_relative(rel: &Path) -> String {
    path_segments(rel).join("/")
}

fn mtime_ms(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(SystemTime::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn resolve_under_root(root: &Path, path: &Path) -> Result<(PathBuf, PathBuf), String> {
    let root_can = fs::canonicalize(root).map_err(|e| format!("root: {e}"))?;
    let path_can = fs::canonicalize(path).map_err(|e| format!("path: {e}"))?;
    if !path_can.starts_with(&root_can) {
        return Err("path escapes sync root".into());
    }
    let rel = path_can
        .strip_prefix(&root_can)
        .map_err(|_| "path escapes sync root".to_string())?
        .to_path_buf();
    if rel.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err("path escapes sync root".into());
    }
    Ok((path_can, rel))
}

fn emit_ready(app: &AppHandle, root: &Path, path: &Path) {
    let Ok((abs, rel)) = resolve_under_root(root, path) else {
        return;
    };
    if !abs.is_file() {
        return;
    }
    let name = abs
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    if is_ignored_name(&name) {
        return;
    }
    let Ok(meta) = fs::metadata(&abs) else {
        return;
    };
    let relative_name = {
        let flat = flatten_relative(&rel);
        if flat.is_empty() {
            name.clone()
        } else {
            flat
        }
    };
    let relative_path = {
        let slash = slash_relative(&rel);
        if slash.is_empty() {
            name.clone()
        } else {
            slash
        }
    };
    let payload = FolderSyncReady {
        path: abs.to_string_lossy().to_string(),
        relative_name,
        relative_path,
        size: meta.len(),
        mtime_ms: mtime_ms(&meta),
    };
    let _ = app.emit("folder-sync-ready", payload);
}

pub fn start_watch(app: AppHandle, state: &FolderSyncState, dir: String) -> Result<String, String> {
    stop_watch(state);

    let root = PathBuf::from(dir.trim());
    if root.as_os_str().is_empty() {
        return Err("empty sync folder".into());
    }
    fs::create_dir_all(&root).map_err(|e| format!("create sync folder: {e}"))?;
    let root_can = fs::canonicalize(&root).map_err(|e| format!("canonicalize: {e}"))?;

    let (tx, rx) = mpsc::channel::<PathBuf>();
    let mut watcher =
        notify::recommended_watcher(move |res: Result<notify::Event, notify::Error>| {
            let Ok(event) = res else {
                return;
            };
            match event.kind {
                EventKind::Create(_) | EventKind::Modify(_) | EventKind::Any => {}
                _ => return,
            }
            for path in event.paths {
                let _ = tx.send(path);
            }
        })
        .map_err(|e| format!("watcher: {e}"))?;

    watcher
        .watch(&root_can, RecursiveMode::Recursive)
        .map_err(|e| format!("watch: {e}"))?;

    let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let stop_flag = stop.clone();
    let app_clone = app.clone();
    let root_for_thread = root_can.clone();

    thread::spawn(move || {
        let mut pending: HashMap<PathBuf, (u64, u32, Instant)> = HashMap::new();
        loop {
            if stop_flag.load(std::sync::atomic::Ordering::Relaxed) {
                break;
            }
            // Drain channel with timeout so we can re-check pending.
            match rx.recv_timeout(Duration::from_millis(200)) {
                Ok(path) => {
                    if path.is_file() {
                        pending
                            .entry(path)
                            .or_insert_with(|| (0, 0, Instant::now()));
                    }
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => break,
            }

            let now = Instant::now();
            let keys: Vec<PathBuf> = pending.keys().cloned().collect();
            let mut ready: Vec<PathBuf> = Vec::new();
            for path in keys {
                let Some(entry) = pending.get_mut(&path) else {
                    continue;
                };
                if now.duration_since(entry.2) < DEBOUNCE {
                    continue;
                }
                let Ok(meta) = fs::metadata(&path) else {
                    pending.remove(&path);
                    continue;
                };
                if !meta.is_file() {
                    pending.remove(&path);
                    continue;
                }
                let len = meta.len();
                if len == entry.0 {
                    entry.1 = entry.1.saturating_add(1);
                } else {
                    entry.0 = len;
                    entry.1 = 0;
                    entry.2 = now;
                }
                if entry.1 >= STABLE_CHECKS {
                    ready.push(path);
                }
            }
            for path in ready {
                pending.remove(&path);
                emit_ready(&app_clone, &root_for_thread, &path);
            }
        }
    });

    *state.inner.lock() = Some(WatcherInner {
        _watcher: watcher,
        _root: root_can.clone(),
        stop,
    });

    Ok(root_can.to_string_lossy().to_string())
}

pub fn stop_watch(state: &FolderSyncState) {
    if let Some(inner) = state.inner.lock().take() {
        inner.stop.store(true, std::sync::atomic::Ordering::Relaxed);
    }
}

pub fn list_files(dir: String) -> Result<Vec<SyncFileInfo>, String> {
    let root = PathBuf::from(dir.trim());
    if root.as_os_str().is_empty() {
        return Err("empty sync folder".into());
    }
    fs::create_dir_all(&root).map_err(|e| format!("create sync folder: {e}"))?;
    let root_can = fs::canonicalize(&root).map_err(|e| format!("canonicalize: {e}"))?;
    let mut out = Vec::new();
    collect_files(&root_can, &root_can, &mut out)?;
    out.sort_by(|a, b| a.relative_name.cmp(&b.relative_name));
    Ok(out)
}

fn collect_files(root: &Path, dir: &Path, out: &mut Vec<SyncFileInfo>) -> Result<(), String> {
    let entries = fs::read_dir(dir).map_err(|e| format!("read_dir: {e}"))?;
    for entry in entries {
        let entry = entry.map_err(|e| format!("entry: {e}"))?;
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        if is_ignored_name(&name) {
            continue;
        }
        let meta = entry.metadata().map_err(|e| format!("meta: {e}"))?;
        if meta.is_dir() {
            collect_files(root, &path, out)?;
            continue;
        }
        if !meta.is_file() {
            continue;
        }
        let rel = path
            .strip_prefix(root)
            .map_err(|_| "path escapes sync root".to_string())?;
        let relative_name = {
            let flat = flatten_relative(rel);
            if flat.is_empty() {
                name.clone()
            } else {
                flat
            }
        };
        let relative_path = {
            let slash = slash_relative(rel);
            if slash.is_empty() {
                name
            } else {
                slash
            }
        };
        out.push(SyncFileInfo {
            path: path.to_string_lossy().to_string(),
            relative_name,
            relative_path,
            size: meta.len(),
            mtime_ms: mtime_ms(&meta),
        });
    }
    Ok(())
}

pub fn read_file(path: String, root: String) -> Result<SyncFilePayload, String> {
    use base64::Engine;

    let root = PathBuf::from(root.trim());
    let path = PathBuf::from(path.trim());
    let (abs, rel) = resolve_under_root(&root, &path)?;
    if !abs.is_file() {
        return Err("not a file".into());
    }
    let name = abs
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "file.bin".into());
    if is_ignored_name(&name) {
        return Err("ignored file name".into());
    }
    let meta = fs::metadata(&abs).map_err(|e| format!("meta: {e}"))?;
    // Align with protocol MAX_CHUNKED_FILE_BYTES (100 MiB).
    const MAX_SYNC_FILE_BYTES: u64 = 100 * 1024 * 1024;
    if meta.len() > MAX_SYNC_FILE_BYTES {
        return Err(format!(
            "file too large ({} > {MAX_SYNC_FILE_BYTES})",
            meta.len()
        ));
    }
    let bytes = fs::read(&abs).map_err(|e| format!("read: {e}"))?;
    let mime = mime_guess::from_path(&abs)
        .first_or_octet_stream()
        .essence_str()
        .to_string();
    let relative_name = {
        let flat = flatten_relative(&rel);
        if flat.is_empty() {
            name.clone()
        } else {
            flat
        }
    };
    let relative_path = {
        let slash = slash_relative(&rel);
        if slash.is_empty() {
            name.clone()
        } else {
            slash
        }
    };
    Ok(SyncFilePayload {
        name,
        mime_type: mime,
        data_base64: base64::engine::general_purpose::STANDARD.encode(bytes),
        size: meta.len(),
        mtime_ms: mtime_ms(&meta),
        relative_name,
        relative_path,
    })
}

/// Pure two-way folder-sync rules (v1), mirroring
/// `packages/protocol/src/folderSync.ts`. Two-way is effective ONLY when
/// the local watch is on, the local user opted in, and the peer opted in.
/// Both-sided changes keep the original AND save a conflict copy;
/// deletions are never propagated.
#[allow(dead_code)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EffectiveFolderSyncMode {
    Off,
    OneWay,
    TwoWay,
}

#[allow(dead_code)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FolderSyncConsent {
    pub local_enabled: bool,
    pub local_two_way_enabled: bool,
    pub peer_two_way_enabled: bool,
}

#[allow(dead_code)]
pub fn resolve_folder_sync_mode(consent: &FolderSyncConsent) -> EffectiveFolderSyncMode {
    if !consent.local_enabled {
        return EffectiveFolderSyncMode::Off;
    }
    if consent.local_two_way_enabled && consent.peer_two_way_enabled {
        EffectiveFolderSyncMode::TwoWay
    } else {
        EffectiveFolderSyncMode::OneWay
    }
}

#[allow(dead_code)]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FolderSyncFileRef {
    pub size: u64,
    pub mtime_ms: u64,
    pub hash: Option<String>,
}

#[allow(dead_code)]
fn clean_hash(hash: Option<&str>) -> Option<String> {
    let clean = hash?.trim().to_ascii_lowercase();
    if clean.len() == 64 && clean.bytes().all(|b| b.is_ascii_hexdigit()) {
        Some(clean)
    } else {
        None
    }
}

#[allow(dead_code)]
pub fn folder_sync_refs_equal(a: &FolderSyncFileRef, b: &FolderSyncFileRef) -> bool {
    if let (Some(ha), Some(hb)) = (clean_hash(a.hash.as_deref()), clean_hash(b.hash.as_deref())) {
        return ha == hb;
    }
    a.size == b.size && a.mtime_ms == b.mtime_ms
}

#[allow(dead_code)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FolderSyncReceiveDecision {
    AcceptIncoming,
    AlreadyInSync,
    KeepLocal,
    Conflict,
    IgnoreDelete,
}

#[allow(dead_code)]
pub fn classify_folder_sync_receive(
    mode: EffectiveFolderSyncMode,
    baseline: Option<&FolderSyncFileRef>,
    local: Option<&FolderSyncFileRef>,
    incoming: Option<&FolderSyncFileRef>,
) -> FolderSyncReceiveDecision {
    let Some(incoming) = incoming else {
        // v1: deletions are never propagated, in any mode.
        return FolderSyncReceiveDecision::IgnoreDelete;
    };
    if mode != EffectiveFolderSyncMode::TwoWay {
        // Legacy one-way/off receivers keep the historical overwrite.
        return FolderSyncReceiveDecision::AcceptIncoming;
    }
    let Some(local) = local else {
        return FolderSyncReceiveDecision::AcceptIncoming;
    };
    if folder_sync_refs_equal(local, incoming) {
        return FolderSyncReceiveDecision::AlreadyInSync;
    }
    let Some(baseline) = baseline else {
        return FolderSyncReceiveDecision::Conflict;
    };
    if folder_sync_refs_equal(local, baseline) {
        return FolderSyncReceiveDecision::AcceptIncoming;
    }
    if folder_sync_refs_equal(incoming, baseline) {
        return FolderSyncReceiveDecision::KeepLocal;
    }
    FolderSyncReceiveDecision::Conflict
}

#[allow(dead_code)]
fn conflict_stamp(ts_ms: u64) -> String {
    if ts_ms == 0 {
        return "unknown-time".to_string();
    }
    // Civil-from-days (Howard Hinnant), UTC.
    let secs = ts_ms / 1000;
    let ms = ts_ms % 1000;
    let days = (secs / 86_400) as i64;
    let tod = secs % 86_400;
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };
    format!(
        "{year:04}{month:02}{day:02}T{hour:02}{min:02}{sec:02}{ms:03}",
        month = m,
        day = d,
        hour = tod / 3600,
        min = (tod % 3600) / 60,
        sec = tod % 60,
    )
}

#[allow(dead_code)]
fn conflict_hash_tag(hash: Option<&str>) -> String {
    if let Some(clean) = clean_hash(hash) {
        return clean[..8].to_string();
    }
    if let Some(hash) = hash {
        let alnum: String = hash
            .chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .take(8)
            .collect();
        if !alnum.is_empty() {
            return alnum;
        }
    }
    "incoming".to_string()
}

/// Conflict-copy path for a synced relative path, `/`-joined like the wire:
/// `notes/a.pdf` -> `notes/a.conflict-<stamp>-<hash8>.pdf`.
#[allow(dead_code)]
pub fn conflict_copy_relative_path(rel: &Path, ts_ms: u64, hash: Option<&str>) -> String {
    let segments = path_segments(rel);
    let mut segments = if segments.is_empty() {
        vec!["file.bin".to_string()]
    } else {
        segments
    };
    let base = segments.pop().unwrap_or_else(|| "file.bin".to_string());
    let marker = format!(
        ".conflict-{}-{}",
        conflict_stamp(ts_ms),
        conflict_hash_tag(hash)
    );
    let (stem, ext) = match base.rfind('.') {
        Some(dot) if dot > 0 => (base[..dot].to_string(), base[dot..].to_string()),
        _ => (base, String::new()),
    };
    // Keep the final segment within the protocol 200-char cap.
    let budget = 200usize
        .saturating_sub(marker.chars().count() + ext.chars().count())
        .max(1);
    let stem: String = stem.chars().take(budget).collect();
    segments.push(format!("{stem}{marker}{ext}"));
    segments.join("/")
}

pub fn is_conflict_copy_name(name: &str) -> bool {
    name.to_ascii_lowercase().contains(".conflict-")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn flatten_and_slash_relative() {
        let rel = Path::new("notes").join("2026").join("a.pdf");
        assert_eq!(flatten_relative(&rel), "notes__2026__a.pdf");
        assert_eq!(slash_relative(&rel), "notes/2026/a.pdf");
    }

    #[test]
    fn resolve_rejects_parent_escape() {
        let tmp =
            std::env::temp_dir().join(format!("invx-folder-sync-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();
        let nested = tmp.join("ok");
        fs::create_dir_all(&nested).unwrap();
        let file = nested.join("a.txt");
        fs::write(&file, b"hi").unwrap();
        assert!(resolve_under_root(&tmp, &file).is_ok());
        let escape = tmp.join("..").join("outside.txt");
        // canonicalize of a non-existent escape path fails, or escapes root.
        let _ = fs::write(
            tmp.join("..")
                .join(format!("invx-escape-{}", std::process::id())),
            b"x",
        );
        let result = resolve_under_root(&nested, &escape);
        assert!(result.is_err());
        let _ = fs::remove_dir_all(&tmp);
    }

    fn file_ref(size: u64, mtime_ms: u64, hash: Option<&str>) -> FolderSyncFileRef {
        FolderSyncFileRef {
            size,
            mtime_ms,
            hash: hash.map(str::to_string),
        }
    }

    #[test]
    fn two_way_requires_both_sides_opt_in() {
        let consent = |local_enabled, local_two_way_enabled, peer_two_way_enabled| {
            resolve_folder_sync_mode(&FolderSyncConsent {
                local_enabled,
                local_two_way_enabled,
                peer_two_way_enabled,
            })
        };
        assert_eq!(consent(true, true, true), EffectiveFolderSyncMode::TwoWay);
        assert_eq!(consent(true, true, false), EffectiveFolderSyncMode::OneWay);
        assert_eq!(consent(true, false, true), EffectiveFolderSyncMode::OneWay);
        assert_eq!(consent(true, false, false), EffectiveFolderSyncMode::OneWay);
        assert_eq!(consent(false, true, true), EffectiveFolderSyncMode::Off);
    }

    #[test]
    fn both_sides_changed_is_conflict_only_change_fast_forwards() {
        let base = file_ref(10, 100, Some(&"a".repeat(64)));
        let local = file_ref(11, 200, Some(&"b".repeat(64)));
        let remote = file_ref(12, 300, Some(&"c".repeat(64)));
        let two_way = EffectiveFolderSyncMode::TwoWay;
        assert_eq!(
            classify_folder_sync_receive(two_way, Some(&base), Some(&base), Some(&remote)),
            FolderSyncReceiveDecision::AcceptIncoming
        );
        assert_eq!(
            classify_folder_sync_receive(two_way, Some(&base), Some(&local), Some(&base)),
            FolderSyncReceiveDecision::KeepLocal
        );
        assert_eq!(
            classify_folder_sync_receive(two_way, Some(&base), Some(&local), Some(&remote)),
            FolderSyncReceiveDecision::Conflict
        );
        assert_eq!(
            classify_folder_sync_receive(two_way, Some(&base), Some(&remote), Some(&remote)),
            FolderSyncReceiveDecision::AlreadyInSync
        );
        assert_eq!(
            classify_folder_sync_receive(two_way, None, Some(&local), Some(&remote)),
            FolderSyncReceiveDecision::Conflict
        );
        assert_eq!(
            classify_folder_sync_receive(two_way, Some(&base), None, Some(&remote)),
            FolderSyncReceiveDecision::AcceptIncoming
        );
    }

    #[test]
    fn one_way_keeps_legacy_overwrite_and_deletions_never_propagate() {
        let base = file_ref(10, 100, None);
        let local = file_ref(11, 200, None);
        let remote = file_ref(12, 300, None);
        for mode in [
            EffectiveFolderSyncMode::OneWay,
            EffectiveFolderSyncMode::Off,
        ] {
            assert_eq!(
                classify_folder_sync_receive(mode, Some(&base), Some(&local), Some(&remote)),
                FolderSyncReceiveDecision::AcceptIncoming
            );
        }
        for mode in [
            EffectiveFolderSyncMode::TwoWay,
            EffectiveFolderSyncMode::OneWay,
            EffectiveFolderSyncMode::Off,
        ] {
            assert_eq!(
                classify_folder_sync_receive(mode, Some(&base), Some(&local), None),
                FolderSyncReceiveDecision::IgnoreDelete
            );
        }
    }

    #[test]
    fn refs_equal_prefers_hash_then_size_mtime() {
        let a = file_ref(1, 1, Some(&"a".repeat(64)));
        let same_hash = file_ref(999, 999, Some(&"A".repeat(64)));
        let same_shape = file_ref(1, 1, Some(&"b".repeat(64)));
        assert!(folder_sync_refs_equal(&a, &same_hash));
        assert!(!folder_sync_refs_equal(&a, &same_shape));
        assert!(folder_sync_refs_equal(
            &file_ref(10, 100, None),
            &file_ref(10, 100, Some(&"c".repeat(64)))
        ));
    }

    #[test]
    fn conflict_copy_path_is_unique_and_keeps_extension() {
        // 2026-12-31T10:16:00Z
        let ts = 1_798_712_160_000u64;
        let rel = Path::new("notes").join("a.pdf");
        let first = conflict_copy_relative_path(&rel, ts, Some(&"b".repeat(64)));
        let later = conflict_copy_relative_path(&rel, ts + 1000, Some(&"b".repeat(64)));
        let other_hash = conflict_copy_relative_path(&rel, ts, Some(&"c".repeat(64)));
        assert_eq!(first, "notes/a.conflict-20261231T101600000-bbbbbbbb.pdf");
        assert_ne!(first, later);
        assert_ne!(first, other_hash);
        assert!(is_conflict_copy_name(&first));
        assert!(is_ignored_name(
            "a.conflict-20261231T101600000-bbbbbbbb.pdf"
        ));
        assert!(!is_conflict_copy_name("conflicted.pdf"));
    }

    #[test]
    fn conflict_copy_path_handles_no_extension_and_long_names() {
        let ts = 1_798_712_160_000u64;
        assert_eq!(
            conflict_copy_relative_path(Path::new("README"), ts, None),
            "README.conflict-20261231T101600000-incoming"
        );
        let long = format!("{}.pdf", "x".repeat(190));
        let out = conflict_copy_relative_path(Path::new(&long), ts, Some(&"b".repeat(64)));
        let base = out.rsplit('/').next().unwrap_or("");
        assert!(base.chars().count() <= 200);
        assert!(base.ends_with(".pdf"));
    }
}

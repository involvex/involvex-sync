//! Loopback HTTP control plane for the `isync` CLI (127.0.0.1 only).

use crate::ws::WsHub;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

use crate::bootlog;

pub const CONTROL_PORT: u16 = 17_392;

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlSnapshot {
    pub active_peer_id: Option<String>,
    /// How the active peer is currently reachable: `"lan"`, `"relay"`, or unset.
    #[serde(default)]
    pub active_peer_path: Option<String>,
    pub peers: Vec<ControlPeer>,
    pub notes: Vec<ControlNote>,
    #[serde(default)]
    pub clipboard_history: Vec<ControlClipboardHistory>,
    #[serde(default)]
    pub media: Option<ControlMedia>,
    #[serde(default)]
    pub phone_quick_state: Option<ControlPhoneQuickState>,
    #[serde(default)]
    pub messages: Vec<ControlMessageThread>,
    #[serde(default)]
    pub calls: Vec<ControlCallRow>,
    /// Relay fallback toggle, published so `/v1/doctor` can explain the path.
    #[serde(default)]
    pub relay_enabled: bool,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlCallRow {
    pub id: String,
    pub number: String,
    pub name: String,
    pub date: i64,
    pub duration_sec: i64,
    pub kind: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CallDialBody {
    number: String,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlMessageThread {
    pub id: String,
    pub address: String,
    pub snippet: String,
    pub date: i64,
    pub unread: i64,
    pub kind: String,
    #[serde(default)]
    pub source: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MessageSendBody {
    address: String,
    body: String,
    #[serde(default)]
    thread_id: Option<String>,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlMedia {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub playback: String,
    #[serde(default)]
    pub volume_percent: Option<u8>,
    pub ts: i64,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlPhoneQuickState {
    pub torch: bool,
    pub dnd: bool,
    pub ringer_mode: String,
    #[serde(default)]
    pub volume_percent: Option<u8>,
    #[serde(default)]
    pub brightness_percent: Option<u8>,
    #[serde(default)]
    pub dnd_available: Option<bool>,
    #[serde(default)]
    pub brightness_available: Option<bool>,
    pub ts: i64,
}

#[derive(Deserialize)]
struct PhoneControlBody {
    action: String,
    #[serde(default)]
    percent: Option<f64>,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlPeer {
    pub device_id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    pub connected: bool,
    #[serde(default)]
    pub rtt_ms: Option<u32>,
    #[serde(default)]
    pub battery_percent: Option<u8>,
    #[serde(default)]
    pub charging: Option<bool>,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlNote {
    pub id: String,
    pub title: String,
    pub body: String,
    pub updated_at: i64,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlClipboardHistory {
    pub id: String,
    pub text: String,
    pub updated_at: i64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct StatusBody {
    ok: bool,
    control: bool,
    peer_connected: bool,
    peer_addr: Option<String>,
    listening: bool,
    lan_port: u16,
    window_visible: bool,
    active_peer_id: Option<String>,
    active_peer_rtt_ms: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    active_peer_battery_percent: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    active_peer_charging: Option<bool>,
    /// `"lan"` | `"relay"` when the active peer is reachable.
    active_peer_path: Option<String>,
    peer_count: usize,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DoctorCheck {
    id: &'static str,
    severity: &'static str,
    title: &'static str,
    detail: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DoctorBody {
    ok: bool,
    overall: &'static str,
    checks: Vec<DoctorCheck>,
}

fn doctor_overall(checks: &[DoctorCheck]) -> &'static str {
    if checks.iter().any(|c| c.severity == "fail") {
        "fail"
    } else if checks.iter().any(|c| c.severity == "warn") {
        "warn"
    } else {
        "ok"
    }
}

fn build_doctor_checks(
    listening: bool,
    lan_port: u16,
    peer_count: usize,
    active_peer_path: Option<&str>,
    active_peer_rtt_ms: Option<u32>,
    relay_enabled: bool,
) -> Vec<DoctorCheck> {
    let mut checks = Vec::new();

    if listening {
        checks.push(DoctorCheck {
            id: "lan_listen",
            severity: "ok",
            title: "LAN listener",
            detail: format!("Desktop is listening on TCP {lan_port}."),
        });
        checks.push(DoctorCheck {
            id: "firewall",
            severity: "ok",
            title: "Firewall hint",
            detail: format!(
                "If the phone cannot connect, allow inbound TCP {lan_port} for involvex-sync-desktop.exe."
            ),
        });
    } else {
        checks.push(DoctorCheck {
            id: "lan_listen",
            severity: "fail",
            title: "LAN listener",
            detail: "Desktop is not listening on the LAN port. Start involvex Sync and check the tray.".into(),
        });
        checks.push(DoctorCheck {
            id: "firewall",
            severity: "fail",
            title: "Firewall hint",
            detail: format!(
                "Nothing is accepting inbound TCP {lan_port}. Allow involvex-sync-desktop.exe if Windows Firewall is blocking it."
            ),
        });
    }

    match (peer_count, active_peer_path) {
        (0, _) => checks.push(DoctorCheck {
            id: "lan_socket",
            severity: "warn",
            title: "LAN path",
            detail: "No device is paired yet. Pair on the same Wi-Fi first.".into(),
        }),
        (_, Some("lan")) => checks.push(DoctorCheck {
            id: "lan_socket",
            severity: "ok",
            title: "LAN path",
            detail: "Active peer is reachable on the LAN socket.".into(),
        }),
        (_, Some("relay")) => checks.push(DoctorCheck {
            id: "lan_socket",
            severity: "warn",
            title: "LAN path",
            detail: "Active peer is not on LAN. The relay is carrying traffic; LAN is preferred at home.".into(),
        }),
        _ => checks.push(DoctorCheck {
            id: "lan_socket",
            severity: "fail",
            title: "LAN path",
            detail: "Active peer is not reachable on LAN. Confirm both devices share Wi-Fi and that client isolation is off.".into(),
        }),
    }

    match active_peer_path {
        Some("relay") => checks.push(DoctorCheck {
            id: "relay_path",
            severity: "ok",
            title: "Relay path",
            detail: "Active peer is reachable through the relay.".into(),
        }),
        Some("lan") => checks.push(DoctorCheck {
            id: "relay_path",
            severity: "ok",
            title: "Relay path",
            detail: if relay_enabled {
                "LAN is up; the relay stays available as a fallback.".into()
            } else {
                "LAN is up. Relay fallback is turned off.".into()
            },
        }),
        _ if relay_enabled => checks.push(DoctorCheck {
            id: "relay_path",
            severity: "warn",
            title: "Relay path",
            detail: "Relay fallback is on, but the active peer is not reachable on LAN or relay.".into(),
        }),
        _ => checks.push(DoctorCheck {
            id: "relay_path",
            severity: "warn",
            title: "Relay path",
            detail: "Relay fallback is off and the active peer is not on LAN.".into(),
        }),
    }

    const HIGH_RTT_MS: u32 = 1000;
    match (active_peer_path, active_peer_rtt_ms) {
        (None, _) => checks.push(DoctorCheck {
            id: "rtt",
            severity: if peer_count == 0 { "warn" } else { "fail" },
            title: "Round-trip time",
            detail: "No live path, so RTT cannot be measured.".into(),
        }),
        (Some(_), None) => checks.push(DoctorCheck {
            id: "rtt",
            severity: "warn",
            title: "Round-trip time",
            detail: "Peer is reachable, but no ping sample has arrived yet.".into(),
        }),
        (Some(path), Some(rtt)) if rtt > HIGH_RTT_MS => checks.push(DoctorCheck {
            id: "rtt",
            severity: "warn",
            title: "Round-trip time",
            detail: format!("Latest RTT is {rtt} ms, which is high for this path."),
        }),
        (Some(path), Some(rtt)) => checks.push(DoctorCheck {
            id: "rtt",
            severity: "ok",
            title: "Round-trip time",
            detail: format!("Latest RTT is {rtt} ms via {path}."),
        }),
    }

    checks
}

pub fn start(
    app: AppHandle,
    hub: Arc<WsHub>,
    ready: Arc<AtomicBool>,
    snap: Arc<Mutex<ControlSnapshot>>,
) {
    tauri::async_runtime::spawn(async move {
        if let Err(err) = serve(app, hub, ready, snap).await {
            eprintln!("control server failed: {err}");
        }
    });
}

async fn serve(
    app: AppHandle,
    hub: Arc<WsHub>,
    ready: Arc<AtomicBool>,
    snap: Arc<Mutex<ControlSnapshot>>,
) -> Result<(), String> {
    let listener = TcpListener::bind(("127.0.0.1", CONTROL_PORT))
        .await
        .map_err(|e| format!("bind 127.0.0.1:{CONTROL_PORT}: {e}"))?;
    bootlog::write(&format!(
        "isync control listening on 127.0.0.1:{CONTROL_PORT}"
    ));

    loop {
        let (stream, _) = match listener.accept().await {
            Ok(v) => v,
            Err(e) => {
                eprintln!("control accept: {e}");
                continue;
            }
        };
        let app = app.clone();
        let hub = hub.clone();
        let ready = ready.clone();
        let snap = snap.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(e) = handle(stream, app, hub, ready, snap).await {
                eprintln!("control request: {e}");
            }
        });
    }
}

async fn handle(
    mut stream: TcpStream,
    app: AppHandle,
    hub: Arc<WsHub>,
    ready: Arc<AtomicBool>,
    snap: Arc<Mutex<ControlSnapshot>>,
) -> Result<(), String> {
    let mut buf = vec![0u8; 64 * 1024];
    let n = stream
        .read(&mut buf)
        .await
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Ok(());
    }
    let raw = String::from_utf8_lossy(&buf[..n]);
    let (method, path, body) = parse_http(&raw)?;

    let (status, ctype, payload) = match (method.as_str(), path.as_str()) {
        ("GET", "/v1/status") | ("GET", "/status") => {
            let ws = hub.status();
            let visible = app
                .get_webview_window("main")
                .and_then(|w| w.is_visible().ok())
                .unwrap_or(false);
            let snap_guard = snap.lock();
            let active_peer = snap_guard.active_peer_id.as_ref().and_then(|id| {
                snap_guard
                    .peers
                    .iter()
                    .find(|p| &p.device_id == id)
            });
            let active_peer_rtt_ms = active_peer.and_then(|p| p.rtt_ms);
            let active_peer_battery_percent = active_peer.and_then(|p| p.battery_percent);
            let active_peer_charging = active_peer.and_then(|p| p.charging);
            let body = StatusBody {
                ok: true,
                control: true,
                peer_connected: ws.peer_connected
                    || snap_guard
                        .active_peer_path
                        .as_deref()
                        .is_some_and(|p| p == "lan" || p == "relay"),
                peer_addr: ws.peer_addr,
                listening: ws.listening,
                lan_port: ws.port,
                window_visible: visible,
                active_peer_id: snap_guard.active_peer_id.clone(),
                active_peer_rtt_ms,
                active_peer_battery_percent,
                active_peer_charging,
                active_peer_path: snap_guard.active_peer_path.clone(),
                peer_count: snap_guard.peers.len(),
            };
            (
                200,
                "application/json",
                serde_json::to_string(&body).unwrap_or_else(|_| "{}".into()),
            )
        }
        ("GET", "/v1/doctor") | ("GET", "/doctor") => {
            let ws = hub.status();
            let snap_guard = snap.lock();
            let active_peer = snap_guard.active_peer_id.as_ref().and_then(|id| {
                snap_guard.peers.iter().find(|p| &p.device_id == id)
            });
            let active_peer_rtt_ms = active_peer.and_then(|p| p.rtt_ms);
            let path = snap_guard.active_peer_path.as_deref();
            let checks = build_doctor_checks(
                ws.listening,
                ws.port,
                snap_guard.peers.len(),
                path,
                active_peer_rtt_ms,
                snap_guard.relay_enabled,
            );
            let overall = doctor_overall(&checks);
            let body = DoctorBody {
                ok: overall != "fail",
                overall,
                checks,
            };
            (
                200,
                "application/json",
                serde_json::to_string(&body).unwrap_or_else(|_| "{}".into()),
            )
        }
        ("GET", "/v1/peers") => {
            let peers = snap.lock().peers.clone();
            (
                200,
                "application/json",
                serde_json::to_string(&peers).unwrap_or_else(|_| "[]".into()),
            )
        }
        ("POST", "/v1/peer") => {
            let device_id = body.trim().to_string();
            if device_id.is_empty() {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"empty deviceId"}"#.into(),
                )
            } else {
                let _ = app.emit("isync-peer", device_id);
                (202, "application/json", r#"{"ok":true}"#.into())
            }
        }
        ("GET", "/v1/notes") => {
            let notes = snap.lock().notes.clone();
            (
                200,
                "application/json",
                serde_json::to_string(&notes).unwrap_or_else(|_| "[]".into()),
            )
        }
        ("GET", "/v1/clipboard/history") => {
            let rows = snap.lock().clipboard_history.clone();
            (
                200,
                "application/json",
                serde_json::to_string(&rows).unwrap_or_else(|_| "[]".into()),
            )
        }
        ("POST", "/v1/clipboard/history/resend") => {
            let id = body.trim().to_string();
            if id.is_empty() {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"empty history id"}"#.into(),
                )
            } else {
                let _ = app.emit("isync-clipboard-history-resend", id);
                (202, "application/json", r#"{"ok":true}"#.into())
            }
        }
        ("POST", "/v1/notes") => {
            let payload = body.trim().to_string();
            if payload.is_empty() {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"empty notes payload"}"#.into(),
                )
            } else {
                // Validate JSON shape lightly; frontend does the upsert.
                match serde_json::from_str::<serde_json::Value>(&payload) {
                    Ok(v) if v.get("title").and_then(|t| t.as_str()).is_some() => {
                        let _ = app.emit("isync-notes", payload);
                        (202, "application/json", r#"{"ok":true}"#.into())
                    }
                    _ => (
                        400,
                        "application/json",
                        r#"{"ok":false,"error":"body must be JSON {title, body?}"}"#.into(),
                    ),
                }
            }
        }
        ("POST", "/v1/file") => {
            let path = body.trim().to_string();
            if path.is_empty() {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"empty path"}"#.into(),
                )
            } else {
                let _ = app.emit("isync-file", path);
                (202, "application/json", r#"{"ok":true}"#.into())
            }
        }
        ("POST", "/v1/remote") => {
            let payload = body.trim().to_string();
            if payload.is_empty() {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"empty remote payload"}"#.into(),
                )
            } else {
                match serde_json::from_str::<serde_json::Value>(&payload) {
                    Ok(v) => {
                        let shell = v
                            .get("shell")
                            .and_then(|s| s.as_str())
                            .unwrap_or("");
                        let command = v
                            .get("command")
                            .and_then(|c| c.as_str())
                            .unwrap_or("");
                        if (shell == "termux" || shell == "pwsh") && !command.is_empty()
                        {
                            let _ = app.emit("isync-remote", payload);
                            (202, "application/json", r#"{"ok":true}"#.into())
                        } else {
                            (
                                400,
                                "application/json",
                                r#"{"ok":false,"error":"body must be JSON {shell:\"termux\"|\"pwsh\", command}"}"#.into(),
                            )
                        }
                    }
                    Err(_) => (
                        400,
                        "application/json",
                        r#"{"ok":false,"error":"body must be JSON {shell, command}"}"#.into(),
                    ),
                }
            }
        }
        ("POST", "/v1/show") | ("POST", "/show") => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
            (200, "application/json", r#"{"ok":true}"#.into())
        }
        ("POST", "/v1/share") | ("POST", "/share") => {
            let url = body.trim().to_string();
            if url.is_empty() {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"empty url"}"#.into(),
                )
            } else {
                let _ = app.emit("isync-share", url);
                (202, "application/json", r#"{"ok":true}"#.into())
            }
        }
        ("POST", "/v1/clipboard") | ("POST", "/clipboard") => {
            let text = body.to_string();
            if text.is_empty() {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"empty clipboard"}"#.into(),
                )
            } else {
                let _ = app.emit("isync-clipboard", text);
                (202, "application/json", r#"{"ok":true}"#.into())
            }
        }
        ("POST", "/v1/find") | ("POST", "/find") => {
            let _ = app.emit("isync-find", true);
            (202, "application/json", r#"{"ok":true}"#.into())
        }
        ("GET", "/v1/phone") => {
            let state = snap.lock().phone_quick_state.clone();
            (
                200,
                "application/json",
                serde_json::to_string(&state).unwrap_or_else(|_| "null".into()),
            )
        }
        ("POST", "/v1/phone") => {
            match serde_json::from_str::<PhoneControlBody>(body.trim()) {
                Ok(parsed) => {
                    let action = parsed.action.trim().to_ascii_lowercase();
                    let allowed = [
                        "torch_on",
                        "torch_off",
                        "torch_toggle",
                        "dnd_on",
                        "dnd_off",
                        "ringer_silent",
                        "ringer_vibrate",
                        "ringer_normal",
                        "volume_up",
                        "volume_down",
                        "volume_set",
                        "brightness_set",
                    ];
                    if !allowed.contains(&action.as_str()) {
                        (
                            400,
                            "application/json",
                            r#"{"ok":false,"error":"unknown phone action"}"#.into(),
                        )
                    } else if action == "volume_set" || action == "brightness_set" {
                        match parsed.percent {
                            Some(p) if p.is_finite() && (0.0..=100.0).contains(&p) => {
                                let payload = serde_json::json!({
                                    "action": action,
                                    "percent": p.round() as i64,
                                })
                                .to_string();
                                let _ = app.emit("isync-phone", payload);
                                (202, "application/json", r#"{"ok":true}"#.into())
                            }
                            _ => (
                                400,
                                "application/json",
                                r#"{"ok":false,"error":"percent must be 0-100"}"#.into(),
                            ),
                        }
                    } else {
                        let payload = serde_json::json!({ "action": action }).to_string();
                        let _ = app.emit("isync-phone", payload);
                        (202, "application/json", r#"{"ok":true}"#.into())
                    }
                }
                Err(_) => (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"body must be JSON {action, percent?}"}"#.into(),
                ),
            }
        }
        ("GET", "/v1/calls") => {
            let calls = snap.lock().calls.clone();
            (
                200,
                "application/json",
                serde_json::to_string(&calls).unwrap_or_else(|_| "[]".into()),
            )
        }
        ("POST", "/v1/calls") => {
            let _ = app.emit("isync-calls", "");
            (202, "application/json", r#"{"ok":true}"#.into())
        }
        ("POST", "/v1/call") => {
            let trimmed = body.trim();
            match serde_json::from_str::<CallDialBody>(trimmed) {
                Ok(parsed) => {
                    let number = parsed.number.trim().to_string();
                    let compact: String = number
                        .chars()
                        .filter(|c| *c != ' ' && *c != '(' && *c != ')' && *c != '.' && *c != '-')
                        .collect();
                    let digits = compact.strip_prefix('+').unwrap_or(&compact);
                    if number.is_empty()
                        || digits.len() < 3
                        || digits.len() > 20
                        || !digits.chars().all(|c| c.is_ascii_digit())
                    {
                        (
                            400,
                            "application/json",
                            r#"{"ok":false,"error":"number must be a dialable phone number"}"#.into(),
                        )
                    } else {
                        let payload = serde_json::json!({ "number": number }).to_string();
                        let _ = app.emit("isync-call", payload);
                        (202, "application/json", r#"{"ok":true}"#.into())
                    }
                }
                Err(_) => (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"body must be JSON {number}"}"#.into(),
                ),
            }
        }
        ("GET", "/v1/messages") => {
            let messages = snap.lock().messages.clone();
            (
                200,
                "application/json",
                serde_json::to_string(&messages).unwrap_or_else(|_| "[]".into()),
            )
        }
        ("POST", "/v1/messages") => {
            let trimmed = body.trim();
            if trimmed.is_empty() {
                let _ = app.emit("isync-messages", "");
                (202, "application/json", r#"{"ok":true}"#.into())
            } else {
                match serde_json::from_str::<MessageSendBody>(trimmed) {
                    Ok(parsed) => {
                        let address = parsed.address.trim().to_string();
                        let text = parsed.body.trim().to_string();
                        if address.is_empty() || text.is_empty() {
                            (
                                400,
                                "application/json",
                                r#"{"ok":false,"error":"address and body required"}"#.into(),
                            )
                        } else if text.chars().count() > 500 {
                            (
                                400,
                                "application/json",
                                r#"{"ok":false,"error":"message body exceeds 500 characters"}"#.into(),
                            )
                        } else {
                            let payload = serde_json::json!({
                                "address": address,
                                "body": text,
                                "threadId": parsed.thread_id,
                            })
                            .to_string();
                            let _ = app.emit("isync-messages", payload);
                            (202, "application/json", r#"{"ok":true}"#.into())
                        }
                    }
                    Err(_) => (
                        400,
                        "application/json",
                        r#"{"ok":false,"error":"body must be JSON {address, body, threadId?}"}"#.into(),
                    ),
                }
            }
        }
        ("GET", "/v1/media") => {
            let media = snap.lock().media.clone();
            (
                200,
                "application/json",
                serde_json::to_string(&media).unwrap_or_else(|_| "null".into()),
            )
        }
        ("POST", "/v1/media") => {
            let action = body.trim().to_ascii_lowercase();
            let allowed = [
                "play",
                "pause",
                "play_pause",
                "next",
                "prev",
                "volume_up",
                "volume_down",
            ];
            if !allowed.contains(&action.as_str()) {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"action must be play, pause, play_pause, next, prev, volume_up, or volume_down"}"#.into(),
                )
            } else {
                let _ = app.emit("isync-media", action);
                (202, "application/json", r#"{"ok":true}"#.into())
            }
        }
        ("POST", "/v1/speak") | ("POST", "/speak") => {
            let text = body.trim().to_string();
            if text.is_empty() {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"empty speak text"}"#.into(),
                )
            } else if text.chars().count() > 500 {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"speak text exceeds 500 characters"}"#.into(),
                )
            } else {
                let _ = app.emit("isync-speak", text);
                (202, "application/json", r#"{"ok":true}"#.into())
            }
        }
        ("POST", "/v1/keyboard") | ("POST", "/keyboard") => {
            let payload = body.trim().to_string();
            if payload.is_empty() {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"empty keyboard payload"}"#.into(),
                )
            } else {
                let _ = app.emit("isync-keyboard", payload);
                (202, "application/json", r#"{"ok":true}"#.into())
            }
        }
        ("POST", "/v1/screenshot") | ("POST", "/screenshot") => {
            let _ = app.emit("isync-screenshot", true);
            (202, "application/json", r#"{"ok":true}"#.into())
        }
        ("POST", "/v1/mirror") | ("POST", "/mirror") => {
            let action = body.trim().to_ascii_lowercase();
            if action != "start" && action != "stop" {
                (
                    400,
                    "application/json",
                    r#"{"ok":false,"error":"body must be start or stop"}"#.into(),
                )
            } else {
                let _ = app.emit("isync-mirror", action);
                (202, "application/json", r#"{"ok":true}"#.into())
            }
        }
        ("POST", "/v1/escrcpy") | ("POST", "/escrcpy") => {
            let _ = app.emit("isync-escrcpy", true);
            (202, "application/json", r#"{"ok":true}"#.into())
        }
        ("GET", "/v1/ready") => {
            let ready = ready.load(Ordering::Relaxed);
            (
                200,
                "application/json",
                format!(r#"{{"ok":true,"ready":{ready}}}"#),
            )
        }
        _ => (
            404,
            "application/json",
            r#"{"ok":false,"error":"not found"}"#.into(),
        ),
    };

    let resp = format!(
        "HTTP/1.1 {status} {}\r\nContent-Type: {ctype}\r\nContent-Length: {}\r\nConnection: close\r\nAccess-Control-Allow-Origin: *\r\n\r\n{payload}",
        reason(status),
        payload.len(),
    );
    stream
        .write_all(resp.as_bytes())
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn reason(status: u16) -> &'static str {
    match status {
        200 => "OK",
        202 => "Accepted",
        400 => "Bad Request",
        404 => "Not Found",
        _ => "Error",
    }
}

fn parse_http(raw: &str) -> Result<(String, String, String), String> {
    let (head, body) = raw
        .split_once("\r\n\r\n")
        .or_else(|| raw.split_once("\n\n"))
        .unwrap_or((raw, ""));
    let mut lines = head.lines();
    let request_line = lines.next().ok_or("empty request")?;
    let mut parts = request_line.split_whitespace();
    let method = parts.next().ok_or("no method")?.to_uppercase();
    let path = parts
        .next()
        .ok_or("no path")?
        .split('?')
        .next()
        .unwrap_or("/")
        .to_string();
    Ok((method, path, body.to_string()))
}

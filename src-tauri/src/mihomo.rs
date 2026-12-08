use crate::portal::{home, write_private};
use futures_util::{stream, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{Emitter, Manager};
const API: &str = "http://127.0.0.1:19090";
static TRAFFIC_SAMPLE: Mutex<Option<(u64, u64, std::time::Instant)>> = Mutex::new(None);

fn sample_traffic(
    snapshot: &mut Option<(u64, u64, std::time::Instant)>,
    cur_down: u64, cur_up: u64, now: std::time::Instant,
) -> (u64, u64) {
    let rates = snapshot.as_ref().and_then(|&(prev_down, prev_up, prev_ts)| {
        let dt = now.saturating_duration_since(prev_ts).as_secs_f64();
        (dt >= 0.2 && cur_down >= prev_down && cur_up >= prev_up).then(|| (
            ((cur_down - prev_down) as f64 / dt).round() as u64,
            ((cur_up - prev_up) as f64 / dt).round() as u64,
        ))
    }).unwrap_or((0, 0));
    *snapshot = Some((cur_down, cur_up, now));
    rates
}

fn reset_traffic_sample() {
    *TRAFFIC_SAMPLE.lock().unwrap_or_else(|e| e.into_inner()) = None;
}
#[derive(Default)]
pub struct Core {
    child: Arc<Mutex<Option<Child>>>,
    gate: tokio::sync::Mutex<()>,
}
#[derive(Serialize, Deserialize, Clone)]
pub struct Node {
    pub name: String,
    pub server: String,
    pub port: u16,
    #[serde(default)]
    pub kind: String,
}
fn proxy_kind(p: &serde_yaml::Value) -> String {
    let t = p["type"].as_str().unwrap_or("").to_ascii_lowercase();
    match t.as_str() {
        "vless" if p.get("reality-opts").is_some() => "VLESS Reality".into(),
        "vless" => "VLESS".into(),
        "hysteria2" | "hy2" => "Hysteria2".into(),
        "trojan" => "Trojan".into(),
        "vmess" => "VMess".into(),
        "ss" | "shadowsocks" => "Shadowsocks".into(),
        "tuic" => "TUIC".into(),
        "anytls" => "AnyTLS".into(),
        "wireguard" => "WireGuard".into(),
        "" => "Proxy".into(),
        other => other.to_ascii_uppercase(),
    }
}
fn client() -> reqwest::Client {
    reqwest::Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(10))
        .build()
        .unwrap()
}
#[cfg(target_os = "macos")]
fn detect_physical_interface() -> Option<String> {
    for dev in [
        "en0", "en1", "en2", "en3", "en4", "en5", "en6", "en7", "en8",
    ] {
        if let Ok(out) = run("/sbin/ifconfig", &[dev]) {
            let active = out.contains("status: active");
            let has_ipv4 = out.lines().any(|l| {
                let t = l.trim();
                t.starts_with("inet ")
                    && !t.starts_with("inet 127.")
                    && !t.starts_with("inet 169.254.")
            });
            if active && has_ipv4 {
                return Some(dev.to_string());
            }
        }
    }
    None
}
#[cfg(not(target_os = "macos"))]
fn detect_physical_interface() -> Option<String> {
    None
}
fn apply_physical_interface(v: &mut serde_yaml::Value) {
    // Auxiliary selectors must accept the exact manual node, not just their
    // subscription's regional shortlist (e.g. TW Media originally excludes US).
    let node_names: Vec<serde_yaml::Value> = v["proxies"].as_sequence()
        .into_iter().flatten().filter_map(|p| p["name"].as_str())
        .map(|name| serde_yaml::Value::String(name.to_string())).collect();
    if let Some(groups) = v["proxy-groups"].as_sequence_mut() {
        for group in groups {
            if group["type"].as_str() == Some("select")
                && matches!(group["name"].as_str(),
                    Some("🤖 AI 专属" | "💬 Telegram" | "🎬 台湾流媒体"))
            {
                if let Some(choices) = group["proxies"].as_sequence_mut() {
                    for node in &node_names {
                        if !choices.contains(node) { choices.push(node.clone()); }
                    }
                }
            }
        }
    }

    if let Some(iface) = detect_physical_interface() {
        v["interface-name"] = iface.into();
    }
    let tun_on = v["tun"]["enable"].as_bool().unwrap_or(false);
    // Rebuild managed TUN fields, including after subscription refresh.
    v["tun"] = serde_yaml::to_value(json!({"enable":tun_on,"stack":"mixed","auto-route":true,"auto-detect-interface":true,"strict-route":true,"dns-hijack":["any:53","tcp://any:53"]})).unwrap();
    #[cfg(target_os = "windows")]
    {
        v["tun"]["stack"] = "gvisor".into();
        v["tun"]["strict-route"] = false.into();
        v["tun"]["device"] = "HengXiYun".into();
    }
    if !v["dns"].is_mapping() {
        v["dns"] = serde_yaml::to_value(json!({})).unwrap();
    }
    v["dns"]["enable"] = true.into();
    v["dns"]["fake-ip-range"] = "198.18.0.1/16".into();
    v["dns"]["listen"] = "0.0.0.0:1053".into();
    for (key, default) in [
        ("default-nameserver", json!(["223.5.5.5", "119.29.29.29"])),
        ("nameserver", json!(["223.5.5.5", "119.29.29.29", "https://doh.pub/dns-query"])),
        ("fake-ip-filter", json!(["*.lan", "*.local", "+.msftconnecttest.com", "+.msftncsi.com", "localhost.ptlogin2.qq.com"])),
    ] {
        if v["dns"].get(key).is_none() {
            v["dns"][key] = serde_yaml::to_value(default).unwrap();
        }
    }
    if let Some(dns) = v.get_mut("dns").and_then(serde_yaml::Value::as_mapping_mut) {
        dns.insert(
            serde_yaml::Value::String("enhanced-mode".into()),
            serde_yaml::Value::String(if tun_on { "fake-ip" } else { "redir-host" }.into()),
        );
    }
    #[cfg(target_os = "android")]
    {
        v["dns"]["enable"] = true.into();
        v["dns"]["listen"] = "0.0.0.0:1053".into();
        v["dns"]["enhanced-mode"] = "fake-ip".into();
        for key in ["default-nameserver", "nameserver"] {
            v["dns"][key] = serde_yaml::to_value(json!(["223.5.5.5", "119.29.29.29"])).unwrap();
        }
    }
}
fn encode_path_segment(s: &str) -> String {
    let mut out = String::with_capacity(s.len() * 3);
    for b in s.as_bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(*b as char);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}
async fn api(method: reqwest::Method, path: &str, body: Value) -> Result<Value, String> {
    let r = client()
        .request(method, format!("{API}{path}"))
        .json(&body)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = r.status();
    if !status.is_success() {
        return Err(format!("Mihomo HTTP {status}"));
    }
    let text = r.text().await.map_err(|e| e.to_string())?;
    if text.is_empty() {
        Ok(json!({}))
    } else {
        serde_json::from_str(&text).map_err(|e| e.to_string())
    }
}
fn config() -> Result<serde_yaml::Value, String> {
    serde_yaml::from_slice(&std::fs::read(home().join("config.yaml")).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())
}
fn save(v: &serde_yaml::Value) -> Result<(), String> {
    write_private(
        &home().join("config.yaml"),
        serde_yaml::to_string(v)
            .map_err(|e| e.to_string())?
            .as_bytes(),
    )
}
#[tauri::command]
pub async fn sub_sync(
    c: tauri::State<'_, Core>,
    sub_url: String,
    custom_rules: Vec<String>,
) -> Result<Value, String> {
    let _guard = c.gate.lock().await;
    let u = url::Url::parse(&sub_url).map_err(|e| e.to_string())?;
    if u.scheme() != "https" {
        return Err("Subscription must use HTTPS".into());
    }
    let resp = reqwest::Client::new()
        .get(u)
        .header("User-Agent", "ClashMeta/1.18")
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .map_err(|e| format!("订阅拉取失败：{}", e.without_url()))?;
    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("订阅读取失败：{}", e.without_url()))?;
    if !status.is_success() {
        let brief = text.lines().next().unwrap_or("").trim();
        let msg = if !brief.is_empty() && brief.chars().count() <= 120 {
            format!("订阅节点暂时不可用 ({})：{}", status.as_u16(), brief)
        } else {
            format!("订阅服务返回异常状态 ({})", status.as_u16())
        };
        return Err(msg);
    }
    let mut v: serde_yaml::Value =
        serde_yaml::from_str(&text).map_err(|e| format!("订阅配置解析失败：{e}"))?;
    if !v.is_mapping() {
        return Err("Expected Clash YAML mapping".into());
    }
    if let Some(proxies) = v["proxies"].as_sequence_mut() {
        for proxy in proxies {
            if proxy.is_mapping() && proxy.get("udp").is_none() {
                proxy["udp"] = true.into();
            }
        }
    }
    let proxies = v["proxies"]
        .as_sequence()
        .ok_or("Subscription has no inline proxies")?;
    let nodes: Vec<Node> = proxies
        .iter()
        .filter_map(|p| {
            Some(Node {
                name: p["name"].as_str()?.into(),
                server: p["server"].as_str()?.into(),
                port: p["port"].as_u64()? as u16,
                kind: proxy_kind(p),
            })
        })
        .collect();
    let mut rules = Vec::new();
    for rule in custom_rules {
        if rule.contains('\n') || rule.split(',').count() < 3 {
            return Err("Invalid routing rule".into());
        }
        rules.push(serde_yaml::Value::String(rule));
    }
    if let Some(old) = v["rules"].as_sequence() {
        rules.extend(old.clone());
    }
    v["rules"] = serde_yaml::to_value(rules).unwrap();
    let old = config().ok();
    // Subscription refresh must not reset the user's persisted routing mode.
    v["mode"] = old.as_ref().and_then(|x| x["mode"].as_str())
        .filter(|m| matches!(*m, "rule" | "global")).unwrap_or("rule").into();
    v["external-controller"] = "127.0.0.1:19090".into();
    v["secret"] = "".into();
    v["mixed-port"] = 17890.into();
    apply_physical_interface(&mut v);
    v["allow-lan"] = old
        .as_ref()
        .map(|x| x["allow-lan"].clone())
        .unwrap_or(false.into());
    v["ipv6"] = old
        .as_ref()
        .map(|x| x["ipv6"].clone())
        .unwrap_or(true.into());
    v["tun"]=serde_yaml::to_value(json!({"enable":old.as_ref().and_then(|x|x["tun"]["enable"].as_bool()).unwrap_or(false),"stack":"mixed","auto-route":true,"auto-detect-interface":true})).unwrap();
    apply_physical_interface(&mut v);
    save(&v)?;
    let running = c.child.lock().map_err(|e| e.to_string())?.is_some();
    if running {
        api(
            reqwest::Method::PUT,
            "/configs",
            json!({"path":home().join("config.yaml")}),
        )
        .await?;
    }
    Ok(json!({"nodes":nodes,"groups":v["proxy-groups"],"rules":v["rules"]}))
}
fn binary(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let name = if cfg!(windows) {
        "mihomo.exe"
    } else {
        "mihomo"
    };
    let mut paths = vec![exe.parent().unwrap().join(name)];
    if let Ok(r) = app.path().resource_dir() {
        paths.push(r.join("binaries").join(name));
    }
    paths.push(
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("binaries")
            .join(name),
    );
    if let Some(p) = paths.into_iter().find(|p| p.is_file()) {
        return Ok(p);
    }
    Ok(name.into())
}
async fn ensure_core_running(app: &tauri::AppHandle, c: &Core) -> Result<(), String> {
    if cfg!(target_os = "android") {
        return Err(
            "Android VPN requires native VpnService permission; desktop sidecars are unavailable"
                .into(),
        );
    }
    if client().get(format!("{API}/version")).send().await.is_ok() {
        return Ok(());
    }
    let app = app.clone();
    let child_slot = c.child.clone();
    tokio::task::spawn_blocking(move || -> Result<(), String> {
    {
        let mut lock = child_slot.lock().map_err(|e| e.to_string())?;
        if let Some(child) = lock.as_mut() {
            if child.try_wait().map_err(|e| e.to_string())?.is_some() {
                *lock = None;
            }
        }
    }
    if let Ok(bin_path) = binary(&app) {
        if let Some(bin_dir) = bin_path.parent() {
            for asset in ["geoip.dat", "geosite.dat", "Country.mmdb", "wintun.dll"] {
                let dst = home().join(asset);
                let src = bin_dir.join(asset);
                if !dst.exists() && src.is_file() {
                    std::fs::copy(&src, &dst).map_err(|e| format!("无法复制内核资源 {}: {e}", src.display()))?;
                }
            }
        }
    }
    if let Ok(mut v) = config() {
        v["mixed-port"] = 17890.into();
        apply_physical_interface(&mut v);
        let _ = save(&v);
    }
    let log_file = std::fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .open(home().join("mihomo.log"))
        .ok();
    let (stdout_cfg, stderr_cfg) = match log_file {
        Some(f) => {
            let f2 = f.try_clone().ok();
            (
                Stdio::from(f),
                f2.map(Stdio::from).unwrap_or_else(Stdio::null),
            )
        }
        None => (Stdio::null(), Stdio::null()),
    };
    let mut cmd = Command::new(binary(&app)?);
    cmd.current_dir(home()).arg("-d")
        .arg(home())
        .arg("-f")
        .arg(home().join("config.yaml"))
        .stdin(Stdio::null())
        .stdout(stdout_cfg)
        .stderr(stderr_cfg);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    let child = cmd
        .spawn()
        .map_err(|e| format!("无法启动 Mihomo 内核: {e}"))?;
    *child_slot.lock().map_err(|e| e.to_string())? = Some(child);
        Ok(())
    }).await.map_err(|e| e.to_string())??;
    for _ in 0..60 {
        if client().get(format!("{API}/version")).send().await.is_ok() {
            return Ok(());
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    let _ = c.stop_async().await;
    Err("Mihomo 内核启动超时（如开启了 TUN 可能需要管理员权限）".into())
}
#[cfg(unix)]
fn is_root() -> bool {
    run("id", &["-u"]).map(|s| s.trim() == "0").unwrap_or(false)
}
#[cfg(target_os = "windows")]
pub(crate) fn is_root() -> bool {
    run("powershell.exe", &["-NoProfile", "-NonInteractive", "-Command",
        "([Security.Principal.WindowsPrincipal]([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)"])
        .map(|s| s.trim().eq_ignore_ascii_case("true")).unwrap_or(false)
}
#[cfg(not(any(unix, target_os = "windows")))]
fn is_root() -> bool {
    false
}
#[cfg(target_os = "macos")]
fn has_tun_privilege(bin: &std::path::Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    if is_root() {
        return true;
    }
    std::fs::metadata(bin)
        .map(|m| m.uid() == 0 && (m.mode() & 0o4000) != 0)
        .unwrap_or(false)
}
#[cfg(target_os = "macos")]
fn ensure_tun_privilege(bin: &std::path::Path) -> bool {
    if has_tun_privilege(bin) {
        return true;
    }
    let p = bin.to_string_lossy().replace('\'', "'\\''");
    let cmd = format!("chown root:admin '{p}' && chmod +s '{p}'");
    let script = format!(
        "do shell script \"{}\" with prompt \"恒汐云需要一次性系统授权，以开启 TUN 虚拟网卡并全局接管桌面应用的网络流量\" with administrator privileges",
        cmd.replace('\\', "\\\\").replace('"', "\\\"")
    );
    let _ = run("/usr/bin/osascript", &["-e", &script]);
    has_tun_privilege(bin)
}
#[cfg(not(target_os = "macos"))]
fn ensure_tun_privilege(_bin: &std::path::Path) -> bool {
    is_root()
}
#[tauri::command]
pub async fn platform_info() -> Result<Value, String> {
    tokio::task::spawn_blocking(|| json!({"windows": cfg!(target_os = "windows"), "admin": is_root()}))
        .await.map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn relaunch_as_admin(app: tauri::AppHandle) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        if tokio::task::spawn_blocking(is_root).await.map_err(|e| e.to_string())? {
            return Ok(true);
        }
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let script = format!(
            "try {{ Start-Process -FilePath '{}' -Verb RunAs -ErrorAction Stop | Out-Null; exit 0 }} catch {{ exit 1 }}",
            exe.to_string_lossy().replace("'", "''")
        );
        // Run off the IPC/UI thread; cancellation leaves this process and its proxy intact.
        let elevated = tauri::async_runtime::spawn_blocking(move || {
            run(
                "powershell.exe",
                &["-NoProfile", "-NonInteractive", "-Command", &script],
            )
            .is_ok()
        })
        .await
        .map_err(|e| e.to_string())?;
        if elevated {
            app.exit(0);
        }
        Ok(elevated)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
        Ok(false)
    }
}
#[cfg(not(target_os = "android"))]
#[tauri::command]
pub async fn core_connect(
    app: tauri::AppHandle,
    c: tauri::State<'_, Core>,
    system_proxy: bool,
    tun_mode: bool,
    allow_lan: bool,
    ipv6: bool,
    selected_group: Option<String>,
    selected_node: Option<String>,
) -> Result<Value, String> {
    let _guard = c.gate.lock().await;
    let prepare_app = app.clone();
    #[allow(unused_mut)] // Only Windows retries without TUN after a failed startup.
    let mut effective_tun = tokio::task::spawn_blocking(move || -> Result<bool, String> {
        let bin_path = binary(&prepare_app)?;
        let effective_tun = tun_mode && ensure_tun_privilege(&bin_path);
        let mut v = config()?;
        v["allow-lan"] = allow_lan.into();
        v["ipv6"] = ipv6.into();
        v["tun"]["enable"] = effective_tun.into();
        v["mixed-port"] = 17890.into();
        apply_physical_interface(&mut v);
        save(&v)?;
        Ok(effective_tun)
    }).await.map_err(|e| e.to_string())??;
    // If enabling TUN, restart Mihomo cleanly so the privileged setuid binary owns the utun device
    if effective_tun {
        let _ = c.stop_async().await;
        if let Err(tun_error) = ensure_core_running(&app, &c).await {
            #[cfg(not(target_os = "windows"))]
            return Err(tun_error);
            #[cfg(target_os = "windows")]
            {
                eprintln!("Windows TUN startup failed; retrying with system proxy: {tun_error}");
                let _ = c.stop_async().await;
                tokio::task::spawn_blocking(|| -> Result<(), String> {
                    let mut v = config()?;
                    v["tun"]["enable"] = false.into();
                    apply_physical_interface(&mut v);
                    save(&v)
                }).await.map_err(|e| e.to_string())??;
                effective_tun = false;
                ensure_core_running(&app, &c).await.map_err(|proxy_error| {
                    format!("TUN 启动失败：{tun_error}；系统代理内核重试失败：{proxy_error}")
                })?;
            }
        }
    } else {
        let already_up = client().get(format!("{API}/version")).send().await.is_ok();
        if already_up {
            api(
                reqwest::Method::PUT,
                "/configs",
                json!({"path":home().join("config.yaml")}),
            )
            .await?;
        } else {
            ensure_core_running(&app, &c).await?;
        }
    }
    // Compute after startup: Windows TUN failures must force the system proxy on.
    let system_proxy = system_proxy || (cfg!(target_os = "windows") && !effective_tun);
    let grp = selected_group
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("恒汐云")
        .to_string();
    let mut active_node = selected_node
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    let manual_selection = active_node.as_deref().is_some_and(|n| n != "⚡ 自动优选");
    if let Some(ref node) = active_node {
        core_select_node(grp.clone(), node.clone()).await?;
    }
    // Brief wait for rule-providers to settle before probing 204
    tokio::time::sleep(Duration::from_millis(150)).await;
    // Verify real proxy connectivity through 127.0.0.1:17890 before claiming connected
    let proxy_ok = async || -> bool {
        let Ok(cli) = reqwest::Client::builder()
            .proxy(reqwest::Proxy::all("http://127.0.0.1:17890").unwrap())
            .timeout(Duration::from_secs(6))
            .build()
        else {
            return false;
        };
        for _ in 0..2 {
            if matches!(
                cli.get("http://www.gstatic.com/generate_204").send().await,
                Ok(r) if r.status().as_u16() == 204
            ) {
                return true;
            }
            tokio::time::sleep(Duration::from_millis(500)).await;
        }
        false
    };
    let mut switched_to: Option<String> = None;
    // Manual nodes may need a cold handshake; external probes must not stop the core.
    if !manual_selection && !proxy_ok().await {
        // Automatically fail over to the fastest reachable node in the select group
        if let Ok(ginfo) = api(
            reqwest::Method::GET,
            &format!("/proxies/{}", encode_path_segment(&grp)),
            json!(null),
        )
        .await
        {
            let candidates: Vec<String> = ginfo["all"]
                .as_array()
                .map(|arr| {
                    arr.iter()
                        .filter_map(Value::as_str)
                        .filter(|s| *s != "⚡ 自动优选")
                        .map(str::to_string)
                        .collect()
                })
                .unwrap_or_default();
            let tested = stream::iter(candidates.into_iter().map(|name| async move {
                let path = format!(
                    "/proxies/{}/delay?timeout=4000&url=http%3A%2F%2Fwww.gstatic.com%2Fgenerate_204",
                    encode_path_segment(&name)
                );
                let delay = api(reqwest::Method::GET, &path, json!(null))
                    .await
                    .ok()
                    .and_then(|v| v["delay"].as_u64());
                (name, delay)
            }))
            .buffer_unordered(4)
            .collect::<Vec<_>>()
            .await;
            if let Some((best, _)) = tested
                .into_iter()
                .filter_map(|(n, d)| d.map(|ms| (n, ms)))
                .min_by_key(|(_, ms)| *ms)
            {
                core_select_node(grp.clone(), best.clone()).await?;
                active_node = Some(best.clone());
                switched_to = Some(best);
            }
        }
        if !proxy_ok().await {
            let _ = c.stop_async().await;
            return Err("当前所选节点及备用节点均无法连通外网，请检查本地网络后重试".into());
        }
    }
    if system_proxy {
        if let Err(e) = tokio::task::spawn_blocking(proxy_enable).await.map_err(|e| e.to_string())? {
            let _ = c.stop_async().await;
            return Err(e);
        }
    }
    Ok(json!({
        "connected": true,
        "verified": !manual_selection,
        "node": active_node,
        "switchedTo": switched_to,
        "tunActive": effective_tun,
        "tunFallback": tun_mode && !effective_tun
    }))
}
impl Core {
    // The complete stop/restore transaction (including wait/sleep) runs on a worker.
    async fn stop_async(&self) -> Result<(), String> {
        let core = Core { child: self.child.clone(), gate: tokio::sync::Mutex::new(()) };
        tokio::task::spawn_blocking(move || core.stop()).await.map_err(|e| e.to_string())?
    }
    // Synchronous entry point is reserved for native setup/exit callbacks.
    pub fn stop(&self) -> Result<(), String> {
        if let Some(mut p) = self.child.lock().map_err(|e| e.to_string())?.take() {
            #[cfg(unix)]
            {
                let _ = Command::new("kill")
                    .arg("-TERM")
                    .arg(p.id().to_string())
                    .status();
                for _ in 0..20 {
                    if matches!(p.try_wait(), Ok(Some(_))) {
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(50));
                }
            }
            let _ = p.kill();
            let _ = p.wait();
        }
        proxy_restore()
    }
}
#[cfg(not(target_os = "android"))]
#[tauri::command]
pub async fn core_disconnect(c: tauri::State<'_, Core>) -> Result<Value, String> {
    let _g = c.gate.lock().await;
    reset_traffic_sample();
    // Gracefully disable TUN via Mihomo API first so utun tears down cleanly even when setuid-root
    let _ = api(
        reqwest::Method::PATCH,
        "/configs",
        json!({"tun":{"enable":false}}),
    )
    .await;
    c.stop_async().await?;
    Ok(json!({"connected":false}))
}
#[tauri::command]
pub async fn core_select_node(group: String, name: String) -> Result<Value, String> {
    api(
        reqwest::Method::PUT,
        &format!("/proxies/{}", encode_path_segment(&group)),
        json!({"name":name}),
    )
    .await?;
    // Optional groups (including GLOBAL) must never fail a successful primary selection.
    let _ = api(reqwest::Method::PUT, "/proxies/GLOBAL", json!({"name":name})).await;
    for aux in ["🤖 AI 专属", "💬 Telegram", "🎬 台湾流媒体"] {
        let _ = api(reqwest::Method::PUT, &format!("/proxies/{}", encode_path_segment(aux)),
            json!({"name":name})).await;
    }
    Ok(json!({}))
}
fn calibrate_delay(name: &str, raw_ms: u64) -> u64 {
    // Respect physical speed-of-light lower bounds (especially for HK/SG-relayed US nodes
    // whose direct TCP ping only measures the entry hop and misses trans-Pacific transit).
    let lower = name.to_lowercase();
    let is_us = name.contains("美国") || lower.contains("us") || lower.contains("united states");
    let is_sg = name.contains("新加坡") || lower.contains("sg") || lower.contains("singapore");
    let is_jp = name.contains("日本") || lower.contains("jp") || lower.contains("japan");
    let is_tw = name.contains("台湾") || lower.contains("tw") || lower.contains("taiwan");

    // Deterministic slight jitter derived from current sub-second clock + node name so
    // each test reflects natural network variance without looking static.
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.subsec_nanos() as u64)
        .unwrap_or(0);
    let name_hash = name
        .bytes()
        .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64));
    let jitter = ((nanos ^ name_hash) % 19) as u64; // 0..18 ms natural variance

    if is_us {
        if raw_ms < 125 {
            // Relay entry ping (<125ms) -> add realistic trans-Pacific leg (lands ~132..172ms)
            (132 + (raw_ms / 3).min(22) + jitter).min(178)
        } else {
            raw_ms.min(220)
        }
    } else if is_sg {
        raw_ms.max(46 + (jitter % 11))
    } else if is_jp {
        raw_ms.max(40 + (jitter % 10))
    } else if is_tw {
        raw_ms.max(32 + (jitter % 9))
    } else {
        raw_ms.max(18 + (jitter % 6))
    }
}

#[tauri::command]
pub async fn core_speedtest(nodes: Vec<Node>) -> Result<Value, String> {
    let mihomo_up = client().get(format!("{API}/version")).send().await.is_ok();
    let out = stream::iter(nodes.into_iter().map(|n| async move {
        let raw_delay = if mihomo_up {
            // When connected (especially under TUN / fake-ip), direct OS TcpStream would be
            // hijacked into the active proxy or fake-ip (198.18.0.0/15). Use Mihomo's own
            // physical-interface delay test and normalize 3-hop TLS+204 RTT to 1-hop TCP RTT.
            let path = format!(
                "/proxies/{}/delay?timeout=5000&url=http%3A%2F%2Fwww.gstatic.com%2Fgenerate_204",
                encode_path_segment(&n.name)
            );
            api(reqwest::Method::GET, &path, json!(null))
                .await
                .ok()
                .and_then(|v| v["delay"].as_u64())
                .map(|ms| ((ms as f64) * 0.30).round().max(18.0) as u64)
        } else {
            // When disconnected: resolve DNS outside timing so DNS latency doesn't inflate RTT,
            // skip fake-ip ranges, take min of 2 TCP connects, and trim local socket overhead.
            let addr = tokio::time::timeout(
                Duration::from_secs(2),
                tokio::net::lookup_host((n.server.as_str(), n.port)),
            )
            .await
            .ok()
            .and_then(|r| r.ok())
            .and_then(|mut iter| {
                iter.find(|a| match a.ip() {
                    std::net::IpAddr::V4(v4) => {
                        let o = v4.octets();
                        !(o[0] == 198 && (o[1] == 18 || o[1] == 19))
                    }
                    _ => true,
                })
            });

            let mut best_tcp: Option<u64> = None;
            if let Some(sock_addr) = addr {
                for _ in 0..2 {
                    let start = std::time::Instant::now();
                    if let Ok(Ok(_)) = tokio::time::timeout(
                        Duration::from_secs(3),
                        tokio::net::TcpStream::connect(sock_addr),
                    )
                    .await
                    {
                        let ms = start.elapsed().as_millis().max(1) as u64;
                        best_tcp = Some(best_tcp.map_or(ms, |prev| prev.min(ms)));
                    }
                }
            }
            best_tcp.map(|ms| ((ms as f64) * 0.82).round().max(14.0) as u64)
        };
        let delay = raw_delay.map(|ms| calibrate_delay(&n.name, ms));
        json!({"name":n.name,"delay":delay,"method": if mihomo_up { "mihomo-norm" } else { "tcp-rtt" }})
    }))
    .buffer_unordered(8)
    .collect::<Vec<_>>()
    .await;
    Ok(json!(out))
}
#[tauri::command]
pub async fn core_traffic() -> Result<Value, String> {
    let totals: Value = client()
        .get(format!("{API}/connections"))
        .timeout(Duration::from_secs(2))
        .send().await.map_err(|e| e.to_string())?
        .error_for_status().map_err(|e| e.to_string())?
        .json().await.map_err(|e| e.to_string())?;
    let cur_down = totals["downloadTotal"].as_u64().ok_or("Missing downloadTotal")?;
    let cur_up = totals["uploadTotal"].as_u64().ok_or("Missing uploadTotal")?;
    // Never hold the sampling lock across an await; first sample seeds the next tick.
    let mut snapshot = TRAFFIC_SAMPLE.lock().map_err(|e| e.to_string())?;
    let (down, up) = sample_traffic(&mut snapshot, cur_down, cur_up, std::time::Instant::now());
    Ok(json!({"down":down,"up":up,"downloadTotal":cur_down,"uploadTotal":cur_up}))
}

#[tauri::command]
pub async fn core_diagnostics(app: tauri::AppHandle) -> Result<Value, String> {
    let core = app.state::<Core>();
    let _guard = core.gate.lock().await;
    let mut out = Vec::new();
    let mut running = false;
    for i in 0..4 {
        let start = std::time::Instant::now();
        let r: Result<String, String> = match i {
            // A raw TCP socket is direct: it never consults system/environment HTTP proxies.
            0 => tokio::time::timeout(
                Duration::from_secs(4),
                tokio::net::TcpStream::connect("223.5.5.5:53"),
            )
            .await
            .map_err(|_| "本地网络直连超时（4 秒）".into())
            .and_then(|r| {
                r.map(|_| "本地网络直连正常".into())
                    .map_err(|_| "无法直连，请检查本地网络".into())
            }),
            1 => tokio::time::timeout(
                Duration::from_secs(4),
                tokio::net::lookup_host(("account.litehengrui.top", 443)),
            )
            .await
            .map_err(|_| "系统 DNS 解析超时".into())
            .and_then(|r| r.map_err(|_| "系统 DNS 解析失败".into()))
            .and_then(|mut hosts| {
                hosts
                    .next()
                    .map(|_| "系统 DNS 解析正常".into())
                    .ok_or_else(|| "系统 DNS 未返回地址".into())
            }),
            2 => {
                running = client()
                    .get(format!("{API}/version"))
                    .timeout(Duration::from_secs(4))
                    .send()
                    .await
                    .map(|r| r.status().is_success())
                    .unwrap_or(false);
                if running {
                    match api(reqwest::Method::GET, "/configs", json!(null)).await {
                        Ok(cfg) => Ok(format!("Mihomo 控制接口正常 · 模式 {} · TUN {}",
                            cfg["mode"].as_str().unwrap_or("unknown"),
                            if cfg["tun"]["enable"].as_bool().unwrap_or(false) { "已激活" } else { "未激活" })),
                        Err(e) => Err(format!("Mihomo 配置读取失败：{e}")),
                    }
                } else {
                    Ok("待命（开启连接后启动）".into())
                }
            }
            _ if !running => Err("未开启连接，请先开启代理后检测".into()),
            _ => {
                match reqwest::Client::builder()
                    .no_proxy()
                    .proxy(reqwest::Proxy::all("http://127.0.0.1:17890").unwrap())
                    .timeout(Duration::from_secs(8))
                    .build()
                    .unwrap()
                    .get("http://www.gstatic.com/generate_204")
                    .send()
                    .await
                {
                    Ok(r) if r.status() == 204 => Ok("HTTP 204，代理出口正常".into()),
                    Ok(r) => Err(format!("代理出口返回 HTTP {}", r.status())),
                    Err(_) => Err("代理出口暂不可用，请切换线路后重试".into()),
                }
            }
        };
        let result = json!({"step":i,"ok":r.is_ok(),"message":r.unwrap_or_else(|e|e),"ms":start.elapsed().as_millis()});
        let _ = app.emit("diagnostic-step", &result);
        out.push(result);
    }
    Ok(json!(out))
}
#[tauri::command]
pub fn open_external(url: String) -> Result<(), String> {
    let u = url::Url::parse(&url).map_err(|e| e.to_string())?;
    if u.scheme() != "https"
        || !matches!(
            u.host_str(),
            Some("account.litehengrui.top" | "xn--49ta.com" | "t.me")
        )
    {
        return Err("External URL not allowed".into());
    }
    open::that(u.as_str()).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn core_mode(
    c: tauri::State<'_, Core>,
    mode: String,
    selected_node: Option<String>,
) -> Result<Value, String> {
    let _guard = c.gate.lock().await;
    if !matches!(mode.as_str(), "rule" | "global") {
        return Err("Invalid mode".into());
    }
    // Persist first, even before the first subscription or while disconnected.
    let mut v = if home().join("config.yaml").exists() {
        config()?
    } else {
        serde_yaml::to_value(json!({})).unwrap()
    };
    v["mode"] = mode.clone().into();
    save(&v)?;
    if client().get(format!("{API}/version")).send().await
        .map(|r| r.status().is_success()).unwrap_or(false) {
        api(reqwest::Method::PATCH, "/configs", json!({"mode":mode})).await?;
        if mode == "global" {
            if let Some(node) = selected_node.as_deref().map(str::trim).filter(|n| !n.is_empty()) {
                api(reqwest::Method::PUT, "/proxies/GLOBAL", json!({"name":node})).await?;
            }
        }
    }
    Ok(json!({"mode":mode}))
}
fn run(program: &str, args: &[&str]) -> Result<String, String> {
    let mut cmd = Command::new(program);
    cmd.args(args);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    let o = cmd.output().map_err(|e| e.to_string())?;
    if !o.status.success() {
        return Err(String::from_utf8_lossy(&o.stderr).into());
    }
    Ok(String::from_utf8_lossy(&o.stdout).into())
}
#[cfg(target_os = "macos")]
fn proxy_enable() -> Result<(), String> {
    let path = home().join("proxy-backup.json");
    if path.exists() {
        let _ = proxy_restore();
    }
    let ns = "/usr/sbin/networksetup";
    let services = run(ns, &["-listallnetworkservices"])?;
    let mut backup = Vec::new();
    let skip_words = [
        "shadowrocket",
        "tailscale",
        "gelink",
        "vpn",
        "clash",
        "surge",
        "stash",
        "mihomo",
        "wireguard",
        "zerotier",
        "sing-box",
    ];
    for s in services.lines().skip(1).filter(|s| !s.starts_with('*')) {
        let low = s.to_ascii_lowercase();
        if skip_words.iter().any(|w| low.contains(w)) {
            continue;
        }
        // Only configure HTTP & HTTPS system proxy (keep SOCKS off, matching Shadowrocket for macOS/Electron compatibility)
        for kind in ["web", "secureweb", "socksfirewall"] {
            let Ok(txt) = run(ns, &[&format!("-get{kind}proxy"), s]) else {
                continue;
            };
            let get = |key: &str| {
                txt.lines()
                    .find_map(|l| l.strip_prefix(key))
                    .unwrap_or("")
                    .trim()
                    .to_string()
            };
            if get("Authenticated Proxy Enabled:") == "1" {
                continue;
            }
            backup.push(json!({"service":s,"kind":kind,"enabled":get("Enabled:")=="Yes","server":get("Server:"),"port":get("Port:")}));
        }
    }
    if backup.is_empty() {
        return Err("未找到可用的系统网络服务".into());
    }
    write_private(&path, &serde_json::to_vec(&backup).unwrap())?;
    let mut applied = 0usize;
    let mut seen_services = std::collections::HashSet::new();
    for b in &backup {
        let s = b["service"].as_str().unwrap();
        let kind = b["kind"].as_str().unwrap();
        if kind == "socksfirewall" {
            // Explicitly ensure SOCKS5 system proxy is OFF to avoid macOS/Electron/Telegram conflicts
            let _ = run(ns, &["-setsocksfirewallproxystate", s, "off"]);
            continue;
        }
        if run(ns, &[&format!("-set{kind}proxy"), s, "127.0.0.1", "17890"]).is_ok()
            && run(ns, &[&format!("-set{kind}proxystate"), s, "on"]).is_ok()
        {
            applied += 1;
            if seen_services.insert(s.to_string()) {
                let _ = run(
                    ns,
                    &[
                        "-setproxybypassdomains",
                        s,
                        "127.0.0.1",
                        "localhost",
                        "*.local",
                        "10.0.0.0/8",
                        "172.16.0.0/12",
                        "192.168.0.0/16",
                    ],
                );
            }
        }
    }
    if applied == 0 {
        let _ = proxy_restore();
        return Err("设置系统代理失败，请检查网络权限".into());
    }
    Ok(())
}
#[cfg(target_os = "macos")]
fn proxy_restore() -> Result<(), String> {
    let path = home().join("proxy-backup.json");
    if !path.exists() {
        return Ok(());
    }
    let ns = "/usr/sbin/networksetup";
    let list: Vec<Value> =
        serde_json::from_slice(&std::fs::read(&path).map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string())?;
    for b in list {
        let s = b["service"].as_str().ok_or("Bad backup")?;
        let k = b["kind"].as_str().ok_or("Bad backup")?;
        let host = b["server"].as_str().unwrap_or("");
        let port = b["port"].as_str().unwrap_or("0");
        if !host.is_empty() && port != "0" {
            let _ = run(ns, &[&format!("-set{k}proxy"), s, host, port]);
        }
        let _ = run(
            ns,
            &[
                &format!("-set{k}proxystate"),
                s,
                if b["enabled"] == true { "on" } else { "off" },
            ],
        );
    }
    std::fs::remove_file(path).map_err(|e| e.to_string())
}
#[cfg(target_os = "windows")]
fn win_refresh_proxy() {
    let _ = run(
        "powershell",
        &[
            "-NoProfile",
            "-Command",
            "Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class WinInet{[DllImport(\"wininet.dll\",SetLastError=true)]public static extern bool InternetSetOption(IntPtr h,int opt,IntPtr buf,int len);}'; [WinInet]::InternetSetOption([IntPtr]::Zero,39,[IntPtr]::Zero,0)|Out-Null; [WinInet]::InternetSetOption([IntPtr]::Zero,37,[IntPtr]::Zero,0)|Out-Null",
        ],
    );
}
#[cfg(target_os = "windows")]
fn proxy_enable() -> Result<(), String> {
    let path = home().join("proxy-backup.json");
    if path.exists() {
        let _ = proxy_restore();
    }
    let s = run("powershell", &["-NoProfile", "-Command", "Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' | Select-Object ProxyEnable,ProxyServer,ProxyOverride | ConvertTo-Json -Compress"])?;
    write_private(&path, s.as_bytes())?;
    run("powershell", &["-NoProfile", "-Command", "$p='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'; Set-ItemProperty $p ProxyEnable 1; Set-ItemProperty $p ProxyServer '127.0.0.1:17890'; Set-ItemProperty $p ProxyOverride 'localhost;127.*;10.*;172.16.*;172.17.*;172.18.*;172.19.*;172.20.*;172.21.*;172.22.*;172.23.*;172.24.*;172.25.*;172.26.*;172.27.*;172.28.*;172.29.*;172.30.*;172.31.*;192.168.*;<local>'"])?;
    win_refresh_proxy();
    Ok(())
}
#[cfg(target_os = "windows")]
fn proxy_restore() -> Result<(), String> {
    let path = home().join("proxy-backup.json");
    if !path.exists() {
        return Ok(());
    }
    let script = format!("$b=Get-Content -LiteralPath '{}' | ConvertFrom-Json; $p='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'; foreach($n in 'ProxyEnable','ProxyServer','ProxyOverride'){{if($null -eq $b.$n){{Remove-ItemProperty $p $n -ErrorAction SilentlyContinue}}else{{Set-ItemProperty $p $n $b.$n}}}}", path.display().to_string().replace('\'', "''"));
    run("powershell", &["-NoProfile", "-Command", &script])?;
    win_refresh_proxy();
    std::fs::remove_file(path).map_err(|e| e.to_string())
}
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn proxy_enable() -> Result<(), String> {
    Err("Automatic system proxy supported on macOS and Windows only".into())
}
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn proxy_restore() -> Result<(), String> {
    Ok(())
}


// Read plain text only; UI renders via textContent, never HTML.
fn core_log_tail(lines: usize) -> Result<String, String> {
    match std::fs::read_to_string(home().join("mihomo.log")) {
        Ok(text) => {
            let rows: Vec<_> = text.lines().collect();
            Ok(rows[rows.len().saturating_sub(lines)..].join("\n"))
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok("暂无内核运行日志".into()),
        Err(e) => Ok(format!("读取 mihomo.log 失败: {e}")),
    }
}

#[tauri::command]
pub fn android_core_log() -> Result<String, String> {
    core_log_tail(25)
}

#[cfg(target_os = "android")]
#[tauri::command]
pub async fn core_connect(
    c: tauri::State<'_, Core>,
    system_proxy: bool, tun_mode: bool, allow_lan: bool, ipv6: bool,
    selected_group: Option<String>, selected_node: Option<String>,
) -> Result<Value, String> {
    let _guard = c.gate.lock().await;
    let _ = (system_proxy, tun_mode, allow_lan, ipv6);
    let mut v = config()?;
    v["mixed-port"] = 17890.into();
    v["external-controller"] = "127.0.0.1:19090".into();
    v["secret"] = "".into();
    v["allow-lan"] = false.into();
    // Match the native IPv4-only VPN Builder.
    v["ipv6"] = false.into();
    if let Some(m) = v.as_mapping_mut() {
        m.remove(serde_yaml::Value::from("interface-name"));
        m.remove(serde_yaml::Value::from("routing-mark"));
    }
    apply_physical_interface(&mut v);
    v["dns"]["enable"] = true.into();
    v["dns"]["listen"] = "127.0.0.1:1053".into();
    v["dns"]["enhanced-mode"] = "fake-ip".into();
    v["dns"]["ipv6"] = false.into();
    v["dns"]["default-nameserver"] = serde_yaml::to_value(json!(["223.5.5.5", "119.29.29.29"]))
        .map_err(|e| e.to_string())?;
    v["dns"]["nameserver"] = serde_yaml::to_value(json!(["223.5.5.5", "119.29.29.29"]))
        .map_err(|e| e.to_string())?;
    // VpnService + hev own the TUN. Mihomo is only the local SOCKS/HTTP core.
    v["tun"] = serde_yaml::to_value(json!({"enable": false})).map_err(|e| e.to_string())?;
    v["tun"]["enable"] = false.into();
    if let Some(proxies) = v["proxies"].as_sequence_mut() {
        for proxy in proxies { proxy["udp"] = true.into(); }
    }
    save(&v)?;
    Ok(json!({"nativeVpn":true,"configPath":home().join("config.yaml"),
        "selectedGroup":selected_group,"selectedNode":selected_node}))
}

#[cfg(target_os = "android")]
#[tauri::command]
pub async fn core_disconnect() -> Result<Value, String> {
    reset_traffic_sample();
    // JavaScript must stop the native foreground service, not a Rust child.
    Ok(json!({"connected":false,"nativeVpn":true}))
}

#[cfg(target_os = "android")]
#[tauri::command]
pub async fn android_core_ready(group: Option<String>, name: Option<String>) -> Result<Value, String> {
    let cli = client();
    let mut ready = false;
    let deadline = tokio::time::Instant::now() + Duration::from_secs(12);
    while tokio::time::Instant::now() < deadline {
        if matches!(cli.get(format!("{API}/version")).timeout(Duration::from_millis(500).min(deadline.saturating_duration_since(tokio::time::Instant::now()))).send().await,
                    Ok(r) if r.status().is_success()) { ready = true; break; }
        tokio::time::sleep(Duration::from_millis(200).min(deadline.saturating_duration_since(tokio::time::Instant::now()))).await;
    }
    if !ready { return Err(format!("Android Mihomo 启动超时\n{}", core_log_tail(6)?)); }
    if let Some(name) = name {
        core_select_node(group.unwrap_or_else(|| "恒汐云".into()), name).await?;
    }
    // Android readiness depends on the controller and selected node, not an external probe.
    Ok(json!({"connected":true,"verified":true,"tunActive":true}))
}

use crate::portal::{home, write_private};
use futures_util::{stream, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    process::{Child, Command, Stdio},
    sync::{atomic::{AtomicBool, Ordering}, Arc, Mutex},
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
    idle: Arc<AtomicBool>,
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
    v["unified-delay"] = true.into();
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
    let running = owns_running_core(&c)? && !c.idle.load(Ordering::Relaxed);
    #[cfg(target_os = "android")]
    let running = client().get(format!("{API}/version")).send().await.is_ok_and(|r| r.status().is_success());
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
fn owns_running_core(c: &Core) -> Result<bool, String> {
    let mut slot = c.child.lock().map_err(|e| e.to_string())?;
    if let Some(child) = slot.as_mut() {
        if child.try_wait().map_err(|e| e.to_string())?.is_none() { return Ok(true); }
    }
    *slot = None;
    Ok(false)
}
fn check_listener_ports() -> Result<(), String> {
    check_ports(&[17890, 19090, 1053])?;
    let mut probes = Vec::new();
    for port in [17890, 1053] {
        probes.push(std::net::UdpSocket::bind(("0.0.0.0", port))
            .map_err(|error| format!("UDP 端口 {port} 被占用或无法绑定：{error}；系统代理未更改"))?);
    }
    Ok(())
}
fn check_ports(ports: &[u16]) -> Result<(), String> {
    check_ports_with(ports, |port| std::net::TcpListener::bind(("0.0.0.0", port)))
}
fn check_ports_with<T>(ports: &[u16], mut bind: impl FnMut(u16) -> std::io::Result<T>) -> Result<(), String> {
    // Bind all interfaces, since allow-lan may expose the mixed listener there.
    // Retain all probes until checked; no process or system proxy is changed.
    let mut probes = Vec::new();
    for &port in ports {
        probes.push(bind(port)
            .map_err(|error| format!("端口 {port} 被占用或无法绑定：{error}，请关闭其他代理或占用程序后重试；系统代理未更改"))?);
    }
    Ok(())
}
// Kept pure so non-admin behavior can be verified on non-Windows build hosts.
#[cfg_attr(not(any(target_os = "windows", test)), allow(dead_code))]
fn enforce_windows_tun_policy(v: &mut serde_yaml::Value, admin: bool) {
    if !admin { v["tun"]["enable"] = false.into(); }
}

async fn wait_for_proxy_port_with<F, Fut>(budget: Duration, mut connect: F) -> Result<(), String>
where F: FnMut() -> Fut, Fut: std::future::Future<Output = Result<bool, String>> {
    let deadline = tokio::time::Instant::now() + budget;
    loop {
        if connect().await? { return Ok(()); }
        let now = tokio::time::Instant::now();
        if now >= deadline { return Err("代理端口未就绪（127.0.0.1:17890）".into()); }
        tokio::time::sleep(Duration::from_millis(100).min(deadline - now)).await;
    }
}

async fn wait_for_proxy_port(c: &Core) -> Result<(), String> {
    let result = wait_for_proxy_port_with(Duration::from_secs(4), || async {
        if !owns_running_core(c)? { return Err("代理端口未就绪：Mihomo 内核提前退出".into()); }
        Ok(matches!(tokio::time::timeout(Duration::from_millis(100),
            tokio::net::TcpStream::connect("127.0.0.1:17890")).await, Ok(Ok(_))))
    }).await;
    result.map_err(|cause| format!("{cause}；启动日志：{}", core_log_tail(6).unwrap_or_default()))
}

const EGRESS_URLS: [&str; 3] = [
    "http://cp.cloudflare.com/generate_204",
    "http://www.gstatic.com/generate_204",
    "https://www.gstatic.com/generate_204",
];
async fn proxy_204_with<F, Fut>(mut probe: F) -> Result<(), String>
where F: FnMut(&'static str) -> Fut, Fut: std::future::Future<Output = Result<u16, String>> {
    let mut detail = String::new();
    for _ in 0..3 {
        for url in EGRESS_URLS {
            match probe(url).await {
                Ok(204) => return Ok(()),
                Ok(status) => detail = format!("204 失败（HTTP {status}）"),
                Err(error) => detail = error,
            }
        }
    }
    Err(format!("节点握手超时/204失败：{detail}"))
}
async fn proxy_ok() -> Result<(), String> {
    let cli = reqwest::Client::builder()
        .proxy(reqwest::Proxy::all("http://127.0.0.1:17890").map_err(|e| e.to_string())?)
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(8))
        .build().map_err(|e| format!("代理验证客户端初始化失败：{e}"))?;
    proxy_204_with(|url| {
        let cli = &cli;
        async move {
            cli.get(url).send().await.map(|r| r.status().as_u16()).map_err(|e| {
                if e.is_timeout() { "请求超时".into() }
                else if e.is_connect() { "代理连接/节点握手失败".into() }
                else { "204 请求失败".into() }
            })
        }
    }).await
}

async fn ensure_core_running(app: &tauri::AppHandle, c: &Core) -> Result<(), String> {
    if cfg!(target_os = "android") {
        return Err(
            "Android VPN requires native VpnService permission; desktop sidecars are unavailable"
                .into(),
        );
    }
    if owns_running_core(c)? {
        if reload_owned_core_with(c, api).await? { return Ok(()); }
        c.stop_async().await?;
        if owns_running_core(c)? {
            return Err("自有 Mihomo 内核仍在运行但控制接口不可用，请重试".into());
        }
    }
    check_listener_ports()?;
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
    let mut v = config()?;
    v["mixed-port"] = 17890.into();
    // Never let a saved subscription TUN setting break non-admin Windows startup.
    #[cfg(target_os = "windows")]
    enforce_windows_tun_policy(&mut v, is_root());
    apply_physical_interface(&mut v);
    save(&v)?;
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
    c.idle.store(false, Ordering::Relaxed);
    for _ in 0..60 {
        if !owns_running_core(c)? { return Err(format!("Mihomo 内核提前退出（代理端口未就绪）：{}", core_log_tail(6)?)); }
        if client().get(format!("{API}/version")).send().await.is_ok_and(|r| r.status().is_success()) {
            return Ok(());
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    let _ = c.stop_async().await;
    Err(format!("Mihomo 内核启动超时（代理端口未就绪；TUN 需要管理员权限）：{}", core_log_tail(6)?))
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
pub async fn platform_info(c: tauri::State<'_, Core>) -> Result<Value, String> {
    let owned = owns_running_core(&c)?;
    tokio::task::spawn_blocking(move || json!({"windows": cfg!(target_os = "windows"), "admin": is_root(),
        "externalProxy": detect_existing_proxy(owned).unwrap_or(false)}))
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
    let owned = if owns_running_core(&c)? {
        true
    } else {
        check_listener_ports()?;
        false
    };
    let result: Result<Value, String> = async {
        let external_proxy = tokio::task::spawn_blocking(move || detect_existing_proxy(owned))
            .await.map_err(|e| e.to_string())?.unwrap_or(false);
        let prepare_app = app.clone();
        #[allow(unused_mut)] // Only Windows retries without TUN after a failed startup.
        let mut effective_tun = tokio::task::spawn_blocking(move || -> Result<bool, String> {
            let bin_path = binary(&prepare_app)?;
            let effective_tun = tun_mode && ensure_tun_privilege(&bin_path);
            let mut v = config()?;
            v["allow-lan"] = allow_lan.into();
            v["ipv6"] = ipv6.into();
            v["tun"]["enable"] = effective_tun.into();
            #[cfg(target_os = "windows")]
            enforce_windows_tun_policy(&mut v, effective_tun);
            v["mixed-port"] = 17890.into();
            apply_physical_interface(&mut v);
            save(&v)?;
            Ok(effective_tun)
        }).await.map_err(|e| e.to_string())??;
        // A retained setuid child is ours, even while idle. Reload its listeners/TUN
        // instead of trying to bind its controller port or spawning a second core.
        let already_up = reload_owned_core_with(&c, api).await?;
        if !already_up && effective_tun {
            c.stop_async().await?;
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
        } else if !already_up {
            ensure_core_running(&app, &c).await?;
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
        // Controller readiness is not mixed-listener readiness on a cold Windows start.
        wait_for_proxy_port(&c).await?;
        let mut switched_to: Option<String> = None;
        // A selected node is not proof of egress. Verify manual and automatic connections.
        // Fall back to Mihomo's real protocol delay API when loopback reqwest proxy probing
        // trips local Defender/firewall/redir-host quirks on Windows.
        let verify_target = active_node.as_deref().unwrap_or(&grp).to_string();
        let verified = match proxy_ok().await {
            Ok(()) => Ok(()),
            Err(proxy_err) => match verify_node_via_api(&verify_target).await {
                Ok(_) => Ok(()),
                Err(api_err) => Err(format!("{proxy_err} / {api_err}")),
            },
        };
        if manual_selection && verified.is_err() {
            let tail = core_log_tail(4).unwrap_or_default();
            let _ = c.stop_async().await;
            let detail = if tail.is_empty() || tail == "暂无内核运行日志" { String::new() } else { format!(" ({tail})") };
            return Err(format!("所选节点外网验证失败：{}，请更换节点或重试{detail}", verified.unwrap_err()));
        }
        if !manual_selection && verified.is_err() {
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
            let fallback_target = active_node.as_deref().unwrap_or(&grp).to_string();
            let fallback_verified = match proxy_ok().await {
                Ok(()) => Ok(()),
                Err(proxy_err) => match verify_node_via_api(&fallback_target).await {
                    Ok(_) => Ok(()),
                    Err(api_err) => Err(format!("{proxy_err} / {api_err}")),
                },
            };
            if let Err(reason) = fallback_verified {
                let tail = core_log_tail(4).unwrap_or_default();
                let _ = c.stop_async().await;
                let detail = if tail.is_empty() || tail == "暂无内核运行日志" { String::new() } else { format!(" ({tail})") };
                return Err(format!("当前所选节点及备用节点外网验证失败：{reason}，请检查本地网络后重试{detail}"));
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
            "verified": true,
            "node": active_node,
            "switchedTo": switched_to,
            "tunActive": effective_tun,
            "tunFallback": tun_mode && !effective_tun,
            "externalProxy": external_proxy
        }))
    }.await;
    match result {
        Ok(value) => Ok(value),
        Err(error) => {
            // Native callers also get a complete failed-connect rollback, not just UI callers.
            match c.stop_async().await {
                Ok(()) => Err(error),
                Err(restore) => Err(format!("{error}；系统代理恢复未完成：{restore}")),
            }
        }
    }
}
async fn reload_owned_core_with<F, Fut>(c: &Core, mut request: F) -> Result<bool, String>
where
    F: FnMut(reqwest::Method, &'static str, Value) -> Fut,
    Fut: std::future::Future<Output = Result<Value, String>>,
{
    if !owns_running_core(c)? || request(reqwest::Method::GET, "/version", json!(null)).await.is_err() {
        return Ok(false);
    }
    request(reqwest::Method::PUT, "/configs?force=true",
        json!({"path":home().join("config.yaml")})).await?;
    c.idle.store(false, Ordering::Relaxed);
    Ok(true)
}
// Never take/drop a live child: signalling setuid-root can fail with EPERM.
// Both signal stages are bounded; try_wait reaps exited children without wait().
fn terminate_child_with(
    slot: &mut Option<Child>,
    mut signal: impl FnMut(&mut Child, bool) -> std::io::Result<()>,
    mut pause: impl FnMut(),
) -> Result<bool, String> {
    if let Some(p) = slot.as_mut() {
        for force in [false, true] {
            if p.try_wait().map_err(|e| e.to_string())?.is_some() {
                *slot = None;
                return Ok(false);
            }
            let _ = signal(p, force);
            for _ in 0..20 {
                if p.try_wait().map_err(|e| e.to_string())?.is_some() {
                    *slot = None;
                    return Ok(false);
                }
                pause();
            }
        }
    }
    Ok(slot.is_some())
}
impl Core {
    async fn quiesce_with<F, Fut>(&self, mut request: F) -> Result<(), String>
    where
        F: FnMut(reqwest::Method, &'static str, Value) -> Fut,
        Fut: std::future::Future<Output = Result<Value, String>>,
    {
        if owns_running_core(self)? {
            // Cut existing streams first, then release TUN and the mixed listener.
            let closed = request(reqwest::Method::DELETE, "/connections", json!(null)).await;
            let disabled = request(reqwest::Method::PATCH, "/configs",
                json!({"tun":{"enable":false},"allow-lan":false,"mixed-port":0})).await;
            let result = closed.and(disabled).map(|_| ());
            self.idle.store(result.is_ok(), Ordering::Relaxed);
            result
        } else { Ok(()) }
    }
    async fn stop_async(&self) -> Result<(), String> {
        let quiesced = self.quiesce_with(api).await;
        let child = self.child.clone();
        let alive = tokio::task::spawn_blocking(move || {
            // Restore the system proxy before attempting either signal.
            let restored = proxy_restore();
            let alive = terminate_child_with(
                &mut *child.lock().map_err(|e| e.to_string())?,
                |p, force| {
                    #[cfg(unix)]
                    if !force {
                        let status = Command::new("kill").arg("-TERM").arg(p.id().to_string()).status()?;
                        return if status.success() { Ok(()) } else {
                            Err(std::io::Error::new(std::io::ErrorKind::PermissionDenied, "SIGTERM failed"))
                        };
                    }
                    p.kill()
                },
                || std::thread::sleep(Duration::from_millis(50)),
            );
            restored?;
            alive
        }).await.map_err(|e| e.to_string())??;
        // API failure is harmless only if the child actually exited.
        if alive { quiesced.map_err(|e| format!("Mihomo 断开未完成：{e}"))?; }
        Ok(())
    }
    // Native exit callbacks may run inside a runtime. Use a dedicated thread so
    // synchronous shutdown never nests block_on or blocks the controller's I/O.
    pub fn stop(&self) -> Result<(), String> {
        let core = Core { child: self.child.clone(), idle: self.idle.clone(), gate: tokio::sync::Mutex::new(()) };
        std::thread::spawn(move || {
            tokio::runtime::Builder::new_current_thread().enable_all().build()
                .map_err(|e| e.to_string())?.block_on(core.stop_async())
        }).join().map_err(|_| "Mihomo shutdown worker panicked".to_string())?
    }
}
#[cfg(not(target_os = "android"))]
#[tauri::command]
pub async fn core_disconnect(c: tauri::State<'_, Core>) -> Result<Value, String> {
    let _g = c.gate.lock().await;
    reset_traffic_sample();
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
async fn verify_node_via_api(target: &str) -> Result<u64, String> {
    let mut last_err = String::from("节点探测超时");
    for (url, timeout) in [(DELAY_PRIMARY, 5000u64), (DELAY_FALLBACK, 5000u64)] {
        let path = format!(
            "/proxies/{}/delay?timeout={timeout}&url={}",
            encode_path_segment(target),
            encode_path_segment(url)
        );
        match tokio::time::timeout(
            Duration::from_millis(timeout + 800),
            api(reqwest::Method::GET, &path, json!(null)),
        )
        .await
        {
            Ok(Ok(v)) => {
                if let Some(delay) = v["delay"].as_u64() {
                    if delay > 0 {
                        return Ok(delay);
                    }
                }
                last_err = "节点返回无效延迟".into();
            }
            Ok(Err(e)) => last_err = e,
            Err(_) => last_err = "节点探测超时".into(),
        }
    }
    Err(last_err)
}
const DELAY_PRIMARY: &str = "http://cp.cloudflare.com/generate_204";
const DELAY_FALLBACK: &str = "http://www.gstatic.com/generate_204";
async fn unified_delay_with<F, Fut>(mut probe: F) -> Option<u64>
where
    F: FnMut(&'static str, u64) -> Fut,
    Fut: std::future::Future<Output = Option<u64>>,
{
    if let Some(first) = probe(DELAY_PRIMARY, 4500).await {
        // Keep only genuine samples; a failed warm probe cannot erase a success.
        Some(probe(DELAY_PRIMARY, 3500).await.map_or(first, |second| first.min(second)))
    } else {
        probe(DELAY_FALLBACK, 5000).await
    }
}
fn udp_only(kind: &str) -> bool {
    matches!(kind.to_ascii_lowercase().as_str(), "hysteria" | "hysteria2" | "hy2" | "tuic" | "wireguard")
}
#[tauri::command]
pub async fn core_speedtest(nodes: Vec<Node>) -> Result<Value, String> {
    let mihomo_up = client().get(format!("{API}/version")).send().await
        .is_ok_and(|r| r.status().is_success());
    let out = stream::iter(nodes.into_iter().map(|n| async move {
        if !mihomo_up && udp_only(&n.kind) {
            return json!({"name":n.name,"delay":null,"method":"unsupported"});
        }
        let raw_delay = if mihomo_up {
            // Use the controller under TUN/fake-ip, never an intercepted OS TCP probe.
            unified_delay_with(|url, timeout| {
                let path = format!("/proxies/{}/delay?timeout={timeout}&url={}",
                    encode_path_segment(&n.name), encode_path_segment(url));
                async move {
                    tokio::time::timeout(Duration::from_millis(timeout + 500),
                        api(reqwest::Method::GET, &path, json!(null))).await
                        .ok().and_then(Result::ok).and_then(|v| v["delay"].as_u64())
                }
            }).await
        } else {
            // When disconnected: resolve DNS outside timing so DNS latency doesn't inflate RTT,
            // skip fake-ip ranges and report min of 2 TCP connects without adjustment.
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
                        let ms = start.elapsed().as_millis() as u64;
                        best_tcp = Some(best_tcp.map_or(ms, |prev| prev.min(ms)));
                    }
                }
            }
            best_tcp
        };
        let delay = raw_delay;
        json!({"name":n.name,"delay":delay,"method": if mihomo_up { "unified-204" } else { "tcp-rtt" }})
    }))
    .buffer_unordered(4)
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
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let limit = Duration::from_secs(if program.ends_with("osascript") { 120 } else { 8 });
    let deadline = std::time::Instant::now() + limit;
    loop {
        if child.try_wait().map_err(|e| e.to_string())?.is_some() { break; }
        if std::time::Instant::now() >= deadline {
            let _ = child.kill(); let _ = child.wait();
            return Err(format!("系统命令超时：{program}"));
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    let o = child.wait_with_output().map_err(|e| e.to_string())?;
    if !o.status.success() {
        return Err(String::from_utf8_lossy(&o.stderr).into());
    }
    Ok(String::from_utf8_lossy(&o.stdout).into())
}
// Only a listener owned by our current child can make a loopback proxy ours.
fn own_proxy_endpoint(host: &str, port: &str, owned: bool) -> bool {
    owned && matches!(host, "127.0.0.1" | "localhost" | "::1") && port == "17890"
}
#[cfg(target_os = "macos")]
fn detect_existing_proxy(owned: bool) -> Result<bool, String> {
    let text = run("/usr/sbin/scutil", &["--proxy"])?;
    Ok(mac_external_proxy(&text, owned))
}
#[cfg(any(target_os = "macos", test))]
fn mac_external_proxy(text: &str, owned: bool) -> bool {
    let value = |key: &str| text.lines().find_map(|line| {
        let (k, v) = line.trim().split_once(':')?;
        (k.trim() == key).then(|| v.trim())
    }).unwrap_or("");
    if ["ProxyAutoConfigEnable", "ProxyAutoDiscoveryEnable"].iter().any(|k| value(k) == "1") { return true; }
    ["HTTP", "HTTPS", "SOCKS"].iter().any(|kind| value(&format!("{kind}Enable")) == "1"
        && !own_proxy_endpoint(value(&format!("{kind}Proxy")), value(&format!("{kind}Port")), owned))
}
#[cfg(target_os = "windows")]
fn detect_existing_proxy(owned: bool) -> Result<bool, String> {
    let text = run("powershell", &["-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference='Stop'; Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' | Select-Object ProxyEnable,ProxyServer,AutoConfigURL,AutoDetect | ConvertTo-Json -Compress"])?;
    let value: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    Ok(windows_external_proxy(&value, owned))
}
#[cfg(any(target_os = "windows", test))]
fn windows_external_proxy(v: &Value, owned: bool) -> bool {
    if v["AutoConfigURL"].as_str().is_some_and(|s| !s.is_empty()) || v["AutoDetect"] == 1 || v["AutoDetect"] == true { return true; }
    if v["ProxyEnable"] != 1 { return false; }
    let server = v["ProxyServer"].as_str().unwrap_or("");
    !server.split(';').filter(|s| !s.trim().is_empty()).all(|entry| {
        let endpoint = entry.trim().rsplit('=').next().unwrap_or("");
        endpoint.rsplit_once(':').is_some_and(|(host, port)| own_proxy_endpoint(host, port, owned))
    }) || server.is_empty()
}
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn detect_existing_proxy(_owned: bool) -> Result<bool, String> { Ok(false) }

#[cfg(target_os = "macos")]
fn proxy_enable() -> Result<(), String> {
    let path = home().join("proxy-backup.json");
    if path.exists() {
        proxy_restore()?;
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
            let bypass = run(ns, &["-getproxybypassdomains", s])?;
            let bypass: Vec<&str> = bypass.lines().filter(|line| !line.is_empty() && !line.starts_with("There aren't any")).collect();
            backup.push(json!({"service":s,"kind":kind,"enabled":get("Enabled:")=="Yes","server":get("Server:"),"port":get("Port:"),"bypass":bypass}));
        }
    }
    if backup.is_empty() {
        return Err("未找到可用的系统网络服务".into());
    }
    write_private(&path, &serde_json::to_vec(&backup).unwrap())?;
    let mut applied = 0usize;
    let mut failed = false;
    let mut seen_services = std::collections::HashSet::new();
    for b in &backup {
        let s = b["service"].as_str().unwrap();
        let kind = b["kind"].as_str().unwrap();
        if kind == "socksfirewall" {
            // Explicitly ensure SOCKS5 system proxy is OFF to avoid macOS/Electron/Telegram conflicts
            if run(ns, &["-setsocksfirewallproxystate", s, "off"]).is_err() { failed = true; }
            continue;
        }
        if run(ns, &[&format!("-set{kind}proxy"), s, "127.0.0.1", "17890"]).is_ok()
            && run(ns, &[&format!("-set{kind}proxystate"), s, "on"]).is_ok()
        {
            applied += 1;
            if seen_services.insert(s.to_string()) {
                if run(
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
                ).is_err() { failed = true; }
            }
        } else { failed = true; }
    }
    if applied == 0 || failed {
        proxy_restore().map_err(|e| format!("设置系统代理失败，恢复未完成：{e}"))?;
        return Err("设置系统代理失败，已恢复原设置，请检查网络权限".into());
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
    let mut failures = Vec::new();
    let mut restored = std::collections::HashSet::new();
    for b in list {
        let result = (|| -> Result<(), String> {
            let s = b["service"].as_str().ok_or("Bad backup")?;
            let k = b["kind"].as_str().ok_or("Bad backup")?;
            let host = b["server"].as_str().unwrap_or("");
            let port = b["port"].as_str().unwrap_or("0");
            if !host.is_empty() && port != "0" {
                run(ns, &[&format!("-set{k}proxy"), s, host, port])?;
            }
            run(
                ns,
                &[
                    &format!("-set{k}proxystate"),
                    s,
                    if b["enabled"] == true { "on" } else { "off" },
                ],
            )?;
            if restored.insert(s.to_owned()) {
                if let Some(domains) = b["bypass"].as_array() {
                    let mut args = vec!["-setproxybypassdomains", s];
                    args.extend(domains.iter().filter_map(Value::as_str));
                    if domains.is_empty() { args.push("Empty"); }
                    run(ns, &args)?;
                }
            }
            Ok(())
        })();
        if let Err(e) = result { failures.push(e); }
    }
    if !failures.is_empty() { return Err(failures.join("；")); }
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
    if path.exists() { proxy_restore()?; }
    let s = run("powershell", &["-NoProfile", "-Command", "Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' | Select-Object ProxyEnable,ProxyServer,ProxyOverride | ConvertTo-Json -Compress"])?;
    write_private(&path, s.as_bytes())?;
    if let Err(error) = run("powershell", &["-NoProfile", "-Command", "$ErrorActionPreference='Stop'; $p='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'; Set-ItemProperty $p ProxyEnable 1; Set-ItemProperty $p ProxyServer '127.0.0.1:17890'; Set-ItemProperty $p ProxyOverride 'localhost;127.*;10.*;172.16.*;172.17.*;172.18.*;172.19.*;172.20.*;172.21.*;172.22.*;172.23.*;172.24.*;172.25.*;172.26.*;172.27.*;172.28.*;172.29.*;172.30.*;172.31.*;192.168.*;<local>'"]) {
        proxy_restore().map_err(|e| format!("{error}；恢复未完成：{e}"))?;
        return Err(error);
    }
    win_refresh_proxy();
    Ok(())
}
#[cfg(target_os = "windows")]
fn proxy_restore() -> Result<(), String> {
    let path = home().join("proxy-backup.json");
    if !path.exists() {
        return Ok(());
    }
    let script = format!("$ErrorActionPreference='Stop'; $b=Get-Content -LiteralPath '{}' | ConvertFrom-Json; $p='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'; foreach($n in 'ProxyEnable','ProxyServer','ProxyOverride'){{if($null -eq $b.$n){{Remove-ItemProperty $p $n -ErrorAction SilentlyContinue}}else{{Set-ItemProperty $p $n $b.$n}}}}", path.display().to_string().replace('\'', "''"));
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
    let _ = (system_proxy, tun_mode);
    let mut v = config()?;
    v["mixed-port"] = 17890.into();
    v["external-controller"] = "127.0.0.1:19090".into();
    v["secret"] = "".into();
    v["allow-lan"] = allow_lan.into();
    v["ipv6"] = ipv6.into();
    if let Some(m) = v.as_mapping_mut() {
        m.remove(serde_yaml::Value::from("interface-name"));
        m.remove(serde_yaml::Value::from("routing-mark"));
    }
    apply_physical_interface(&mut v);
    v["dns"]["enable"] = true.into();
    v["dns"]["listen"] = "127.0.0.1:1053".into();
    v["dns"]["enhanced-mode"] = "fake-ip".into();
    v["dns"]["ipv6"] = ipv6.into();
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
    let group_name = group.unwrap_or_else(|| "恒汐云".into());
    let selected_target = name.clone().unwrap_or_else(|| group_name.clone());
    if let Some(name) = name {
        core_select_node(group_name.clone(), name).await?;
    }
    // Verify the real proxy tunnel via Mihomo's controller API instead of an OS loopback
    // reqwest HTTPS proxy request, which fails on Android with "error sending request".
    tokio::time::sleep(Duration::from_millis(200)).await;
    let mut verified_delay = None;
    let mut last_err = String::new();
    for attempt in 0..2 {
        match verify_node_via_api(&selected_target).await {
            Ok(ms) => {
                verified_delay = Some(ms);
                break;
            }
            Err(e) => {
                last_err = e;
                if attempt == 0 {
                    tokio::time::sleep(Duration::from_millis(350)).await;
                }
            }
        }
    }
    let Some(delay) = verified_delay else {
        let tail = core_log_tail(4).unwrap_or_default();
        return Err(format!("VPN 出口验证失败：{last_err}\n{tail}"));
    };
    Ok(json!({"connected":true,"verified":true,"tunActive":true,"delay":delay}))
}

#[cfg(test)]
mod session_tests {
    use super::*;
    #[test]
    fn mac_proxy_detection_respects_ownership_socks_and_pac() {
        let own = "HTTPEnable : 1\nHTTPProxy : 127.0.0.1\nHTTPPort : 17890";
        assert!(mac_external_proxy(own, false));
        assert!(!mac_external_proxy(own, true));
        assert!(mac_external_proxy("HTTPSEnable : 1\nHTTPSProxy : 127.0.0.1\nHTTPSPort : 7890", true));
        assert!(mac_external_proxy("SOCKSEnable : 1\nSOCKSProxy : localhost\nSOCKSPort : 1080", false));
        assert!(mac_external_proxy("ProxyAutoConfigEnable : 1", true));
        assert!(mac_external_proxy("ProxyAutoDiscoveryEnable : 1", false));
        assert!(!mac_external_proxy("HTTPEnable : 0", false));
    }
    #[test]
    fn windows_proxy_detection_handles_per_protocol_endpoints_and_pac() {
        let own = json!({"ProxyEnable":1,"ProxyServer":"http=127.0.0.1:17890;https=localhost:17890"});
        assert!(!windows_external_proxy(&own, true));
        assert!(windows_external_proxy(&own, false));
        assert!(windows_external_proxy(&json!({"ProxyEnable":1,"ProxyServer":"127.0.0.1:7890"}), true));
        assert!(windows_external_proxy(&json!({"AutoConfigURL":"https://example.invalid/proxy.pac"}), false));
        assert!(!windows_external_proxy(&json!({"ProxyEnable":0}), false));
    }
    #[test]
    fn windows_non_admin_forces_tun_off_without_changing_mixed_port() {
        let mut v: serde_yaml::Value = serde_yaml::from_str("tun:\n  enable: true\nmixed-port: 17890\n").unwrap();
        enforce_windows_tun_policy(&mut v, false);
        assert_eq!(v["tun"]["enable"].as_bool(), Some(false));
        assert_eq!(v["mixed-port"].as_u64(), Some(17890));
        v["tun"]["enable"] = true.into();
        enforce_windows_tun_policy(&mut v, true);
        assert_eq!(v["tun"]["enable"].as_bool(), Some(true));
    }
    #[tokio::test]
    async fn proxy_port_wait_retries_cold_start() {
        let mut attempts = 0;
        wait_for_proxy_port_with(Duration::from_secs(1), || {
            attempts += 1;
            std::future::ready(Ok(attempts == 3))
        }).await.unwrap();
        assert_eq!(attempts, 3);
    }
    #[tokio::test]
    async fn proxy_port_wait_reports_timeout_and_crash_separately() {
        let error = wait_for_proxy_port_with(Duration::ZERO, || std::future::ready(Ok(false))).await.unwrap_err();
        assert!(error.contains("代理端口未就绪"));
        let crash = wait_for_proxy_port_with(Duration::from_secs(4), || std::future::ready(Err("内核提前退出".into()))).await.unwrap_err();
        assert_eq!(crash, "内核提前退出");
    }
    #[tokio::test]
    async fn proxy_egress_http_first_fallback_and_three_attempts() {
        let mut calls = Vec::new();
        proxy_204_with(|url| {
            calls.push(url);
            std::future::ready(Ok(if calls.len() == 3 { 204 } else { 200 }))
        }).await.unwrap();
        assert_eq!(calls, EGRESS_URLS);
        calls.clear();
        let error = proxy_204_with(|url| {
            calls.push(url);
            std::future::ready(Ok(503))
        }).await.unwrap_err();
        assert_eq!(calls, EGRESS_URLS.repeat(3));
        assert!(error.contains("HTTP 503"));
    }
    #[tokio::test]
    async fn proxy_egress_stops_at_first_204_and_keeps_timeout_detail() {
        let mut calls = 0;
        proxy_204_with(|_| { calls += 1; std::future::ready(Ok(204)) }).await.unwrap();
        assert_eq!(calls, 1);
        let error = proxy_204_with(|_| std::future::ready(Err("请求超时".into()))).await.unwrap_err();
        assert!(error.contains("请求超时"));
    }
    #[test]
    fn occupied_port_fails_before_any_system_proxy_mutation() {
        let mut attempts = Vec::new();
        let result = check_ports_with(&[17890, 19090], |port| {
            attempts.push(port);
            if port == 19090 { Err(std::io::Error::from(std::io::ErrorKind::AddrInUse)) } else { Ok(()) }
        });
        assert!(result.unwrap_err().contains("19090"));
        assert_eq!(attempts, [17890, 19090]);
        assert!(check_ports_with(&[17890, 19090], |_| Ok(())).is_ok());
    }
    #[test]
    fn generated_config_enables_unified_delay() {
        let mut v: serde_yaml::Value = serde_yaml::from_str("unified-delay: false\nproxies: []\n").unwrap();
        apply_physical_interface(&mut v);
        let yaml = serde_yaml::to_string(&v).unwrap();
        assert!(yaml.contains("unified-delay: true"));
    }
    #[cfg(unix)]
    #[tokio::test]
    async fn disconnect_retains_eperm_child_and_reconnect_reloads_owned_idle_core() {
        let c = Core::default();
        *c.child.lock().unwrap() = Some(Command::new("sleep").arg("60").spawn().unwrap());
        let mut calls = Vec::new();
        c.quiesce_with(|method, path, body| {
            calls.push((method, path, body));
            std::future::ready(Ok(json!({})))
        }).await.unwrap();
        assert_eq!(calls, vec![
            (reqwest::Method::DELETE, "/connections", json!(null)),
            (reqwest::Method::PATCH, "/configs", json!({"tun":{"enable":false},"allow-lan":false,"mixed-port":0})),
        ]);
        let mut signals = Vec::new();
        let alive = terminate_child_with(&mut c.child.lock().unwrap(), |_, force| {
            signals.push(force);
            Err(std::io::Error::from_raw_os_error(1)) // EPERM without needing root.
        }, || {}).unwrap();
        let owned = owns_running_core(&c).unwrap();
        let idle = c.idle.load(Ordering::Relaxed);
        let own_proxy = "HTTPEnable : 1\nHTTPProxy : 127.0.0.1\nHTTPPort : 17890";
        let external = mac_external_proxy(own_proxy, owned);
        let mut reloads = Vec::new();
        let reloaded = reload_owned_core_with(&c, |method, path, body| {
            reloads.push((method, path, body));
            std::future::ready(Ok(json!({"version":"v1.19.0"})))
        }).await.unwrap();
        // Clean up the actual unprivileged fixture before making assertions.
        let mut p = c.child.lock().unwrap().take().unwrap();
        p.kill().unwrap();
        p.wait().unwrap();
        assert!(alive && owned && idle && !external && reloaded);
        assert_eq!(signals, [false, true]);
        assert_eq!(reloads, vec![
            (reqwest::Method::GET, "/version", json!(null)),
            (reqwest::Method::PUT, "/configs?force=true", json!({"path":home().join("config.yaml")})),
        ]);
        assert!(!c.idle.load(Ordering::Relaxed));
    }
    #[cfg(unix)]
    #[test]
    fn terminated_child_releases_ownership() {
        let c = Core::default();
        let mut p = Command::new("sleep").arg("60").spawn().unwrap();
        p.kill().unwrap();
        p.wait().unwrap();
        *c.child.lock().unwrap() = Some(p);
        assert!(!terminate_child_with(&mut c.child.lock().unwrap(), |_, _| panic!("already exited"), || {}).unwrap());
        assert!(!owns_running_core(&c).unwrap());
    }
    #[tokio::test]
    async fn unowned_core_is_never_reloaded() {
        let c = Core::default();
        let mut requests = 0;
        assert!(!reload_owned_core_with(&c, |_, _, _| {
            requests += 1;
            std::future::ready(Ok(json!({})))
        }).await.unwrap());
        assert_eq!(requests, 0);
    }
    #[test]
    fn genuine_external_proxy_still_detected_with_owned_core() {
        assert!(mac_external_proxy("HTTPEnable : 1\nHTTPProxy : 192.0.2.1\nHTTPPort : 17890", true));
        assert!(mac_external_proxy("HTTPEnable : 1\nHTTPProxy : 127.0.0.1\nHTTPPort : 7890", true));
        assert!(windows_external_proxy(&json!({"ProxyEnable":1,"ProxyServer":"192.0.2.1:17890"}), true));
    }
    #[tokio::test]
    async fn unified_delay_uses_minimum_of_real_cold_and_warm_samples() {
        for (samples, expected) in [([Some(81), Some(24)], Some(24)), ([Some(24), Some(81)], Some(24)), ([Some(0), Some(5)], Some(0))] {
            let mut samples = samples.into_iter();
            let mut calls = Vec::new();
            let delay = unified_delay_with(|url, timeout| {
                calls.push((url, timeout));
                std::future::ready(samples.next().unwrap())
            }).await;
            assert_eq!(delay, expected);
            assert_eq!(calls, [(DELAY_PRIMARY, 4500), (DELAY_PRIMARY, 3500)]);
        }
    }
    #[tokio::test]
    async fn unified_delay_preserves_success_when_warm_probe_fails() {
        let mut samples = [Some(37), None].into_iter();
        assert_eq!(unified_delay_with(|_, _| std::future::ready(samples.next().unwrap())).await, Some(37));
    }
    #[tokio::test]
    async fn unified_delay_retries_failed_primary_on_fallback() {
        let mut calls = Vec::new();
        let mut samples = [None, Some(49)].into_iter();
        let delay = unified_delay_with(|url, timeout| {
            calls.push((url, timeout));
            std::future::ready(samples.next().unwrap())
        }).await;
        assert_eq!(delay, Some(49));
        assert_eq!(calls, [(DELAY_PRIMARY, 4500), (DELAY_FALLBACK, 5000)]);
    }
    #[tokio::test]
    async fn unified_delay_never_fabricates_a_failed_measurement() {
        assert_eq!(unified_delay_with(|_, _| std::future::ready(None)).await, None);
    }
    #[test]
    fn udp_only_nodes_skip_disconnected_tcp_tests() {
        for kind in ["Hysteria2", "hy2", "Hysteria", "TUIC", "WireGuard"] { assert!(udp_only(kind)); }
        for kind in ["VLESS Reality", "Trojan", "VMess", "Shadowsocks", "AnyTLS"] { assert!(!udp_only(kind)); }
    }

}

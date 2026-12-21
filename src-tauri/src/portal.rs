use reqwest::{
    cookie::{CookieStore, Jar},
    Client,
};
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
};
pub const BASE: &str = "https://account.litehengrui.top";
#[cfg(target_os = "android")]
static ANDROID_HOME: std::sync::OnceLock<PathBuf> = std::sync::OnceLock::new();
#[cfg(target_os = "android")]
pub fn init_android_home(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    use tauri::Manager;
    // Tauri Android app_data_dir resolves to Context.dataDir, not Context.filesDir.
    // Append files/mihomo to share precisely the Kotlin work directory.
    let path = app.path().app_data_dir()?.join("files").join("mihomo");
    std::fs::create_dir_all(&path)?;
    ANDROID_HOME
        .set(path)
        .map_err(|_| "Android data directory already initialized")?;
    Ok(())
}
#[cfg(target_os = "android")]
pub fn home() -> PathBuf {
    ANDROID_HOME
        .get()
        .expect("Android private directory initialized in setup")
        .clone()
}
#[cfg(not(target_os = "android"))]
pub fn home() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(".hengxiyun")
}
#[derive(Default)]
struct SessionJar(Mutex<Jar>);
impl CookieStore for SessionJar {
    fn set_cookies(
        &self,
        cookies: &mut dyn Iterator<Item = &reqwest::header::HeaderValue>,
        url: &reqwest::Url,
    ) {
        self.0.lock().unwrap().set_cookies(cookies, url);
    }
    fn cookies(&self, url: &reqwest::Url) -> Option<reqwest::header::HeaderValue> {
        self.0.lock().unwrap().cookies(url)
    }
}
impl SessionJar {
    fn add_cookie_str(&self, cookie: &str, url: &reqwest::Url) {
        self.0.lock().unwrap().add_cookie_str(cookie, url);
    }
    fn clear(&self) {
        *self.0.lock().unwrap() = Jar::default();
    }
}
fn direct_retry_allowed(error: &reqwest::Error) -> bool {
    error.is_connect() || error.is_timeout()
}
async fn send_with_direct_retry(
    client: &Client, direct_client: &Client, request: reqwest::Request, retry: reqwest::Request,
) -> Result<reqwest::Response, reqwest::Error> {
    retry_transport_once(client.execute(request).await,
        || direct_client.execute(retry), direct_retry_allowed).await
}
async fn retry_transport_once<T, E, F, Fut>(
    first: Result<T, E>, direct: F, retryable: impl FnOnce(&E) -> bool,
) -> Result<T, E>
where F: FnOnce() -> Fut, Fut: std::future::Future<Output = Result<T, E>> {
    match first {
        Err(error) if retryable(&error) => direct().await,
        result => result,
    }
}
pub struct Portal {
    pub client: Client,
    direct_client: Client,
    jar: Arc<SessionJar>,
    pub state: Mutex<Value>,
    io: Mutex<()>,
}
impl Portal {
    pub fn new() -> Self {
        let mut state: Value = std::fs::read(home().join("state.json"))
            .ok()
            .and_then(|v| serde_json::from_slice(&v).ok())
            .unwrap_or(json!({}));
        if state["config"]["rememberMe"] != true {
            state["cookie"] = Value::Null;
            state["csrfToken"] = Value::Null;
        }
        let jar = Arc::new(SessionJar::default());
        let u = BASE.parse().unwrap();
        if let Some(c) = state["cookie"].as_str() {
            for part in c.split("; ") {
                jar.add_cookie_str(part, &u);
            }
        }
        let build_client = |direct: bool| {
            let mut builder = Client::builder()
                .cookie_provider(jar.clone())
                .user_agent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Hengxiyun/2.0.0")
                .timeout(std::time::Duration::from_secs(25));
            if direct { builder = builder.no_proxy(); }
            builder.build().expect("portal HTTP client")
        };
        Self {
            client: build_client(false),
            direct_client: build_client(true),
            jar,
            state: Mutex::new(state),
            io: Mutex::new(()),
        }
    }
    pub fn save(&self) -> Result<(), String> {
        let _io = self.io.lock().map_err(|e| e.to_string())?;
        let mut s = self.state.lock().map_err(|e| e.to_string())?.clone();
        s["cookie"] = if s["config"]["rememberMe"] == true {
            json!(self
                .jar
                .cookies(&BASE.parse().unwrap())
                .and_then(|h| h.to_str().ok().map(str::to_owned)))
        } else {
            Value::Null
        };
        s["csrfToken"] = Value::Null;
        write_private(
            &home().join("state.json"),
            &serde_json::to_vec_pretty(&s).map_err(|e| e.to_string())?,
        )
    }
    pub async fn request(&self, path: &str, body: Option<Value>) -> Result<Value, String> {
        self.request_with_key(path, body, None).await
    }
    // At most one CSRF refresh/retry. Reuse the SAME body and idempotency key.
    async fn request_with_key(
        &self,
        path: &str,
        body: Option<Value>,
        key: Option<&str>,
    ) -> Result<Value, String> {
        let mut refreshed = false;
        loop {
            let missing = self
                .state
                .lock()
                .map_err(|e| e.to_string())?
                .get("csrfToken")
                .and_then(Value::as_str)
                .is_none_or(str::is_empty);
            if body.is_some() && missing && !refreshed && path != "/api/auth/login" {
                self.session_token().await?;
                refreshed = true;
            }
            let (status, value) = self.send_request(path, body.as_ref(), key).await?;
            let code = value.get("error").and_then(Value::as_str).unwrap_or("");
            if body.is_some()
                && !refreshed
                && matches!(code, "CSRF_CHECK_FAILED" | "CSRF_INVALID" | "FORBIDDEN")
            {
                self.session_token().await?;
                refreshed = true;
                continue;
            }
            if !status.is_success() || value.get("ok").and_then(Value::as_bool) == Some(false) {
                // Status read compatibility is strictly 404-only, never masks auth/network errors.
                if status.as_u16() == 404 {
                    return Err("HTTP_404_NOT_FOUND".into());
                }
                let friendly = match code {
                    "INVALID_CREDENTIALS" => "邮箱或密码错误",
                    "INVALID_EMAIL" => "请输入有效的邮箱地址",
                    "INVALID_ORIGIN" => "安全来源校验失败，请更新客户端",
                    "TURNSTILE_REQUIRED" | "TURNSTILE_FAILED" => "注册需在官网完成安全验证",
                    "AUTH_REQUIRED" => "登录状态已失效，请重新登录",
                    "CSRF_CHECK_FAILED" | "CSRF_INVALID" | "FORBIDDEN" => "安全令牌已过期，请重试",
                    _ => value
                        .get("message")
                        .and_then(Value::as_str)
                        .filter(|s| !s.is_empty())
                        .unwrap_or(if code.is_empty() {
                            "请求被拒绝"
                        } else {
                            code
                        }),
                };
                return Err(friendly.to_string());
            }
            return Ok(value);
        }
    }
    async fn session_token(&self) -> Result<(), String> {
        let (status, value) = self.send_request("/api/auth/session", None, None).await?;
        if !status.is_success() || value["authenticated"] != true {
            return Err("登录状态已失效，请重新登录".into());
        }
        if value["csrfToken"].as_str().is_none_or(str::is_empty) {
            return Err("服务未提供安全令牌".into());
        }
        Ok(())
    }
    async fn send_request(
        &self,
        path: &str,
        body: Option<&Value>,
        key: Option<&str>,
    ) -> Result<(reqwest::StatusCode, Value), String> {
        let mut req = match body {
            Some(v) => self
                .client
                .post(format!("{BASE}{path}"))
                .header("Origin", BASE)
                .header("Referer", format!("{BASE}/"))
                .json(v),
            None => self.client.get(format!("{BASE}{path}")),
        }
        .header("Accept", "application/json");
        if let Some(key) = key {
            req = req.header("Idempotency-Key", key);
        }
        {
            let s = self.state.lock().map_err(|e| e.to_string())?;
            if let Some(csrf) = s
                .get("csrfToken")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
            {
                req = req.header("X-CSRF-Token", csrf);
            }
        }
        // JSON bodies are replayable. Keep method, body, CSRF and idempotency key
        // identical; retry transport failure once only, never an HTTP/auth failure.
        let request = req.build().map_err(|e| e.to_string())?;
        let retry = request.try_clone().ok_or("请求无法安全重试")?;
        let r = send_with_direct_retry(&self.client, &self.direct_client, request, retry).await
            .map_err(|e| format!("网络连接失败：{}", e.without_url()))?;
        let status = r.status();
        // Some backend revisions serve their 404 as HTML.
        if status.as_u16() == 404 {
            return Ok((status, json!({"ok":false,"error":"NOT_FOUND"})));
        }
        let value = r
            .json::<Value>()
            .await
            .map_err(|_| format!("服务响应异常 ({status})"))?;
        if let Some(csrf) = value.get("csrfToken").and_then(Value::as_str) {
            self.state.lock().map_err(|e| e.to_string())?["csrfToken"] = json!(csrf);
        }
        self.save()?;
        Ok((status, value))
    }
}
pub fn write_private(path: &std::path::Path, bytes: &[u8]) -> Result<(), String> {
    use std::io::Write;
    std::fs::create_dir_all(home()).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(home(), std::fs::Permissions::from_mode(0o700))
            .map_err(|e| e.to_string())?;
    }
    let temp = path.with_extension("tmp");
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let mut f = opts.open(&temp).map_err(|e| e.to_string())?;
    f.write_all(bytes).map_err(|e| e.to_string())?;
    f.sync_all().map_err(|e| e.to_string())?;
    std::fs::rename(temp, path).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn portal_login(
    p: tauri::State<'_, Portal>,
    email: String,
    password: String,
) -> Result<Value, String> {
    p.request(
        "/api/auth/login",
        Some(json!({"email":email,"password":password})),
    )
    .await
}
#[tauri::command]
pub async fn portal_register_request_code(
    p: tauri::State<'_, Portal>,
    email: String,
    invite_code: String,
) -> Result<Value, String> {
    p.request(
        "/api/auth/register/request-code",
        Some(json!({"email":email,"invite_code":invite_code})),
    )
    .await
}
#[tauri::command]
pub async fn portal_register_verify(
    p: tauri::State<'_, Portal>,
    email: String,
    code: String,
    password: String,
) -> Result<Value, String> {
    p.request(
        "/api/auth/register/verify",
        Some(json!({"email":email,"code":code,"password":password})),
    )
    .await
}
#[tauri::command]
pub fn portal_has_session(p: tauri::State<'_, Portal>) -> bool {
    p.state
        .lock()
        .ok()
        .and_then(|s| {
            s.get("cookie")
                .and_then(Value::as_str)
                .map(|c| !c.trim().is_empty())
        })
        .unwrap_or(false)
}
#[tauri::command]
pub async fn portal_session(p: tauri::State<'_, Portal>) -> Result<Value, String> {
    p.request("/api/auth/session", None).await
}
#[tauri::command]
pub async fn portal_logout(
    p: tauri::State<'_, Portal>,
    local_only: Option<bool>,
) -> Result<Value, String> {
    let cookie = p.jar.cookies(&BASE.parse().unwrap());
    let csrf = p.state.lock().map_err(|e| e.to_string())?["csrfToken"]
        .as_str()
        .map(str::to_owned);
    // Clear and persist BEFORE any network await. A timeout cannot resurrect this account.
    p.jar.clear();
    {
        let mut state = p.state.lock().map_err(|e| e.to_string())?;
        let mut config = state["config"].clone();
        if !config.is_object() {
            config = json!({});
        }
        config["rememberMe"] = json!(false);
        for key in ["subUrl", "selectedNode", "entitlementId"] {
            config.as_object_mut().unwrap().remove(key);
        }
        *state = json!({"config":config});
    }
    p.save()?;
    if local_only == Some(true) {
        return Ok(json!({"ok":true}));
    }
    // Separate client: late Set-Cookie responses can never repopulate the local jar.
    let client = Client::builder()
        .no_proxy()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|e| e.to_string())?;
    let mut req = client
        .post(format!("{BASE}/api/auth/logout"))
        .header("Origin", BASE)
        .json(&json!({}));
    if let Some(c) = cookie {
        req = req.header("Cookie", c);
    }
    if let Some(c) = csrf {
        req = req.header("X-CSRF-Token", c);
    }
    let remote_ok = req.send().await.is_ok_and(|r| r.status().is_success());
    Ok(json!({"ok":true,"localOnly":!remote_ok}))
}

#[tauri::command]
pub async fn portal_data(
    p: tauri::State<'_, Portal>,
    entitlement_id: Option<String>,
) -> Result<Value, String> {
    let path = match entitlement_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(id) => format!(
            "/api/portal?{}",
            url::form_urlencoded::Serializer::new(String::new())
                .append_pair("entitlementId", id)
                .finish()
        ),
        None => "/api/portal".to_string(),
    };
    p.request(&path, None).await
}
#[tauri::command]
pub async fn portal_redeem(
    p: tauri::State<'_, Portal>,
    code: String,
    idempotency_key: Option<String>,
) -> Result<Value, String> {
    p.request_with_key(
        "/api/activation/redeem",
        Some(json!({"code":code})),
        idempotency_key.as_deref(),
    )
    .await
}
#[tauri::command]
pub async fn portal_activation_status(p: tauri::State<'_, Portal>) -> Result<Value, String> {
    p.request("/api/activation/status", None).await
}
#[tauri::command]
pub async fn portal_checkin_status(p: tauri::State<'_, Portal>) -> Result<Value, String> {
    match p.request("/api/rewards/checkin", None).await {
        Err(e) if e == "HTTP_404_NOT_FOUND" => p.request("/api/rewards/status", None).await,
        result => result,
    }
}
#[tauri::command]
pub async fn portal_checkin_claim(p: tauri::State<'_, Portal>) -> Result<Value, String> {
    p.request("/api/rewards/checkin", Some(json!({}))).await
}
#[tauri::command]
pub async fn portal_client_version(
    p: tauri::State<'_, Portal>,
    platform: String,
    current: String,
) -> Result<Value, String> {
    if !matches!(platform.as_str(), "macos" | "windows" | "android") {
        return Err("Invalid platform".into());
    }
    let query = url::form_urlencoded::Serializer::new(String::new())
        .append_pair("platform", &platform)
        .append_pair("current", &current)
        .finish();
    p.request(&format!("/api/client/version?{query}"), None)
        .await
}

#[tauri::command]
pub async fn portal_invitations(p: tauri::State<'_, Portal>) -> Result<Value, String> {
    p.request("/api/engagement/invitations", None).await
}
#[tauri::command]
pub async fn portal_plans(p: tauri::State<'_, Portal>) -> Result<Value, String> {
    p.request("/api/payment/plans", None).await
}
// No shell interpolation or remote downloads. This changes startup registration only
// when the user explicitly changes the persisted startup preference.
fn set_startup(enabled: bool) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let path = dirs::home_dir()
            .ok_or("Home unavailable")?
            .join("Library/LaunchAgents/com.hengxiyun.client.plist");
        if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let escaped = exe
                .to_string_lossy()
                .replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('>', "&gt;")
                .replace('"', "&quot;");
            std::fs::create_dir_all(path.parent().unwrap()).map_err(|e| e.to_string())?;
            std::fs::write(path, format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?><!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\"><plist version=\"1.0\"><dict><key>Label</key><string>com.hengxiyun.client</string><key>ProgramArguments</key><array><string>{escaped}</string></array><key>RunAtLoad</key><true/><key>ProcessType</key><string>Interactive</string></dict></plist>")).map_err(|e| e.to_string())?;
        } else if path.exists() {
            std::fs::remove_file(path).map_err(|e| e.to_string())?;
        }
        Ok(())
    }
    #[cfg(target_os = "windows")]
    {
        let key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let output = if enabled {
            std::process::Command::new("reg.exe")
                .args([
                    "add",
                    key,
                    "/v",
                    "HengXiYun",
                    "/t",
                    "REG_SZ",
                    "/d",
                    &format!("\"{}\"", exe.display()),
                    "/f",
                ])
                .output()
        } else {
            // Query first: deleting an already-absent value is a successful no-op.
            let exists = std::process::Command::new("reg.exe")
                .args(["query", key, "/v", "HengXiYun"])
                .output()
                .map_err(|e| e.to_string())?
                .status
                .success();
            if !exists {
                return Ok(());
            }
            std::process::Command::new("reg.exe")
                .args(["delete", key, "/v", "HengXiYun", "/f"])
                .output()
        }
        .map_err(|e| e.to_string())?;
        if !output.status.success() {
            return Err("无法更新开机自启配置".into());
        }
        Ok(())
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        if enabled {
            Err("此平台不支持开机自启".into())
        } else {
            Ok(())
        }
    }
}

#[tauri::command]
pub fn settings_save(p: tauri::State<'_, Portal>, mut config: Value) -> Result<(), String> {
    if !config.is_object() {
        return Err("Invalid settings".into());
    }
    let previous = p.state.lock().map_err(|e| e.to_string())?["config"].clone();
    let old_startup = previous["startup"].as_bool().unwrap_or(false);
    let startup = config["startup"].as_bool().unwrap_or(false);
    if startup != old_startup {
        set_startup(startup)?;
    }
    // Recovery is a safety invariant; never disable native stop/restore on exit.
    config["restore"] = json!(true);
    p.state.lock().map_err(|e| e.to_string())?["config"] = config;
    if let Err(e) = p.save() {
        p.state.lock().map_err(|e| e.to_string())?["config"] = previous;
        if startup != old_startup {
            let _ = set_startup(old_startup);
        }
        return Err(e);
    }
    Ok(())
}
#[tauri::command]
pub fn settings_load(p: tauri::State<'_, Portal>) -> Result<Value, String> {
    let mut config = p.state.lock().map_err(|e| e.to_string())?["config"].clone();
    if !config.is_object() {
        config = json!({});
    }
    if config.get("tunMode").is_none() {
        config["tunMode"] = json!(!cfg!(target_os = "windows"));
    }
    if config.get("systemProxy").is_none() {
        config["systemProxy"] = json!(true);
    }
    config["restore"] = json!(true);
    #[cfg(target_os = "android")]
    {
        config["tun"] = json!(true);
        config["tunMode"] = json!(true);
        config["startup"] = json!(false);
    }
    // Overlay installs may retain TUN=true; only an elevated Windows session may use it.
    #[cfg(target_os = "windows")]
    if !crate::mihomo::is_root() {
        config["tunMode"] = json!(false);
        config["tun"] = json!(false);
        config["systemProxy"] = json!(true);
    }
    Ok(config)
}

#[cfg(test)]
mod session_tests {
    use super::*;

    #[test]
    fn logout_cookie_reset_clears_every_domain_and_path() {
        let jar = SessionJar::default();
        let root: reqwest::Url = BASE.parse().unwrap();
        let api: reqwest::Url = format!("{BASE}/api/auth/session").parse().unwrap();
        jar.add_cookie_str("root=fixture; Path=/; Secure", &root);
        jar.add_cookie_str("scoped=fixture; Path=/api; Secure", &api);
        jar.add_cookie_str(
            "domain=fixture; Domain=litehengrui.top; Path=/; Secure",
            &root,
        );
        assert!(jar.cookies(&api).is_some());
        jar.clear();
        assert!(jar.cookies(&root).is_none());
        assert!(jar.cookies(&api).is_none());
    }
    #[derive(Debug, PartialEq)]
    enum TransportFailure { Connect, Timeout, Decode }
    fn transport_failure(error: &TransportFailure) -> bool {
        matches!(error, TransportFailure::Connect | TransportFailure::Timeout)
    }
    #[tokio::test]
    async fn direct_retry_is_once_for_connect_or_timeout_and_never_http_auth_failure() {
        use std::cell::Cell;
        for error in [TransportFailure::Connect, TransportFailure::Timeout] {
            let calls = Cell::new(0);
            let result = retry_transport_once(Err(error), || async { calls.set(calls.get()+1); Ok(200) }, transport_failure).await;
            assert_eq!(result, Ok(200)); assert_eq!(calls.get(), 1);
        }
        for status in [200, 401, 403, 500] {
            let result = retry_transport_once(Ok(status), || async { panic!("HTTP response must never retry"); #[allow(unreachable_code)] Err(TransportFailure::Decode) }, transport_failure).await;
            assert_eq!(result, Ok(status));
        }
        let result = retry_transport_once(Err(TransportFailure::Decode), || async { panic!("decode must never retry"); #[allow(unreachable_code)] Ok(200) }, transport_failure).await;
        assert_eq!(result, Err(TransportFailure::Decode));
        let calls = Cell::new(0);
        let result: Result<u16, _> = retry_transport_once(Err(TransportFailure::Connect), || async { calls.set(calls.get()+1); Err(TransportFailure::Timeout) }, transport_failure).await;
        assert_eq!(result, Err(TransportFailure::Timeout)); assert_eq!(calls.get(), 1);
    }
    #[test]
    fn direct_retry_clone_keeps_json_csrf_cookie_and_idempotency_key() {
        let jar = Arc::new(SessionJar::default());
        let url: reqwest::Url = BASE.parse().unwrap();
        jar.add_cookie_str("session=fixture; Path=/; Secure", &url);
        let primary = Client::builder().cookie_provider(jar.clone()).build().unwrap();
        let _direct = Client::builder().no_proxy().cookie_provider(jar.clone()).build().unwrap();
        let request = primary.post(format!("{BASE}/api/test"))
            .header("Cookie", jar.cookies(&url).unwrap())
            .header("X-CSRF-Token", "csrf-fixture").header("Idempotency-Key", "key-fixture")
            .json(&json!({"code":"fixture"})).build().unwrap();
        let retry = request.try_clone().unwrap();
        assert_eq!(request.method(), retry.method()); assert_eq!(request.url(), retry.url());
        assert_eq!(request.headers(), retry.headers());
        assert_eq!(request.body().unwrap().as_bytes(), retry.body().unwrap().as_bytes());
        jar.clear(); assert!(jar.cookies(&url).is_none());
    }
}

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
    ANDROID_HOME.set(path).map_err(|_| "Android data directory already initialized")?;
    Ok(())
}
#[cfg(target_os = "android")]
pub fn home() -> PathBuf {
    ANDROID_HOME.get().expect("Android private directory initialized in setup").clone()
}
#[cfg(not(target_os = "android"))]
pub fn home() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(".hengxiyun")
}
pub struct Portal {
    pub client: Client,
    jar: Arc<Jar>,
    pub state: Mutex<Value>,
    io: Mutex<()>,
}
impl Portal {
    pub fn new() -> Self {
        let state: Value = std::fs::read(home().join("state.json"))
            .ok()
            .and_then(|v| serde_json::from_slice(&v).ok())
            .unwrap_or(json!({}));
        let jar = Arc::new(Jar::default());
        let u = BASE.parse().unwrap();
        if let Some(c) = state["cookie"].as_str() {
            for part in c.split("; ") {
                jar.add_cookie_str(part, &u);
            }
        }
        Self {
            client: Client::builder()
                .cookie_store(true)
                .cookie_provider(jar.clone())
                .user_agent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Hengxiyun/1.0.0")
                .timeout(std::time::Duration::from_secs(25))
                .build()
                .unwrap(),
            jar,
            state: Mutex::new(state),
            io: Mutex::new(()),
        }
    }
    pub fn save(&self) -> Result<(), String> {
        let _io = self.io.lock().map_err(|e| e.to_string())?;
        let mut s = self.state.lock().map_err(|e| e.to_string())?.clone();
        s["cookie"] = json!(self
            .jar
            .cookies(&BASE.parse().unwrap())
            .and_then(|h| h.to_str().ok().map(str::to_owned)));
        write_private(
            &home().join("state.json"),
            &serde_json::to_vec_pretty(&s).map_err(|e| e.to_string())?,
        )
    }
    pub async fn request(&self, path: &str, body: Option<Value>) -> Result<Value, String> {
        let mut req = match body {
            Some(v) => self
                .client
                .post(format!("{BASE}{path}"))
                .header("Origin", BASE)
                .header("Referer", format!("{BASE}/"))
                .header("Accept", "application/json")
                .json(&v),
            None => self
                .client
                .get(format!("{BASE}{path}"))
                .header("Accept", "application/json"),
        };
        if let Ok(s) = self.state.lock() {
            if let Some(csrf) = s.get("csrfToken").and_then(Value::as_str) {
                if !csrf.is_empty() {
                    req = req.header("X-CSRF-Token", csrf);
                }
            }
        }
        let r = req.send().await.map_err(|e| format!("网络连接失败：{e}"))?;
        let status = r.status();
        let value = r
            .json::<Value>()
            .await
            .map_err(|_| format!("服务响应异常 ({status})"))?;
        if let Some(csrf) = value.get("csrfToken").and_then(Value::as_str) {
            if let Ok(mut s) = self.state.lock() {
                s["csrfToken"] = json!(csrf);
            }
        }
        self.save()?;
        if !status.is_success() || value.get("ok").and_then(Value::as_bool) == Some(false) {
            let code = value
                .get("message")
                .or_else(|| value.get("error"))
                .and_then(Value::as_str)
                .unwrap_or("请求被拒绝");
            let friendly = match code {
                "INVALID_CREDENTIALS" => "邮箱或密码错误",
                "INVALID_EMAIL" => "请输入有效的邮箱地址",
                "INVALID_ORIGIN" => "安全来源校验失败，请更新客户端",
                "TURNSTILE_REQUIRED" | "TURNSTILE_FAILED" => "注册需在官网完成安全验证",
                "AUTH_REQUIRED" => "登录状态已失效，请重新登录",
                "CSRF_CHECK_FAILED" => "安全令牌已过期，请重试",
                other => other,
            };
            return Err(friendly.to_string());
        }
        Ok(value)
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
pub async fn portal_logout(p: tauri::State<'_, Portal>) -> Result<Value, String> {
    let v = p.request("/api/auth/logout", Some(json!({}))).await?;
    let u = BASE.parse().unwrap();
    if let Some(c) = p
        .jar
        .cookies(&u)
        .and_then(|v| v.to_str().ok().map(str::to_owned))
    {
        for part in c.split("; ") {
            if let Some((name, _)) = part.split_once('=') {
                p.jar
                    .add_cookie_str(&format!("{name}=; Max-Age=0; Path=/"), &u);
            }
        }
    }
    {
        let mut state = p.state.lock().map_err(|e| e.to_string())?;
        let config = state["config"].clone();
        *state = json!({"config":config});
    }
    p.save()?;
    Ok(v)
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
        Some(id) => format!("/api/portal?entitlementId={id}"),
        None => "/api/portal".to_string(),
    };
    p.request(&path, None).await
}
#[tauri::command]
pub async fn portal_redeem(p: tauri::State<'_, Portal>, code: String) -> Result<Value, String> {
    p.request("/api/activation/redeem", Some(json!({"code":code})))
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
#[tauri::command]
pub fn settings_save(p: tauri::State<'_, Portal>, config: Value) -> Result<(), String> {
    p.state.lock().map_err(|e| e.to_string())?["config"] = config;
    p.save()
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
    // Overlay installs may retain TUN=true; only an elevated Windows session may use it.
    #[cfg(target_os = "windows")]
    if !crate::mihomo::is_root() {
        config["tunMode"] = json!(false);
        config["systemProxy"] = json!(true);
    }
    Ok(config)
}

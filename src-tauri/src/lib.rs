mod mihomo;
mod portal;
use tauri::Manager;
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(not(target_os = "android"))]
    let builder = builder.manage(portal::Portal::new());
    let builder = builder
        .manage(mihomo::Core::default())
        .invoke_handler({
            #[cfg(target_os = "android")]
            { tauri::generate_handler![mihomo::android_core_ready, mihomo::android_core_log,
                portal::portal_login, portal::portal_register_request_code,
                portal::portal_register_verify, portal::portal_has_session, portal::portal_session,
                portal::portal_logout, portal::portal_data, portal::portal_redeem,
                portal::portal_invitations, portal::portal_plans, portal::portal_checkin_status, portal::portal_checkin_claim,
                portal::portal_client_version, portal::portal_activation_status, portal::settings_save,
                portal::settings_load, mihomo::sub_sync, mihomo::core_connect,
                mihomo::platform_info, mihomo::relaunch_as_admin, mihomo::core_disconnect,
                mihomo::core_select_node, mihomo::core_speedtest, mihomo::core_traffic,
                mihomo::core_diagnostics, mihomo::open_external, mihomo::core_mode] }
            #[cfg(not(target_os = "android"))]
            { tauri::generate_handler![
            mihomo::android_core_log,
            portal::portal_login,
            portal::portal_register_request_code,
            portal::portal_register_verify,
            portal::portal_has_session,
            portal::portal_session,
            portal::portal_logout,
            portal::portal_data,
            portal::portal_redeem,
            portal::portal_invitations,
            portal::portal_plans, portal::portal_checkin_status, portal::portal_checkin_claim,
                portal::portal_client_version, portal::portal_activation_status,
            portal::settings_save,
            portal::settings_load,
            mihomo::sub_sync,
            mihomo::core_connect,
            mihomo::platform_info,
            mihomo::relaunch_as_admin,
            mihomo::core_disconnect,
            mihomo::core_select_node,
            mihomo::core_speedtest,
            mihomo::core_traffic,
            mihomo::core_diagnostics,
            mihomo::open_external,
            mihomo::core_mode
        ] }
        })
        .setup(|app| {
            #[cfg(target_os = "android")]
            {
                portal::init_android_home(app)?;
                app.manage(portal::Portal::new());
            }
            #[cfg(desktop)]
            {
                use tauri::{
                    menu::{Menu, MenuItem},
                    tray::TrayIconBuilder,
                };
                let show = MenuItem::with_id(app, "show", "显示恒汐云", true, None::<&str>)?;
                let connect =
                    MenuItem::with_id(app, "connect", "开启/断开加速", true, None::<&str>)?;
                let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&show, &connect, &quit])?;
                TrayIconBuilder::new()
                    .icon(app.default_window_icon().unwrap().clone())
                    .menu(&menu)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "show" => {
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.show();
                                let _ = w.set_focus();
                            }
                        }
                        "quit" => match app.state::<mihomo::Core>().stop() {
                            Ok(()) => app.exit(0),
                            Err(e) => {
                                if let Some(w) = app.get_webview_window("main") {
                                    let _ = w.show();
                                    let _ = w.eval(format!(
                                        "showIsland({})",
                                        serde_json::to_string(&format!(
                                            "代理恢复失败，请重试断开: {e}"
                                        ))
                                        .unwrap()
                                    ));
                                }
                            }
                        },
                        "connect" => {
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.eval("toggleConnect()");
                            }
                        }
                        _ => {}
                    })
                    .build(app)?;
            }
            let _ = app.state::<mihomo::Core>().stop();
            Ok(())
        });
    builder
        .build(tauri::generate_context!())
        .expect("Failed to initialize Hengxiyun")
        .run(|app, event| match event {
            tauri::RunEvent::ExitRequested { api, .. } => {
                if let Err(e) = app.state::<mihomo::Core>().stop() {
                    api.prevent_exit();
                    if let Some(w) = app.get_webview_window("main") {
                        let _ = w.show();
                        let _ = w.eval(format!(
                            "showIsland({})",
                            serde_json::to_string(&format!("代理恢复失败: {e}")).unwrap()
                        ));
                    }
                }
            }
            tauri::RunEvent::Exit => {
                let _ = app.state::<mihomo::Core>().stop();
            }
            _ => {}
        });
}

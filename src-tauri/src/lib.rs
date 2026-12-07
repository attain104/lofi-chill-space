use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager,
};

static PINNED_STATE: AtomicBool = AtomicBool::new(false);

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let show_item = MenuItemBuilder::with_id("show", "显示主窗口").build(app)?;
            let pin_item = CheckMenuItemBuilder::with_id("pin", "窗口置顶")
                .checked(false)
                .build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "退出 Chill Space").build(app)?;

            let tray_menu = MenuBuilder::new(app)
                .item(&show_item)
                .item(&pin_item)
                .separator()
                .item(&quit_item)
                .build()?;

            let pin_handle = pin_item.clone();

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("Lo-Fi Chill Space · 窗前陪伴空间");

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder
                .on_menu_event(move |app, event| match event.id().as_ref() {
                    "show" => show_main_window(app),
                    "pin" => {
                        let next = !PINNED_STATE.load(Ordering::Relaxed);
                        PINNED_STATE.store(next, Ordering::Relaxed);
                        let _ = pin_handle.set_checked(next);
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.set_always_on_top(next);
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Lo-Fi Chill Space");
}

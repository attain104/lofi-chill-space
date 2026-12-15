mod ai;
mod pet;
mod save;
mod scheduler;
mod tts;

use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{
    menu::{CheckMenuItem, CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Wry,
};

const EVENT_WINDOW_PIN_CHANGED: &str = "window-pin-changed";

struct PinState {
    pinned: AtomicBool,
    tray_item: Mutex<Option<CheckMenuItem<Wry>>>,
}

impl Default for PinState {
    fn default() -> Self {
        Self {
            pinned: AtomicBool::new(false),
            tray_item: Mutex::new(None),
        }
    }
}

fn apply_pin_state(app: &AppHandle, pinned: bool) -> Result<bool, String> {
    if let Some(window) = app.get_webview_window("main") {
        window
            .set_always_on_top(pinned)
            .map_err(|err| err.to_string())?;
    }

    let state = app.state::<PinState>();
    state.pinned.store(pinned, Ordering::SeqCst);

    if let Ok(guard) = state.tray_item.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_checked(pinned);
        }
    }

    let _ = app.emit(EVENT_WINDOW_PIN_CHANGED, pinned);
    Ok(pinned)
}

#[tauri::command]
fn get_always_on_top(state: tauri::State<'_, PinState>) -> bool {
    state.pinned.load(Ordering::SeqCst)
}

#[tauri::command]
fn set_always_on_top(app: AppHandle, pinned: bool) -> Result<bool, String> {
    apply_pin_state(&app, pinned)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(PinState::default())
        .manage(pet::PetManagerState::default())
        .manage(scheduler::SchedulerState::default())
        .on_window_event(pet::handle_window_event)
        .on_menu_event(|app, event| {
            pet::handle_menu_event(app, event.id().as_ref());
        })
        .invoke_handler(tauri::generate_handler![
            get_always_on_top,
            set_always_on_top,
            tts::synthesize_edge_tts,
            tts::synthesize_http_tts,
            ai::chat_completion_proxy,
            pet::get_close_behavior,
            pet::set_close_behavior,
            pet::enter_pet_mode,
            pet::exit_pet_mode,
            pet::set_pet_size,
            pet::show_pet_context_menu,
            pet::broadcast_pet_snapshot,
            pet::emit_pet_command,
            pet::pet_window_ready,
            save::get_saves_dir_info,
            save::set_custom_saves_dir,
            save::pick_custom_saves_dir,
            save::write_native_save_snapshot,
            save::list_native_save_snapshots,
            save::read_native_save_snapshot,
            save::open_saves_folder,
            scheduler::sync_scheduler_state
        ])
        .setup(|app| {
            let show_item = MenuItemBuilder::with_id("show", "显示主窗口").build(app)?;
            let pet_item = MenuItemBuilder::with_id("pet", "切换 Q 版桌宠").build(app)?;
            let pin_item = CheckMenuItemBuilder::with_id("pin", "窗口置顶")
                .checked(false)
                .build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "退出 Chill Space").build(app)?;

            let tray_menu = MenuBuilder::new(app)
                .item(&show_item)
                .item(&pet_item)
                .item(&pin_item)
                .separator()
                .item(&quit_item)
                .build()?;

            if let Ok(mut guard) = app.state::<PinState>().tray_item.lock() {
                *guard = Some(pin_item.clone());
            }

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("Lo-Fi Chill Space · 窗前陪伴空间");

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => {
                        let app_clone = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = pet::exit_pet_mode_internal(&app_clone);
                        });
                    }
                    "pet" => {
                        let app_clone = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = pet::toggle_pet_mode(&app_clone);
                        });
                    }
                    "pin" => {
                        let current = app.state::<PinState>().pinned.load(Ordering::SeqCst);
                        let _ = apply_pin_state(app, !current);
                    }
                    "quit" => pet::request_app_exit(app),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app_clone = tray.app_handle().clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = pet::exit_pet_mode_internal(&app_clone);
                        });
                    }
                })
                .build(app)?;

            scheduler::start_background_scheduler(app.handle().clone());

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Lo-Fi Chill Space");
}

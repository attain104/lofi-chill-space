use serde::{Deserialize, Serialize};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use std::time::Duration;
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, Window, WindowEvent,
};

pub const EVENT_PET_STATE_SYNC: &str = "pet-state-sync";
pub const EVENT_PET_COMMAND: &str = "pet-command";
pub const EVENT_PET_REQUEST_SYNC: &str = "pet-request-sync";
pub const EVENT_MAIN_WINDOW_VISIBILITY: &str = "main-window-visibility";
pub const EVENT_PET_WINDOW_VISIBILITY: &str = "pet-window-visibility";

pub const MENU_PET_TOGGLE_TIMER: &str = "pet-toggle-timer";
pub const MENU_PET_SWITCH_PACK: &str = "pet-switch-pack";
pub const MENU_PET_OPEN_MAIN: &str = "pet-open-main";
pub const MENU_PET_QUIT: &str = "pet-quit";

const MAIN_WINDOW_LABEL: &str = "main";
pub const PET_WINDOW_LABEL: &str = "pet";
const PET_MARGIN_LOGICAL: f64 = 24.0;

pub struct PetManagerState {
    pub close_behavior: Mutex<String>,
    pub pet_size: Mutex<String>,
    pub latest_snapshot: Mutex<Option<serde_json::Value>>,
    pub pet_ready: AtomicBool,
    pub transitioning: AtomicBool,
    pub exiting: AtomicBool,
}

impl Default for PetManagerState {
    fn default() -> Self {
        Self {
            close_behavior: Mutex::new("pet".to_string()),
            pet_size: Mutex::new("md".to_string()),
            latest_snapshot: Mutex::new(None),
            pet_ready: AtomicBool::new(false),
            transitioning: AtomicBool::new(false),
            exiting: AtomicBool::new(false),
        }
    }
}

struct TransitionGuard<'a> {
    flag: &'a AtomicBool,
}

impl<'a> TransitionGuard<'a> {
    fn try_acquire(flag: &'a AtomicBool) -> Option<Self> {
        if flag.swap(true, Ordering::SeqCst) {
            None
        } else {
            Some(Self { flag })
        }
    }
}

impl Drop for TransitionGuard<'_> {
    fn drop(&mut self) {
        self.flag.store(false, Ordering::SeqCst);
    }
}

pub fn request_app_exit(app: &AppHandle) {
    app.state::<PetManagerState>()
        .exiting
        .store(true, Ordering::SeqCst);
    app.exit(0);
}

pub fn is_pet_window_ready(app: &AppHandle) -> bool {
    app.state::<PetManagerState>()
        .pet_ready
        .load(Ordering::SeqCst)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PetCommandPayload {
    pub action: String,
    pub payload: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CloseDecision {
    ShrinkToPet,
    HideToTray,
    ExitApp,
    RestoreMainFromPet,
    AllowDefault,
}

pub fn normalize_close_behavior(mode: &str) -> String {
    match mode.trim().to_ascii_lowercase().as_str() {
        "pet" => "pet".to_string(),
        "tray" => "tray".to_string(),
        "exit" => "exit".to_string(),
        _ => "pet".to_string(),
    }
}

pub fn normalize_pet_size(preset: &str) -> String {
    match preset.trim().to_ascii_lowercase().as_str() {
        "sm" => "sm".to_string(),
        "lg" => "lg".to_string(),
        _ => "md".to_string(),
    }
}

pub fn pet_size_dimensions(preset: &str) -> (f64, f64) {
    match normalize_pet_size(preset).as_str() {
        "sm" => (184.0, 212.0),
        "lg" => (268.0, 304.0),
        _ => (224.0, 256.0),
    }
}

pub fn resolve_close_decision(window_label: &str, close_behavior: &str) -> CloseDecision {
    match window_label {
        MAIN_WINDOW_LABEL => match normalize_close_behavior(close_behavior).as_str() {
            "tray" => CloseDecision::HideToTray,
            "exit" => CloseDecision::ExitApp,
            _ => CloseDecision::ShrinkToPet,
        },
        PET_WINDOW_LABEL => CloseDecision::RestoreMainFromPet,
        _ => CloseDecision::AllowDefault,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WorkAreaRect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

pub fn compute_pet_physical_position(
    area: WorkAreaRect,
    pet_logical_size: (f64, f64),
    scale_factor: f64,
    margin_logical: f64,
) -> (i32, i32) {
    let scale = if scale_factor.is_finite() && scale_factor > 0.0 {
        scale_factor
    } else {
        1.0
    };
    let (pet_logical_width, pet_logical_height) = pet_logical_size;
    let pet_phys_w = (pet_logical_width * scale).round() as i32;
    let pet_phys_h = (pet_logical_height * scale).round() as i32;
    let margin_phys = (margin_logical * scale).round() as i32;

    let offset_x = (area.width as i32 - pet_phys_w - margin_phys).max(0);
    let offset_y = (area.height as i32 - pet_phys_h - margin_phys).max(0);
    (area.x + offset_x, area.y + offset_y)
}

/// Returns true when at least half of the pet window overlaps at least one monitor's work area.
pub fn is_pet_rect_visible_on_work_areas(
    pos: (i32, i32),
    pet_phys_size: (i32, i32),
    work_areas: &[WorkAreaRect],
) -> bool {
    if work_areas.is_empty() || pet_phys_size.0 <= 0 || pet_phys_size.1 <= 0 {
        return false;
    }
    let px1 = pos.0;
    let py1 = pos.1;
    let px2 = pos.0.saturating_add(pet_phys_size.0);
    let py2 = pos.1.saturating_add(pet_phys_size.1);
    let total_area = (pet_phys_size.0 as i64) * (pet_phys_size.1 as i64);

    work_areas.iter().any(|area| {
        let ax1 = area.x;
        let ay1 = area.y;
        let ax2 = area.x.saturating_add(area.width as i32);
        let ay2 = area.y.saturating_add(area.height as i32);

        let overlap_w = (px2.min(ax2) - px1.max(ax1)).max(0) as i64;
        let overlap_h = (py2.min(ay2) - py1.max(ay1)).max(0) as i64;
        overlap_w * overlap_h * 2 >= total_area
    })
}

/// Clamps an existing pet window position into the closest containing work area so growing
/// from `sm` -> `lg` never pushes the pet behind the taskbar or off-screen.
pub fn clamp_pet_position_to_work_area(
    pos: (i32, i32),
    pet_phys_size: (i32, i32),
    area: WorkAreaRect,
) -> (i32, i32) {
    let max_x = area
        .x
        .saturating_add((area.width as i32 - pet_phys_size.0).max(0));
    let max_y = area
        .y
        .saturating_add((area.height as i32 - pet_phys_size.1).max(0));
    (pos.0.clamp(area.x, max_x), pos.1.clamp(area.y, max_y))
}

fn collect_monitor_work_areas(app: &AppHandle) -> Vec<WorkAreaRect> {
    app.available_monitors()
        .ok()
        .map(|monitors| {
            monitors
                .into_iter()
                .map(|m| {
                    let area = m.work_area();
                    WorkAreaRect {
                        x: area.position.x,
                        y: area.position.y,
                        width: area.size.width,
                        height: area.size.height,
                    }
                })
                .collect()
        })
        .unwrap_or_default()
}

fn place_pet_at_primary_bottom_right(
    app: &AppHandle,
    pet_window: &WebviewWindow,
    logical_size: (f64, f64),
) {
    if let Ok(Some(monitor)) = app.primary_monitor() {
        let area = monitor.work_area();
        let (pos_x, pos_y) = compute_pet_physical_position(
            WorkAreaRect {
                x: area.position.x,
                y: area.position.y,
                width: area.size.width,
                height: area.size.height,
            },
            logical_size,
            monitor.scale_factor(),
            PET_MARGIN_LOGICAL,
        );
        let _ = pet_window.set_position(PhysicalPosition::new(pos_x, pos_y));
    }
}

fn ensure_pet_position_on_screen(
    app: &AppHandle,
    pet_window: &WebviewWindow,
    logical_size: (f64, f64),
) {
    let scale = pet_window.scale_factor().unwrap_or(1.0);
    let phys_size = (
        (logical_size.0 * scale).round() as i32,
        (logical_size.1 * scale).round() as i32,
    );
    let work_areas = collect_monitor_work_areas(app);
    let current_pos = pet_window.outer_position().ok().map(|p| (p.x, p.y));

    match current_pos {
        Some(pos) if is_pet_rect_visible_on_work_areas(pos, phys_size, &work_areas) => {
            if let Ok(Some(monitor)) = pet_window.current_monitor() {
                let area = monitor.work_area();
                let rect = WorkAreaRect {
                    x: area.position.x,
                    y: area.position.y,
                    width: area.size.width,
                    height: area.size.height,
                };
                let clamped = clamp_pet_position_to_work_area(pos, phys_size, rect);
                if clamped != pos {
                    let _ = pet_window.set_position(PhysicalPosition::new(clamped.0, clamped.1));
                }
            }
        }
        _ => place_pet_at_primary_bottom_right(app, pet_window, logical_size),
    }
}

fn read_close_behavior(state: &PetManagerState) -> String {
    state
        .close_behavior
        .lock()
        .map(|g| normalize_close_behavior(&g))
        .unwrap_or_else(|_| "pet".to_string())
}

fn read_pet_size(state: &PetManagerState) -> String {
    state
        .pet_size
        .lock()
        .map(|g| normalize_pet_size(&g))
        .unwrap_or_else(|_| "md".to_string())
}

fn read_latest_snapshot(state: &PetManagerState) -> Option<serde_json::Value> {
    state.latest_snapshot.lock().ok().and_then(|g| g.clone())
}

fn notify_main_window_visibility(app: &AppHandle, visible: bool) {
    let _ = app.emit_to(MAIN_WINDOW_LABEL, EVENT_MAIN_WINDOW_VISIBILITY, visible);
}

fn notify_pet_window_visibility(app: &AppHandle, visible: bool) {
    let _ = app.emit_to(PET_WINDOW_LABEL, EVENT_PET_WINDOW_VISIBILITY, visible);
}

fn show_main_window(app: &AppHandle) {
    if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = main_window.unminimize();
        if main_window.show().is_ok() {
            let _ = main_window.set_focus();
            notify_main_window_visibility(app, true);
        }
    }
}

fn emit_latest_snapshot(app: &AppHandle) {
    let snapshot = read_latest_snapshot(&app.state::<PetManagerState>());
    if let Some(value) = snapshot {
        let _ = app.emit_to(PET_WINDOW_LABEL, EVENT_PET_STATE_SYNC, value);
    }
}

fn request_main_snapshot_sync(app: &AppHandle) {
    let _ = app.emit_to(MAIN_WINDOW_LABEL, EVENT_PET_REQUEST_SYNC, ());
}

pub fn ensure_pet_window(app: &AppHandle) -> Result<(), String> {
    let size_preset = read_pet_size(&app.state::<PetManagerState>());
    let (width, height) = pet_size_dimensions(&size_preset);

    let freshly_created = if let Some(pet_window) = app.get_webview_window(PET_WINDOW_LABEL) {
        let _ = pet_window.set_size(LogicalSize::new(width, height));
        ensure_pet_position_on_screen(app, &pet_window, (width, height));
        let _ = pet_window.unminimize();
        let _ = pet_window.set_always_on_top(true);
        pet_window.show().map_err(|err| err.to_string())?;
        notify_pet_window_visibility(app, true);
        false
    } else {
        // Mark not-ready BEFORE building so an early pet_window_ready() is never overwritten
        app.state::<PetManagerState>()
            .pet_ready
            .store(false, Ordering::SeqCst);

        let pet_window = WebviewWindowBuilder::new(
            app,
            PET_WINDOW_LABEL,
            WebviewUrl::App("pet.html".into()),
        )
        .title("Chill Space 桌宠")
        .inner_size(width, height)
        .transparent(true)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .visible(false)
        .build()
        .map_err(|err| err.to_string())?;

        place_pet_at_primary_bottom_right(app, &pet_window, (width, height));
        pet_window.show().map_err(|err| err.to_string())?;
        let _ = pet_window.set_always_on_top(true);
        notify_pet_window_visibility(app, true);
        true
    };

    request_main_snapshot_sync(app);
    emit_latest_snapshot(app);

    let app_clone = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(250)).await;
        emit_latest_snapshot(&app_clone);
        if freshly_created {
            tokio::time::sleep(Duration::from_millis(550)).await;
            emit_latest_snapshot(&app_clone);
        }
    });

    Ok(())
}

pub fn enter_pet_mode_internal(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<PetManagerState>();
    let Some(_guard) = TransitionGuard::try_acquire(&state.transitioning) else {
        return Ok(());
    };

    // Ask main window to push a fresh snapshot before it hides, then create/show pet FIRST.
    request_main_snapshot_sync(app);
    ensure_pet_window(app)?;
    if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        if main_window.hide().is_ok() {
            notify_main_window_visibility(app, false);
        }
    }
    Ok(())
}

pub fn exit_pet_mode_internal(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<PetManagerState>();
    let Some(_guard) = TransitionGuard::try_acquire(&state.transitioning) else {
        return Ok(());
    };

    let _ = crate::scheduler::drain_pending_pet_alarms(app);
    if let Some(pet_window) = app.get_webview_window(PET_WINDOW_LABEL) {
        if pet_window.hide().is_ok() {
            notify_pet_window_visibility(app, false);
        }
    }
    show_main_window(app);
    Ok(())
}

pub fn handle_window_event(window: &Window, event: &WindowEvent) {
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            let app = window.app_handle();
            let behavior = read_close_behavior(&app.state::<PetManagerState>());
            match resolve_close_decision(window.label(), &behavior) {
                CloseDecision::ShrinkToPet => {
                    api.prevent_close();
                    // Never build a new WebView2 synchronously inside Win32 WM_CLOSE (WndProc);
                    // dispatch onto the async runtime so pet creation marshals safely outside WndProc.
                    let app_clone = app.clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = enter_pet_mode_internal(&app_clone);
                    });
                }
                CloseDecision::HideToTray => {
                    api.prevent_close();
                    if window.hide().is_ok() {
                        notify_main_window_visibility(app, false);
                    }
                }
                CloseDecision::ExitApp => {
                    request_app_exit(app);
                }
                CloseDecision::RestoreMainFromPet => {
                    api.prevent_close();
                    let app_clone = app.clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = exit_pet_mode_internal(&app_clone);
                    });
                }
                CloseDecision::AllowDefault => {}
            }
        }
        WindowEvent::Destroyed if window.label() == PET_WINDOW_LABEL => {
            let app = window.app_handle();
            let state = app.state::<PetManagerState>();
            state.pet_ready.store(false, Ordering::SeqCst);
            // Guard against zombie state: if pet is unexpectedly destroyed while main is hidden
            // and the app is not shutting down, bring the main window back.
            if !state.exiting.load(Ordering::SeqCst) {
                let main_visible = app
                    .get_webview_window(MAIN_WINDOW_LABEL)
                    .and_then(|win| win.is_visible().ok())
                    .unwrap_or(false);
                if !main_visible {
                    show_main_window(app);
                }
            }
        }
        _ => {}
    }
}

pub fn toggle_pet_mode(app: &AppHandle) -> Result<(), String> {
    let pet_visible = app
        .get_webview_window(PET_WINDOW_LABEL)
        .and_then(|win| win.is_visible().ok())
        .unwrap_or(false);

    if pet_visible {
        exit_pet_mode_internal(app)
    } else {
        enter_pet_mode_internal(app)
    }
}

pub fn handle_menu_event(app: &AppHandle, menu_id: &str) {
    match menu_id {
        MENU_PET_TOGGLE_TIMER => {
            let _ = app.emit(
                EVENT_PET_COMMAND,
                PetCommandPayload {
                    action: "toggle-timer".to_string(),
                    payload: None,
                },
            );
        }
        MENU_PET_SWITCH_PACK => {
            let _ = app.emit(
                EVENT_PET_COMMAND,
                PetCommandPayload {
                    action: "switch-pack".to_string(),
                    payload: None,
                },
            );
        }
        MENU_PET_OPEN_MAIN => {
            let app_clone = app.clone();
            tauri::async_runtime::spawn(async move {
                let _ = exit_pet_mode_internal(&app_clone);
            });
        }
        MENU_PET_QUIT => {
            request_app_exit(app);
        }
        _ => {}
    }
}

#[tauri::command]
pub fn get_close_behavior(state: tauri::State<'_, PetManagerState>) -> String {
    read_close_behavior(&state)
}

#[tauri::command]
pub fn set_close_behavior(
    state: tauri::State<'_, PetManagerState>,
    mode: String,
) -> Result<String, String> {
    let normalized = normalize_close_behavior(&mode);
    if let Ok(mut guard) = state.close_behavior.lock() {
        *guard = normalized.clone();
    }
    Ok(normalized)
}

#[tauri::command]
pub async fn enter_pet_mode(app: AppHandle) -> Result<(), String> {
    enter_pet_mode_internal(&app)
}

#[tauri::command]
pub async fn exit_pet_mode(app: AppHandle) -> Result<(), String> {
    exit_pet_mode_internal(&app)
}

#[tauri::command]
pub fn show_pet_context_menu(
    app: AppHandle,
    timer_running: bool,
    pack_id: String,
) -> Result<(), String> {
    let Some(pet_window) = app.get_webview_window(PET_WINDOW_LABEL) else {
        return Err("pet window not found".to_string());
    };

    let timer_label = if timer_running {
        "暂停计时"
    } else {
        "开始专注"
    };
    let switch_label = if pack_id.eq_ignore_ascii_case("eri") {
        "切换陪伴 · 小屿"
    } else {
        "切换陪伴 · 绘里"
    };

    let toggle_item = MenuItemBuilder::with_id(MENU_PET_TOGGLE_TIMER, timer_label)
        .build(&app)
        .map_err(|err| err.to_string())?;
    let switch_item = MenuItemBuilder::with_id(MENU_PET_SWITCH_PACK, switch_label)
        .build(&app)
        .map_err(|err| err.to_string())?;
    let open_main_item = MenuItemBuilder::with_id(MENU_PET_OPEN_MAIN, "展开主窗口")
        .build(&app)
        .map_err(|err| err.to_string())?;
    let quit_item = MenuItemBuilder::with_id(MENU_PET_QUIT, "退出 Chill Space")
        .build(&app)
        .map_err(|err| err.to_string())?;

    let menu = MenuBuilder::new(&app)
        .item(&toggle_item)
        .item(&switch_item)
        .item(&open_main_item)
        .separator()
        .item(&quit_item)
        .build()
        .map_err(|err| err.to_string())?;

    pet_window.popup_menu(&menu).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn set_pet_size(
    app: AppHandle,
    state: tauri::State<'_, PetManagerState>,
    preset: String,
) -> Result<String, String> {
    let normalized = normalize_pet_size(&preset);
    if let Ok(mut guard) = state.pet_size.lock() {
        *guard = normalized.clone();
    }

    if let Some(pet_window) = app.get_webview_window(PET_WINDOW_LABEL) {
        let (width, height) = pet_size_dimensions(&normalized);
        pet_window
            .set_size(LogicalSize::new(width, height))
            .map_err(|err| err.to_string())?;
        ensure_pet_position_on_screen(&app, &pet_window, (width, height));
    }

    Ok(normalized)
}

#[tauri::command]
pub fn broadcast_pet_snapshot(
    app: AppHandle,
    state: tauri::State<'_, PetManagerState>,
    snapshot: serde_json::Value,
) -> Result<(), String> {
    if let Ok(mut guard) = state.latest_snapshot.lock() {
        *guard = Some(snapshot.clone());
    }
    let pet_visible = app
        .get_webview_window(PET_WINDOW_LABEL)
        .and_then(|win| win.is_visible().ok())
        .unwrap_or(false);
    if pet_visible {
        app.emit_to(PET_WINDOW_LABEL, EVENT_PET_STATE_SYNC, snapshot)
            .map_err(|err| err.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn pet_window_ready(app: AppHandle) -> Result<(), String> {
    app.state::<PetManagerState>()
        .pet_ready
        .store(true, Ordering::SeqCst);

    request_main_snapshot_sync(&app);

    let snapshot = read_latest_snapshot(&app.state::<PetManagerState>());
    if let Some(value) = snapshot {
        let _ = app.emit_to(PET_WINDOW_LABEL, EVENT_PET_STATE_SYNC, value);
    }

    let pending_alarms = crate::scheduler::drain_pending_pet_alarms(&app);
    for alarm in pending_alarms {
        let _ = app.emit_to(
            PET_WINDOW_LABEL,
            crate::scheduler::EVENT_SCHEDULER_ALARM,
            alarm,
        );
    }
    Ok(())
}

#[tauri::command]
pub async fn emit_pet_command(app: AppHandle, command: PetCommandPayload) -> Result<(), String> {
    match command.action.as_str() {
        "open-main" => {
            let res = exit_pet_mode_internal(&app);
            if command.payload.is_some() {
                let _ = app.emit(EVENT_PET_COMMAND, command);
            }
            res
        }
        "quit" => {
            request_app_exit(&app);
            Ok(())
        }
        _ => app
            .emit(EVENT_PET_COMMAND, command)
            .map_err(|err| err.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pet_size_dimensions_maps_presets_and_fallback() {
        assert_eq!(pet_size_dimensions("sm"), (184.0, 212.0));
        assert_eq!(pet_size_dimensions("md"), (224.0, 256.0));
        assert_eq!(pet_size_dimensions("lg"), (268.0, 304.0));
        assert_eq!(pet_size_dimensions("LG"), (268.0, 304.0));
        assert_eq!(pet_size_dimensions("unknown"), (224.0, 256.0));
    }

    #[test]
    fn normalize_close_behavior_validates_and_defaults_to_pet() {
        assert_eq!(normalize_close_behavior("pet"), "pet");
        assert_eq!(normalize_close_behavior("tray"), "tray");
        assert_eq!(normalize_close_behavior("exit"), "exit");
        assert_eq!(normalize_close_behavior(" TRAY "), "tray");
        assert_eq!(normalize_close_behavior("invalid"), "pet");
        assert_eq!(normalize_close_behavior(""), "pet");
    }

    #[test]
    fn close_decision_transitions_cover_main_pet_and_other_windows() {
        assert_eq!(
            resolve_close_decision("main", "pet"),
            CloseDecision::ShrinkToPet
        );
        assert_eq!(
            resolve_close_decision("main", "tray"),
            CloseDecision::HideToTray
        );
        assert_eq!(
            resolve_close_decision("main", "exit"),
            CloseDecision::ExitApp
        );
        assert_eq!(
            resolve_close_decision("main", "bogus"),
            CloseDecision::ShrinkToPet
        );
        // Closing pet window always hides pet and restores main window
        assert_eq!(
            resolve_close_decision("pet", "exit"),
            CloseDecision::RestoreMainFromPet
        );
        assert_eq!(
            resolve_close_decision("pet", "tray"),
            CloseDecision::RestoreMainFromPet
        );
        assert_eq!(
            resolve_close_decision("aux", "pet"),
            CloseDecision::AllowDefault
        );
    }

    #[test]
    fn compute_pet_physical_position_places_near_bottom_right_with_dpi_scaling() {
        let area = WorkAreaRect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1040,
        };
        let (x, y) = compute_pet_physical_position(area, (224.0, 256.0), 1.5, 24.0);
        // 224 * 1.5 = 336, 256 * 1.5 = 384, margin = 36
        assert_eq!(x, 1920 - 336 - 36);
        assert_eq!(y, 1040 - 384 - 36);
    }

    #[test]
    fn compute_pet_physical_position_clamps_on_small_work_area() {
        let area = WorkAreaRect {
            x: 100,
            y: 50,
            width: 200,
            height: 180,
        };
        let (x, y) = compute_pet_physical_position(area, (268.0, 304.0), 1.0, 24.0);
        assert_eq!(x, 100);
        assert_eq!(y, 50);
    }

    #[test]
    fn pet_manager_state_transitions_update_behavior_size_and_snapshot() {
        let state = PetManagerState::default();
        assert_eq!(read_close_behavior(&state), "pet");
        assert_eq!(read_pet_size(&state), "md");
        assert!(read_latest_snapshot(&state).is_none());

        *state.close_behavior.lock().unwrap() = normalize_close_behavior("tray");
        *state.pet_size.lock().unwrap() = normalize_pet_size("lg");
        *state.latest_snapshot.lock().unwrap() = Some(serde_json::json!({
            "packId": "eri",
            "timerStatus": "running"
        }));

        assert_eq!(read_close_behavior(&state), "tray");
        assert_eq!(read_pet_size(&state), "lg");
        assert_eq!(
            read_latest_snapshot(&state)
                .and_then(|v| v.get("packId").and_then(|p| p.as_str()).map(String::from)),
            Some("eri".to_string())
        );
    }

    #[test]
    fn pet_visibility_and_clamp_prevent_offscreen_or_taskbar_overflow() {
        let areas = vec![WorkAreaRect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1040,
        }];
        // Mostly inside work area -> visible
        assert!(is_pet_rect_visible_on_work_areas(
            (1600, 750),
            (224, 256),
            &areas
        ));
        // Disconnected second monitor coordinates -> off-screen
        assert!(!is_pet_rect_visible_on_work_areas(
            (2400, 300),
            (224, 256),
            &areas
        ));
        // Dragged mostly below bottom edge -> off-screen
        assert!(!is_pet_rect_visible_on_work_areas(
            (1600, 960),
            (224, 256),
            &areas
        ));
        // Growing sm -> lg near bottom-right clamps back cleanly inside work area
        assert_eq!(
            clamp_pet_position_to_work_area((1720, 820), (268, 304), areas[0]),
            (1920 - 268, 1040 - 304)
        );
    }

    #[test]
    fn transition_guard_blocks_reentrant_pet_toggles_and_releases_on_drop() {
        let state = PetManagerState::default();
        let first = TransitionGuard::try_acquire(&state.transitioning);
        assert!(first.is_some());
        assert!(TransitionGuard::try_acquire(&state.transitioning).is_none());
        drop(first);
        assert!(TransitionGuard::try_acquire(&state.transitioning).is_some());
    }
}

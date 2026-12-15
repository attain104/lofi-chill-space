use serde::{Deserialize, Serialize};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use std::time::Duration;
use tauri::{
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder,
    Window, WindowEvent,
};

pub const EVENT_PET_STATE_SYNC: &str = "pet-state-sync";
pub const EVENT_PET_COMMAND: &str = "pet-command";

const MAIN_WINDOW_LABEL: &str = "main";
pub const PET_WINDOW_LABEL: &str = "pet";
const PET_MARGIN_LOGICAL: f64 = 24.0;

pub struct PetManagerState {
    pub close_behavior: Mutex<String>,
    pub pet_size: Mutex<String>,
    pub latest_snapshot: Mutex<Option<serde_json::Value>>,
    pub pet_ready: AtomicBool,
}

impl Default for PetManagerState {
    fn default() -> Self {
        Self {
            close_behavior: Mutex::new("pet".to_string()),
            pet_size: Mutex::new("md".to_string()),
            latest_snapshot: Mutex::new(None),
            pet_ready: AtomicBool::new(false),
        }
    }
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

fn show_main_window(app: &AppHandle) {
    if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = main_window.unminimize();
        let _ = main_window.show();
        let _ = main_window.set_focus();
    }
}

fn emit_latest_snapshot(app: &AppHandle) {
    let snapshot = read_latest_snapshot(&app.state::<PetManagerState>());
    if let Some(value) = snapshot {
        let _ = app.emit(EVENT_PET_STATE_SYNC, value);
    }
}

pub fn ensure_pet_window(app: &AppHandle) -> Result<(), String> {
    let size_preset = read_pet_size(&app.state::<PetManagerState>());
    let (width, height) = pet_size_dimensions(&size_preset);

    let freshly_created = if let Some(pet_window) = app.get_webview_window(PET_WINDOW_LABEL) {
        let _ = pet_window.set_size(LogicalSize::new(width, height));
        let _ = pet_window.unminimize();
        let _ = pet_window.set_always_on_top(true);
        pet_window.show().map_err(|err| err.to_string())?;
        false
    } else {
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

        if let Ok(Some(monitor)) = app.primary_monitor() {
            let area = monitor.work_area();
            let (pos_x, pos_y) = compute_pet_physical_position(
                WorkAreaRect {
                    x: area.position.x,
                    y: area.position.y,
                    width: area.size.width,
                    height: area.size.height,
                },
                (width, height),
                monitor.scale_factor(),
                PET_MARGIN_LOGICAL,
            );
            let _ = pet_window.set_position(PhysicalPosition::new(pos_x, pos_y));
        }

        pet_window.show().map_err(|err| err.to_string())?;
        let _ = pet_window.set_always_on_top(true);
        app.state::<PetManagerState>()
            .pet_ready
            .store(false, Ordering::SeqCst);
        true
    };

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

pub fn handle_window_event(window: &Window, event: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = event {
        let app = window.app_handle();
        let behavior = read_close_behavior(&app.state::<PetManagerState>());
        match resolve_close_decision(window.label(), &behavior) {
            CloseDecision::ShrinkToPet => {
                api.prevent_close();
                let _ = window.hide();
                let _ = ensure_pet_window(app);
            }
            CloseDecision::HideToTray => {
                api.prevent_close();
                let _ = window.hide();
            }
            CloseDecision::ExitApp => {
                app.exit(0);
            }
            CloseDecision::RestoreMainFromPet => {
                api.prevent_close();
                let _ = window.hide();
                show_main_window(app);
            }
            CloseDecision::AllowDefault => {}
        }
    }
}

pub fn toggle_pet_mode(app: &AppHandle) -> Result<(), String> {
    let pet_visible = app
        .get_webview_window(PET_WINDOW_LABEL)
        .and_then(|win| win.is_visible().ok())
        .unwrap_or(false);

    if pet_visible {
        exit_pet_mode(app.clone())
    } else {
        enter_pet_mode(app.clone())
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
pub fn enter_pet_mode(app: AppHandle) -> Result<(), String> {
    ensure_pet_window(&app)?;
    if let Some(main_window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = main_window.hide();
    }
    Ok(())
}

#[tauri::command]
pub fn exit_pet_mode(app: AppHandle) -> Result<(), String> {
    let _ = crate::scheduler::drain_pending_pet_alarms(&app);
    if let Some(pet_window) = app.get_webview_window(PET_WINDOW_LABEL) {
        let _ = pet_window.hide();
    }
    show_main_window(&app);
    Ok(())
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
    app.emit(EVENT_PET_STATE_SYNC, snapshot)
        .map_err(|err| err.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn pet_window_ready(app: AppHandle) -> Result<(), String> {
    app.state::<PetManagerState>()
        .pet_ready
        .store(true, Ordering::SeqCst);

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
pub fn emit_pet_command(app: AppHandle, command: PetCommandPayload) -> Result<(), String> {
    match command.action.as_str() {
        "open-main" => {
            let res = exit_pet_mode(app.clone());
            if command.payload.is_some() {
                let _ = app.emit(EVENT_PET_COMMAND, command);
            }
            res
        }
        "quit" => {
            app.exit(0);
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
}

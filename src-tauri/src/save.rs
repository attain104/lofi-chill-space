use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Manager};

const SAVES_DIR_NAME: &str = "saves";
const SAVE_CONFIG_FILENAME: &str = "save_config.json";
const LATEST_SAVE_FILENAME: &str = "latest.json";
const MAX_ROTATING_FILES: usize = 8;
const MAX_SAVE_FILE_BYTES: usize = 16 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NativeSaveMeta {
    pub filename: String,
    pub size_bytes: u64,
    pub modified_at_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latest_mirrored: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latest_mirror_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SavesDirInfo {
    pub current_dir: String,
    pub default_dir: String,
    pub is_custom: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct SavePathConfig {
    custom_saves_dir: Option<String>,
}

/// Validates a save filename strictly against path traversal and unexpected extensions.
pub fn validate_save_filename(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 96 {
        return Err("存档文件名长度无效".to_string());
    }
    if trimmed.contains('/') || trimmed.contains('\\') || trimmed.contains("..") {
        return Err("存档文件名包含非法路径字符".to_string());
    }
    if !trimmed.ends_with(".json") {
        return Err("存档文件必须是 .json 格式".to_string());
    }
    if !trimmed
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'))
    {
        return Err("存档文件名仅允许字母、数字、点、短横线与下划线".to_string());
    }
    Ok(trimmed.to_string())
}

/// Validates and probes a user-selected custom save directory path.
pub fn validate_custom_saves_dir(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim().trim_matches('"').trim_matches('\'').trim();
    if trimmed.is_empty() {
        return Err("存档目录路径不能为空".to_string());
    }
    let path = PathBuf::from(trimmed);
    if !path.is_absolute() {
        return Err("请指定完整的绝对路径（例如 D:\\ChillSpaceSaves）".to_string());
    }
    if path.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err("存档目录路径不能包含相对上级目录（..）".to_string());
    }
    if path.parent().is_none() {
        return Err("不能直接将磁盘根目录设为存档目录，请选择或新建子文件夹".to_string());
    }
    if path.exists() && !path.is_dir() {
        return Err("目标路径已存在且不是文件夹".to_string());
    }
    fs::create_dir_all(&path).map_err(|err| format!("无法创建目标存档目录: {err}"))?;

    // Real writability probe so read-only / protected folders fail immediately before saving config
    let probe_path = path.join(format!(".chillspace-probe-{}.tmp", uuid::Uuid::new_v4()));
    let probe_res = fs::File::create(&probe_path)
        .and_then(|mut f| f.write_all(b"ok"))
        .map_err(|err| format!("目标目录没有写入权限: {err}"));
    let _ = fs::remove_file(&probe_path);
    probe_res?;

    Ok(path)
}

fn read_save_config_from_dir(app_data_dir: &Path) -> SavePathConfig {
    let cfg_path = app_data_dir.join(SAVE_CONFIG_FILENAME);
    let Ok(raw) = fs::read_to_string(cfg_path) else {
        return SavePathConfig::default();
    };
    serde_json::from_str::<SavePathConfig>(&raw).unwrap_or_default()
}

fn write_save_config_to_dir(app_data_dir: &Path, config: &SavePathConfig) -> Result<(), String> {
    fs::create_dir_all(app_data_dir)
        .map_err(|err| format!("无法创建应用配置目录: {err}"))?;
    let cfg_path = app_data_dir.join(SAVE_CONFIG_FILENAME);
    let json = serde_json::to_string_pretty(config)
        .map_err(|err| format!("序列化存档路径配置失败: {err}"))?;
    atomic_write_bytes(&cfg_path, json.as_bytes())
}

fn default_saves_dir(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join(SAVES_DIR_NAME)
}

fn resolve_saves_dir_from_base(app_data_dir: &Path) -> Result<PathBuf, String> {
    let cfg = read_save_config_from_dir(app_data_dir);
    if let Some(custom) = cfg.custom_saves_dir.as_deref() {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            let custom_path = PathBuf::from(trimmed);
            fs::create_dir_all(&custom_path).map_err(|err| {
                format!("自定义存档目录当前不可用（{trimmed}），请检查路径或在设置中恢复默认目录: {err}")
            })?;
            return Ok(custom_path);
        }
    }
    let dir = default_saves_dir(app_data_dir);
    fs::create_dir_all(&dir).map_err(|err| format!("无法创建本地存档目录: {err}"))?;
    Ok(dir)
}

fn build_saves_dir_info(app_data_dir: &Path) -> SavesDirInfo {
    let default_dir = default_saves_dir(app_data_dir);
    let cfg = read_save_config_from_dir(app_data_dir);
    match cfg
        .custom_saves_dir
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(custom) => SavesDirInfo {
            current_dir: custom.to_string(),
            default_dir: default_dir.to_string_lossy().to_string(),
            is_custom: true,
        },
        None => {
            let def_str = default_dir.to_string_lossy().to_string();
            SavesDirInfo {
                current_dir: def_str.clone(),
                default_dir: def_str,
                is_custom: false,
            }
        }
    }
}

fn resolve_app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|err| format!("无法定位本地应用数据目录: {err}"))
}

fn resolve_saves_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = resolve_app_data_dir(app)?;
    resolve_saves_dir_from_base(&base)
}

/// Atomically writes UTF-8 JSON content to `target_path` via a unique `.tmp` sibling + fsync + safe swap.
fn atomic_write_bytes(target_path: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = target_path
        .parent()
        .ok_or_else(|| "存档路径无效".to_string())?;
    let base_name = target_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("save");
    let token = uuid::Uuid::new_v4();
    let tmp_path = parent.join(format!(".{base_name}.{token}.tmp"));

    {
        let mut file = fs::File::create(&tmp_path)
            .map_err(|err| format!("创建临时存档文件失败: {err}"))?;
        if let Err(err) = file.write_all(bytes) {
            let _ = fs::remove_file(&tmp_path);
            return Err(format!("写入存档数据失败: {err}"));
        }
        if let Err(err) = file.sync_all() {
            let _ = fs::remove_file(&tmp_path);
            return Err(format!("同步存档到磁盘失败: {err}"));
        }
    }

    if let Err(rename_err) = fs::rename(&tmp_path, target_path) {
        // On Windows, renaming over an existing file can fail in some filesystem layers.
        // Move the existing target aside to `.bak` first so we can roll back if the swap fails.
        if target_path.exists() {
            let bak_path = parent.join(format!(".{base_name}.{token}.bak"));
            if let Err(bak_err) = fs::rename(target_path, &bak_path) {
                let _ = fs::remove_file(&tmp_path);
                return Err(format!("提交原子存档失败: {rename_err}; {bak_err}"));
            }
            if let Err(swap_err) = fs::rename(&tmp_path, target_path) {
                let _ = fs::rename(&bak_path, target_path);
                let _ = fs::remove_file(&tmp_path);
                return Err(format!("提交原子存档失败并已回滚旧档: {swap_err}"));
            }
            let _ = fs::remove_file(&bak_path);
        } else {
            let _ = fs::remove_file(&tmp_path);
            return Err(format!("提交原子存档失败: {rename_err}"));
        }
    }

    Ok(())
}

fn read_meta_for_path(path: &Path, filename: String) -> Option<NativeSaveMeta> {
    let meta = fs::metadata(path).ok()?;
    if !meta.is_file() {
        return None;
    }
    let modified_at_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    Some(NativeSaveMeta {
        filename,
        size_bytes: meta.len(),
        modified_at_ms,
        latest_mirrored: None,
        latest_mirror_error: None,
    })
}

pub fn write_save_into_dir(
    dir: &Path,
    filename: &str,
    json_content: &str,
    mirror_latest: bool,
) -> Result<NativeSaveMeta, String> {
    let safe_name = validate_save_filename(filename)?;
    let bytes = json_content.as_bytes();
    if bytes.is_empty() || bytes.len() > MAX_SAVE_FILE_BYTES {
        return Err("存档内容为空或超过 16MB 安全上限".to_string());
    }
    // Validate JSON syntax before touching disk so broken strings never overwrite good saves
    serde_json::from_str::<serde_json::Value>(json_content)
        .map_err(|err| format!("存档 JSON 格式无效: {err}"))?;

    fs::create_dir_all(dir).map_err(|err| format!("创建存档目录失败: {err}"))?;

    let target = dir.join(&safe_name);
    atomic_write_bytes(&target, bytes)?;

    let (latest_mirrored, latest_mirror_error) =
        if mirror_latest && safe_name != LATEST_SAVE_FILENAME {
            let latest_path = dir.join(LATEST_SAVE_FILENAME);
            match atomic_write_bytes(&latest_path, bytes) {
                Ok(()) => (Some(true), None),
                Err(err) => (Some(false), Some(err)),
            }
        } else {
            (None, None)
        };

    rotate_saves_in_dir(dir, MAX_ROTATING_FILES);

    let mut meta = read_meta_for_path(&target, safe_name)
        .ok_or_else(|| "写入后读取存档元信息失败".to_string())?;
    meta.latest_mirrored = latest_mirrored;
    meta.latest_mirror_error = latest_mirror_error;
    Ok(meta)
}

pub fn list_saves_in_dir(dir: &Path) -> Result<Vec<NativeSaveMeta>, String> {
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let entries = fs::read_dir(dir).map_err(|err| format!("读取本地存档目录失败: {err}"))?;
    let mut list = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !name.ends_with(".json") || name.starts_with('.') {
            continue;
        }
        if let Some(meta) = read_meta_for_path(&path, name.to_string()) {
            list.push(meta);
        }
    }
    list.sort_by(|a, b| {
        b.modified_at_ms
            .cmp(&a.modified_at_ms)
            .then_with(|| a.filename.cmp(&b.filename))
    });
    Ok(list)
}

pub fn read_save_from_dir(dir: &Path, filename: &str) -> Result<String, String> {
    let safe_name = validate_save_filename(filename)?;
    let path = dir.join(&safe_name);
    let meta = fs::metadata(&path).map_err(|err| format!("找不到存档文件: {err}"))?;
    if !meta.is_file() {
        return Err("目标不是有效文件".to_string());
    }
    if meta.len() as usize > MAX_SAVE_FILE_BYTES {
        return Err("存档文件超过 16MB 安全上限".to_string());
    }
    fs::read_to_string(&path).map_err(|err| format!("读取本地存档失败: {err}"))
}

fn is_managed_rotating_save(filename: &str) -> bool {
    filename.starts_with("auto-")
        || filename.starts_with("manual-")
        || filename.starts_with("pre-restore-")
        || filename.starts_with("restored-")
}

fn rotate_saves_in_dir(dir: &Path, max_rotating: usize) {
    let Ok(mut entries) = list_saves_in_dir(dir) else {
        return;
    };
    // Only rotate app-managed snapshot prefixes; never delete latest.json or user-placed JSON files
    entries.retain(|item| {
        item.filename != LATEST_SAVE_FILENAME && is_managed_rotating_save(&item.filename)
    });
    if entries.len() <= max_rotating {
        return;
    }
    for stale in entries.into_iter().skip(max_rotating) {
        let _ = fs::remove_file(dir.join(stale.filename));
    }
}

#[cfg(target_os = "windows")]
fn pick_folder_windows(
    owner_hwnd: isize,
    initial_dir: Option<&Path>,
) -> Result<Option<String>, String> {
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Foundation::{ERROR_CANCELLED, HWND};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{
        FileOpenDialog, IFileOpenDialog, IShellItem, SHCreateItemFromParsingName,
        FOS_FORCEFILESYSTEM, FOS_PATHMUSTEXIST, FOS_PICKFOLDERS, SIGDN_FILESYSPATH,
    };

    struct ComGuard(bool);
    impl Drop for ComGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe {
                    CoUninitialize();
                }
            }
        }
    }

    unsafe {
        let init_hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let _guard = ComGuard(init_hr.is_ok());

        let dialog: IFileOpenDialog =
            CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)
                .map_err(|err| format!("无法打开系统文件夹选择器: {err}"))?;

        let current_opts = dialog
            .GetOptions()
            .map_err(|err| format!("读取对话框选项失败: {err}"))?;
        dialog
            .SetOptions(current_opts | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST)
            .map_err(|err| format!("配置文件夹选择选项失败: {err}"))?;

        let title = HSTRING::from("选择 Lo-Fi Chill Space 本地存档目录");
        let _ = dialog.SetTitle(PCWSTR(title.as_ptr()));

        if let Some(dir) = initial_dir.filter(|p| p.exists() && p.is_dir()) {
            let dir_str = HSTRING::from(dir.as_os_str());
            if let Ok(item) =
                SHCreateItemFromParsingName::<_, _, IShellItem>(PCWSTR(dir_str.as_ptr()), None)
            {
                let _ = dialog.SetFolder(&item);
            }
        }

        let owner = if owner_hwnd != 0 {
            Some(HWND(owner_hwnd as *mut core::ffi::c_void))
        } else {
            None
        };

        if let Err(err) = dialog.Show(owner) {
            if err.code() == ERROR_CANCELLED.to_hresult() {
                return Ok(None);
            }
            return Err(format!("打开文件夹选择框失败: {err}"));
        }

        let result_item = dialog
            .GetResult()
            .map_err(|err| format!("读取所选目录失败: {err}"))?;
        let raw_ptr = result_item
            .GetDisplayName(SIGDN_FILESYSPATH)
            .map_err(|err| format!("解析所选目录路径失败: {err}"))?;
        let selected = raw_ptr
            .to_string()
            .map_err(|err| format!("转换路径编码失败: {err}"));
        CoTaskMemFree(Some(raw_ptr.0 as *const core::ffi::c_void));

        selected.map(Some)
    }
}

#[cfg(not(target_os = "windows"))]
fn pick_folder_windows(
    _owner_hwnd: isize,
    _initial_dir: Option<&Path>,
) -> Result<Option<String>, String> {
    Err("当前平台请直接输入本地存档目录路径".to_string())
}

#[tauri::command]
pub fn get_saves_dir_info(app: AppHandle) -> Result<SavesDirInfo, String> {
    let base = resolve_app_data_dir(&app)?;
    Ok(build_saves_dir_info(&base))
}

#[tauri::command]
pub fn set_custom_saves_dir(
    app: AppHandle,
    path: Option<String>,
) -> Result<SavesDirInfo, String> {
    let base = resolve_app_data_dir(&app)?;
    let next_config = match path.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => {
            let validated = validate_custom_saves_dir(raw)?;
            SavePathConfig {
                custom_saves_dir: Some(validated.to_string_lossy().to_string()),
            }
        }
        None => SavePathConfig {
            custom_saves_dir: None,
        },
    };
    write_save_config_to_dir(&base, &next_config)?;
    // Ensure active directory exists cleanly
    let _ = resolve_saves_dir_from_base(&base)?;
    Ok(build_saves_dir_info(&base))
}

#[tauri::command]
pub async fn pick_custom_saves_dir(app: AppHandle) -> Result<Option<String>, String> {
    let initial_dir = resolve_saves_dir(&app).ok();
    #[cfg(target_os = "windows")]
    let owner_hwnd = app
        .get_webview_window("main")
        .and_then(|win| win.hwnd().ok())
        .map(|h| h.0 as isize)
        .unwrap_or(0);
    #[cfg(not(target_os = "windows"))]
    let owner_hwnd = 0_isize;

    tauri::async_runtime::spawn_blocking(move || {
        pick_folder_windows(owner_hwnd, initial_dir.as_deref())
    })
    .await
    .map_err(|err| format!("文件夹选择任务异常中止: {err}"))?
}

#[tauri::command]
pub fn write_native_save_snapshot(
    app: AppHandle,
    filename: String,
    json_content: String,
    mirror_latest: Option<bool>,
) -> Result<NativeSaveMeta, String> {
    let dir = resolve_saves_dir(&app)?;
    write_save_into_dir(&dir, &filename, &json_content, mirror_latest.unwrap_or(true))
}

#[tauri::command]
pub fn list_native_save_snapshots(app: AppHandle) -> Result<Vec<NativeSaveMeta>, String> {
    let dir = resolve_saves_dir(&app)?;
    list_saves_in_dir(&dir)
}

#[tauri::command]
pub fn read_native_save_snapshot(app: AppHandle, filename: String) -> Result<String, String> {
    let dir = resolve_saves_dir(&app)?;
    read_save_from_dir(&dir, &filename)
}

#[tauri::command]
pub fn open_saves_folder(app: AppHandle) -> Result<String, String> {
    let dir = resolve_saves_dir(&app)?;
    let dir_str = dir.to_string_lossy().to_string();

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&dir)
            .spawn()
            .map_err(|err| format!("无法打开本地存档目录: {err}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&dir)
            .spawn()
            .map_err(|err| format!("无法打开本地存档目录: {err}"))?;
    }
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|err| format!("无法打开本地存档目录: {err}"))?;
    }

    Ok(dir_str)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_temp_dir(tag: &str) -> PathBuf {
        let path = std::env::temp_dir().join(format!(
            "lofi-chill-space-save-test-{tag}-{}",
            uuid::Uuid::new_v4()
        ));
        fs::create_dir_all(&path).expect("create temp test dir");
        path
    }

    #[test]
    fn validate_save_filename_rejects_traversal_and_non_json() {
        assert_eq!(
            validate_save_filename("latest.json").as_deref(),
            Ok("latest.json")
        );
        assert_eq!(
            validate_save_filename("auto-2026-12-15_1600.json").as_deref(),
            Ok("auto-2026-12-15_1600.json")
        );
        assert!(validate_save_filename("../evil.json").is_err());
        assert!(validate_save_filename("sub/file.json").is_err());
        assert!(validate_save_filename("sub\\file.json").is_err());
        assert!(validate_save_filename("notes.txt").is_err());
        assert!(validate_save_filename("bad name.json").is_err());
    }

    #[test]
    fn atomic_write_read_list_and_rotation_preserve_latest_and_bound_file_count() {
        let dir = make_temp_dir("roundtrip");
        let payload = r#"{"app":"lofi-chill-space","schemaVersion":2,"data":{}}"#;

        // Place an unrelated user JSON file that must NEVER be deleted by rotation
        let user_file = dir.join("my-custom-backup.json");
        fs::write(&user_file, payload).expect("write user json");

        for idx in 0..11 {
            let name = format!("auto-slot-{idx:02}.json");
            let meta = write_save_into_dir(&dir, &name, payload, true).expect("write save");
            assert_eq!(meta.filename, name);
            assert!(meta.size_bytes > 0);
            assert_eq!(meta.latest_mirrored, Some(true));
            assert!(meta.latest_mirror_error.is_none());
        }

        let listed = list_saves_in_dir(&dir).expect("list saves");
        // latest.json + user file + at most MAX_ROTATING_FILES (8) managed rotating files
        assert!(listed.iter().any(|m| m.filename == LATEST_SAVE_FILENAME));
        assert!(user_file.exists());
        let managed_count = listed
            .iter()
            .filter(|m| is_managed_rotating_save(&m.filename))
            .count();
        assert!(managed_count <= MAX_ROTATING_FILES);

        let latest_raw = read_save_from_dir(&dir, LATEST_SAVE_FILENAME).expect("read latest");
        assert_eq!(latest_raw, payload);

        // Reject invalid JSON without touching disk
        assert!(write_save_into_dir(&dir, "broken.json", "{not-json", true).is_err());
        assert!(!dir.join("broken.json").exists());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn custom_saves_dir_validation_and_config_persistence_work_cleanly() {
        // Reject relative paths, parent traversal, and bare drive roots
        assert!(validate_custom_saves_dir("").is_err());
        assert!(validate_custom_saves_dir("relative/saves").is_err());
        assert!(validate_custom_saves_dir(r"C:\").is_err());
        assert!(validate_custom_saves_dir(r"D:\foo\..\bar").is_err());

        let app_data = make_temp_dir("appdata");
        let custom_dir = make_temp_dir("custom-target");

        // Default config points to <app_data>/saves
        let def_info = build_saves_dir_info(&app_data);
        assert!(!def_info.is_custom);
        assert_eq!(def_info.current_dir, def_info.default_dir);

        // Valid custom directory passes writability probe and persists to save_config.json
        let validated =
            validate_custom_saves_dir(&custom_dir.to_string_lossy()).expect("valid custom dir");
        write_save_config_to_dir(
            &app_data,
            &SavePathConfig {
                custom_saves_dir: Some(validated.to_string_lossy().to_string()),
            },
        )
        .expect("write config");

        let custom_info = build_saves_dir_info(&app_data);
        assert!(custom_info.is_custom);
        assert_eq!(custom_info.current_dir, validated.to_string_lossy());
        assert_eq!(
            resolve_saves_dir_from_base(&app_data).expect("resolve custom"),
            validated
        );

        // Resetting back to None restores default saves directory
        write_save_config_to_dir(
            &app_data,
            &SavePathConfig {
                custom_saves_dir: None,
            },
        )
        .expect("reset config");
        let reset_info = build_saves_dir_info(&app_data);
        assert!(!reset_info.is_custom);
        assert_eq!(reset_info.current_dir, reset_info.default_dir);

        let _ = fs::remove_dir_all(&app_data);
        let _ = fs::remove_dir_all(&custom_dir);
    }
}

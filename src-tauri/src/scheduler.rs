use chrono::{DateTime, Datelike, Local, Weekday};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

pub const EVENT_SCHEDULER_ALARM: &str = "scheduler-alarm";

static SCHEDULER_STARTED: AtomicBool = AtomicBool::new(false);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledItemSync {
    pub id: String,
    pub title: String,
    pub time_of_day: String,
    pub date: Option<String>,
    pub repeat: String,
    pub enabled: bool,
    pub remind_with_voice: Option<bool>,
    pub last_triggered_date: Option<String>,
    #[serde(default)]
    pub completed_date: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchedulerSyncPayload {
    pub timer_target_epoch_ms: Option<i64>,
    pub timer_phase: Option<String>,
    pub timer_title: Option<String>,
    pub schedules: Vec<ScheduledItemSync>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchedulerAlarmPayload {
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub schedule_id: Option<String>,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub time_of_day: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub remind_with_voice: Option<bool>,
    pub fired_at: i64,
}

#[derive(Debug, Default)]
pub struct SchedulerRuntime {
    pub payload: SchedulerSyncPayload,
    pub fired_schedule_keys: HashSet<String>,
    pub fired_timer_target: Option<i64>,
    pub last_checked_date: Option<String>,
}

impl SchedulerRuntime {
    pub fn update_payload(&mut self, payload: SchedulerSyncPayload) {
        if payload.timer_target_epoch_ms.is_none() {
            self.fired_timer_target = None;
        }
        self.payload = payload;
    }
}

#[derive(Default)]
pub struct SchedulerState {
    pub payload: Mutex<SchedulerSyncPayload>,
    pub runtime: Mutex<SchedulerRuntime>,
    pub pending_pet_alarms: Mutex<Vec<SchedulerAlarmPayload>>,
}

const MAX_PENDING_PET_ALARMS: usize = 16;
const TIMER_DEADLINE_DEDUP_TOLERANCE_MS: i64 = 2_000;

pub fn enqueue_pending_pet_alarms(app: &AppHandle, alarms: &[SchedulerAlarmPayload]) {
    if alarms.is_empty() {
        return;
    }
    let state = app.state::<SchedulerState>();
    if let Ok(mut queue) = state.pending_pet_alarms.lock() {
        queue.extend(alarms.iter().cloned());
        if queue.len() > MAX_PENDING_PET_ALARMS {
            let overflow = queue.len() - MAX_PENDING_PET_ALARMS;
            queue.drain(0..overflow);
        }
    };
}

pub fn drain_pending_pet_alarms(app: &AppHandle) -> Vec<SchedulerAlarmPayload> {
    let state = app.state::<SchedulerState>();
    let drained = if let Ok(mut queue) = state.pending_pet_alarms.lock() {
        std::mem::take(&mut *queue)
    } else {
        Vec::new()
    };
    drained
}

fn normalize_hhmm(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    let (h_str, m_str) = trimmed.split_once(':')?;
    let hour: u32 = h_str.trim().parse().ok()?;
    let minute: u32 = m_str.trim().parse().ok()?;
    if hour > 23 || minute > 59 {
        return None;
    }
    Some(format!("{hour:02}:{minute:02}"))
}

fn resolve_timer_alarm_title(payload: &SchedulerSyncPayload) -> String {
    if let Some(title) = payload.timer_title.as_deref() {
        let trimmed = title.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    match payload.timer_phase.as_deref() {
        Some("break") => "休息结束，准备回到窗前继续专注吧".to_string(),
        _ => "本轮专注时间到了".to_string(),
    }
}

pub fn evaluate_due_alarms(
    now_local: DateTime<Local>,
    state: &mut SchedulerRuntime,
) -> Vec<SchedulerAlarmPayload> {
    let today = now_local.format("%Y-%m-%d").to_string();
    let current_hhmm = now_local.format("%H:%M").to_string();
    let now_ms = now_local.timestamp_millis();
    let is_weekday = matches!(
        now_local.weekday(),
        Weekday::Mon | Weekday::Tue | Weekday::Wed | Weekday::Thu | Weekday::Fri
    );

    if state.last_checked_date.as_deref() != Some(today.as_str()) {
        let today_suffix = format!(":{today}");
        state
            .fired_schedule_keys
            .retain(|key| key.ends_with(&today_suffix));
        state.last_checked_date = Some(today.clone());
    }

    let mut due = Vec::new();

    match state.payload.timer_target_epoch_ms {
        Some(target_ms) => {
            let already_fired_same_round = state
                .fired_timer_target
                .map(|prev| (target_ms - prev).abs() <= TIMER_DEADLINE_DEDUP_TOLERANCE_MS)
                .unwrap_or(false);
            if now_ms >= target_ms && !already_fired_same_round {
                state.fired_timer_target = Some(target_ms);
                due.push(SchedulerAlarmPayload {
                    kind: "timer".to_string(),
                    schedule_id: None,
                    title: resolve_timer_alarm_title(&state.payload),
                    time_of_day: Some(current_hhmm.clone()),
                    remind_with_voice: Some(true),
                    fired_at: now_ms,
                });
            }
        }
        None => {
            state.fired_timer_target = None;
        }
    }

    for item in &state.payload.schedules {
        if !item.enabled || item.completed_date.as_deref() == Some(today.as_str()) {
            continue;
        }
        let Some(hhmm) = normalize_hhmm(&item.time_of_day) else {
            continue;
        };
        if hhmm != current_hhmm {
            continue;
        }

        let dedup_key = format!("{}:{today}", item.id);
        if item.last_triggered_date.as_deref() == Some(today.as_str()) {
            state.fired_schedule_keys.insert(dedup_key);
            continue;
        }
        if state.fired_schedule_keys.contains(&dedup_key) {
            continue;
        }

        let matches_rule = match item.repeat.trim().to_ascii_lowercase().as_str() {
            "once" => item.date.as_deref().map(str::trim) == Some(today.as_str()),
            "daily" => true,
            "weekdays" => is_weekday,
            _ => false,
        };

        if matches_rule {
            state.fired_schedule_keys.insert(dedup_key);
            let title = if item.title.trim().is_empty() {
                "日程提醒".to_string()
            } else {
                item.title.clone()
            };
            due.push(SchedulerAlarmPayload {
                kind: "schedule".to_string(),
                schedule_id: Some(item.id.clone()),
                title,
                time_of_day: Some(hhmm),
                remind_with_voice: item.remind_with_voice,
                fired_at: now_ms,
            });
        }
    }

    due
}

pub fn start_background_scheduler(app: AppHandle) {
    if SCHEDULER_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }

    tauri::async_runtime::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(1));
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

        loop {
            ticker.tick().await;

            let due = {
                let scheduler_state = app.state::<SchedulerState>();
                let result = if let Ok(mut runtime) = scheduler_state.runtime.lock() {
                    evaluate_due_alarms(Local::now(), &mut runtime)
                } else {
                    Vec::new()
                };
                result
            };

            if due.is_empty() {
                continue;
            }

            let main_visible = app
                .get_webview_window("main")
                .and_then(|win| win.is_visible().ok())
                .unwrap_or(false);
            let pet_visible = app
                .get_webview_window("pet")
                .and_then(|win| win.is_visible().ok())
                .unwrap_or(false);

            let surfaced_pet = if !main_visible && !pet_visible {
                crate::pet::ensure_pet_window(&app).is_ok()
            } else {
                false
            };

            let pet_exists = app
                .get_webview_window(crate::pet::PET_WINDOW_LABEL)
                .is_some();
            let pet_ready = crate::pet::is_pet_window_ready(&app);
            // Queue pending alarms ONLY when the pet window exists and is still mounting/initializing
            // (already-ready resurfaced pets receive the live emit below without duplicate replay)
            if pet_exists && !pet_ready {
                enqueue_pending_pet_alarms(&app, &due);
            }

            for alarm in &due {
                let _ = app.emit(EVENT_SCHEDULER_ALARM, alarm);
            }

            if surfaced_pet {
                let app_clone = app.clone();
                let replay_alarms = due;
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(350)).await;
                    if crate::pet::is_pet_window_ready(&app_clone) {
                        for alarm in &replay_alarms {
                            let _ = app_clone.emit_to("pet", EVENT_SCHEDULER_ALARM, alarm);
                        }
                    }
                });
            }
        }
    });
}

#[tauri::command]
pub fn sync_scheduler_state(
    state: tauri::State<'_, SchedulerState>,
    payload: SchedulerSyncPayload,
) -> Result<(), String> {
    if let Ok(mut guard) = state.payload.lock() {
        *guard = payload.clone();
    }
    if let Ok(mut runtime) = state.runtime.lock() {
        runtime.update_payload(payload);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn local_dt(year: i32, month: u32, day: u32, hour: u32, min: u32, sec: u32) -> DateTime<Local> {
        Local
            .with_ymd_and_hms(year, month, day, hour, min, sec)
            .single()
            .expect("valid local datetime")
    }

    fn make_schedule(
        id: &str,
        title: &str,
        time_of_day: &str,
        repeat: &str,
        date: Option<&str>,
    ) -> ScheduledItemSync {
        ScheduledItemSync {
            id: id.to_string(),
            title: title.to_string(),
            time_of_day: time_of_day.to_string(),
            date: date.map(String::from),
            repeat: repeat.to_string(),
            enabled: true,
            remind_with_voice: Some(true),
            last_triggered_date: None,
            completed_date: None,
        }
    }

    #[test]
    fn once_schedule_matches_only_exact_date_and_minute() {
        let mut runtime = SchedulerRuntime::default();
        runtime.update_payload(SchedulerSyncPayload {
            schedules: vec![make_schedule(
                "s-once",
                "提交周报",
                "09:30",
                "once",
                Some("2026-12-15"),
            )],
            ..Default::default()
        });

        // Wrong date
        assert!(evaluate_due_alarms(local_dt(2026, 12, 14, 9, 30, 0), &mut runtime).is_empty());
        // Wrong minute
        assert!(evaluate_due_alarms(local_dt(2026, 12, 15, 9, 29, 59), &mut runtime).is_empty());

        // Exact match
        let fired = evaluate_due_alarms(local_dt(2026, 12, 15, 9, 30, 0), &mut runtime);
        assert_eq!(fired.len(), 1);
        assert_eq!(fired[0].kind, "schedule");
        assert_eq!(fired[0].schedule_id.as_deref(), Some("s-once"));
        assert_eq!(fired[0].title, "提交周报");
        assert_eq!(fired[0].time_of_day.as_deref(), Some("09:30"));

        // Same minute later second must NOT re-fire
        assert!(evaluate_due_alarms(local_dt(2026, 12, 15, 9, 30, 42), &mut runtime).is_empty());
    }

    #[test]
    fn daily_schedule_deduplicates_within_minute_and_fires_again_after_midnight_rollover() {
        let mut runtime = SchedulerRuntime::default();
        runtime.update_payload(SchedulerSyncPayload {
            schedules: vec![make_schedule("s-daily", "喝水伸懒腰", "23:59", "daily", None)],
            ..Default::default()
        });

        let day1_first = evaluate_due_alarms(local_dt(2026, 12, 15, 23, 59, 5), &mut runtime);
        assert_eq!(day1_first.len(), 1);
        assert_eq!(day1_first[0].schedule_id.as_deref(), Some("s-daily"));

        // Duplicate tick within same minute -> no fire
        assert!(evaluate_due_alarms(local_dt(2026, 12, 15, 23, 59, 58), &mut runtime).is_empty());
        assert!(runtime.fired_schedule_keys.contains("s-daily:2026-12-15"));

        // Midnight rollover -> prunes old keys
        assert!(evaluate_due_alarms(local_dt(2026, 12, 16, 0, 0, 1), &mut runtime).is_empty());
        assert!(runtime.fired_schedule_keys.is_empty());

        // Next day at same time -> fires cleanly
        let day2_first = evaluate_due_alarms(local_dt(2026, 12, 16, 23, 59, 0), &mut runtime);
        assert_eq!(day2_first.len(), 1);
        assert_eq!(day2_first[0].schedule_id.as_deref(), Some("s-daily"));
    }

    #[test]
    fn weekdays_schedule_fires_on_workdays_and_skips_saturday_and_sunday() {
        let mut runtime = SchedulerRuntime::default();
        runtime.update_payload(SchedulerSyncPayload {
            schedules: vec![make_schedule("s-work", "晨间站会", "10:00", "weekdays", None)],
            ..Default::default()
        });

        // 2026-12-18 is Friday -> fires
        let fri = evaluate_due_alarms(local_dt(2026, 12, 18, 10, 0, 0), &mut runtime);
        assert_eq!(fri.len(), 1);

        // 2026-12-19 is Saturday -> skips
        let sat = evaluate_due_alarms(local_dt(2026, 12, 19, 10, 0, 0), &mut runtime);
        assert!(sat.is_empty());

        // 2026-12-20 is Sunday -> skips
        let sun = evaluate_due_alarms(local_dt(2026, 12, 20, 10, 0, 0), &mut runtime);
        assert!(sun.is_empty());

        // 2026-12-21 is Monday -> fires
        let mon = evaluate_due_alarms(local_dt(2026, 12, 21, 10, 0, 0), &mut runtime);
        assert_eq!(mon.len(), 1);
    }

    #[test]
    fn five_simultaneous_same_minute_schedules_all_fire_in_deterministic_order() {
        let mut runtime = SchedulerRuntime::default();
        runtime.update_payload(SchedulerSyncPayload {
            schedules: vec![
                make_schedule("s1", "任务一", "14:00", "daily", None),
                make_schedule("s2", "任务二", "14:00", "weekdays", None),
                make_schedule("s3", "任务三", "14:00", "once", Some("2026-12-15")),
                make_schedule("s4", "任务四", "14:00", "daily", None),
                make_schedule("s5", "任务五", "14:00", "daily", None),
            ],
            ..Default::default()
        });

        // 2026-12-15 is Tuesday
        let fired = evaluate_due_alarms(local_dt(2026, 12, 15, 14, 0, 0), &mut runtime);
        let ids: Vec<&str> = fired
            .iter()
            .filter_map(|a| a.schedule_id.as_deref())
            .collect();
        assert_eq!(ids, vec!["s1", "s2", "s3", "s4", "s5"]);

        // Second tick in same minute drops all 5 (no duplicates)
        assert!(evaluate_due_alarms(local_dt(2026, 12, 15, 14, 0, 30), &mut runtime).is_empty());
    }

    #[test]
    fn timer_deadline_triggers_once_and_rearms_when_updated() {
        let mut runtime = SchedulerRuntime::default();
        let target_dt = local_dt(2026, 12, 15, 15, 25, 0);
        let target_ms = target_dt.timestamp_millis();

        runtime.update_payload(SchedulerSyncPayload {
            timer_target_epoch_ms: Some(target_ms),
            timer_phase: Some("focus".to_string()),
            timer_title: Some("写完设计文档".to_string()),
            schedules: Vec::new(),
        });

        // 1 second before deadline -> does not fire
        assert!(evaluate_due_alarms(local_dt(2026, 12, 15, 15, 24, 59), &mut runtime).is_empty());

        // Exact deadline -> fires once
        let fired = evaluate_due_alarms(target_dt, &mut runtime);
        assert_eq!(fired.len(), 1);
        assert_eq!(fired[0].kind, "timer");
        assert_eq!(fired[0].title, "写完设计文档");
        assert_eq!(fired[0].fired_at, target_ms);

        // Next second with same target -> does not fire again
        assert!(evaluate_due_alarms(local_dt(2026, 12, 15, 15, 25, 2), &mut runtime).is_empty());

        // New break timer target -> fires when reached
        let break_target = local_dt(2026, 12, 15, 15, 30, 0);
        runtime.update_payload(SchedulerSyncPayload {
            timer_target_epoch_ms: Some(break_target.timestamp_millis()),
            timer_phase: Some("break".to_string()),
            timer_title: None,
            schedules: Vec::new(),
        });
        let break_fired = evaluate_due_alarms(break_target, &mut runtime);
        assert_eq!(break_fired.len(), 1);
        assert_eq!(break_fired[0].kind, "timer");
        assert_eq!(break_fired[0].title, "休息结束，准备回到窗前继续专注吧");
    }

    #[test]
    fn skips_disabled_or_already_triggered_today_schedules() {
        let mut runtime = SchedulerRuntime::default();
        let mut disabled = make_schedule("s-off", "关闭的提醒", "08:00", "daily", None);
        disabled.enabled = false;

        let mut already_done = make_schedule("s-done", "已响过", "08:00", "daily", None);
        already_done.last_triggered_date = Some("2026-12-15".to_string());

        let mut completed_today = make_schedule("s-checked", "已勾选完成", "08:00", "daily", None);
        completed_today.completed_date = Some("2026-12-15".to_string());

        runtime.update_payload(SchedulerSyncPayload {
            schedules: vec![disabled, already_done, completed_today],
            ..Default::default()
        });

        assert!(evaluate_due_alarms(local_dt(2026, 12, 15, 8, 0, 0), &mut runtime).is_empty());
        // Next calendar day: completed_date from yesterday must no longer suppress the recurring schedule
        let next_day = evaluate_due_alarms(local_dt(2026, 12, 16, 8, 0, 0), &mut runtime);
        assert_eq!(next_day.len(), 2);
    }

    #[test]
    fn deduplicates_minor_timer_deadline_jitter_without_double_firing() {
        let mut runtime = SchedulerRuntime::default();
        let target_dt = local_dt(2026, 12, 15, 16, 0, 0);
        let target_ms = target_dt.timestamp_millis();

        runtime.update_payload(SchedulerSyncPayload {
            timer_target_epoch_ms: Some(target_ms),
            timer_phase: Some("focus".to_string()),
            timer_title: Some("专注结束".to_string()),
            schedules: Vec::new(),
        });

        assert_eq!(evaluate_due_alarms(target_dt, &mut runtime).len(), 1);

        // Simulate minor +/- 800ms jitter from non-timer state resync while still settling
        runtime.update_payload(SchedulerSyncPayload {
            timer_target_epoch_ms: Some(target_ms + 800),
            timer_phase: Some("focus".to_string()),
            timer_title: Some("专注结束".to_string()),
            schedules: Vec::new(),
        });
        assert!(evaluate_due_alarms(local_dt(2026, 12, 15, 16, 0, 2), &mut runtime).is_empty());
    }
}

// Added by kylemcd on 2026-12-06; see LOCAL_CHANGES.md.
//! Keep a button device and its page-selection dial on the same profile.
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use openaction::*;
use serde::{Deserialize, Serialize};
use tokio::task::JoinHandle;
use crate::dial_osd;

#[derive(Serialize, Deserialize, Default, Clone)]
#[serde(default)]
pub struct PageDialSettings {
    device: String,
    profile: String,
    home: String,
    pages: Vec<String>,
    canvas: String,
    canvases: HashMap<String, String>,
    parents: HashMap<String, String>,
}

type RecentPages = HashMap<String, (String, Instant)>;
fn recent_pages() -> &'static Mutex<RecentPages> {
    static PAGES: OnceLock<Mutex<RecentPages>> = OnceLock::new();
    PAGES.get_or_init(|| Mutex::new(HashMap::new()))
}
fn watchers() -> &'static Mutex<HashMap<InstanceId, JoinHandle<()>>> {
    static WATCHERS: OnceLock<Mutex<HashMap<InstanceId, JoinHandle<()>>>> = OnceLock::new();
    WATCHERS.get_or_init(|| Mutex::new(HashMap::new()))
}
fn pending_switches() -> &'static Mutex<HashMap<InstanceId, JoinHandle<()>>> {
    static PENDING: OnceLock<Mutex<HashMap<InstanceId, JoinHandle<()>>>> = OnceLock::new();
    PENDING.get_or_init(|| Mutex::new(HashMap::new()))
}
fn dismissed_readouts() -> &'static Mutex<HashMap<InstanceId, u64>> {
    static DISMISSED: OnceLock<Mutex<HashMap<InstanceId, u64>>> = OnceLock::new();
    DISMISSED.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Read the profile actually selected by OpenDeck, including changes made in its UI.
fn selected_button_profile(device: &str) -> Option<String> {
    if !device.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') { return None; }
    let file = std::path::PathBuf::from(std::env::var_os("APPDATA")?)
        .join("opendeck").join("profiles").join(format!("{device}.json"));
    let value: serde_json::Value = serde_json::from_slice(&std::fs::read(file).ok()?).ok()?;
    Some(value.get("selected_profile")?.as_str()?.to_owned())
}

/// Each detent advances one page; negative turns and multi-detent reports wrap in both directions.
fn next_page(pages: &[String], current: &str, ticks: i16) -> Option<String> {
    if pages.is_empty() || ticks == 0 { return None; }
    let index = pages.iter().position(|p| p == current).unwrap_or(0) as i32;
    Some(pages[(index + i32::from(ticks)).rem_euclid(pages.len() as i32) as usize].clone())
}

async fn switch_device(device: &str, profile: &str) -> OpenActionResult<()> {
    send_arbitrary_json(serde_json::json!({ "event": "switchProfile", "device": device, "profile": profile })).await
}
async fn switch_pair(instance: &Instance, settings: &PageDialSettings, profile: String) -> OpenActionResult<()> {
    if !settings.pages.contains(&profile) { return Ok(()); }
    dismissed_readouts().lock().unwrap().insert(instance.instance_id.clone(), dial_osd::now_millis());
    recent_pages().lock().unwrap().insert(settings.device.clone(), (profile.clone(), Instant::now()));
    if settings.canvases.is_empty() {
        switch_device(&settings.device, &profile).await?;
        return switch_device(&instance.device_id, &profile).await;
    }
    if let Some(canvas) = settings.canvases.get(&profile) { instance.set_image(Some(canvas.clone()), None).await?; }
    if let Some(task) = pending_switches().lock().unwrap().remove(&instance.instance_id) { task.abort(); }
    let device = settings.device.clone();
    let task = tokio::spawn(async move {
        // Coalesce fast turns so the button module draws only the final requested page.
        tokio::time::sleep(Duration::from_millis(75)).await;
        let _ = switch_device(&device, &profile).await;
    });
    pending_switches().lock().unwrap().insert(instance.instance_id.clone(), task);
    Ok(())
}

pub struct PageDialAction;
#[async_trait]
impl Action for PageDialAction {
    const UUID: &'static str = "com.amansprojects.starterpack.pagedial";
    type Settings = PageDialSettings;

    async fn will_appear(&self, instance: &Instance, settings: &Self::Settings) -> OpenActionResult<()> {
        if let Some(previous) = watchers().lock().unwrap().remove(&instance.instance_id) { previous.abort(); }
        let selected = selected_button_profile(&settings.device).unwrap_or_else(|| settings.profile.clone());
        let initial = settings.canvases.get(&selected).unwrap_or(&settings.canvas);
        instance.set_image(Some(initial.clone()), None).await?;
        let device = settings.device.clone();
        let dial = instance.device_id.clone();
        let profile = settings.profile.clone();
        let pages = settings.pages.clone();
        let canvases = settings.canvases.clone();
        let context = instance.instance_id.clone();
        let mut displayed = selected;
        let mut displayed_image = format!("page:{displayed}");
        let task = tokio::spawn(async move {
            loop {
                tokio::time::sleep(Duration::from_millis(100)).await;
                // Ignore intermediate profile saves while a burst of dial input is still being applied.
                let moving = recent_pages().lock().unwrap().get(&device)
                    .is_some_and(|(_, at)| at.elapsed() < Duration::from_millis(250));
                if let Some(selected) = selected_button_profile(&device) {
                    if !canvases.is_empty() {
                        if !moving && selected != displayed && canvases.contains_key(&selected) {
                            dismissed_readouts().lock().unwrap().insert(context.clone(), dial_osd::now_millis());
                            recent_pages().lock().unwrap().insert(device.clone(), (selected.clone(), Instant::now()));
                            displayed = selected.clone();
                        }
                        if let Some(readout) = dial_osd::current_readout() {
                            let dismissed = dismissed_readouts().lock().unwrap().get(&context).copied().unwrap_or(0);
                            if readout.created_at > dismissed {
                                let key = format!("osd:{}", readout.id);
                                if displayed_image != key {
                                    if let Some(instance) = get_instance(context.clone()).await {
                                        let _ = instance.set_image(Some(readout.image), None).await;
                                    }
                                    displayed_image = key;
                                }
                                continue;
                            }
                        }
                        if moving { continue; }
                        // Navigation previews and control readouts temporarily take precedence over music.
                        let previewing_page = recent_pages().lock().unwrap().get(&device)
                            .is_some_and(|(_, at)| at.elapsed() < Duration::from_secs(3));
                        if !previewing_page {
                            if let Some(music) = dial_osd::current_now_playing() {
                                let key = format!("music:{}", music.id);
                                if displayed_image != key {
                                    if let Some(instance) = get_instance(context.clone()).await {
                                        let _ = instance.set_image(Some(music.image), None).await;
                                    }
                                    displayed_image = key;
                                }
                                continue;
                            }
                        }
                        let key = format!("page:{selected}");
                        if displayed_image != key {
                            if let (Some(canvas), Some(instance)) = (canvases.get(&selected), get_instance(context.clone()).await) {
                                let _ = instance.set_image(Some(canvas.clone()), None).await;
                                displayed_image = key;
                            }
                        }
                        continue;
                    }
                    if moving { continue; }
                    if selected != profile && pages.contains(&selected) {
                        let _ = switch_device(&dial, &selected).await;
                        break;
                    }
                }
            }
        });
        watchers().lock().unwrap().insert(instance.instance_id.clone(), task);
        Ok(())
    }
    async fn will_disappear(&self, instance: &Instance, _settings: &Self::Settings) -> OpenActionResult<()> {
        if let Some(task) = watchers().lock().unwrap().remove(&instance.instance_id) { task.abort(); }
        if let Some(task) = pending_switches().lock().unwrap().remove(&instance.instance_id) { task.abort(); }
        Ok(())
    }
    async fn did_receive_settings(&self, instance: &Instance, settings: &Self::Settings) -> OpenActionResult<()> {
        self.will_appear(instance, settings).await
    }
    async fn dial_rotate(&self, instance: &Instance, settings: &Self::Settings, ticks: i16, _pressed: bool) -> OpenActionResult<()> {
        let observed = selected_button_profile(&settings.device).unwrap_or_else(|| settings.profile.clone());
        let current = {
            let recent = recent_pages().lock().unwrap();
            match recent.get(&settings.device) {
                Some((profile, at)) if at.elapsed() < Duration::from_millis(600) => profile.clone(),
                _ => observed,
            }
        };
        let current = settings.parents.get(&current).unwrap_or(&current);
        if let Some(profile) = next_page(&settings.pages, current, ticks) { switch_pair(instance, settings, profile).await?; }
        Ok(())
    }
    async fn dial_up(&self, instance: &Instance, settings: &Self::Settings) -> OpenActionResult<()> {
        switch_pair(instance, settings, settings.home.clone()).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn detents_wrap_both_ways_and_keep_their_magnitude() {
        let pages = vec!["Racing".into(), "Chat".into(), "Replay".into(), "Programs".into()];
        assert_eq!(next_page(&pages, "Racing", -1), Some("Programs".into()));
        assert_eq!(next_page(&pages, "Programs", 1), Some("Racing".into()));
        assert_eq!(next_page(&pages, "Chat", 6), Some("Programs".into()));
        assert_eq!(next_page(&pages, "Replay", -7), Some("Programs".into()));
        assert_eq!(next_page(&pages, "Replay", 0), None);
        assert_eq!(next_page(&[], "Racing", 1), None);
    }
}

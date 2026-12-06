// Added by kylemcd on 2026-12-06; see LOCAL_CHANGES.md.
//! Short-lived local readouts shared by audio and Sim Kit controls.
use std::time::{SystemTime, UNIX_EPOCH};
use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DialReadout {
    pub id: String,
    pub created_at: u64,
    expires_at: u64,
    pub image: String,
}

pub fn now_millis() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64
}
fn parse_readout(bytes: &[u8], now: u64) -> Option<DialReadout> {
    if bytes.len() > 128_000 { return None; }
    let readout: DialReadout = serde_json::from_slice(bytes).ok()?;
    if readout.expires_at <= now || readout.created_at > now + 1000
        || readout.expires_at > readout.created_at + 5000 || readout.id.len() > 128
        || !readout.image.starts_with("data:image/png;base64,") { return None; }
    Some(readout)
}

/// Ignore expired or partial packets; the page icon remains the default screen.
pub fn current_readout() -> Option<DialReadout> {
    let file = std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("opendeck/masterhub-dial-osd.json");
    if std::fs::metadata(&file).ok()?.len() > 128_000 { return None; }
    parse_readout(&std::fs::read(file).ok()?, now_millis())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NowPlayingLease { active: bool, id: String, expires_at: u64 }

/// An expiring heartbeat makes a missing or paused music player fall back to the current page.
pub fn current_now_playing() -> Option<DialReadout> {
    let directory = std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("opendeck");
    let lease_file = directory.join("masterhub-now-playing-lease.json");
    if std::fs::metadata(&lease_file).ok()?.len() > 1024 { return None; }
    let lease: NowPlayingLease = serde_json::from_slice(&std::fs::read(lease_file).ok()?).ok()?;
    let now = now_millis();
    if !lease.active || lease.expires_at <= now || lease.expires_at > now + 12_000 || lease.id.len() > 128 { return None; }
    let image_file = directory.join("masterhub-now-playing.json");
    if std::fs::metadata(&image_file).ok()?.len() > 128_000 { return None; }
    let mut image: DialReadout = serde_json::from_slice(&std::fs::read(image_file).ok()?).ok()?;
    if image.id != lease.id || !image.image.starts_with("data:image/png;base64,") { return None; }
    image.expires_at = lease.expires_at;
    Some(image)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn readouts_expire_and_malformed_or_unbounded_packets_are_ignored() {
        let packet = br#"{"id":"one","createdAt":1000,"expiresAt":4000,"image":"data:image/png;base64,fixture"}"#;
        assert!(parse_readout(packet, 3999).is_some());
        assert!(parse_readout(packet, 4000).is_none());
        assert!(parse_readout(br#"{"id":"broken""#, 2000).is_none());
        assert!(parse_readout(br#"{"id":"one","createdAt":1000,"expiresAt":9000,"image":"data:image/png;base64,fixture"}"#, 2000).is_none());
    }
}

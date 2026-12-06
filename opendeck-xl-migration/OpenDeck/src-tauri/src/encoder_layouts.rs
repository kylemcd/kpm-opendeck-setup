// Modified by kylemcd on 2026-12-06 for local device rotation, layout rendering, and MasterHUB feedback; see LOCAL_CHANGES.md.
use crate::shared::{ActionInstance, Encoder, config_dir};
use crate::store::profiles::{acquire_locks_mut, get_slot_mut};

use std::path::{Path, PathBuf};

use anyhow::Context;
use base64::Engine;
use image::imageops::overlay;
use image::{DynamicImage, Rgba, RgbaImage};
use log::{trace, warn};
use serde_json::{Map, Value};
use streamdeck_strip_render::layout::{LayoutItem, PixmapSource};

pub async fn generate_encoder_image(context: &crate::shared::Context, fallback: &[u8]) -> Result<DynamicImage, anyhow::Error> {
	let mut locks = acquire_locks_mut().await;
	let slot = get_slot_mut(context, &mut locks).await?;

	// We need to borrow the encoder instance to render the image, so we'll take it, then give it back when we're done.
	let img = if let Some(instance) = slot {
		if let Some(mut encoder) = instance.action.encoder.take() {
			let result = get_encoder_image(&mut encoder, instance).context("Failed to render encoder image");
			instance.action.encoder = Some(encoder);
			Some(result?)
		} else {
			None
		}
	} else {
		None
	};
	drop(locks);

	match img {
		Some(img) => Ok(img),
		None => {
			// If we get here, this is either an Encoder action that doesn't have an Encoder config in the manifest, or we were
			// unable to locate the instance for this action. This realistically shouldn't happen, but if it does, we'll fall back
			// to rendering what was provided to this function call.
			trace!("No encoder instance / config found for action; using fallback image");

			let mut fallback_canvas = RgbaImage::from_pixel(200, 100, Rgba([0, 0, 0, 255]));
			let fallback_img = image::load_from_memory(fallback)
				.context("Failed to decode fallback image")?
				.resize(72, 72, image::imageops::FilterType::Nearest);

			overlay(&mut fallback_canvas, &fallback_img.to_rgba8(), 64, 14);

			Ok(DynamicImage::ImageRgba8(fallback_canvas))
		}
	}
}

fn get_encoder_image(encoder: &mut Encoder, instance: &ActionInstance) -> Result<DynamicImage, anyhow::Error> {
	if encoder.layout == "$Round240" {
		let state = &instance.states[instance.current_state as usize];
		return round_dial_image(state.image_override.as_deref().unwrap_or(&state.image));
	}
	let Some(ref mut renderer) = encoder.layout_parsed else {
		// Something's gone horribly wrong here; we should have a layout. Render a blank image.
		return Ok(DynamicImage::new_rgb8(200, 100));
	};

	let path = config_dir().join("plugins").join(&instance.action.plugin);
	let path_canonical = path.canonicalize()?;

	let state_idx = instance.current_state as usize;

	// Override the title if it's set in the state.
	let override_title = {
		let t = instance.states[state_idx]
			.text_override
			.clone()
			.filter(|s| !s.is_empty())
			.unwrap_or_else(|| instance.states[state_idx].text.clone());
		(!t.is_empty()).then_some(t)
	};

	// Similar to the title, except for the rendered icon.
	let state_image = &instance.states[state_idx].image.trim();
	let override_icon = instance.states[state_idx].image_override.clone();

	// We need to do small item corrections here.
	let mut feedback = Map::new();
	let layout = renderer.layout();

	// If the layout doesn't have a title, fall back to the action title.
	if let Some(title) = layout.item("title")
		&& let LayoutItem::Text(title) = title
		&& title.value.as_deref().is_none_or(str::is_empty)
	{
		feedback.insert("title".to_string(), Value::String(instance.action.name.clone()));
	}

	// If the layout doesn't have an icon, fall back to the state image.
	if let Some(icon) = layout.item("icon")
		&& let LayoutItem::Pixmap(icon) = icon
		&& icon.value == PixmapSource::None
	{
		feedback.insert("icon".to_string(), Value::String(state_image.to_string()));
	}

	// Expand and sandbox every pixmap item's relative file path.
	for item in &layout.items {
		let LayoutItem::Pixmap(p) = item else { continue };
		let PixmapSource::File(v) = &p.value else { continue };
		if v.is_empty() {
			continue;
		}

		let resolved = {
			// We need to make sure this path isn't already canonical.
			let candidate = if Path::new(v).is_absolute() { PathBuf::from(v) } else { path.join(v) };
			match candidate.canonicalize() {
				Ok(resolved) if resolved.starts_with(&path_canonical) => resolved.to_string_lossy().into_owned(),
				Ok(resolved) => {
					warn!("Attempted to load image outside of base path: {resolved:?}");
					String::new()
				}
				Err(_) => {
					warn!("Unable to canonicalize path: {candidate:?}");
					String::new()
				}
			}
		};

		feedback.insert(item.key().to_string(), Value::String(resolved));
	}

	// Send changes to the renderer; note that the overrides are NOOP if they haven't changed.
	renderer.set_icon_override(override_icon);
	renderer.set_title_override(override_title);
	renderer.set_feedback(Value::Object(feedback))?;
	Ok(DynamicImage::ImageRgba8(renderer.get_image()))
}

/// Decode a round dial's full-size artwork without the 200 by 100 touch-strip renderer.
fn round_dial_image(image: &str) -> Result<DynamicImage, anyhow::Error> {
	let decoded = if image.starts_with("data:") {
		let (_, data) = image.split_once(',').context("Round dial image must be a data URI")?;
		let bytes = base64::engine::general_purpose::STANDARD.decode(data)?;
		image::load_from_memory(&bytes)?
	} else {
		image::open(image)?
	};
	Ok(decoded.resize_exact(240, 240, image::imageops::FilterType::Lanczos3))
}

#[cfg(test)]
mod round_dial_tests {
	use super::*;
	#[test]
	fn square_artwork_keeps_its_full_resolution_and_shape() {
		use image::{GenericImageView, ImageFormat};
		let mut artwork = RgbaImage::from_pixel(240, 240, Rgba([10, 20, 30, 255]));
		artwork.put_pixel(20, 120, Rgba([255, 0, 0, 255]));
		artwork.put_pixel(120, 20, Rgba([0, 255, 0, 255]));
		let mut output = std::io::Cursor::new(Vec::new());
		DynamicImage::ImageRgba8(artwork).write_to(&mut output, ImageFormat::Png).unwrap();
		let uri = format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(output.into_inner()));
		let decoded = round_dial_image(&uri).unwrap();
		assert_eq!(decoded.dimensions(), (240, 240));
		assert_eq!(decoded.get_pixel(20, 120), Rgba([255, 0, 0, 255]));
		assert_eq!(decoded.get_pixel(120, 20), Rgba([0, 255, 0, 255]));
		let file = std::env::temp_dir().join(format!("opendeck-round-dial-{}.png", std::process::id()));
		decoded.save(&file).unwrap();
		let reloaded = round_dial_image(file.to_str().unwrap()).unwrap();
		assert_eq!(reloaded.dimensions(), (240, 240));
		assert_eq!(reloaded.get_pixel(20, 120), Rgba([255, 0, 0, 255]));
		std::fs::remove_file(file).unwrap();
	}
}

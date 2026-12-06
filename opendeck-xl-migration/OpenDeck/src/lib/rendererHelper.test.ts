// Added by kylemcd on 2026-12-06; see LOCAL_CHANGES.md.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createCanvas, Image, loadImage, type Canvas } from "@napi-rs/canvas";
import { renderImage } from "./rendererHelper.ts";
import type { ActionState } from "./ActionState.ts";

// Use real canvas pixels; defer image loading to match browser image events.
function createBrowserImage(): Image {
	const image = new Image();
	const nativeSource = Object.getOwnPropertyDescriptor(Image.prototype, "src")!;
	let requestedSource: string | Uint8Array = "";
	Object.defineProperty(image, "src", {
		get: () => requestedSource,
		set(value: string | Uint8Array) {
			requestedSource = value;
			queueMicrotask(() => nativeSource.set!.call(image, value));
		},
	});
	return image;
}
Object.defineProperty(globalThis, "document", {
	configurable: true,
	value: {
		createElement(tag: string) {
			if (tag === "img") return createBrowserImage();
			if (tag === "canvas") return createCanvas(144, 144);
			throw new Error(`Renderer test unexpected element: ${tag}`);
		},
	},
});

const fixture = createCanvas(144, 144);
const fixtureContext = fixture.getContext("2d");
fixtureContext.fillStyle = "black";
fixtureContext.fillRect(0, 0, 144, 144);
fixtureContext.fillStyle = "red";
fixtureContext.fillRect(12, 12, 24, 24);
const state: ActionState = {
	image: fixture.toDataURL("image/png"),
	image_override: null,
	image_scale: 100,
	background_colour: "#000000",
	name: "orientation marker",
	text: "",
	text_override: null,
	show: false,
	colour: "#ffffff",
	stroke_colour: "#000000",
	alignment: "middle",
	family: "Arial",
	style: "Regular",
	size: 12,
	stroke_size: 0,
	underline: false,
};

function redMarkerQuadrant(canvas: Canvas): string {
	const pixels = canvas.getContext("2d").getImageData(0, 0, 144, 144).data;
	let count = 0,
		xSum = 0,
		ySum = 0;
	for (let y = 0; y < 144; y++)
		for (let x = 0; x < 144; x++) {
			const offset = (y * 144 + x) * 4;
			if (pixels[offset] > 200 && pixels[offset + 1] < 50 && pixels[offset + 2] < 50 && pixels[offset + 3] > 200) {
				count++;
				xSum += x;
				ySum += y;
			}
		}
	assert.ok(count > 100, "The orientation marker remains visible");
	return `${xSum / count < 72 ? "left" : "right"}-${ySum / count < 72 ? "top" : "bottom"}`;
}

test("pressing a rotated page button preserves its icon orientation", async () => {
	const canvas = createCanvas(144, 144);
	await renderImage(canvas as unknown as HTMLCanvasElement, null, state, undefined, false, false, false, false, false, 270);
	assert.equal(redMarkerQuadrant(canvas), "left-bottom", "Released XL icon faces the configured direction");
	await renderImage(canvas as unknown as HTMLCanvasElement, null, state, undefined, false, false, false, false, true, 270);
	assert.equal(redMarkerQuadrant(canvas), "left-bottom", "Pressed XL icon must not receive a second rotation");
});

test("unrotated MasterHUB icons keep their orientation while pressed", async () => {
	const canvas = createCanvas(144, 144);
	await renderImage(canvas as unknown as HTMLCanvasElement, null, state, undefined, false, false, false, false, true, 0);
	assert.equal(redMarkerQuadrant(canvas), "left-top");
});

test("repeated page-button presses never accumulate extra rotation", async () => {
	const canvas = createCanvas(144, 144);
	for (const [rotation, expected] of [
		[0, "left-top"],
		[90, "right-top"],
		[180, "right-bottom"],
		[270, "left-bottom"],
	] as const) {
		for (let page = 0; page < 10; page++)
			for (const pressed of [false, true, false]) {
				await renderImage(canvas as unknown as HTMLCanvasElement, null, state, undefined, false, false, false, false, pressed, rotation);
				assert.equal(redMarkerQuadrant(canvas), expected, `Orientation after page ${page}, rotation ${rotation}, pressed ${pressed}`);
			}
	}
});

test("page switching sends consistently rotated pressed and released frames to the device", async () => {
	const frames: { context: { profile: string }; image: string }[] = [];
	Object.defineProperty(globalThis, "window", {
		configurable: true,
		value: {
			__TAURI_INTERNALS__: {
				invoke: (command: string, frame: { context: { profile: string }; image: string }) => {
					assert.equal(command, "update_image");
					frames.push(frame);
					return Promise.resolve();
				},
			},
		},
	});
	const canvas = createCanvas(144, 144);
	for (const [profile, pressed] of [
		["Racing", false],
		["Racing", true],
		["Audio", false],
	] as const) {
		await renderImage(
			canvas as unknown as HTMLCanvasElement,
			{ device: "sd-test", profile, controller: "Keypad", position: 7 },
			state,
			undefined,
			false,
			false,
			false,
			true,
			pressed,
			270,
		);
		await new Promise((resolve) => setTimeout(resolve, 15));
	}
	assert.deepEqual(
		frames.map((frame) => frame.context.profile),
		["Racing", "Racing", "Audio"],
	);
	for (const frame of frames) {
		const decoded = createCanvas(144, 144);
		decoded.getContext("2d").drawImage(await loadImage(frame.image), 0, 0);
		assert.equal(redMarkerQuadrant(decoded), "left-bottom", "Every hardware frame keeps the same orientation");
	}
});

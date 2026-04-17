import Poco from "commodetto/Poco";
import Message from "pebble/message";

const render = new Poco(screen);
const W = render.width, H = render.height;
const CX = W / 2;

const LCD_BG = render.makeColor(0xaa, 0xaa, 0xaa);
const LCD_ON = render.makeColor(0, 0, 0);

const fontPM  = new render.Font("Gothic-Bold", 18);
// Digital-7 mono for day names (resource ID 23)
const fontD7  = new render.Font(23);
// DSEG14 bold colon for HH:MM (resource ID 24)
const fontColon = new render.Font(24);
const colonW = render.getTextWidth(":", fontColon);

// Background bitmap (resource ID 22)
const bg = new Poco.PebbleBitmap(22);

// Bitmap digit sprites (big=1-10, small=11-20)
const bigDigits = [];
const smallDigits = [];
for (let i = 0; i < 10; i++) {
	bigDigits[i] = new Poco.PebbleBitmap(i + 1);
	smallDigits[i] = new Poco.PebbleBitmap(i + 11);
}

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// LCD area coordinates
const LCD_X = 44, LCD_Y = 90;
const LCD_W = 172, LCD_H = 88;

let blinkOn = true;

// Settings registry — to add a new boolean setting:
//   1. add an entry here with a default and optional onChange side effect
//   2. add its key to package.json messageKeys
//   3. add a Clay component to src/pkjs/config.js
const settings = {
	powerSave: { value: false, default: false, onChange: applyPowerSave },
};

function loadSetting(key) {
	try {
		const v = localStorage.getItem(key);
		if (v !== null) settings[key].value = v === "1";
		else settings[key].value = settings[key].default;
	} catch (e) {
		settings[key].value = settings[key].default;
	}
}

function saveSetting(key, value) {
	try { localStorage.setItem(key, value ? "1" : "0"); } catch (e) {}
}

for (const key in settings) loadSetting(key);

const msg = new Message({
	keys: Object.keys(settings),
	onReadable() {
		try {
			const data = this.read();
			for (const key in settings) {
				if (!data.has(key)) continue;
				const next = !!data.get(key);
				if (next === settings[key].value) continue;
				settings[key].value = next;
				saveSetting(key, next);
				settings[key].onChange(next);
			}
		} catch (e) {}
	}
});

function applyPowerSave(ps) {
	watch.removeEventListener(ps ? "secondchange" : "minutechange", draw);
	watch.addEventListener(ps ? "minutechange" : "secondchange", draw);
	blinkOn = true;
	draw();
}

function drawSmallNumber(numStr, x, y) {
	// Draws a string of digits using small bitmap sprites, left-aligned
	const sdw = 13;
	const sgap = 3;
	for (let i = 0; i < numStr.length; i++) {
		const d = parseInt(numStr[i], 10);
		if (!isNaN(d)) render.drawBitmap(smallDigits[d], x, y);
		x += sdw + sgap;
	}
	return x;
}

function smallNumberWidth(numStr) {
	const sdw = 13, sgap = 3;
	return numStr.length * (sdw + sgap) - sgap;
}

function draw() {
	render.begin();
	const now = new Date();

	// Fill a larger LCD area first; background bitmap will mask it with rounded window
	render.fillRectangle(LCD_BG, LCD_X - 6, LCD_Y - 6, LCD_W + 12, LCD_H + 12);

	const hour12 = watch.hour12;
	const h = now.getHours();
	const m = now.getMinutes();
	const s = now.getSeconds();
	const dayName = DAYS[now.getDay()];
	const date = now.getDate();
	const isPM = h >= 12;
	const hDisp = hour12 ? (h % 12 || 12) : h;

	const pad = 6;
	const lx = LCD_X + pad;
	const rx = LCD_X + LCD_W - pad;

	// Top row: AM/PM (system font), day (Digital-7), date (small bitmaps)
	if (hour12) {
		const pmText = isPM ? "PM" : "AM";
		render.drawText(pmText, fontPM, LCD_ON, lx + 2, LCD_Y + 4);
	}

	const letterGap = 3;
	const charWidths = [];
	let dayW = 0;
	for (let i = 0; i < dayName.length; i++) {
		const cw = render.getTextWidth(dayName[i], fontD7);
		charWidths.push(cw);
		dayW += cw;
	}
	dayW += letterGap * (dayName.length - 1);
	let dx = CX - dayW / 2;
	for (let i = 0; i < dayName.length; i++) {
		render.drawText(dayName[i], fontD7, LCD_ON, dx, LCD_Y + 18);
		dx += charWidths[i] + letterGap;
	}

	const dateStr = String(date).padStart(2, "0");
	const dateW = smallNumberWidth(dateStr);
	drawSmallNumber(dateStr, rx - dateW, LCD_Y + 6);

	// Main time: big bitmap sprites for HH:MM
	const bw = 26, bh = 44;
	const bgap = 4;          // gap between big digits (h1-h2, m1-m2)
	const cgap = 2;          // gap on each side of the colon

	const h1 = Math.floor(hDisp / 10);
	const h2 = hDisp % 10;
	const showH1 = !hour12 || h1 > 0;
	const m1 = Math.floor(m / 10);
	const m2 = m % 10;

	// Seconds string (small bitmaps) — hidden in power save mode
	const showSec = !settings.powerSave.value;
	const secStr = String(s).padStart(2, "0");
	const secW = showSec ? smallNumberWidth(secStr) : 0;

	// layout: h1 bgap h2 cgap colon cgap m1 bgap m2 [bgap sec]
	// Always reserve the h1 slot so digits never shift (like a real 7-seg display).
	const secSlot = showSec ? bgap + secW : 0;
	const totalW = bw + bgap + bw + cgap + colonW + cgap + bw + bgap + bw + secSlot;
	let cx = CX - totalW / 2 + 2;
	const ty = LCD_Y + 34;

	// Hours — h1 slot is always reserved; only draw the digit when visible.
	if (showH1) {
		render.drawBitmap(bigDigits[h1], cx, ty);
	}
	cx += bw + bgap;
	render.drawBitmap(bigDigits[h2], cx, ty);
	cx += bw + cgap;

	// Colon glyph — always on in power save, blinks otherwise
	if (settings.powerSave.value || blinkOn) {
		render.drawText(":", fontColon, LCD_ON, cx, ty + 8);
	}
	cx += colonW + cgap;

	// Minutes
	render.drawBitmap(bigDigits[m1], cx, ty);
	cx += bw + bgap;
	render.drawBitmap(bigDigits[m2], cx, ty);

	if (showSec) {
		cx += bw + 4;
		drawSmallNumber(secStr, cx, ty + bh - 22);
	}

	// Draw background on top — the LCD cutout in the image masks the rectangle edges
	render.drawBitmap(bg, 0, 0);

	render.end();
	blinkOn = !blinkOn;
}

watch.addEventListener(settings.powerSave.value ? "minutechange" : "secondchange", draw);
draw();

import Poco from "commodetto/Poco";
import Message from "pebble/message";

const render = new Poco(screen);
const W = render.width, H = render.height;
const CX = W / 2;

const LCD_BG = render.makeColor(0xaa, 0xaa, 0xaa);
const LCD_ON = render.makeColor(0, 0, 0);

const fontPM  = new render.Font("Gothic-Bold", 18);
// Background bitmaps (resource ID 11 = main, 15 = alt). Toggle picks between them.
const bgMain = new Poco.PebbleBitmap(11);
const bgAlt = new Poco.PebbleBitmap(15);
// DSEG14 Mini Bold for day names (resource ID 12)
const fontD7  = new render.Font(12);
// DSEG14 Mini Bold colon for HH:MM (resource ID 13)
const fontColon = new render.Font(13);
const colonW = render.getTextWidth(":", fontColon);
// DSEG7 Mini Bold for small numerals (seconds + date) (resource ID 14)
const fontSmall = new render.Font(14);
const smallDigitW = render.getTextWidth("8", fontSmall);

// Bitmap digit sprites (resource IDs 1-10)
const bigDigits = [];
for (let i = 0; i < 10; i++) bigDigits[i] = new Poco.PebbleBitmap(i + 1);

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// Background is designed for 260x260 (gabbro). Other targets center-crop:
// the bg bitmap is shifted by BG_OFFSET_* so its center aligns with the screen,
// and all LCD coordinates pick up the same shift to follow the cutout.
const BG_OFFSET_X = Math.floor((W - 260) / 2);
const BG_OFFSET_Y = Math.floor((H - 260) / 2);

// LCD area coordinates (in 260x260 reference space, then shifted per-platform)
const LCD_X = 44 + BG_OFFSET_X;
const LCD_Y = 90 + BG_OFFSET_Y;
const LCD_W = 172, LCD_H = 88;

// === Default layout (round dial — Pebble Round 2 with main background) ===
// Tweak these to rebalance without hunting through draw().
const LAYOUT_BASE = {
	pad: 6,           // horizontal padding inside the LCD
	bgOverflow: 16,   // how far the LCD background bleeds outside LCD_W/LCD_H (masked by dial cutout)
	ampmY: 4,         // AM/PM top-left, offset from LCD_Y
	dayY: 10,         // day-of-week baseline, offset from LCD_Y
	dateY: 10,        // date (top of glyph), offset from LCD_Y
	dateDX: 0,        // date X shift (positive moves right of default right-align)
	timeY: 35,        // top of big HH:MM sprites, offset from LCD_Y
	colonDY: 8,       // colon offset down from timeY
	secDY: 22,        // seconds offset down from timeY (bh=44, so 26 ≈ bottom-aligned)
	secGap: 4,        // gap between minutes and seconds
	bw: 26, bh: 44,   // big digit dimensions
	bgap: 4,          // gap between adjacent big digits
	cgap: 2,          // gap on either side of the colon
	letterGap: 2,     // gap between day letters
};

// === Alt layout overrides (rectangular dial — Pebble Time 2 with alt background) ===
// Only properties listed here override LAYOUT_BASE; everything else is inherited.
const LAYOUT_ALT = {
	dayY: 7,          // day moves up to fit alt header spacing
	dateY: 7,         // date moves up to match
	dateDX: 6,        // date shifts right (alt has more room there)
	secDY: 22,        // seconds move up to track the rest
	secGap: 10,       // wider gap between minutes and seconds for breathing room
};

// Active layout — recomputed when altBackground toggles.
let LAYOUT = { ...LAYOUT_BASE };
function refreshLayout() {
	LAYOUT = settings.altBackground.value
		? { ...LAYOUT_BASE, ...LAYOUT_ALT }
		: { ...LAYOUT_BASE };
}

// Debug — pin the clock to a fixed time for stable layout screenshots.
// Set to null for live time. Examples:
//   new Date(2026, 3, 16, 10, 9, 47)   // Thu Apr 16, 10:09:47 AM
//   new Date(2026, 3, 14, 15, 47, 0)   // Tue Apr 14, 3:47 PM (single-digit PM)
//   new Date(2026, 3, 17, 23, 59, 58)  // Fri 23:59:58 (max-width 24h test)
const DEBUG_TIME = null;

let blinkOn = true;

// Settings registry — to add a new boolean setting:
//   1. add an entry here with a default and optional onChange side effect
//   2. add its key to package.json messageKeys
//   3. add a Clay component to src/pkjs/config.js
// Default alt background on rectangular (non-260) platforms like emery.
const DEFAULT_ALT_BG = !(W === 260 && H === 260);

const settings = {
	powerSave: { value: false, default: false, onChange: applyPowerSave },
	altBackground: { value: DEFAULT_ALT_BG, default: DEFAULT_ALT_BG, onChange: () => { refreshLayout(); draw(); } },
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
refreshLayout();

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

// Small numerals rendered from DSEG7 Mini Bold
const SMALL_GAP = 1;

function drawSmallNumber(numStr, x, y) {
	render.drawText(numStr, fontSmall, LCD_ON, x, y);
	return x + smallNumberWidth(numStr);
}

function smallNumberWidth(numStr) {
	return render.getTextWidth(numStr, fontSmall);
}

function draw() {
	render.begin();
	const now = DEBUG_TIME || new Date();

	// Fill a larger LCD area first; background bitmap will mask it with rounded window
	const o = LAYOUT.bgOverflow;
	render.fillRectangle(LCD_BG, LCD_X - o, LCD_Y - o, LCD_W + o * 2, LCD_H + o * 2);

	const hour12 = watch.hour12;
	const h = now.getHours();
	const m = now.getMinutes();
	const s = now.getSeconds();
	const dayName = DAYS[now.getDay()];
	const date = now.getDate();
	const isPM = h >= 12;
	const hDisp = hour12 ? (h % 12 || 12) : h;

	const lx = LCD_X + LAYOUT.pad;
	const rx = LCD_X + LCD_W - LAYOUT.pad;

	// Top row: AM/PM (system font), day (Digital-7), date (small bitmaps)
	if (hour12) {
		const pmText = isPM ? "PM" : "AM";
		render.drawText(pmText, fontPM, LCD_ON, lx + 2, LCD_Y + LAYOUT.ampmY);
	}

	const charWidths = [];
	let dayW = 0;
	for (let i = 0; i < dayName.length; i++) {
		const cw = render.getTextWidth(dayName[i], fontD7);
		charWidths.push(cw);
		dayW += cw;
	}
	dayW += LAYOUT.letterGap * (dayName.length - 1);
	let dx = CX - dayW / 2;
	for (let i = 0; i < dayName.length; i++) {
		render.drawText(dayName[i], fontD7, LCD_ON, dx, LCD_Y + LAYOUT.dayY);
		dx += charWidths[i] + LAYOUT.letterGap;
	}

	const dateStr = String(date).padStart(2, "0");
	const dateW = smallNumberWidth(dateStr);
	drawSmallNumber(dateStr, rx - dateW + LAYOUT.dateDX, LCD_Y + LAYOUT.dateY);

	// Main time: big bitmap sprites for HH:MM
	const { bw, bh, bgap, cgap } = LAYOUT;

	const h1 = Math.floor(hDisp / 10);
	const h2 = hDisp % 10;
	const showH1 = !hour12 || h1 > 0;
	const m1 = Math.floor(m / 10);
	const m2 = m % 10;

	// Seconds string (small bitmaps) — hidden in power save mode
	const showSec = !settings.powerSave.value;
	const secStr = String(s).padStart(2, "0");
	const secW = showSec ? smallNumberWidth(secStr) : 0;

	// layout: h1 bgap h2 cgap colon cgap m1 bgap m2 [secGap sec]
	// Always reserve the h1 slot so digits never shift (like a real 7-seg display).
	const secSlot = showSec ? LAYOUT.secGap + secW : 0;
	const totalW = bw + bgap + bw + cgap + colonW + cgap + bw + bgap + bw + secSlot;
	let cx = CX - totalW / 2 + 2;
	const ty = LCD_Y + LAYOUT.timeY;

	// Hours — h1 slot is always reserved; only draw the digit when visible.
	if (showH1) {
		render.drawBitmap(bigDigits[h1], cx, ty);
	}
	cx += bw + bgap;
	render.drawBitmap(bigDigits[h2], cx, ty);
	cx += bw + cgap;

	// Colon glyph — always on in power save, blinks otherwise
	if (settings.powerSave.value || blinkOn) {
		render.drawText(":", fontColon, LCD_ON, cx, ty + LAYOUT.colonDY);
	}
	cx += colonW + cgap;

	// Minutes
	render.drawBitmap(bigDigits[m1], cx, ty);
	cx += bw + bgap;
	render.drawBitmap(bigDigits[m2], cx, ty);

	if (showSec) {
		cx += bw + LAYOUT.secGap;
		drawSmallNumber(secStr, cx, ty + LAYOUT.secDY);
	}

	// Draw background on top — the LCD cutout in the image masks the rectangle edges
	render.drawBitmap(settings.altBackground.value ? bgAlt : bgMain, BG_OFFSET_X, BG_OFFSET_Y);

	render.end();
	blinkOn = !blinkOn;
}

watch.addEventListener(settings.powerSave.value ? "minutechange" : "secondchange", draw);
draw();

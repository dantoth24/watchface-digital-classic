import Poco from "commodetto/Poco";
import Message from "pebble/message";
import Battery from "embedded:sensor/Battery";

const render = new Poco(screen);
const W = render.width, H = render.height;
const CX = W / 2;

const LCD_BG = render.makeColor(0xaa, 0xaa, 0xaa);
const LCD_ON = render.makeColor(0, 0, 0);

const fontPM  = new render.Font("Gothic-Bold", 18);
// Background bitmap (resource ID 11 = main, 16 = alt). Only the active dial is
// kept decoded: each 260x260 4-bit background costs ~33.8KB of the ~122KB app
// heap. A failed app-heap allocation is FATAL on real firmware — Moddable apps
// run privileged, so applib_zalloc failure croaks the process instead of
// returning NULL (trigger_oom_fault kills the app on FW >=4.20, reboots the
// watch on older). The swap below must therefore guarantee the outgoing
// bitmap's memory is returned to the heap BEFORE the incoming decode.
//
// Releasing it takes three cooperating steps, each load-bearing:
//  1. UNPIN. Poco.PebbleBitmap's cache calls `new WeakRef(bitmap)`, which adds
//     the bitmap to the spec's kept-objects list — a GC root. This port only
//     clears that list inside fxRunPromiseJobs (after each job); this app
//     otherwise never runs promise jobs, so without the promise hop below the
//     pin is PERMANENT and no GC can ever free any dial (measured: 106,328B
//     high-water, both dials resident forever).
//  2. COLLECT. There is no gc() in Alloy and no explicit free on PebbleBitmap
//     (release happens only when XS sweeps it: destructor -> gbitmap_destroy).
//     XS runs a compacting collect-and-retry when its fixed chunk heap cannot
//     satisfy an allocation, so transient allocations that cumulatively exceed
//     the machine's chunk capacity (< 32KB) force a full collection without
//     ever reaching the fatal memory-full abort (each round's buffer is
//     garbage by the next round, so the retry always succeeds).
//  3. DECODE, reusing the freed hole.
// The two-stage promise chain orders 1 before 2: jobs queued during a promise
// job run in a LATER fxRunPromiseJobs invocation, and the kept list is cleared
// when the first stage's job finishes — so stage two runs with the old bitmap
// unpinned. Between toggle and stage two (a few ms) bg is null; draw() keeps
// the previous frame and bgSwapPending stops it from decoding early, which
// would recreate the double-residency peak this exists to prevent.
let bg = null;
let bgIsAlt = null;
let bgSwapPending = false;
let bgSwapToken = 0;

function forceGC() {
	for (let i = 0; i < 16; i++) new ArrayBuffer(2048);
}

function decodeBackground() {
	const wantAlt = settings.altBackground.value;
	try {
		bg = new Poco.PebbleBitmap(wantAlt ? 16 : 11);
		bgIsAlt = wantAlt;
	} catch (e) {
		bgIsAlt = null;
	}
}

function ensureBackground() {
	if (bg && settings.altBackground.value === bgIsAlt) return;
	if (!bg) {
		// Nothing to release (startup, or a rare failed decode): decode now.
		decodeBackground();
		return;
	}
	bg = null;
	bgIsAlt = null;
	bgSwapPending = true;
	const token = ++bgSwapToken;
	Promise.resolve().then(() => {}).then(() => {
		if (token !== bgSwapToken) return; // superseded by a newer toggle
		bgSwapPending = false;
		forceGC();
		decodeBackground();
		draw();
	});
}
// DSEG14 Mini Bold for day names (resource ID 12)
const fontD7  = new render.Font(12);
// The HH:MM colon is drawn with fillRectangle, not a font. Font glyphs go
// through the firmware's text_resources cache, where a single transient
// resource-read failure gets cached as "missing character" permanently
// (prv_get_glyph_metadata_from_spi caches resource_offset 0 so it "doesn't
// waste time looking again"), after which the renderer silently substitutes
// the system font's colon until the watchface restarts. Our steady glyph
// working set fits inside the 30-entry line cache, so the poisoned entry is
// never evicted. Flash reads never fail in QEMU, which is why this only
// reproduces on real watches. Rectangles bypass fonts, caches, and flash
// entirely — and render identically on round and rect builds, so the old
// PBL_ROUND drawText offset compensation is gone too.
//
// Layout advance for the colon slot (was FONT_LCD_44 ':' horiz_advance; that
// resource still ships, unused, to keep resource IDs stable).
const COLON_W = 9;

// Two 5x5 clipped-corner dots, shapes and offsets taken from the decoded
// FONT_LCD_44 glyph: ink spans x+2..x+6 of the 9px slot, rows +11..+15 and
// +29..+33 below the digit top (drawText y was ty+colonDY, ink at +3).
function drawColon(slotX, digitTopY) {
	const x = slotX + 2;
	const top = digitTopY + LAYOUT.colonDY + 3;
	for (let d = 0; d < 2; d++) {
		const y = top + d * 18;
		render.fillRectangle(LCD_ON, x + 1, y, 3, 1);
		render.fillRectangle(LCD_ON, x, y + 1, 5, 3);
		render.fillRectangle(LCD_ON, x + 1, y + 4, 3, 1);
	}
}
// Seconds and date digits are drawn with fillRectangle, not fonts. On round
// builds the SECOND custom font an app loads renders every glyph as the
// wildcard box, drawn high enough that the dial mask clips it (verified by
// permuting load order on the gabbro emulator: the victim followed load
// position #2 exactly — it was FONT_LCD_44 through 1.4.4, which is what users
// reported as the broken colon, and became FONT_LCD_25 in 1.4.5 when the
// colon stopped loading its font, which is what users reported as the broken
// date and seconds). Emery is unaffected. Dropping to fills leaves the day
// font as the only custom font — load position #1, which was never the
// victim in any permutation — and removes the date/seconds from the
// firmware's glyph-lookup pipeline entirely, like the colon before them.
//
// The rect lists are pixel-exact decompositions of the DSEG7 digit glyphs
// extracted from the built font resources (FONT_LCD_25 for seconds + DD
// date, FONT_DATE_18 for MM-DD/DD-MM parts). Each glyph is a string of
// 4-char rect records (x, y, w, h, each charCode-48); glyph left/top
// offsets are folded into the coordinates. adv is the mono advance; dy is
// the drawText box offset (1 - cap_offset) so callers keep drawText's y
// semantics. Regenerate by decoding build/<plat>/resources/fonts/*.reso
// (FontMetaDataV3, largest pickle BINBYTES payload) if the dial art or
// fonts ever change.
const SEG25 = { adv: 20, dy: -4, rects: [
	'50;151:132116281A2112331@3212445?43629312:21@:212;11A;112=11A=112>21@>212?31??372@452E313F116F81AF115G:15H;1',
	'A211@321?436@:21A;11A=11@>21??37AF11',
	'50;151:16281A211@321?436@:215;:1A;114<<12=115=:12>212?312@452E313F116F815G:15H;1',
	'50;151:16281A211@321?436@:215;:1A;114<<15=:1A=11@>21??376F81AF115G:15H;1',
	'3211A2112331@3212445?43629312:21@:212;115;:1A;114<<15=:1A=11@>21??37AF11',
	'50;151:1321162812331244529312:212;115;:14<<15=:1A=11@>21??376F81AF115G:15H;1',
	'50;151:1321162812331244529312:212;115;:14<<12=115=:1A=112>21@>212?31??372@452E313F116F81AF115G:15H;1',
	'50;151:132116281A2112331@3212445?43629312:21@:212;11A;11A=11@>21??37AF11',
	'50;151:132116281A2112331@3212445?43629312:21@:212;115;:1A;114<<12=115=:1A=112>21@>212?31??372@452E313F116F81AF115G:15H;1',
	'50;151:132116281A2112331@3212445?43629312:21@:212;115;:1A;114<<15=:1A=11@>21??376F81AF115G:15H;1'
] };
const SEG18 = { adv: 15, dy: -2, rects: [
	'309121114171<1112225;2252711<7112:11<:112;25;;252@114@71<@113A91',
	'<111;225<711<:11;;25<@11',
	'30914171<111;225<71148722:112;252@114@713A91',
	'30914171<111;225<7114872<:11;;254@71<@113A91',
	'2111<1112225;2252711<7114872<:11;;25<@11',
	'309121114171222527114872<:11;;254@71<@113A91',
	'3091211141712225271148722:11<:112;25;;252@114@71<@113A91',
	'309121114171<1112225;2252711<711<:11;;25<@11',
	'309121114171<1112225;2252711<71148722:11<:112;25;;252@114@71<@113A91',
	'309121114171<1112225;2252711<7114872<:11;;254@71<@113A91'
] };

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
	batteryX: 3,      // battery icon left, offset from lx (LCD_X + pad)
	batteryY: 6,      // battery icon top, offset from LCD_Y
	batteryH: 8,      // battery icon height
	batteryBars: 4,   // number of bars
	batteryBarW: 2,   // width of each bar (total icon width is auto-computed)
	batteryPad: 1,    // gap between outline and first/last bar
	ampmX: 2,          // AM/PM left, offset from lx (LCD_X + pad)
	ampmGap: -1,       // vertical gap between battery bottom and AM/PM top
	dayY: 10,         // day-of-week baseline, offset from LCD_Y
	dateY: 10,        // date (top of glyph), offset from LCD_Y
	dateDX: 0,        // date X shift (positive moves right of default right-align)
	dayDateGap: 8,    // horizontal gap between day-of-week right edge and date left edge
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
	batteryX: -7,      // battery icon left, offset from lx (LCD_X + pad)
	batteryY: 3,      // battery icon top, offset from LCD_Y
	ampmX: -8,
	timeY: 39,        // top of big HH:MM sprites, offset from LCD_Y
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
	altBackground: { value: DEFAULT_ALT_BG, default: DEFAULT_ALT_BG, onChange: () => { refreshLayout(); ensureBackground(); draw(); } },
	showBattery: { value: true, default: true, onChange: () => draw() },
	dateFormat: { value: "DD", default: "DD", onChange: () => draw() },
};

function isStringSetting(key) { return typeof settings[key].default === "string"; }

function loadSetting(key) {
	const s = settings[key];
	try {
		const v = localStorage.getItem(key);
		if (v === null) s.value = s.default;
		else if (isStringSetting(key)) s.value = v;
		else s.value = v === "1";
	} catch (e) {
		s.value = s.default;
	}
}

function saveSetting(key, value) {
	const v = isStringSetting(key) ? String(value) : (value ? "1" : "0");
	try { localStorage.setItem(key, v); } catch (e) {}
}

for (const key in settings) loadSetting(key);
refreshLayout();
ensureBackground();

const msg = new Message({
	keys: Object.keys(settings),
	onReadable() {
		try {
			const data = this.read();
			for (const key in settings) {
				if (!data.has(key)) continue;
				const raw = data.get(key);
				const next = isStringSetting(key) ? String(raw) : !!raw;
				if (next === settings[key].value) continue;
				settings[key].value = next;
				saveSetting(key, next);
				settings[key].onChange(next);
			}
		} catch (e) {}
	}
});

// Battery sensor — onSample triggers a redraw on state change.
let batteryPercent = 100;
let batteryCharging = false;
let chargeAnimStep = 0;

const battery = new Battery({
	onSample() {
		try {
			const s = this.sample();
			const wasCharging = batteryCharging;
			batteryPercent = s.percent;
			batteryCharging = s.charging;
			if (!batteryCharging) chargeAnimStep = 0;
			if (batteryCharging !== wasCharging) updateTickListener();
			draw();
		} catch (e) {}
	}
});
// Prime the initial read so the first draw has real values.
try {
	const s0 = battery.sample();
	batteryPercent = s0.percent;
	batteryCharging = s0.charging;
} catch (e) {}

// Tick handler — advances per-second animation, then redraws.
function onTick() {
	if (batteryCharging) chargeAnimStep++;
	draw();
}

// Swap tick cadence based on both power save and charging state.
// Charging forces per-second ticks so the bar-fill animation runs.
let currentTickEvent = null;
function updateTickListener() {
	const useSecond = batteryCharging || !settings.powerSave.value;
	const next = useSecond ? "secondchange" : "minutechange";
	if (next === currentTickEvent) return;
	if (currentTickEvent) watch.removeEventListener(currentTickEvent, onTick);
	watch.addEventListener(next, onTick);
	currentTickEvent = next;
}

function applyPowerSave(_ps) {
	updateTickListener();
	blinkOn = true;
	draw();
}

// Small numerals rendered from DSEG7 Mini Bold
const SMALL_GAP = 1;

function drawSmallNumber(numStr, x, y, seg) {
	const s = seg || SEG25;
	const base = y + s.dy;
	for (let i = 0; i < numStr.length; i++) {
		const gx = x + i * s.adv;
		const r = s.rects[numStr.charCodeAt(i) - 48];
		for (let k = 0; k < r.length; k += 4) {
			render.fillRectangle(LCD_ON,
				gx + r.charCodeAt(k) - 48, base + r.charCodeAt(k + 1) - 48,
				r.charCodeAt(k + 2) - 48, r.charCodeAt(k + 3) - 48);
		}
	}
	return x + numStr.length * s.adv;
}

function smallNumberWidth(numStr, seg) {
	return numStr.length * (seg || SEG25).adv;
}

// Battery icon: outlined box with N vertical bars filled by percentage.
// Total width is computed from bar count, bar width, and padding for perfectly
// even spacing: 2 (outline) + 2*pad + n*barW + (n-1) gaps of 1px.
function drawBattery(x, y) {
	const { batteryH: h, batteryBars: n, batteryBarW: barW, batteryPad: pad } = LAYOUT;
	const w = 2 + pad * 2 + n * barW + (n - 1);
	// outline via four 1px fills
	render.fillRectangle(LCD_ON, x, y, w, 1);
	render.fillRectangle(LCD_ON, x, y + h - 1, w, 1);
	render.fillRectangle(LCD_ON, x, y, 1, h);
	render.fillRectangle(LCD_ON, x + w - 1, y, 1, h);
	// fill N vertical bars based on percentage
	const baseBars = Math.round((batteryPercent / 100) * n);
	// While charging, animate only the UNFILLED portion: cycle from baseBars
	// up to n, then reset back to baseBars. The static portion stays solid.
	let filled = baseBars;
	if (batteryCharging && baseBars < n) {
		const cycleLen = n - baseBars + 1;
		filled = baseBars + (chargeAnimStep % cycleLen);
	}
	const innerH = h - 2;
	for (let i = 0; i < filled; i++) {
		const bx = x + 1 + pad + i * (barW + 1);
		render.fillRectangle(LCD_ON, bx, y + 1, barW, innerH);
	}
}

function draw() {
	// The dial masks the LCD rectangle, so there is nothing sensible to show
	// without it. While a swap is in flight (bgSwapPending) the pending promise
	// finishes the job and redraws — decoding here instead would recreate the
	// double-residency peak. Otherwise (a rare failed decode) retry now.
	if (!bg && !bgSwapPending) decodeBackground();
	if (!bg) return;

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

	// Battery indicator (software-drawn, above AM/PM)
	if (settings.showBattery.value) {
		drawBattery(lx + LAYOUT.batteryX, LCD_Y + LAYOUT.batteryY);
	}

	// Top row: AM/PM (system font) — positioned below the battery icon when
	// visible; otherwise takes over the battery's Y slot.
	if (hour12) {
		const pmText = isPM ? "PM" : "AM";
		const ampmY = settings.showBattery.value
			? LCD_Y + LAYOUT.batteryY + LAYOUT.batteryH + LAYOUT.ampmGap
			: LCD_Y + LAYOUT.batteryY + LAYOUT.ampmGap;
		render.drawText(pmText, fontPM, LCD_ON, lx + LAYOUT.ampmX, ampmY);
	}

	// Date: format depends on mode.
	//   DD    → no leading zeros
	//   MM-DD → month plain, day zero-padded
	//   DD-MM → both zero-padded
	const fmt = settings.dateFormat.value;
	const rawDay = now.getDate();
	const rawMonth = now.getMonth() + 1;
	let dd, mm;
	if (fmt === "MM-DD") {
		dd = String(rawDay).padStart(2, "0");
		mm = String(rawMonth);
	} else if (fmt === "DD-MM") {
		dd = String(rawDay).padStart(2, "0");
		mm = String(rawMonth).padStart(2, "0");
	} else { // "DD"
		dd = String(rawDay);
	}

	// Compute date geometry first so the day-of-week can anchor to it.
	// Multi-part dates use the smaller 18px digits so they fit comfortably.
	const dateY = LCD_Y + LAYOUT.dateY;
	const sepPadL = 2, sepPadR = 2, sepLen = 3;
	const dateFont = (fmt === "MM-DD" || fmt === "DD-MM") ? SEG18 : SEG25;
	// Actual width of the rendered date right now.
	let dateW, dateLeftX;
	if (fmt === "MM-DD" || fmt === "DD-MM") {
		const left = fmt === "MM-DD" ? mm : dd;
		const right = fmt === "MM-DD" ? dd : mm;
		const leftW = smallNumberWidth(left, dateFont);
		const rightW = smallNumberWidth(right, dateFont);
		dateW = leftW + sepPadL + sepLen + sepPadR + rightW;
		dateLeftX = rx - dateW + LAYOUT.dateDX;
	} else {
		dateW = smallNumberWidth(dd);
		dateLeftX = rx - dateW + LAYOUT.dateDX;
	}
	// Max possible date width for the current format, used to anchor the day
	// of week so it doesn't jitter when the month changes from 2 → 1 digit.
	let dayAnchorLeftX;
	if (fmt === "MM-DD" || fmt === "DD-MM") {
		const maxPartW = smallNumberWidth("00", dateFont);
		const maxDateW = maxPartW + sepPadL + sepLen + sepPadR + maxPartW;
		dayAnchorLeftX = rx - maxDateW + LAYOUT.dateDX;
	} else {
		const maxDateW = smallNumberWidth("00");
		dayAnchorLeftX = rx - maxDateW + LAYOUT.dateDX;
	}

	// Day of week: centered by default. If it would collide with the date
	// (less than dayDateGap between day's right edge and date's left edge),
	// slide it left just enough to preserve that minimum gap.
	const charWidths = [];
	let dayW = 0;
	for (let i = 0; i < dayName.length; i++) {
		const cw = render.getTextWidth(dayName[i], fontD7);
		charWidths.push(cw);
		dayW += cw;
	}
	dayW += LAYOUT.letterGap * (dayName.length - 1);
	const maxDx = dayAnchorLeftX - LAYOUT.dayDateGap - dayW;
	let dx = Math.min(CX - dayW / 2, maxDx);
	for (let i = 0; i < dayName.length; i++) {
		render.drawText(dayName[i], fontD7, LCD_ON, dx, LCD_Y + LAYOUT.dayY);
		dx += charWidths[i] + LAYOUT.letterGap;
	}

	// Now actually render the date.
	if (fmt === "MM-DD" || fmt === "DD-MM") {
		const left = fmt === "MM-DD" ? mm : dd;
		const right = fmt === "MM-DD" ? dd : mm;
		const leftW = smallNumberWidth(left, dateFont);
		let x = dateLeftX;
		drawSmallNumber(left, x, dateY, dateFont);
		x += leftW + sepPadL;
		render.fillRectangle(LCD_ON, x, dateY + 7, sepLen, 2);
		x += sepLen + sepPadR;
		drawSmallNumber(right, x, dateY, dateFont);
	} else {
		drawSmallNumber(dd, dateLeftX, dateY);
	}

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
	const totalW = bw + bgap + bw + cgap + COLON_W + cgap + bw + bgap + bw + secSlot;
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
		drawColon(cx, ty);
	}
	cx += COLON_W + cgap;

	// Minutes
	render.drawBitmap(bigDigits[m1], cx, ty);
	cx += bw + bgap;
	render.drawBitmap(bigDigits[m2], cx, ty);

	if (showSec) {
		cx += bw + LAYOUT.secGap;
		drawSmallNumber(secStr, cx, ty + LAYOUT.secDY);
	}

	// Draw background on top — the LCD cutout in the image masks the rectangle edges
	render.drawBitmap(bg, BG_OFFSET_X, BG_OFFSET_Y);

	render.end();
	blinkOn = !blinkOn;
}

updateTickListener();
draw();


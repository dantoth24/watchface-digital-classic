import Poco from "commodetto/Poco";

const render = new Poco(screen);
const W = render.width, H = render.height;
const CX = W / 2, CY = H / 2;

const LCD_BG   = render.makeColor(200, 210, 195);
const LCD_ON   = render.makeColor(  0,   0,  85);
const LCD_OFF  = render.makeColor(185, 195, 180);

const fontTop = new render.Font("Gothic-Bold", 24);
const fontPM  = new render.Font("Gothic-Bold", 18);

// Background bitmap (resource ID 22)
const bg = new Poco.PebbleBitmap(22);

// Digit sprites (big=1-10, small=11-20)
const bigDigits = [];
const smallDigits = [];
for (let i = 0; i < 10; i++) {
	bigDigits[i] = new Poco.PebbleBitmap(i + 1);
	smallDigits[i] = new Poco.PebbleBitmap(i + 11);
}

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// LCD area coordinates (matching the dark area in the background image)
const LCD_X = 44, LCD_Y = 90;
const LCD_W = 172, LCD_H = 88;

let blinkOn = true;

function drawColon(x, y, h) {
	const s = 4;
	render.fillRectangle(LCD_ON, x, y + Math.floor(h * 0.25), s, s);
	render.fillRectangle(LCD_ON, x, y + Math.floor(h * 0.6), s, s);
}

function draw() {
	render.begin();
	const now = new Date();

	// Background image (all static elements)
	render.drawBitmap(bg, 0, 0);

	// Fill LCD area
	render.drawRoundRect(LCD_X, LCD_Y, LCD_W, LCD_H, LCD_BG, 4, 15);

	const h = now.getHours();
	const m = now.getMinutes();
	const s = now.getSeconds();
	const dayName = DAYS[now.getDay()];
	const date = now.getDate();
	const isPM = h >= 12;
	const h12 = h % 12 || 12;

	const pad = 6;
	const lx = LCD_X + pad;
	const rx = LCD_X + LCD_W - pad;

	// Top row: AM/PM, day, date
	const pmText = isPM ? "PM" : "AM";
	render.drawText(pmText, fontPM, LCD_ON, lx + 2, LCD_Y + 4);

	const dayW = render.getTextWidth(dayName, fontTop);
	render.drawText(dayName, fontTop, LCD_ON, CX - dayW / 2, LCD_Y + 2);

	const dateStr = String(date).padStart(2, " ");
	const dateW = render.getTextWidth(dateStr, fontTop);
	render.drawText(dateStr, fontTop, LCD_ON, rx - dateW - 2, LCD_Y + 2);

	// Main time: bitmap digits
	const bw = 26, bh = 44;
	const sdw = 13, sdh = 22;
	const bgap = 6;
	const sgap = 4;
	const colonW = 10;

	const h1 = Math.floor(h12 / 10);
	const h2 = h12 % 10;
	const m1 = Math.floor(m / 10);
	const m2 = m % 10;
	const s1 = Math.floor(s / 10);
	const s2 = s % 10;

	const ty = LCD_Y + 34;

	const h1w = h1 > 0 ? bw + bgap : 0;
	const totalW = h1w + bw + bgap + colonW + bw + bgap + bw + bgap * 2 + sdw + sgap + sdw;
	let cx = CX - totalW / 2;

	if (h1 > 0) {
		render.drawBitmap(bigDigits[h1], cx, ty);
		cx += bw + bgap;
	}
	render.drawBitmap(bigDigits[h2], cx, ty);
	cx += bw + bgap;

	if (blinkOn) drawColon(cx + 2, ty, bh);
	cx += colonW;

	render.drawBitmap(bigDigits[m1], cx, ty);
	cx += bw + bgap;
	render.drawBitmap(bigDigits[m2], cx, ty);
	cx += bw + bgap;

	const secY = ty + bh - sdh;
	render.drawBitmap(smallDigits[s1], cx, secY);
	cx += sdw + sgap;
	render.drawBitmap(smallDigits[s2], cx, secY);

	render.end();
	blinkOn = !blinkOn;
}

watch.addEventListener("secondchange", draw);
draw();

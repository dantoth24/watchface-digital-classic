import Poco from "commodetto/Poco";

const render = new Poco(screen);
const W = render.width, H = render.height;
const CX = W / 2, CY = H / 2;

const BLACK    = render.makeColor(  0,   0,   0);
const DGRAY    = render.makeColor( 60,  60,  65);
const GRAY     = render.makeColor(150, 150, 150);
const LCD_BG   = render.makeColor(200, 210, 190);
const LCD_TEXT = render.makeColor(  0,   0,   0);
const LCD_DIM  = render.makeColor(180, 190, 170);
const WHITE    = render.makeColor(255, 255, 255);
const YELLOW   = render.makeColor(255, 230,  50);
const RED      = render.makeColor(255,  50,  50);

const fontTime  = new render.Font("Leco-Bold", 36);
const fontSec   = new render.Font("Leco-Bold", 26);
const fontSmall = new render.Font("Leco-Bold", 20);
const fontLabel = new render.Font("Gothic-Bold", 14);
const fontCasio = new render.Font("Gothic-Bold", 18);
const fontTiny  = new render.Font("Gothic-Regular", 14);

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

const LCD_W = 148, LCD_H = 80;
const LCD_X = CX - LCD_W / 2, LCD_Y = 88;

let blinkOn = true;

function centerText(text, font, color, y) {
	const tw = render.getTextWidth(text, font);
	render.drawText(text, font, color, CX - tw / 2, y);
}

function drawBezel() {
	render.fillRectangle(BLACK, 0, 0, W, H);

	centerText("CASIO", fontCasio, WHITE, 28);
	centerText("ALARM CHRONO", fontLabel, GRAY, 48);

	const lrText = "LAP-RESET";
	render.drawText(lrText, fontTiny, RED, LCD_X + 2, LCD_Y - 16);

	const lithText = "Lithium";
	const lithW = render.getTextWidth(lithText, fontTiny);
	render.drawText(lithText, fontTiny, YELLOW, LCD_X + LCD_W - lithW - 2, LCD_Y - 16);

	render.drawText("LIGHT", fontTiny, GRAY, 22, 16);
	const mw = render.getTextWidth("MODE", fontTiny);
	render.drawText("MODE", fontTiny, GRAY, W - 22 - mw, 16);

	render.drawText("LAP-", fontTiny, GRAY, 12, CY - 7);
	render.drawText("RESET", fontTiny, GRAY, 12, CY + 7);
	const ssW1 = render.getTextWidth("START-", fontTiny);
	const ssW2 = render.getTextWidth("STOP", fontTiny);
	render.drawText("START-", fontTiny, GRAY, W - 12 - ssW1, CY - 7);
	render.drawText("STOP", fontTiny, GRAY, W - 12 - ssW2, CY + 7);

	const wrText = "WR";
	const wrW = render.getTextWidth(wrText, fontLabel);
	const wrX = CX - wrW / 2;
	const wrY = 210;
	render.fillRectangle(GRAY, wrX - 5, wrY - 2, wrW + 10, 18);
	render.drawText(wrText, fontLabel, BLACK, wrX, wrY);
	render.drawText("WATER", fontTiny, GRAY, wrX - 48, wrY + 1);
	render.drawText("RESIST", fontTiny, GRAY, wrX + wrW + 14, wrY + 1);

	const modeText = "12-24H";
	const modeW = render.getTextWidth(modeText, fontTiny);
	render.drawText(modeText, fontTiny, GRAY, CX - modeW / 2, LCD_Y + LCD_H + 4);
	render.fillRectangle(RED, CX + modeW / 2 + 6, LCD_Y + LCD_H + 8, 6, 4);
}

function drawLCD(now) {
	render.fillRectangle(LCD_BG, LCD_X, LCD_Y, LCD_W, LCD_H);

	const pad = 8;
	const lx = LCD_X + pad;
	const rx = LCD_X + LCD_W - pad;

	const h = now.getHours();
	const m = now.getMinutes();
	const s = now.getSeconds();
	const day = DAYS[now.getDay()];
	const date = String(now.getDate()).padStart(2, " ");
	const isPM = h >= 12;
	const h12 = h % 12 || 12;

	const secStr = String(s).padStart(2, "0");

	render.fillRectangle(RED, lx, LCD_Y + 8, 5, 5);

	render.drawText(secStr, fontSmall, LCD_TEXT, lx + 10, LCD_Y + 2);

	const dayW = render.getTextWidth(day, fontSmall);
	render.drawText(day, fontSmall, LCD_TEXT, CX - dayW / 2, LCD_Y + 2);

	const dateW = render.getTextWidth(date, fontSmall);
	render.drawText(date, fontSmall, LCD_TEXT, rx - dateW, LCD_Y + 2);

	render.drawLine(LCD_X + 2, LCD_Y + 28, LCD_X + LCD_W - 2, LCD_Y + 28, LCD_DIM, 1);

	const pmText = isPM ? "PM" : "AM";
	render.drawText(pmText, fontTiny, LCD_TEXT, lx, LCD_Y + 32);

	const hourStr = String(h12).padStart(2, " ");
	const minStr = String(m).padStart(2, "0");
	const colon = blinkOn ? ":" : " ";
	const timeStr = hourStr + colon + minStr;
	const tw = render.getTextWidth(timeStr, fontTime);
	const timeX = lx + 16;
	render.drawText(timeStr, fontTime, LCD_TEXT, timeX, LCD_Y + 38);

	render.drawText(secStr, fontSec, LCD_TEXT, rx - render.getTextWidth(secStr, fontSec), LCD_Y + 42);
}

function draw() {
	render.begin();
	const now = new Date();
	drawBezel();
	drawLCD(now);
	render.end();
	blinkOn = !blinkOn;
}

watch.addEventListener("secondchange", draw);
draw();

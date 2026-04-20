var moddableProxy = require("@moddable/pebbleproxy");
var Clay = require('@rebble/clay');
var clayConfig = require('./config');
var clay = new Clay(clayConfig, null, { autoHandleEvents: false });

// Settings registry — mirrors src/embeddedjs/main.js. To add a setting:
//   1. add an entry here with a default
//   2. add it to package.json messageKeys
//   3. add a Clay component to src/pkjs/config.js
//   4. add to the watch-side registry with an onChange handler
// Defaults; some are platform-dependent (set on ready once we know the watch).
// Booleans get stored as "0"/"1" and sent as 0/1. String values pass through.
var defaults = {
	powerSave: false,
	altBackground: false,
	showBattery: true,
	dateFormat: "DD"
};

function applyPlatformDefaults() {
	var info = Pebble.getActiveWatchInfo && Pebble.getActiveWatchInfo();
	var platform = info && info.platform;
	// Rectangular Pebbles (e.g. emery) default to the cropped alt dial.
	defaults.altBackground = platform !== 'gabbro' && platform !== 'chalk';
}
var keys = Object.keys(defaults);

function isString(k) { return typeof defaults[k] === 'string'; }

function loadSettings() {
	var out = {};
	keys.forEach(function (k) {
		var v = localStorage.getItem(k);
		if (v === null) out[k] = defaults[k];
		else if (isString(k)) out[k] = v;
		else out[k] = v === '1';
	});
	return out;
}

function saveSettings(s) {
	keys.forEach(function (k) {
		var v = isString(k) ? s[k] : (s[k] ? '1' : '0');
		localStorage.setItem(k, v);
	});
}

function sendSettings() {
	var s = loadSettings();
	var payload = {};
	keys.forEach(function (k) {
		payload[k] = isString(k) ? s[k] : (s[k] ? 1 : 0);
	});
	console.log('Sending settings: ' + JSON.stringify(payload));
	moddableProxy.sendAppMessage(payload);
}

// Seed Clay's stored settings with our platform-aware defaults when the user
// hasn't saved any yet, so the config page pre-populates toggles correctly
// on first open (e.g. emery's Alternate Dial shows as enabled by default).
function seedClaySettings() {
	if (localStorage.getItem('clay-settings') !== null) return;
	var seed = {};
	keys.forEach(function (k) { seed[k] = defaults[k]; });
	localStorage.setItem('clay-settings', JSON.stringify(seed));
}

Pebble.addEventListener('ready', function () {
	console.log('pkjs ready');
	moddableProxy.readyReceived();
	applyPlatformDefaults();
	seedClaySettings();
	sendSettings();
});

// Route Moddable proxy traffic (HTTP/WS/location). Our settings use a
// separate Message handler on the watch side — no pkjs handling needed.
Pebble.addEventListener('appmessage', function (e) {
	moddableProxy.appMessageReceived(e);
});

Pebble.addEventListener('showConfiguration', function () {
	var url = clay.generateUrl();
	// Clay 1.0.8 still points at the dead clay.pebble.com S3 bucket for the
	// emulator. Redirect to the Rebble-hosted clay-emulator instead.
	url = url.replace(
		'http://clay.pebble.com.s3-website-us-west-2.amazonaws.com/#',
		'https://coredevices.github.io/clay-emulator/emulator.html#'
	);
	Pebble.openURL(url);
});

Pebble.addEventListener('webviewclosed', function (e) {
	if (!e || !e.response) return;
	try {
		var raw = e.response.match(/^\{/) ? e.response : decodeURIComponent(e.response);
		var parsed = JSON.parse(raw);
		// Clay wraps each value as {value: ...}. Unwrap.
		var unwrapped = {};
		Object.keys(parsed).forEach(function (k) {
			var v = parsed[k];
			unwrapped[k] = (v && typeof v === 'object') ? v.value : v;
		});
		// Persist Clay-formatted settings so the config page pre-populates next time.
		localStorage.setItem('clay-settings', JSON.stringify(unwrapped));
		// Apply only known keys in our registry.
		var next = loadSettings();
		keys.forEach(function (k) {
			if (!(k in unwrapped)) return;
			next[k] = isString(k) ? String(unwrapped[k]) : !!unwrapped[k];
		});
		saveSettings(next);
		sendSettings();
	} catch (err) {
		console.log('Config parse error: ' + err);
	}
});

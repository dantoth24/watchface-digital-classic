var moddableProxy = require("@moddable/pebbleproxy");
var Clay = require('@rebble/clay');
var clayConfig = require('./config');
var clay = new Clay(clayConfig, null, { autoHandleEvents: false });

function sendSetting() {
	var ps = localStorage.getItem('powerSave') === 'true';
	console.log('Sending powerSave=' + ps);
	moddableProxy.sendAppMessage({ powerSave: ps ? 1 : 0 }, function () {
		console.log('sendAppMessage succeeded');
	}, function (e) {
		console.log('sendAppMessage failed: ' + JSON.stringify(e));
	});
}

Pebble.addEventListener('ready', function () {
	console.log('pkjs ready');
	moddableProxy.readyReceived();
	sendSetting();
});

Pebble.addEventListener('appmessage', function (e) {
	if (moddableProxy.appMessageReceived(e))
		return;
});

Pebble.addEventListener('showConfiguration', function () {
	var url = clay.generateUrl();
	// Fix dead clay.pebble.com S3 host — redirect emulator to working Rebble host
	url = url.replace(
		'http://clay.pebble.com.s3-website-us-west-2.amazonaws.com/#',
		'https://coredevices.github.io/clay-emulator/emulator.html#'
	);
	Pebble.openURL(url);
});

Pebble.addEventListener('webviewclosed', function (e) {
	if (e && !e.response) return;
	console.log('webviewclosed response: ' + e.response);
	try {
		var raw = e.response.match(/^\{/) ? e.response : decodeURIComponent(e.response);
		var settings = JSON.parse(raw);
		// Clay wraps values as {value: ...} — unwrap them
		var ps = settings.powerSave;
		if (ps && typeof ps === 'object') ps = ps.value;
		ps = !!ps;
		localStorage.setItem('powerSave', String(ps));
		console.log('Sending powerSave=' + ps);
		moddableProxy.sendAppMessage({ powerSave: ps ? 1 : 0 });
	} catch (err) {
		console.log('Config parse error: ' + err);
	}
});

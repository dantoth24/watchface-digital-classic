var moddableProxy = require("@moddable/pebbleproxy");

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
	// Our app messages handled by watch-side Message
});

Pebble.addEventListener('showConfiguration', function () {
	var m = location.href.match(/[?&]return_to=([^&#]*)/);
	var returnTo = m ? decodeURIComponent(m[1]) : null;
	var ps = localStorage.getItem('powerSave') === 'true';
	var state = encodeURIComponent(JSON.stringify({ powerSave: ps }));
	var html = [
		'<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width">',
		'<style>body{font-family:sans-serif;padding:20px;background:#2d2d2d;color:#fff}',
		'label{display:flex;align-items:center;gap:12px;font-size:18px;padding:16px 0}',
		'input[type=checkbox]{width:24px;height:24px}',
		'button{width:100%;padding:14px;font-size:18px;margin-top:24px;border:none;border-radius:8px;background:#00a2ff;color:#fff}</style></head>',
		'<body><h2>Pebble Digital Classic</h2>',
		'<label><input type="checkbox" id="ps"> Power Save (hide seconds)</label>',
		'<button onclick="save()">Save</button>',
		'<script>',
		'var m=location.href.match(/[?&]return_to=([^&#]*)/);',
		'var returnTo=m?decodeURIComponent(m[1]):null;',
		'var hash=location.hash.substring(1);',
		'var init=hash?JSON.parse(decodeURIComponent(hash)):{};',
		'document.getElementById("ps").checked=!!init.powerSave;',
		'function save(){var v=document.getElementById("ps").checked;',
		'var d=encodeURIComponent(JSON.stringify({powerSave:v}));',
		'location.href=returnTo?returnTo+d:"pebblejs://close#"+d;}',
		'</script></body></html>'
	].join('');
	Pebble.openURL('data:text/html,' + encodeURIComponent(html) + '#' + state);
});

Pebble.addEventListener('webviewclosed', function (e) {
	console.log('webviewclosed response: ' + e.response);
	if (!e.response) return;
	try {
		var config = JSON.parse(decodeURIComponent(e.response));
		localStorage.setItem('powerSave', String(!!config.powerSave));
		var ps = !!config.powerSave;
		moddableProxy.sendAppMessage({ powerSave: ps ? 1 : 0 });
	} catch (err) {
		console.log('Config parse error: ' + err);
	}
});

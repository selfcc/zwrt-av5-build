'use strict';
'require view';
'require fs';
'require uci';
'require ui';

// Online hosts with per-MAC remark names (uci av5 host sections).
// Remark also synced to dhcp host name so stock overview/DHCP pages
// show the same name. Brand guess: hostname rules first, then OUI.
var HOST_RULES = [
	[/iphone|ipad|macbook|imac|apple/i, 'Apple'],
	[/chuangmi|mijia|xiaomi|redmi|mi-/i, '小米'],
	[/huawei|honor/i, '华为'],
	[/samsung|galaxy/i, '三星'],
	[/oppo|oneplus/i, 'OPPO/一加'],
	[/vivo|iqoo/i, 'vivo'],
	[/pixel|google|nest|chromecast/i, 'Google'],
	[/amazon|echo|fire/i, 'Amazon'],
	[/esp32|esp8266|espressif/i, '乐鑫'],
	[/raspberry|raspberrypi/i, '树莓派'],
	[/synology|diskstation/i, '群晖'],
	[/qnap/i, '威联通'],
	[/desktop-|laptop|win-/i, 'Windows'],
	[/android/i, 'Android']
];
var OUI = {
	'b8:88:80': '小米', '64:09:80': '小米', '28:6c:07': '小米', 'f8:a4:5f': '小米',
	'00:1a:11': 'Google', '3c:5a:b4': 'Google', 'f4:f5:d8': 'Google',
	'ac:bc:32': 'Apple', 'f0:18:98': 'Apple', 'a4:83:e7': 'Apple', 'dc:a9:04': 'Apple',
	'00:1e:c2': 'Apple', '3c:07:54': 'Apple', '88:66:5a': 'Apple',
	'00:12:fb': '三星', '5c:3c:27': '三星', '8c:77:12': '三星',
	'00:e0:fc': '华为', '48:db:50': '华为', 'e8:cd:2d': '华为',
	'b8:27:eb': '树莓派', 'dc:a6:32': '树莓派', 'e4:5f:01': '树莓派',
	'00:11:32': '群晖', '00:08:9b': '威联通',
	'24:0a:c4': '乐鑫', '30:ae:a4': '乐鑫', '84:cc:a8': '乐鑫',
	'fc:65:de': 'Amazon', '44:65:0d': 'Amazon',
	'00:1b:63': 'Apple', '00:25:00': 'Apple'
};
function brand(mac, hostname) {
	for (var i = 0; i < HOST_RULES.length; i++)
		if (hostname && HOST_RULES[i][0].test(hostname)) return HOST_RULES[i][1];
	return OUI[mac.slice(0, 8)] || '未知设备';
}
function isRandomMac(mac) {
	return (parseInt(mac.slice(0, 2), 16) & 2) !== 0;
}
return view.extend({
	load: function () {
		return Promise.all([
			uci.load('av5'),
			uci.load('dhcp'),
			fs.exec('/usr/bin/av5-hosts', []).catch(function () { return { stdout: '' }; })
		]);
	},
	render: function (data) {
		var remarks = {};
		uci.sections('av5', 'host').forEach(function (s) {
			if (s.mac) remarks[s.mac.toLowerCase()] = s;
		});
		var out = E('p', { 'style': 'font-size:13px' }, '');
		var rows = (data[2].stdout || '').trim().split('\n').filter(Boolean).map(function (line) {
			var p = line.split('\t');
			var mac = (p[0] || '').toLowerCase(), ip = p[1] || '',
				hostname = (p[2] && p[2] !== '*') ? p[2] : '', state = p[3] || '', ipv6 = p[4] || '';
			var remark = remarks[mac] ? (remarks[mac].name || '') : '';
			var input = E('input', { 'type': 'text', 'value': remark,
				'placeholder': '备注名', 'style': 'width:110px;font-size:14px' });
			var editor = E('span', { 'style': 'display:none' }, [input, ' ']);
			var remarkBtn = E('button', { 'class': 'btn',
				'style': 'padding:2px 10px;font-size:12px',
				'click': function () {
					var show = editor.style.display === 'none';
					editor.style.display = show ? 'inline' : 'none';
					if (show) input.focus();
				} }, '备注');
			// restore default: clear remark + synced dhcp name. A dhcp host
			// section holding only mac+name is ours, delete it; a static
			// lease (ip etc.) keeps its section, only the name is unset.
			function clearRemark(done) {
				if (remarks[mac])
					uci.remove('av5', remarks[mac]['.name']);
				uci.sections('dhcp', 'host').forEach(function (sec) {
					if ((sec.mac || '').toLowerCase() !== mac) return;
					var keys = Object.keys(sec).filter(function (k) {
						return k.charAt(0) !== '.';
					});
					if (keys.every(function (k) {
						return k === 'mac' || k === 'name';
					}))
						uci.remove('dhcp', sec['.name']);
					else
						uci.unset('dhcp', sec['.name'], 'name');
				});
				input.value = '';
				uci.save().then(function () { return uci.apply(); })
					.then(done)
					.catch(function (e) { out.textContent = String(e); });
			}
			var restoreBtn = E('button', { 'class': 'btn',
				'style': 'padding:2px 10px;font-size:12px',
				'disabled': remark ? null : 'disabled',
				'click': function () {
					clearRemark(function () {
						out.textContent = '已恢复默认：' + mac + ' 备注已清空';
						window.setTimeout(function () {
							window.location.reload();
						}, 800);
					});
				} }, '恢复默认');
			var save = E('button', { 'class': 'btn', 'style': 'padding:2px 10px;font-size:12px',
				'click': function () {
					var name = input.value.trim();
					if (!name) {
						clearRemark(function () {
							restoreBtn.disabled = true;
							out.textContent = '已清空备注：' + mac;
						});
						return;
					}
					var sec = remarks[mac] ? remarks[mac]['.name']
						: 'host_' + mac.replace(/:/g, '');
					uci.set('av5', sec, 'host');
					uci.set('av5', sec, 'mac', mac);
					uci.set('av5', sec, 'name', name);
					// sync to dhcp host name (stock pages show same name)
					var found = null;
					uci.sections('dhcp', 'host').forEach(function (s) {
						if ((s.mac || '').toLowerCase() === mac) found = s['.name'];
					});
					if (name) {
						if (!found) found = uci.add('dhcp', 'host');
						uci.set('dhcp', found, 'mac', mac);
						uci.set('dhcp', found, 'name', name);
					}
					uci.save().then(function () { return uci.apply(); }).then(function () {
						out.textContent = '已保存备注：' + mac + ' → ' + (name || '(清空)') +
							(isRandomMac(mac) ? '（随机 MAC 设备换网可能失效）' : '');
					}).catch(function (e) { out.textContent = String(e); });
				} }, '保存');
			return E('div', { 'style': 'display:flex;justify-content:space-between;gap:8px;' +
				'flex-wrap:wrap;padding:10px 2px;border-bottom:1px solid rgba(128,128,128,.25);font-size:13px' }, [
				E('div', {}, [
					E('div', { 'style': 'font-weight:600' },
						(remark || hostname || brand(mac, hostname)) +
						' · ' + brand(mac, hostname)),
					E('div', { 'style': 'opacity:.75;word-break:break-all' },
						ip + ' · ' + mac + (hostname ? ' · ' + hostname : '') +
						' · ' + state + (isRandomMac(mac) ? ' · 随机MAC' : '')),
					ipv6 ? E('div', { 'style': 'opacity:.65;word-break:break-all' },
						'IPv6：' + ipv6.split(',').join(' ')) : ''
				]),
				E('div', {}, [remarkBtn, ' ', editor, save, ' ', restoreBtn])
			]);
		});
		return E('div', {}, [
			E('h2', {}, '在线主机'),
			E('p', { 'style': 'font-size:13px' },
				'备注名按 MAC 保存，同步到 DHCP 主机名（概览等系统页显示一致）。' +
				'随机 MAC 设备备注可能随换网失效。'),
			rows.length ? E('div', {}, rows) : E('p', {}, '暂无在线主机。'),
			out
		]);
	}
});

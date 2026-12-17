'use strict';
'require view';
'require form';
'require uci';
'require ui';

// First-boot wizard: PON/LOID -> broadband account -> WiFi.
// WiFi password is mandatory: a filled key always writes
// encryption=sae-mixed (WPA2/WPA3 mixed, the定版 value, same as
// guest WiFi); an empty key is blocked instead of silently leaving
// the factory open network (encryption=none) in place.
return view.extend({
	handleSaveApply: function (ev, mode) {
		/* Must save the maps first: the default handleSaveApply does
		 * handleSave()+apply, and overriding it without handleSave
		 * would apply nothing the user typed in the three steps. */
		return this.handleSave(ev).then(function () {
			/* Belt and braces on top of the key field's write():
			 * any main AP iface with a key gets sae-mixed, any
			 * without a key blocks the apply rather than going
			 * live as an open network. Reads the uci cache, which
			 * the map save just updated from the form fields. */
			var open = [];
			uci.sections('wireless', 'wifi-iface').forEach(function (s) {
				if (s['.name'].indexOf('guest_') === 0 || s.mode === 'sta')
					return;
				if (s.key)
					uci.set('wireless', s['.name'], 'encryption', 'sae-mixed');
				else
					open.push(s.ssid || s['.name']);
			});
			if (open.length)
				throw new Error('WiFi 密码为空（' + open.join('、') +
					'）：留空会成为开放网络（无加密，任何人可连），已阻止应用。' +
					'请在第 3 步设置 8–63 位 WiFi 密码。');
			uci.set('av5', 'setup', 'pending', '0');
			/* manual mode choice wins over polling */
			if (uci.get('av5', 'pon', 'poll_enabled') !== '1')
				uci.set('av5', 'pon', 'manual', '1');
			return uci.save();
		}).then(function () {
			return L.ui.changes.apply(mode === '0');
		}).catch(function (e) {
			ui.addNotification(null, E('p', {}, String(e.message || e)), 'danger');
		});
	},
	load: function () {
		return Promise.all([uci.load('pon'), uci.load('network'), uci.load('wireless'), uci.load('av5')]);
	},
	render: function () {
		var m, s, o;
		m = new form.Map('pon', 'AV5 首次开机引导',
			'三步完成：① PON 模式与 LOID/SN（运营商开通信息）② 宽带账号密码 ③ WiFi 名称与密码。' +
			'保存并应用后自动注册拨号。出厂 WiFi 为 av5-2.4g / av5-5g（开放），请在第 3 步改名并设密码：' +
			'密码必填（双频可填相同），填了自动启用 WPA2/WPA3 混合加密（sae-mixed），留空会被阻止保存，不会变成开放网络；' +
			'访客网在「网络 → 访客 WiFi」单独开启。PON 默认 GPON 手动切换，自动轮询可选（默认关），手动选择优先。');

		s = m.section(form.NamedSection, 'main', 'pon', '1. PON / LOID');
		o = s.option(form.ListValue, 'mode', 'PON 模式');
		o.value('gpon', 'GPON（默认，家宽常用）');
		o.value('xgpon', 'XG-PON（万兆光猫线路）');
		o.value('epon', '10G-EPON（电信 EPON 线路）');
		o = s.option(form.Flag, 'poll_enabled', 'PON 自动轮询（默认关）',
			'开启后注册不了会按 GPON→XG-PON→10G-EPON 轮询并锁定匹配模式；手动选模式优先。日常开关在「AV5 系统服务」页。');
		o.cfgvalue = function () {
			return uci.get('av5', 'pon', 'poll_enabled') === '1' ? '1' : '0';
		};
		o.write = function (section_id, value) {
			uci.set('av5', 'pon', 'poll_enabled', value);
			if (value === '1') uci.set('av5', 'pon', 'manual', '0');
		};
		o = s.option(form.Value, 'loid', 'LOID');
		o.rmempty = true;
		o = s.option(form.Value, 'serial_number', '序列号 SN（克隆旧猫时填）');
		o.rmempty = true;

		return m.render().then(function (node) {
			var m2 = new form.Map('network', '2. 宽带账号（PPPoE）');
			var s2 = m2.section(form.NamedSection, 'wan', 'interface', 'WAN');
			var o2 = s2.option(form.Value, 'username', '宽带账号');
			o2.rmempty = true;
			o2 = s2.option(form.Value, 'password', '宽带密码');
			o2.password = true;
			o2.rmempty = true;
			return m2.render().then(function (node2) {
				var m3 = new form.Map('wireless', '3. WiFi（密码必填）');
				var s3 = m3.section(form.TypedSection, 'wifi-iface', '无线接口');
				s3.anonymous = true;
				s3.addremove = false;
				/* Main AP ifaces only: guest WiFi has its own page,
				 * station-mode ifaces are not set up here. */
				s3.filter = function (section_id) {
					return section_id.indexOf('guest_') !== 0 &&
						uci.get('wireless', section_id, 'mode') !== 'sta';
				};
				var o3 = s3.option(form.Value, 'ssid', 'SSID');
				o3 = s3.option(form.Value, 'key', 'WiFi 密码（8–63 位，必填）',
					'填密码后自动启用 WPA2/WPA3 混合加密（sae-mixed）。留空即开放网络（无加密，任何人可连），本向导不允许留空保存。');
				o3.password = true;
				o3.rmempty = false;
				/* Rewrite even when the key is unchanged, so a key
				 * saved earlier while encryption was still none
				 * gets sae-mixed on this save too. */
				o3.forcewrite = true;
				o3.validate = function (section_id, value) {
					if (!value)
						return 'WiFi 密码不能为空：留空会成为开放网络（无加密）。请设置 8–63 位密码。';
					if (value.length < 8 || value.length > 63)
						return 'WiFi 密码须为 8–63 位。';
					return true;
				};
				o3.write = function (section_id, value) {
					/* Guard the plain-Save path too: an empty key
					 * must never be staged, with or without
					 * encryption, even if field validation was
					 * not triggered. */
					if (!value) return;
					uci.set('wireless', section_id, 'encryption', 'sae-mixed');
					uci.set('wireless', section_id, 'key', value);
				};
				/* Never clear an existing key/encryption from here:
				 * empty input is rejected by validate() above. */
				o3.remove = function () {};
				return m3.render().then(function (node3) {
					return E('div', {}, [node, node2, node3]);
				});
			});
		});
	}
});

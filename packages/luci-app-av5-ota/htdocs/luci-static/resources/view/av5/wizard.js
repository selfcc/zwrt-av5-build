'use strict';
'require view';
'require form';
'require uci';

// First-boot wizard: PON/LOID -> broadband account -> WiFi.
// All fields optional; saving applies UCI only, reboot/apply via LuCI.
return view.extend({
	handleSaveApply: function (ev, mode) {
		return Promise.all([uci.load('av5'), uci.load('pon')]).then(function () {
			uci.set('av5', 'setup', 'pending', '0');
			/* manual mode choice wins over polling */
			if (uci.get('av5', 'pon', 'poll_enabled') !== '1')
				uci.set('av5', 'pon', 'manual', '1');
			return uci.save();
		}).then(function () {
			return L.ui.changes.apply(mode === '0');
		});
	},
	load: function () {
		return Promise.all([uci.load('pon'), uci.load('network'), uci.load('wireless'), uci.load('av5')]);
	},
	render: function () {
		var m, s, o;
		m = new form.Map('pon', 'AV5 首次开机引导',
			'三步完成：① PON 模式与 LOID/SN（运营商开通信息）② 宽带账号密码 ③ WiFi 名称与密码。' +
			'保存并应用后自动注册拨号。出厂 WiFi 为 av5-2.4g / av5-5g（开放），请在第 3 步改名并设密码；访客网在「网络 → 访客 WiFi」单独开启。PON 默认 GPON 手动切换，自动轮询可选（默认关），手动选择优先。');

		s = m.section(form.NamedSection, 'main', 'pon', '1. PON / LOID');
		o = s.option(form.ListValue, 'mode', 'PON 模式');
		o.value('gpon', 'GPON（默认，家宽常用）');
		o.value('xgpon', 'XG-PON（万兆光猫线路）');
		o.value('epon', '10G-EPON（电信 EPON 线路）');
		o = s.option(form.Flag, 'poll_enabled', 'PON 自动轮询（默认关）',
			'开启后注册不了会按 GPON→XG-PON→10G-EPON 轮询并锁定匹配模式；手动选模式优先。');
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
				var m3 = new form.Map('wireless', '3. WiFi');
				var s3 = m3.section(form.TypedSection, 'wifi-iface', '无线接口');
				s3.anonymous = true;
				s3.addremove = false;
				var o3 = s3.option(form.Value, 'ssid', 'SSID');
				o3 = s3.option(form.Value, 'key', 'WiFi 密码');
				o3.password = true;
				o3.rmempty = true;
				return m3.render().then(function (node3) {
					return E('div', {}, [node, node2, node3]);
				});
			});
		});
	}
});

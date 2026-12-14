'use strict';
'require view';
'require form';
'require uci';

// First-boot wizard: PON/LOID -> broadband account -> WiFi.
// All fields optional; saving applies UCI only, reboot/apply via LuCI.
return view.extend({
	handleSaveApply: function (ev, mode) {
		return uci.load('av5').then(function () {
			uci.set('av5', 'setup', 'pending', '0');
			return uci.save();
		}).then(function () {
			return L.ui.changes.apply(mode === '0');
		});
	},
	load: function () {
		return Promise.all([uci.load('pon'), uci.load('network'), uci.load('wireless')]);
	},
	render: function () {
		var m, s, o;
		m = new form.Map('pon', 'AV5 首次开机引导',
			'按序填写：1) PON 模式与 LOID/SN 2) 宽带账号 3) WiFi。' +
			'保存并应用后设备自动注册拨号；PON 模式默认 GPON，注册不了会自动轮询其他模式。');

		s = m.section(form.NamedSection, 'main', 'pon', '1. PON / LOID');
		o = s.option(form.ListValue, 'mode', 'PON 模式');
		o.value('gpon', 'GPON（默认）');
		o.value('xgpon', 'XG-PON');
		o.value('epon', '10G-EPON');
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

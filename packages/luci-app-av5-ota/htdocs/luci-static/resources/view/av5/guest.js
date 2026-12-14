'use strict';
'require view';
'require fs';
'require uci';

return view.extend({
	load: function () {
		return Promise.all([
			uci.load('wireless'),
			fs.exec('/usr/bin/av5-guest-qr', ['svg']).catch(function () { return { stdout: '' }; }),
			fs.exec('/usr/bin/av5-guest-qr', ['text']).catch(function () { return { stdout: '' }; })
		]);
	},
	render: function (data) {
		var out = E('p', { 'style': 'font-size:13px' }, '');
		var ssid = uci.get('wireless', 'guest_radio1', 'ssid') ||
			uci.get('wireless', 'guest_radio0', 'ssid') || 'av5-guest';
		var key = uci.get('wireless', 'guest_radio1', 'key') ||
			uci.get('wireless', 'guest_radio0', 'key') || '';
		var enabled = uci.get('wireless', 'guest_radio1', 'disabled') === '0' ||
			uci.get('wireless', 'guest_radio0', 'disabled') === '0';
		var ssidIn = E('input', { 'type': 'text', 'value': ssid, 'style': 'font-size:14px' });
		var keyIn = E('input', { 'type': 'text', 'value': key,
			'placeholder': '留空为开放网络', 'style': 'font-size:14px' });
		var qrBox = E('div', { 'style': 'width:200px;height:200px;background:#fff;padding:8px' });
		if ((data[1].stdout || '').indexOf('<svg') !== -1)
			qrBox.innerHTML = data[1].stdout;
		else
			qrBox.textContent = (data[2].stdout || '').trim();
		function apply(on) {
			['guest_radio0', 'guest_radio1'].forEach(function (sec) {
				if (!uci.get('wireless', sec)) return;
				uci.set('wireless', sec, 'ssid', ssidIn.value.trim() || 'av5-guest');
				uci.set('wireless', sec, 'disabled', on ? '0' : '1');
				uci.set('wireless', sec, 'isolate', '1');
				if (keyIn.value) {
					uci.set('wireless', sec, 'encryption', 'psk2');
					uci.set('wireless', sec, 'key', keyIn.value);
				} else {
					uci.set('wireless', sec, 'encryption', 'none');
					uci.unset('wireless', sec, 'key');
				}
			});
			uci.save().then(function () { return uci.apply(); }).then(function () {
				out.textContent = on ? '访客 WiFi 已开启（双频，隔离访客网段 192.168.2.0/24）'
					: '访客 WiFi 已关闭';
				window.setTimeout(function () { window.location.reload(); }, 2500);
			}).catch(function (e) { out.textContent = String(e); });
		}
		var guestTag = E('span', { 'style': 'background:#f59e0b;color:#fff;' +
			'border-radius:6px;padding:2px 8px;font-size:12px;margin-left:8px' },
			'访客 WiFi');
		return E('div', { 'style': 'background:#fff7e6;border:1px solid #f0c36d;' +
			'border-left:6px solid #f59e0b;border-radius:8px;padding:14px' }, [
			E('h2', {}, ['访客 WiFi', guestTag]),
			E('p', { 'style': 'font-size:13px' },
				'双频同名广播，隔离网段只能上网、不能访问内网。当前：' +
				(enabled ? '已开启' : '已关闭（默认）')),
			E('div', { 'style': 'font-size:14px;line-height:2.2' }, [
				'SSID（访客）：', ssidIn, guestTag.cloneNode(true), E('br'), '密码：', keyIn
			]),
			E('div', { 'class': 'cbi-page-actions' }, [
				E('button', { 'class': 'btn cbi-button-action',
					'click': function () { apply(true); } }, '开启并保存'),
				' ',
				E('button', { 'class': 'btn cbi-button-negative',
					'click': function () { apply(false); } }, '关闭')
			]),
			E('h3', {}, '扫码连接'),
			qrBox,
			out
		]);
	}
});

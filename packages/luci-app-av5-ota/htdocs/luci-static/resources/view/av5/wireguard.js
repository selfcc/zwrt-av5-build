'use strict';
'require view';
'require fs';
'require uci';

return view.extend({
	load: function () {
		return Promise.all([
			uci.load('network'),
			fs.exec('/usr/bin/wg', ['show']).catch(function (e) {
				return { stdout: '', stderr: String(e) };
			})
		]);
	},
	render: function (data) {
		var ifaces = uci.sections('network', 'interface').filter(function (s) {
			return s.proto === 'wireguard';
		});
		var show = ((data[1].stdout || '') + (data[1].stderr || '')).trim();
		var out = E('pre', { 'style': 'white-space:pre-wrap;word-break:break-all;font-size:12px;line-height:1.6' }, show || '(无运行中的 WireGuard 接口)');
		return E('div', {}, [
			E('h2', {}, 'WireGuard'),
			E('p', {}, ifaces.length
				? '已配置 WireGuard 接口：' + ifaces.map(function (s) { return s['.name']; }).join(', ') +
					'。在「网络 → 接口」中编辑对端与密钥。状态统一在此页查看。'
				: '尚未配置 WireGuard 接口。点「新建 WireGuard 接口」直达接口创建页，协议选 WireGuard 后生成密钥并添加对端。'),
			E('div', { 'class': 'cbi-page-actions' }, [
				E('a', {
					'class': 'btn cbi-button-action',
					'href': L.url('admin/network/network')
				}, '新建 WireGuard 接口'),
				' ',
				E('button', {
					'class': 'btn',
					'click': function () { window.location.reload(); }
				}, '刷新状态')
			]),
			E('h3', {}, 'wg show'),
			out
		]);
	}
});

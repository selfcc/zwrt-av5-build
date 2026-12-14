'use strict';
'require view';
'require fs';

return view.extend({
	load: function () {
		return fs.exec('/usr/bin/zerotier-one', ['-v']).catch(function (e) {
			return { stdout: '', stderr: String(e) };
		});
	},
	render: function (data) {
		var ver = ((data.stdout || '') + (data.stderr || '')).trim();
		var installed = ver !== '' && ver.indexOf('No such') === -1 &&
			ver.indexOf('not found') === -1 && ver.indexOf('Permission') === -1;
		var out = E('pre', { 'style': 'white-space:pre-wrap' },
			installed ? ver : '(核心未下载)');
		return E('div', {}, [
			E('h2', {}, 'ZeroTier 下载核心'),
			E('p', {}, installed
				? '核心已安装（默认关）。配置在 VPN 菜单的 ZeroTier 上游页面。'
				: '固件只留入口。点「下载核心」经 apk 签名源安装核心与上游配置页到 overlay，默认关。'),
			E('div', { 'class': 'cbi-page-actions' }, [
				E('button', { 'class': 'btn cbi-button-action', 'click': function () {
					out.textContent = '下载中（可能需要一分钟）...';
					fs.exec('/usr/bin/av5-zerotier-download', []).then(function (r) {
						out.textContent = ((r.stdout || '') + (r.stderr || '')).trim();
					}).catch(function (e) { out.textContent = String(e); });
				} }, '下载核心'),
				' ',
				E('button', { 'class': 'btn',
					'click': function () { window.location.reload(); } }, '刷新状态')
			]),
			out
		]);
	}
});

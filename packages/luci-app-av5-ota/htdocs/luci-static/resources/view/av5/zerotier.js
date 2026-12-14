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
		function run(cmd, args, label) {
			out.textContent = label + '...';
			fs.exec(cmd, args).then(function (r) {
				out.textContent = ((r.stdout || '') + (r.stderr || '')).trim() || label + '完成';
			}).catch(function (e) { out.textContent = String(e); });
		}
		return E('div', {}, [
			E('h2', {}, 'ZeroTier'),
			E('p', {}, installed
				? '核心已下载到 overlay，默认关。加入网络后在防火墙区 zerotier 放行。'
				: '核心未固化进固件。需要时点「下载核心」（apk 签名源，装到 overlay，默认关）。'),
			E('div', { 'class': 'cbi-page-actions' }, [
				E('button', {
					'class': 'btn cbi-button-action',
					'click': function () { run('/usr/bin/av5-zerotier-download', [], '下载中（可能需要一分钟）'); }
				}, '下载核心'),
				' ',
				E('button', {
					'class': 'btn cbi-button-action',
					'click': function () { run('/etc/init.d/zerotier', ['start'], '启动中'); }
				}, '启动'),
				' ',
				E('button', {
					'class': 'btn cbi-button-negative',
					'click': function () { run('/etc/init.d/zerotier', ['stop'], '停止中'); }
				}, '停止'),
				' ',
				E('button', {
					'class': 'btn',
					'click': function () { window.location.reload(); }
				}, '刷新状态')
			]),
			E('h3', {}, 'zerotier-one -v'),
			out
		]);
	}
});

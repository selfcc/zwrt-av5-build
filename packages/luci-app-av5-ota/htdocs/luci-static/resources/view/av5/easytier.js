'use strict';
'require view';
'require fs';
'require ui';
'require uci';

return view.extend({
	load: function () {
		return Promise.all([
			uci.load('easytier'),
			fs.exec('/usr/bin/easytier-core', ['--version']).catch(function (e) {
				return { stdout: '', stderr: String(e) };
			})
		]);
	},
	render: function (data) {
		var sections = uci.sections('easytier', 'easytier');
		var enabled = sections.length && sections[0].enabled === '1';
		var ver = ((data[1].stdout || '') + (data[1].stderr || '')).trim();
		var out = E('pre', { 'style': 'white-space:pre-wrap' }, ver || '(easytier-core 无输出)');

		function svc(action, label) {
			out.textContent = label + '...';
			fs.exec('/etc/init.d/easytier', [action]).then(function () {
				window.setTimeout(function () { window.location.reload(); }, 3000);
			}).catch(function (e) { out.textContent = String(e); });
		}

		return E('div', {}, [
			E('h2', {}, 'EasyTier'),
			E('p', {}, (ver ? '核心已下载到 overlay（含 easytier-cli）。' : '核心未固化进固件，需要时点「下载核心」（校验 sha256，装到 overlay）。') +
				'当前配置：' + (enabled ? '已启用' : '未启用（默认关）') +
				'。网络名称/密钥等参数在配置文件 easytier 中设置后启动。'),
			E('div', { 'class': 'cbi-page-actions' }, [
				E('button', {
					'class': 'btn cbi-button-action',
					'click': function () {
						out.textContent = '下载中（可能需要一分钟）...';
						fs.exec('/usr/bin/av5-easytier-download', []).then(function (r) {
							out.textContent = ((r.stdout || '') + (r.stderr || '')).trim();
						}).catch(function (e) { out.textContent = String(e); });
					}
				}, '下载核心'),
				' ',
				E('button', {
					'class': 'btn cbi-button-action',
					'click': function () { svc('start', '启动中'); }
				}, '启动'),
				' ',
				E('button', {
					'class': 'btn cbi-button-negative',
					'click': function () { svc('stop', '停止中'); }
				}, '停止'),
				' ',
				E('button', {
					'class': 'btn',
					'click': function () { window.location.reload(); }
				}, '刷新状态')
			]),
			E('h3', {}, 'easytier-core --version'),
			out
		]);
	}
});

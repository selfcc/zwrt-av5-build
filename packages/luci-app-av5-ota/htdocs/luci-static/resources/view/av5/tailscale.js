'use strict';
'require view';
'require fs';
'require ui';

return view.extend({
	load: function () {
		return Promise.all([
			fs.exec('/usr/sbin/tailscale', ['status']).catch(function (e) {
				return { stdout: '', stderr: String(e) };
			}),
			fs.exec('/usr/sbin/tailscale', ['ip', '-4']).catch(function () {
				return { stdout: '' };
			})
		]);
	},
	render: function (data) {
		var status = ((data[0].stdout || '') + (data[0].stderr || '')).trim();
		var ip = (data[1].stdout || '').trim();
		var loggedIn = ip !== '' && status.indexOf('Logged out') === -1 &&
			status.indexOf('NeedsLogin') === -1;
		var out = E('pre', { 'style': 'white-space:pre-wrap' }, status || '(无输出，服务可能未运行)');

		function svc(action, label) {
			out.textContent = label + '...';
			fs.exec('/etc/init.d/tailscale', [action]).then(function () {
				window.setTimeout(function () { window.location.reload(); }, 3000);
			}).catch(function (e) { out.textContent = String(e); });
		}

		return E('div', {}, [
			E('h2', {}, 'Tailscale'),
			E('p', {}, loggedIn
				? '状态：已登录，tailnet IPv4 ' + ip
				: '状态：未登录或服务未运行。首次登录请在 SSH 执行 tailscale up 按提示授权。'),
			E('div', { 'class': 'cbi-page-actions' }, [
				E('button', {
					'class': 'btn cbi-button-action',
					'click': function () { svc('start', '启动中'); }
				}, '启动'),
				' ',
				E('button', {
					'class': 'btn cbi-button-negative',
					'click': function () {
						ui.showModal('停止 Tailscale', [
							E('p', {}, '停止后远程 tailnet 访问将中断。确定？'),
							E('div', { 'class': 'right' }, [
								E('button', { 'class': 'btn', 'click': ui.hideModal }, '取消'),
								' ',
								E('button', {
									'class': 'btn cbi-button-negative',
									'click': function () { ui.hideModal(); svc('stop', '停止中'); }
								}, '确定停止')
							])
						]);
					}
				}, '停止'),
				' ',
				E('button', {
					'class': 'btn',
					'click': function () { window.location.reload(); }
				}, '刷新状态')
			]),
			E('h3', {}, 'tailscale status'),
			out
		]);
	}
});

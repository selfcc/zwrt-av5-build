'use strict';
'require view';
'require fs';
'require ui';

return view.extend({
	load: function () {
		return Promise.all([
			fs.exec('/usr/sbin/tailscale', ['status', '--json']).catch(function (e) {
				return { stdout: '', stderr: String(e) };
			}),
			fs.exec('/usr/sbin/tailscale', ['ip', '-4']).catch(function () { return { stdout: '' }; }),
			fs.exec('/usr/sbin/tailscale', ['ip', '-6']).catch(function () { return { stdout: '' }; })
		]);
	},
	render: function (data) {
		var st = null;
		try { st = JSON.parse(data[0].stdout || ''); } catch (e) { st = null; }
		var ip4 = (data[1].stdout || '').trim();
		var ip6 = (data[2].stdout || '').trim();
		var self = st && st.Self ? st.Self : null;
		function pick(ips, v6) {
			return (ips || []).filter(function (a) {
				return v6 ? a.indexOf(':') !== -1 : a.indexOf(':') === -1;
			})[0] || '';
		}
		if (self) { ip4 = ip4 || pick(self.TailscaleIPs, false); ip6 = ip6 || pick(self.TailscaleIPs, true); }
		var running = !!(st && st.BackendState === 'Running');
		var loggedIn = running && ip4 !== '';
		var out = E('pre', { 'style': 'white-space:pre-wrap;font-size:12px' }, '');
		var authBox = E('div', { 'style': 'font-size:13px' });
		function showAuth() {
			fs.read('/tmp/av5-ts-up.log').then(function (log) {
				var m = String(log).match(/https:\/\/login\.tailscale\.com\/[^\s]+/);
				if (m) {
					authBox.innerHTML = '';
					authBox.appendChild(E('p', {}, ['请打开授权链接完成登录：',
						E('a', { 'href': m[0], 'target': '_blank', 'rel': 'noopener', 'style': 'word-break:break-all' }, m[0])]));
				} else {
					authBox.textContent = '等待授权链接生成...（数秒后自动重试）';
					window.setTimeout(showAuth, 3000);
				}
			}).catch(function () { window.setTimeout(showAuth, 3000); });
		}
		function tsCmd(args, label) {
			out.textContent = label + '...';
			fs.exec('/usr/sbin/tailscale', args).then(function (r) {
				out.textContent = ((r.stdout || '') + (r.stderr || '')).trim() || label + '完成';
				window.setTimeout(function () { window.location.reload(); }, 3000);
			}).catch(function (e) { out.textContent = String(e); });
		}
		function svc(action, label) {
			out.textContent = label + '...';
			fs.exec('/etc/init.d/tailscale', [action]).then(function () {
				window.setTimeout(function () { window.location.reload(); }, 3000);
			}).catch(function (e) { out.textContent = String(e); });
		}
		function confirm(title, text, label, fn) {
			ui.showModal(title, [E('p', {}, text), E('div', { 'class': 'right' }, [
				E('button', { 'class': 'btn', 'click': ui.hideModal }, '取消'), ' ',
				E('button', { 'class': 'btn cbi-button-negative',
					'click': function () { ui.hideModal(); fn(); } }, label)])]);
		}
		function btn(label, cls, disabled, fn) {
			var b = E('button', { 'class': 'btn ' + cls,
				'style': 'padding:6px 2px;font-size:13px;width:100%',
				'click': disabled ? null : fn }, label);
			if (disabled) b.disabled = true;
			return b;
		}
		var topCard = E('div', { 'class': 'cbi-section',
			'style': 'font-size:13px;padding:14px;border:1px solid rgba(128,128,128,.35);border-radius:12px' }, [
			E('div', { 'style': 'font-size:15px;font-weight:600' },
				'状态：' + (loggedIn ? '已登录' : (running ? '运行中，未登录' : '未运行'))),
			E('div', { 'style': 'margin-top:6px;line-height:1.8;word-break:break-all;' +
				'font-family:ui-monospace,Menlo,monospace;font-size:12.5px' }, [
				'IPv4：' + (ip4 || '-'), E('br'), 'IPv6：' + (ip6 || '-')]),
			E('div', { 'style': 'display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:10px' }, [
				btn('启动', 'cbi-button-action', loggedIn || running, function () { svc('start', '启动中'); }),
				btn('停止', 'cbi-button-negative', false, function () {
					confirm('停止 Tailscale', '停止后远程 tailnet 访问将中断。确定？', '确定停止',
						function () { svc('stop', '停止中'); }); }),
				btn('刷新', '', false, function () { window.location.reload(); }),
				btn('登录', 'cbi-button-action', loggedIn, function () {
					authBox.textContent = '正在启动登录...';
					fs.exec('/usr/bin/av5-ts-up', []).then(function () { showAuth(); })
						.catch(function (e) { authBox.textContent = String(e); }); }),
				btn('断开', '', false, function () { tsCmd(['down'], '断开中'); }),
				btn('退出登录', 'cbi-button-negative', false, function () {
					confirm('退出登录', '退出后需重新授权登录。确定？', '确定退出',
						function () { tsCmd(['logout'], '退出登录中'); }); })
			]),
			authBox
		]);
		function fmtBytes(n) {
			if (!n) return '0 B';
			var u = ['B', 'KB', 'MB', 'GB'], i = 0;
			while (n >= 1024 && i < 3) { n /= 1024; i++; }
			return n.toFixed(i ? 1 : 0) + ' ' + u[i];
		}
		function detail(p, isSelf) {
			var conn = isSelf ? '本机' : (p.CurAddr ? '直连 ' + p.CurAddr
				: (p.Relay ? '中继 ' + p.Relay : '-'));
			ui.showModal((p.HostName || '设备') + ' 详情', [
				E('div', { 'style': 'font-size:13px;line-height:1.9;word-break:break-all' }, [
					'系统：' + (p.OS || '-'), E('br'),
					'IPv4：' + (pick(p.TailscaleIPs, false) || '-'), E('br'),
					'IPv6：' + (pick(p.TailscaleIPs, true) || '-'), E('br'),
					'状态：' + (isSelf ? '本机' : (p.Online ? '在线' : '离线')), E('br'),
					'连接：' + conn, E('br'),
					'流量：收 ' + fmtBytes(p.RxBytes) + ' / 发 ' + fmtBytes(p.TxBytes), E('br'),
					'最后握手：' + (p.LastHandshake && p.LastHandshake.indexOf('0001') !== 0
						? new Date(p.LastHandshake).toLocaleString() : '-')
				]),
				E('div', { 'class': 'right' }, [
					E('button', { 'class': 'btn', 'click': ui.hideModal }, '关闭')])
			]);
		}
		function devCard(p, isSelf) {
			var status = isSelf ? '本机' : (p.Online
				? '在线' + (p.CurAddr ? ' · 直连' : (p.Relay ? ' · 中继' : '')) : '离线');
			return E('div', { 'style': 'display:flex;justify-content:space-between;' +
				'align-items:flex-start;flex-wrap:wrap;gap:8px;padding:10px 2px;' +
				'border-bottom:1px solid rgba(128,128,128,.25);font-size:13px' }, [
				E('div', {}, [
					E('div', { 'style': 'font-weight:600' }, p.HostName || p.DNSName || '-'),
					E('div', { 'style': 'opacity:.75;line-height:1.7;word-break:break-all' }, [
						pick(p.TailscaleIPs, false) || '-',
						p.OS ? E('div', {}, '系统：' + p.OS) : ''])
				]),
				E('div', { 'style': 'text-align:right' }, [
					E('div', { 'style': (isSelf || p.Online) ? 'color:#2e9e4f' : 'opacity:.6' }, status),
					E('button', { 'class': 'btn',
						'style': 'padding:2px 10px;font-size:12px;margin-top:4px',
						'click': function () { detail(p, isSelf); } }, '详情')
				])
			]);
		}
		var devices = [];
		if (self) devices.push(devCard(self, true));
		if (st && st.Peer) {
			Object.keys(st.Peer).map(function (k) { return st.Peer[k]; })
				.sort(function (a, b) {
					return (b.Online ? 1 : 0) - (a.Online ? 1 : 0) ||
						String(a.HostName).localeCompare(String(b.HostName));
				})
				.forEach(function (p) { devices.push(devCard(p, false)); });
		}
		return E('div', {}, [
			E('h2', {}, 'Tailscale'),
			topCard,
			E('h3', {}, '设备'),
			devices.length ? E('div', {}, devices)
				: E('p', { 'style': 'font-size:13px' }, '未登录或服务未运行，点「登录」后按授权链接完成授权。'),
			out
		]);
	}
});

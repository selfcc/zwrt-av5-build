'use strict';
'require view';
'require fs';
'require uci';

// System services without upstream LuCI pages, plus the independent
// switches that belong with them: PON polling (same UCI as the
// wizard: av5.pon.poll_enabled/manual, pon-auto.sh is the backend)
// and WOE. Tailscale and guest WiFi keep their own pages; hardware
// flow offload keeps its single existing entry elsewhere, not here.
// lan4/D15/PON status below is read-only display, no switches.
var SERVICES = [
	{ name: 'nlbwmon', title: 'nlbwmon 流量统计', desc: '默认开，原版参数，数据库存持久区重启不丢。' },
	{ name: 'pon-auto', title: 'pon-auto PON 看护', desc: '注册看护：默认手动模式仅限频重注册；自动轮询开关见下方「PON 自动轮询」。看护脚本锁定 O5 后自动退出，未运行属正常。' },
	{ name: 'client-limits', title: 'client-limits 家长控制', desc: 'ZTE 客户端限速/家长控制后端，与 eqos 分工：eqos 按 IP 限速，client-limits 按客户端管理。默认关。' },
	{ name: 'radius', title: 'radius', desc: 'hostapd RADIUS 认证后端，无业务配置时不需要。默认关。' },
	{ name: 'wsdd2', title: 'wsdd2', desc: 'SMB 网络发现（Windows 资源管理器可见），随 ksmbd 使用时再开。默认关。' }
];

return view.extend({
	load: function () {
		return Promise.all([
			uci.load('av5'),
			uci.load('pon'),
			uci.load('network'),
			fs.exec('/usr/bin/av5-health', []).catch(function () { return { stdout: '' }; }),
			/* D15 running value; resolves to null while the rpcd ACL
			 * does not allow reading this sysfs path. */
			fs.read('/sys/module/mt7915e/parameters/wifi_d15_en')
				.catch(function () { return null; })
		]);
	},
	render: function (data) {
		var banner = E('div', {'style':'display:none;padding:10px;margin:10px 0;border-radius:8px;background:rgba(230,160,0,.18);white-space:pre-wrap'}, '');
		fs.exec('/usr/bin/av5-conflict-check', []).then(function(r){ var t=(r.stdout||'').trim(); if(t){ banner.textContent='插件冲突提示：\n'+t; banner.style.display='block'; } }).catch(function(){});
		var out = E('pre', { 'style': 'white-space:pre-wrap;word-break:break-all;font-size:12.5px' }, '');

		/* Service state readback: enabled = boot autostart,
		 * running = currently up (init.d exit codes). */
		var stateCells = {};
		function refreshSvc(name) {
			var cell = stateCells[name];
			if (!cell) return Promise.resolve();
			return Promise.all([
				fs.exec('/etc/init.d/' + name, ['enabled'])
					.then(function (r) { return r.code === 0; })
					.catch(function () { return null; }),
				fs.exec('/etc/init.d/' + name, ['running'])
					.then(function (r) { return r.code === 0; })
					.catch(function () { return null; })
			]).then(function (st) {
				cell.textContent =
					'自启：' + (st[0] === null ? '未知' : st[0] ? '开' : '关') +
					' · 运行：' + (st[1] === null ? '未知' : st[1] ? '运行中' : '未运行');
			});
		}
		function svc(name, action) {
			out.textContent = name + ' ' + action + '...';
			fs.exec('/etc/init.d/' + name, [action === 'start' ? 'enable' : 'disable']).then(function(){return fs.exec('/etc/init.d/' + name, [action]);}).then(function (r) {
				out.textContent = name + ' ' + action + ' 完成。' +
					((r.stdout || '') + (r.stderr || ''));
				return refreshSvc(name);
			}).then(function () {
				/* procd services may take a moment to come up */
				window.setTimeout(function () { refreshSvc(name); }, 1500);
			}).catch(function (e) { out.textContent = String(e); refreshSvc(name); });
		}
		var rows = SERVICES.map(function (s) {
			var cell = E('td', { 'class': 'td', 'style': 'white-space:nowrap' }, '状态读取中...');
			stateCells[s.name] = cell;
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td', 'style': 'word-break:break-all;min-width:110px' }, s.title),
				E('td', { 'class': 'td', 'style': 'line-height:1.6;min-width:180px' }, s.desc),
				cell,
				E('td', { 'class': 'td' }, [
					E('button', {
						'class': 'btn cbi-button-action',
						'click': function () { svc(s.name, 'start'); }
					}, '启动'),
					' ',
					E('button', {
						'class': 'btn cbi-button-negative',
						'click': function () { svc(s.name, 'stop'); }
					}, '停止')
				])
			]);
		});
		SERVICES.forEach(function (s) { refreshSvc(s.name); });

		/* PON polling switch: same UCI semantics as the wizard.
		 * On -> poll_enabled=1, manual=0. Off -> poll_enabled=0,
		 * manual=1 (manual mode choice wins, reregister only).
		 * pon-auto.sh reads this at start, so a change takes
		 * effect on its next run / next boot. */
		var pollBox = E('input', { 'type': 'checkbox' });
		var pollState = E('span', {}, '');
		function pollReadback() {
			var on = uci.get('av5', 'pon', 'poll_enabled') === '1';
			var manual = uci.get('av5', 'pon', 'manual') === '1';
			var locked = uci.get('av5', 'pon', 'locked_mode') || '';
			pollBox.checked = on;
			pollState.textContent = '（当前：' + (on ? '开' : '关') +
				'，手动优先：' + (manual ? '是' : '否') +
				(locked ? '，已锁定模式：' + locked : '') + '）';
		}
		pollReadback();
		pollBox.addEventListener('change', function () {
			var on = pollBox.checked;
			if (on && !confirm('开启 PON 自动轮询？注册不了时将按 GPON→XG-PON→10G-EPON 自动切换 PON 模式并锁定匹配模式。手动选模式优先；默认关。'))
				{ pollReadback(); return; }
			uci.set('av5', 'pon', 'poll_enabled', on ? '1' : '0');
			uci.set('av5', 'pon', 'manual', on ? '0' : '1');
			uci.save().then(function () { return uci.apply(); })
				.then(function () { return uci.load('av5'); })
				.then(function () {
					pollReadback();
					out.textContent = 'PON 自动轮询已' + (on ? '开启' : '关闭（手动模式，仅限频重注册）') +
						'，下次 pon-auto 运行或重启后生效；需立即生效可重启上方 pon-auto 服务。';
				}).catch(function (e) {
					out.textContent = '保存失败：' + String(e);
					uci.load('av5').then(pollReadback);
				});
		});
		var pollBoxWrap = E('div', {}, [
			E('h3', {}, 'PON 自动轮询开关'),
			E('p', {}, [pollBox, ' 自动轮询 PON 模式（默认关）', pollState]),
			E('p', { 'style': 'font-size:13px;line-height:1.6' },
				'开启后注册不了会按 GPON→XG-PON→10G-EPON 轮询并锁定匹配模式；' +
				'关闭即手动模式，看护脚本只限频重注册、不切模式。手动选择优先。' +
				'与首次开机引导页同一开关（av5.pon.poll_enabled），保存后下次 pon-auto 运行或重启生效。')
		]);

		var woeState = E('p', {}, 'WOE 状态读取中...');
		function woeRefresh() {
			return fs.exec('/usr/bin/av5-woe', ['get']).then(function (r) {
				var m = /set=(\d) run=(\S+)/.exec(r.stdout || '');
				if (!m) { woeState.textContent = 'WOE 状态未知'; return null; }
				var s = m[1], run = m[2];
				woeState.textContent = 'WiFi 硬件卸载 WOE：设置值 ' + (s === '1' ? '开' : '关') +
					'，运行值 ' + (run === '1' ? '开' : run === '0' ? '关' : '未知') +
					(s !== run && run !== 'unknown' ? '（待重启生效）' : '') +
					'。默认关；切换需整机重启，wifi_d15_en 快转不受影响。';
				return { s: s, run: run };
			});
		}
		function woeSet(v) {
			if (v === '1' && !confirm('打开 WiFi 硬件卸载（WOE）？上游崩溃问题尚未实测修复，打开后可能连不上 WiFi、整机重启。回退：关回此开关并重启；WiFi 已连不上时经有线或 Tailscale 进后台关闭。'))
				return;
			fs.exec('/usr/bin/av5-woe', ['set', v]).then(function () {
				return woeRefresh();
			}).then(function (st) {
				if (!st) return;
				if (st.s === st.run) { alert('已恢复为当前运行状态，无需重启。'); return; }
				if (confirm('设置已保存。WOE 切换需要整机重启后生效；稍后重启的话，下次任何重启（包括断电恢复）都会自动生效。\n\n确定=现在重启，取消=稍后重启'))
					fs.exec('/sbin/reboot', []);
			}).catch(function (e) { alert('保存失败：' + e); woeRefresh(); });
		}
		woeRefresh();
		var woeBox = E('div', {}, [
			E('h3', {}, 'WiFi 硬件卸载（WOE）开关'), woeState,
			E('button', { 'class': 'btn cbi-button-action', 'click': function () { woeSet('1'); } }, '打开 WOE'),
			' ',
			E('button', { 'class': 'btn cbi-button-negative', 'click': function () { woeSet('0'); } }, '关闭 WOE')
		]);

		/* Read-only status: lan4 lab entry / D15 / PON. Display
		 * only; changing any of these stays with their existing
		 * flows (lab apply, module defaults, wizard/PON page). */
		var health = (data[3].stdout || '').split('\n');
		var ponLine = '';
		health.forEach(function (l) { if (l.indexOf('pon: ') === 0) ponLine = l.slice(5); });
		var labOn = uci.get('av5', 'lab', 'enabled') === '1';
		var labwanDev = uci.get('network', 'labwan', 'device');
		var lan4Text = labwanDev ?
			labwanDev + ' = ' + (uci.get('network', 'labwan', 'ipaddr') || '?') +
				'，网关 ' + (uci.get('network', 'labwan', 'gateway') || '?') +
				'（实验室入口，实验 LAN ' + (uci.get('network', 'lan', 'ipaddr') || '?') + '）'
			: '未配置实验室入口（生产模式）';
		var d15raw = (data[4] || '').trim();
		var d15Text = !d15raw ? '未知（当前 ACL 未放行 sysfs 读取，待后端接口补齐；定版保持开启，本页不提供开关）'
			: (d15raw === 'Y' || d15raw === 'y' || d15raw === '1') ? '开（wifi_d15_en=' + d15raw + '，定版保持）'
			: (d15raw === 'N' || d15raw === 'n' || d15raw === '0') ? '关（wifi_d15_en=' + d15raw + '，与定版不一致，请核查）'
			: 'wifi_d15_en=' + d15raw;
		function statusRow(label, value) {
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td', 'style': 'white-space:nowrap;min-width:110px' }, label),
				E('td', { 'class': 'td', 'style': 'line-height:1.6;word-break:break-all' }, value)
			]);
		}
		var statusBox = E('div', {}, [
			E('h3', {}, '状态（只读）'),
			E('div', { 'style': 'overflow-x:auto;-webkit-overflow-scrolling:touch' },
				E('table', { 'class': 'table', 'style': 'min-width:420px' }, [
					statusRow('实验室模式', labOn ? '开（av5.lab.enabled=1）' : '关（生产模式）'),
					statusRow('lan4 入口', lan4Text),
					statusRow('D15 快转', d15Text),
					statusRow('PON', '模式 ' + (uci.get('pon', 'main', 'mode') || '?') +
						'，总开关 ' + (uci.get('pon', 'main', 'enabled') === '1' ? '开' : '关/未设') +
						(ponLine ? '；' + ponLine : '；运行状态未知（av5-health 无输出）'))
				]))
		]);

		return E('div', {}, [
			E('h2', {}, 'AV5 系统服务'),
			banner,
			E('p', {}, '以下服务上游无 LuCI 入口，在此启停（启动同时设开机自启，停止同时关自启，状态列为回读结果）。cpufreq 为系统调频基础服务，保持开启（见 CPU 性能调频页）。'),
			E('div', { 'style': 'overflow-x:auto;-webkit-overflow-scrolling:touch' },
				E('table', { 'class': 'table', 'style': 'min-width:620px' }, rows)),
			pollBoxWrap,
			woeBox,
			statusBox,
			out
		]);
	}
});

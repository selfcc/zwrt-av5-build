'use strict';
'require view';
'require fs';

// System services without upstream LuCI pages. All default-off except
// cpufreq (system frequency scaling base service, kept on).
var SERVICES = [
	{ name: 'nlbwmon', title: 'nlbwmon 流量统计', desc: '默认开，原版参数，数据库存持久区重启不丢。' },
	{ name: 'pon-auto', title: 'pon-auto PON 看护', desc: '注册看护：默认手动模式仅限频重注册；轮询开关在首次开机引导页。' },
	{ name: 'client-limits', title: 'client-limits 家长控制', desc: 'ZTE 客户端限速/家长控制后端，与 eqos 分工：eqos 按 IP 限速，client-limits 按客户端管理。默认关。' },
	{ name: 'radius', title: 'radius', desc: 'hostapd RADIUS 认证后端，无业务配置时不需要。默认关。' },
	{ name: 'wsdd2', title: 'wsdd2', desc: 'SMB 网络发现（Windows 资源管理器可见），随 ksmbd 使用时再开。默认关。' }
];

return view.extend({
	render: function () {
		var banner = E('div', {'style':'display:none;padding:10px;margin:10px 0;border-radius:8px;background:rgba(230,160,0,.18);white-space:pre-wrap'}, '');
		fs.exec('/usr/bin/av5-conflict-check', []).then(function(r){ var t=(r.stdout||'').trim(); if(t){ banner.textContent='插件冲突提示：\n'+t; banner.style.display='block'; } }).catch(function(){});
		var out = E('pre', { 'style': 'white-space:pre-wrap;word-break:break-all;font-size:12.5px' }, '');
		function svc(name, action) {
			out.textContent = name + ' ' + action + '...';
			fs.exec('/etc/init.d/' + name, [action === 'start' ? 'enable' : 'disable']).then(function(){return fs.exec('/etc/init.d/' + name, [action]);}).then(function (r) {
				out.textContent = name + ' ' + action + ' 完成。' +
					((r.stdout || '') + (r.stderr || ''));
			}).catch(function (e) { out.textContent = String(e); });
		}
		var rows = SERVICES.map(function (s) {
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td', 'style': 'word-break:break-all;min-width:110px' }, s.title),
				E('td', { 'class': 'td', 'style': 'line-height:1.6;min-width:180px' }, s.desc),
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
		return E('div', {}, [
			E('h2', {}, 'AV5 系统服务'),
			banner,
			E('p', {}, '以下服务上游无 LuCI 入口，在此启停。cpufreq 为系统调频基础服务，保持开启（见 CPU 性能调频页）。'),
			E('div', { 'style': 'overflow-x:auto;-webkit-overflow-scrolling:touch' },
				E('table', { 'class': 'table', 'style': 'min-width:520px' }, rows)),
			woeBox, out
		]);
	}
});

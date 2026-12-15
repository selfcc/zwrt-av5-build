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
		return E('div', {}, [
			E('h2', {}, 'AV5 系统服务'),
			banner,
			E('p', {}, '以下服务上游无 LuCI 入口，在此启停。cpufreq 为系统调频基础服务，保持开启（见 CPU 性能调频页）。'),
			E('div', { 'style': 'overflow-x:auto;-webkit-overflow-scrolling:touch' },
				E('table', { 'class': 'table', 'style': 'min-width:520px' }, rows)),
			out
		]);
	}
});

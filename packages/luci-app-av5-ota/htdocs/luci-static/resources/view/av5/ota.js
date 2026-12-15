'use strict';
'require view';
'require fs';
'require ui';
'require uci';

return view.extend({
	load: function () {
		return Promise.all([
			uci.load('av5'),
			fs.read('/etc/av5-version').catch(function () { return 'unknown'; }),
			fs.read('/tmp/av5-optical.log').catch(function () { return ''; })
		]);
	},
	render: function (data) {
		var cur = (data[1] || '').trim();
		var lines = (data[2] || '').trim().split('\n').filter(Boolean).slice(-12);
		var rows = lines.map(function (l) {
			var p = l.split(' ');
			return E('tr', {}, [
				E('td', {}, new Date(parseInt(p[0]) * 1000).toLocaleString()),
				E('td', {}, (p[1] || 'na') + ' °C'),
				E('td', {}, (p[2] || 'na') + ' dBm')
			]);
		});
		var out = E('pre', { 'style': 'white-space:pre-wrap;word-break:break-all;font-size:12.5px;line-height:1.6' }, '');
		var backupOn = uci.get('av5', 'autobackup', 'enabled') === '1';
		var backupBox = E('input', { 'type': 'checkbox' });
		backupBox.checked = backupOn;
		backupBox.addEventListener('change', function () {
			uci.set('av5', 'autobackup', 'enabled', backupBox.checked ? '1' : '0');
			uci.save().then(function () { return uci.apply(); }).then(function () {
				out.textContent = '自动备份已' + (backupBox.checked ? '开启（每周日 04:30，保留最近 4 份）' : '关闭');
			});
		});
		var backupOut = E('pre', { 'style': 'white-space:pre-wrap;word-break:break-all;font-size:12.5px;line-height:1.6' }, '');
		function backup(args, label) {
			backupOut.textContent = label + '...';
			fs.exec('/usr/bin/av5-backup', args).then(function (r) {
				backupOut.textContent = ((r.stdout || '') + (r.stderr || '')).trim();
			}).catch(function (e) { backupOut.textContent = String(e); });
		}
		function run(args, label) {
			out.textContent = label + '...';
			return fs.exec('/usr/bin/av5-ota', args).then(function (r) {
				out.textContent = (r.stdout || '') + (r.stderr || '');
			}).catch(function (e) { out.textContent = String(e); });
		}
		return E('div', {}, [
			E('h2', {}, 'AV5 OTA 更新'),
			E('p', {}, '当前版本：' + cur + '。检查更新连接 GitHub 仓库 selfcc/zwrt-av5-build 的 Release，升级前自动备份配置、校验 sha256、保留配置刷入。注意：软件包源为上游快照源，勿自行安装 kmod 类内核包，以免与自编译内核不匹配。'),
			E('div', { 'class': 'cbi-page-actions' }, [
				E('button', {
					'class': 'btn cbi-button-action',
					'click': function () { run(['check'], '检查中'); }
				}, '检查更新'),
				' ',
				E('button', {
					'class': 'btn cbi-button-negative',
					'click': function () {
						ui.showModal('确认升级', [
							E('p', {}, '将下载最新固件、校验 sha256、自动备份配置后保留配置刷入并重启。确定？'),
							E('div', { 'class': 'right' }, [
								E('button', { 'class': 'btn', 'click': ui.hideModal }, '取消'),
								' ',
								E('button', {
									'class': 'btn cbi-button-negative',
									'click': function () { ui.hideModal(); run(['upgrade'], '升级中，请勿断电'); }
								}, '确定升级')
							])
						]);
					}
				}, '下载并升级')
			]),
			out,
			E('h3', {}, '配置备份与一键恢复'),
			E('p', { 'style': 'font-size:13px' },
				'刷机前自动备份到 /overlay/av5-backups（保留最近 4 份）。' +
				'升级异常时一键恢复最近备份（仅配置，恢复后重启生效）；' +
				'下载/上传备份文件在系统「备份与更新」页。单分区无真回滚，' +
				'刷前校验 sha256 与镜像测试，坏包拦截不刷。'),
			E('div', { 'class': 'cbi-page-actions' }, [
				E('button', { 'class': 'btn cbi-button-action',
					'click': function () { backup(['create'], '备份中'); } }, '立即备份'),
				' ',
				E('button', { 'class': 'btn',
					'click': function () { backup(['list'], '查询中'); } }, '备份列表'),
				' ',
				E('button', { 'class': 'btn cbi-button-negative', 'click': function () {
					ui.showModal('一键恢复', [
						E('p', {}, '将恢复最近一份配置备份，当前配置会被覆盖。确定？'),
						E('div', { 'class': 'right' }, [
							E('button', { 'class': 'btn', 'click': ui.hideModal }, '取消'),
							' ',
							E('button', { 'class': 'btn cbi-button-negative',
								'click': function () { ui.hideModal();
									backup(['restore-latest'], '恢复中'); } }, '确定恢复')
						])
					]);
				} }, '一键恢复最近备份'),
				' ',
				E('a', { 'class': 'btn', 'href': L.url('admin/system/flash') }, '备份与更新页')
			]),
			backupOut,
			E('h3', {}, '配置自动备份'),
			E('p', {}, [backupBox, ' 每周自动备份配置到 /overlay/av5-backups（保留最近 4 份）']),
			E('h3', {}, '温度 / 光功率（内存采样，重启清零）'),
			E('div', { 'style': 'overflow-x:auto;-webkit-overflow-scrolling:touch' },
			E('table', { 'class': 'table', 'style': 'min-width:420px' }, [
				E('tr', { 'class': 'tr table-titles' }, [
					E('th', { 'class': 'th' }, '时间'),
					E('th', { 'class': 'th' }, 'CPU 温度'),
					E('th', { 'class': 'th' }, '光功率 RX')
				])
			].concat(rows)))
		]);
	}
});

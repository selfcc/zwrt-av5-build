'use strict';
'require view';
'require fs';
'require ui';
'require uci';

// Manual-update scheme (方案 C): no online check, no auto download.
// The page keeps version status, config backup/restore and the entry
// to the stock flash page where the user picks the image file.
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
		var backupOn = uci.get('av5', 'autobackup', 'enabled') === '1';
		var backupBox = E('input', { 'type': 'checkbox' });
		var backupState = E('span', {}, backupOn ? '（当前：开）' : '（当前：关）');
		backupBox.checked = backupOn;
		backupBox.addEventListener('change', function () {
			uci.set('av5', 'autobackup', 'enabled', backupBox.checked ? '1' : '0');
			uci.save().then(function () { return uci.apply(); }).then(function () {
				backupState.textContent = backupBox.checked ?
					'（当前：开，每周日 04:30，保留最近 4 份）' : '（当前：关）';
			}).catch(function (e) {
				backupBox.checked = !backupBox.checked;
				backupState.textContent = '保存失败：' + String(e);
			});
		});
		var backupOut = E('pre', { 'style': 'white-space:pre-wrap;word-break:break-all;font-size:12.5px;line-height:1.6' }, '');
		function backup(args, label) {
			backupOut.textContent = label + '...';
			fs.exec('/usr/bin/av5-backup', args).then(function (r) {
				backupOut.textContent = ((r.stdout || '') + (r.stderr || '')).trim();
			}).catch(function (e) { backupOut.textContent = String(e); });
		}
		return E('div', {}, [
			E('h2', {}, 'AV5 固件更新（手动选包）'),
			E('p', {}, '当前版本：' + cur + '。本机不做在线检查更新、也不自动下载升级（方案 C）：' +
				'新版固件请手动下载并核对 sha256 后，在系统「备份与更新」页选包、保留配置刷入。' +
				'刷入前先在下方「立即备份」；单分区无真回滚，镜像校验不通过不要刷。' +
				'注意：软件包源为上游快照源，勿自行安装 kmod 类内核包，以免与自编译内核不匹配。'),
			E('div', { 'class': 'cbi-page-actions' }, [
				E('a', { 'class': 'btn cbi-button-action',
					'href': L.url('admin/system/flash') }, '手动选包刷入（备份与更新页）')
			]),
			E('h3', {}, '配置备份与一键恢复'),
			E('p', { 'style': 'font-size:13px' },
				'配置备份存放在 /overlay/av5-backups（保留最近 4 份）。' +
				'升级异常时一键恢复最近备份（仅配置，恢复后重启生效）；' +
				'下载/上传备份文件在系统「备份与更新」页。'),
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
				} }, '一键恢复最近备份')
			]),
			backupOut,
			E('h3', {}, '配置自动备份'),
			E('p', {}, [backupBox,
				' 每周自动备份配置到 /overlay/av5-backups（保留最近 4 份）', backupState]),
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

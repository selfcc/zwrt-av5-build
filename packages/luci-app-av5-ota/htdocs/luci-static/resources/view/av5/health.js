'use strict';
'require view';
'require fs';

return view.extend({
	load: function () {
		return fs.exec('/usr/bin/av5-health', []).catch(function (e) {
			return { stdout: '', stderr: String(e) };
		});
	},
	render: function (data) {
		return E('div', {}, [
			E('h2', {}, 'AV5 健康自检'),
			E('pre', { 'style': 'white-space:pre-wrap' },
				((data.stdout || '') + (data.stderr || '')).trim()),
			E('button', {
				'class': 'btn',
				'click': function () { window.location.reload(); }
			}, '刷新')
		]);
	}
});

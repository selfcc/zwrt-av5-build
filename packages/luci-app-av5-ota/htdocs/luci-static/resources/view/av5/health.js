'use strict';
'require view';
'require fs';
'require uci';

return view.extend({
	load: function () {
		return Promise.all([
			fs.exec('/usr/bin/av5-health', []).catch(function (e) {
				return { stdout: '', stderr: String(e) };
			}),
			fs.read('/overlay/av5-health-history.log').catch(function () { return ''; }),
			uci.load('av5')
		]);
	},
	render: function (data) {
		var lines = (data[1] || '').trim().split('\n').filter(Boolean);
		var pts = lines.map(function (l) { return l.split(' '); });
		var canvas = E('canvas', { 'width': 640, 'height': 180,
			'style': 'width:100%;max-width:640px;border:1px solid rgba(128,128,128,.35);border-radius:8px' });
		function draw() {
			var ctx = canvas.getContext('2d');
			if (!ctx || pts.length < 2) return;
			function series(idx, color) {
				var vals = pts.map(function (p) { return parseFloat(p[idx]); })
					.filter(function (v) { return !isNaN(v); });
				if (vals.length < 2) return;
				var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
				if (max - min < 1) { max += 0.5; min -= 0.5; }
				ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
				pts.forEach(function (p, i) {
					var v = parseFloat(p[idx]);
					if (isNaN(v)) return;
					var x = 8 + i * (canvas.width - 16) / (pts.length - 1);
					var y = canvas.height - 12 -
						(v - min) * (canvas.height - 24) / (max - min);
					if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
				});
				ctx.stroke();
			}
			series(1, '#e67e22'); /* temp */
			series(2, '#2980b9'); /* rx */
		}
		window.setTimeout(draw, 50);
		var remarked = uci.sections('av5', 'host').filter(function (s) { return s.name; })
			.map(function (s) { return s.name + ' (' + s.mac + ')'; }).join('、');
		var cards = ((data[0].stdout || '') + (data[0].stderr || '')).trim()
			.split('\n').filter(Boolean).map(function (line) {
				var i = line.indexOf(':');
				var k = i > 0 ? line.slice(0, i) : '';
				var v = i > 0 ? line.slice(i + 1).trim() : line;
				return E('div', { 'style': 'border:1px solid rgba(128,128,128,.35);' +
					'border-radius:12px;padding:10px 12px;font-size:13px;word-break:break-all' }, [
					E('div', { 'style': 'opacity:.65;font-size:12px' }, k),
					E('div', { 'style': 'font-weight:600;margin-top:2px' }, v)
				]);
			});
		return E('div', {}, [
			E('h2', {}, 'AV5 健康自检'),
			E('div', { 'style': 'display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px' }, cards),
			E('h3', {}, '历史曲线（30 分钟采样，保留 7 天）'),
			E('p', { 'style': 'font-size:13px' },
				'橙：CPU 温度 °C　蓝：光功率 RX dBm　样本 ' + pts.length + ' 条'),
			canvas,
			remarked ? E('p', { 'style': 'font-size:13px' }, '主机备注：' + remarked) : '',
			E('div', { 'class': 'cbi-page-actions' }, [
				E('button', { 'class': 'btn',
					'click': function () { window.location.reload(); } }, '刷新')
			])
		]);
	}
});

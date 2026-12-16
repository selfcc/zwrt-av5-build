'use strict';
'require view';
'require fs';

return view.extend({
	load: function () {
		return Promise.all([
			fs.exec('/usr/bin/av5-health', []).catch(function (e) {
				return { stdout: '', stderr: String(e) };
			}),
			fs.read('/overlay/av5-health-history.log').catch(function () { return ''; })
		]);
	},
	render: function (data) {
		var lines = (data[1] || '').trim().split('\n').filter(Boolean);
		var pts = lines.map(function (l) { return l.split(' '); });
		var canvas = E('canvas', { 'width': 640, 'height': 230,
			'style': 'width:100%;max-width:640px;border:1px solid rgba(128,128,128,.35);border-radius:8px' });
		function draw() {
			var ctx = canvas.getContext('2d');
			if (!ctx) return;
			/* Plot area with room for axis labels: left Y = temp °C,
			 * right Y = RX dBm, X = sample time (epoch in pts[][0]). */
			var L = 62, R = canvas.width - 74, T = 30, B = canvas.height - 38;
			ctx.font = '19px sans-serif';
			if (pts.length < 2) {
				ctx.fillStyle = '#888'; ctx.textAlign = 'center';
				ctx.fillText('样本不足（30 分钟采样一条）', canvas.width / 2, canvas.height / 2);
				return;
			}
			function scale(idx, minSpan) {
				var vals = pts.map(function (p) { return parseFloat(p[idx]); })
					.filter(function (v) { return !isNaN(v); });
				if (vals.length < 2) return null;
				var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
				if (max - min < minSpan) {
					var mid = (max + min) / 2;
					min = mid - minSpan / 2; max = mid + minSpan / 2;
				}
				var pad = (max - min) * 0.08;
				return { min: min - pad, max: max + pad };
			}
			var temp = scale(1, 4), rx = scale(2, 2);
			/* Horizontal gridlines + Y tick labels (4 rows). */
			for (var g = 0; g <= 3; g++) {
				var y = T + g * (B - T) / 3;
				ctx.strokeStyle = 'rgba(128,128,128,.25)'; ctx.lineWidth = 1;
				ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke();
				if (temp) {
					ctx.fillStyle = '#e67e22'; ctx.textAlign = 'right';
					ctx.fillText((temp.max - g * (temp.max - temp.min) / 3).toFixed(0), L - 6, y + 6);
				}
				if (rx) {
					ctx.fillStyle = '#2980b9'; ctx.textAlign = 'left';
					ctx.fillText((rx.max - g * (rx.max - rx.min) / 3).toFixed(1), R + 6, y + 6);
				}
			}
			/* Axis units. */
			ctx.textAlign = 'right'; ctx.fillStyle = '#e67e22';
			ctx.fillText('°C', L - 6, T - 10);
			ctx.textAlign = 'left'; ctx.fillStyle = '#2980b9';
			ctx.fillText('dBm', R + 6, T - 10);
			/* X tick labels: first / middle / last sample time. */
			function fmtTime(epoch) {
				var d = new Date(epoch * 1000);
				function p2(n) { return (n < 10 ? '0' : '') + n; }
				return p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' +
					p2(d.getHours()) + ':' + p2(d.getMinutes());
			}
			ctx.fillStyle = '#888';
			[0, Math.floor((pts.length - 1) / 2), pts.length - 1].forEach(function (i, k) {
				var epoch = parseInt(pts[i][0], 10);
				if (isNaN(epoch)) return;
				var x = L + i * (R - L) / (pts.length - 1);
				ctx.textAlign = k === 0 ? 'left' : (k === 2 ? 'right' : 'center');
				ctx.fillText(fmtTime(epoch), x, B + 26);
			});
			function series(idx, color, sc) {
				if (!sc) return;
				ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
				var pen = false;
				pts.forEach(function (p, i) {
					var v = parseFloat(p[idx]);
					if (isNaN(v)) { pen = false; return; }
					var x = L + i * (R - L) / (pts.length - 1);
					var y = B - (v - sc.min) * (B - T) / (sc.max - sc.min);
					if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
				});
				ctx.stroke();
			}
			series(1, '#e67e22', temp); /* temp, left axis */
			series(2, '#2980b9', rx);   /* rx, right axis */
		}
		window.setTimeout(draw, 50);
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
			E('div', { 'style': 'display:grid;grid-template-columns:repeat(auto-fill,minmax(min(220px,100%),1fr));gap:10px' }, cards),
			E('h3', {}, '历史曲线（30 分钟采样，保留 7 天）'),
			E('p', { 'style': 'font-size:13px' },
				'橙：CPU 温度 °C　蓝：光功率 RX dBm　样本 ' + pts.length + ' 条'),
			canvas,
			E('div', { 'class': 'cbi-page-actions' }, [
				E('button', { 'class': 'btn',
					'click': function () { window.location.reload(); } }, '刷新')
			])
		]);
	}
});

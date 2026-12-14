// AV5: back-to-top button + mobile sticky header (all themes).
// Argon scrolls an inner container, not window: listen in capture phase
// for scroll on any element and scroll every scroller back to top.
(function () {
	// iPhone only: maximum-scale=1 stops input-focus auto-zoom while
	// pinch zoom still works on iOS; inputs keep 14px. Android untouched.
	if (/iPhone/.test(navigator.userAgent)) {
		var meta = document.querySelector('meta[name="viewport"]');
		if (meta && meta.content.indexOf('maximum-scale') === -1)
			meta.content += ',maximum-scale=1';
		document.documentElement.classList.add('av5-iphone');
	}
	var style = document.createElement('style');
	style.textContent =
		'button:disabled,.btn.disabled,input[type=button]:disabled,' +
		'input[type=submit]:disabled{opacity:.45;cursor:not-allowed;pointer-events:none}' +
		'.av5-iphone input,.av5-iphone select,.av5-iphone textarea{font-size:14px}' +
		'@media (max-width:900px){header.bg-primary{position:sticky;top:0;z-index:1000}}' +
		'#av5-top{position:fixed;right:18px;bottom:24px;z-index:9999;width:44px;height:44px;' +
		'border-radius:50%;border:none;cursor:pointer;background:rgba(0,0,0,.35);color:#fff;' +
		'font-size:20px;line-height:44px;backdrop-filter:blur(4px);opacity:0;' +
		'pointer-events:none;transition:opacity .25s}';
	document.head.appendChild(style);
	if (document.getElementById('av5-top')) return;
	var b = document.createElement('button');
	b.id = 'av5-top';
	b.textContent = '↑';
	b.title = '回到顶部';
	b.onclick = function () {
		window.scrollTo({ top: 0, behavior: 'smooth' });
		document.querySelectorAll('*').forEach(function (el) {
			if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior: 'smooth' });
		});
	};
	document.body.appendChild(b);
	function onScroll(ev) {
		var t = ev.target;
		var y = (t === document || t === window)
			? window.scrollY
			: (t.scrollTop || 0);
		var show = y > 400;
		b.style.opacity = show ? '1' : '0';
		b.style.pointerEvents = show ? 'auto' : 'none';
	}
	window.addEventListener('scroll', onScroll, { passive: true, capture: true });
})();

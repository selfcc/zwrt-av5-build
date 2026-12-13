// AV5: translucent back-to-top floating button (all themes, desktop+mobile)
(function () {
	if (document.getElementById('av5-top')) return;
	var b = document.createElement('button');
	b.id = 'av5-top';
	b.textContent = '↑';
	b.title = '回到顶部';
	b.style.cssText = 'position:fixed;right:18px;bottom:24px;z-index:9999;' +
		'width:44px;height:44px;border-radius:50%;border:none;cursor:pointer;' +
		'background:rgba(0,0,0,.35);color:#fff;font-size:20px;line-height:44px;' +
		'backdrop-filter:blur(4px);opacity:0;pointer-events:none;transition:opacity .25s';
	b.onclick = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
	document.body.appendChild(b);
	window.addEventListener('scroll', function () {
		var show = window.scrollY > window.innerHeight * 0.8;
		b.style.opacity = show ? '1' : '0';
		b.style.pointerEvents = show ? 'auto' : 'none';
	}, { passive: true });
})();

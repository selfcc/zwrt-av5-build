// AV5: back-to-top, mobile sticky header, guest WiFi row marking.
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
		'@media (max-width:900px){header.bg-primary{position:sticky;top:0;z-index:1000;' +
		'height:44px;min-height:44px}html{scroll-padding-top:52px}' +
		'body{scroll-margin-top:52px}}' +
		'.av5-guest-row{background:#fff7e6!important;' +
		'border-left:6px solid #f59e0b!important}' +
		'.av5-guest-tag{background:#f59e0b;color:#fff;border-radius:6px;' +
		'padding:2px 8px;font-size:12px;margin-left:8px;white-space:nowrap}' +
		'#av5-top{position:fixed;right:18px;bottom:24px;z-index:9999;width:44px;height:44px;' +
		'border-radius:50%;border:none;cursor:pointer;background:rgba(0,0,0,.35);color:#fff;' +
		'font-size:20px;line-height:44px;backdrop-filter:blur(4px);opacity:0;' +
		'pointer-events:none;transition:opacity .25s}';
	document.head.appendChild(style);
	// Single logo: hide duplicate brand in sidebar, keep topbar one.
	document.querySelectorAll('aside .brand,aside .logo,.sidebar .brand,' +
		'.sidebar .logo,nav .brand').forEach(function (el) {
		if (!el.closest('header')) el.style.display = 'none';
	});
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

	// Guest WiFi distinction on the stock wireless page: the four
	// entries (main 2.4/5G + guest 2.4/5G) look alike; guest rows get
	// an orange background + tag. Guest rows are identified by the
	// guest SSID / guest network name; the associated-stations table
	// is excluded. Re-scan on DOM changes (LuCI polls and re-renders).
	if (/\/network\/wireless/.test(window.location.pathname)) {
		var markGuest = function () {
			document.querySelectorAll('.tr, tr').forEach(function (row) {
				if (row.closest && row.closest('#wifi_assoclist_table'))
					return;
				var text = row.textContent || '';
				var sid = row.getAttribute('data-sid') || '';
				var hasGuestId = !!row.querySelector('[id*="guest_radio"]');
				if (!hasGuestId && !/guest_radio/.test(sid) &&
					!/av5-guest|guest_radio|\bguest\b/.test(text))
					return;
				if (!/GHz|SSID|Master|AP/.test(text))
					return;
				row.classList.add('av5-guest-row');
				if (!row.querySelector('.av5-guest-tag')) {
					var tag = document.createElement('span');
					tag.className = 'av5-guest-tag';
					tag.textContent = '访客 WiFi';
					var cell = row.querySelector('.td, td') || row;
					cell.appendChild(tag);
				}
			});
		};
		markGuest();
		var pending = null;
		new MutationObserver(function () {
			if (pending) return;
			pending = window.setTimeout(function () {
				pending = null;
				markGuest();
			}, 300);
		}).observe(document.body, { childList: true, subtree: true });
	}
})();

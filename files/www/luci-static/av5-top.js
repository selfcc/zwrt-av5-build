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
		/* Upstream cascade.css (line ~8673) has
		   #cbi-wireless,#cbi-wireless *{overflow:visible!important}
		   Specificity (1,0,0) beats .cbi-tabmenu (0,1,0) even with
		   !important, so tab rows inside the wireless map (the
		   wireless edit modal) were never scroll containers:
		   content painted past the modal edge, scrollLeft stuck
		   at 0, nothing to pan. Measured 2026-12-15 in headless
		   Chrome with the real cascade.css at 402px: tabmenu
		   clientW=346 scrollW=533 but computed overflow-x=visible.
		   This selector (1,1,0) wins it back. All widths: the
		   upstream rule is not media-scoped either. */
		'#cbi-wireless .cbi-tabmenu{overflow-x:auto!important;' +
		'overflow-y:hidden!important}' +
		'@media (max-width:768px){.main-right{overflow:hidden}' +
		'.main-right>header.bg-primary{flex:0 0 52px;position:relative;z-index:1001}' +
		'header.bg-primary::after{display:none}' +
		'header .fill{height:52px;padding:0;align-items:center}' +
		'header .fill .container{flex-wrap:nowrap;min-height:0}' +
		'header .fill .container .flex1 .brand{font-size:1.25rem}' +
		'header .fill .container{overflow:visible}' +
		/* Logo first-char truncation: upstream cascade.css
		   header .fill .container .flex1 .brand (0,4,1) sets
		   min-width:0;max-width:100%;overflow:hidden;
		   text-overflow:ellipsis. The old self rule
		   header .brand (0,1,1) lost on every one of those, so
		   when Safari's first layout sized the flex1/brand box
		   down to one glyph (status indicators/font settling),
		   ZWRT clipped to Z and only a background/foreground
		   re-layout restored it. Same-specificity selector +
		   !important wins it back; overflow:visible means the
		   glyphs paint in full even if the box is sized narrow.
		   Status area shrinks instead of the logo. */
		'header .fill .container .flex1{flex:0 0 auto!important;' +
		'min-width:max-content!important;overflow:visible}' +
		'header .fill .container .flex1 .brand{display:inline-block!important;' +
		'flex:0 0 auto!important;white-space:nowrap!important;' +
		'overflow:visible!important;text-overflow:clip!important;' +
		'min-width:max-content!important;max-width:none!important}' +
		'header .fill .container .header-actions{flex:0 1 auto;min-width:0}' +
		'.main-right>#maincontent{flex:1 1 auto;min-height:0;overflow-y:auto}' +
		'.main-left{top:52px;height:calc(100% - 52px);z-index:1000}' +
		'.main-left .sidenav-header{display:none}' +
		'.darkMask{top:52px;height:calc(100% - 52px)}' +
		'#maincontent{overflow-x:hidden;max-width:100vw;box-sizing:border-box}' +
		'#maincontent *{box-sizing:border-box}' +
		/* Modal: back to upstream Argon model (cascade.css
		   #modal_overlay{position:fixed;inset:0;overflow-y:auto},
		   .modal{flex column;width:calc(100% - 2*gutter);
		   max-width:40rem;margin:auto}). The fixed-height sheet
		   with an inner .cbi-map scroller could not be scrolled
		   at all on iPhone, so: overlay is the ONLY vertical
		   scroller, modal has no fixed height and no inner
		   scroll container, tab rows pan horizontally in place.
		   Button row stays in its upstream position at the end
		   of the modal content (Rui 2026-12-15 20:50: no sticky
		   floating buttons). No touch-action on ancestors
		   (would lock tab pan-x). Horizontal drag is prevented
		   by overlay overflow-x:hidden plus border-box/
		   min-width:0 containment below. */
		'#modal_overlay{z-index:1002!important;overflow-y:auto!important;' +
		'overflow-x:hidden!important;padding:64px 0 12px;box-sizing:border-box;' +
		'-webkit-overflow-scrolling:touch;overscroll-behavior:contain}' +
		'.modal,.modal *{box-sizing:border-box}' +
		'.modal,#modal_overlay .modal{width:calc(100% - 24px)!important;' +
		'max-width:40rem!important;height:auto!important;' +
		'max-height:none!important;left:auto!important;right:auto!important;' +
		'margin:0 auto!important;overflow:visible!important}' +
		'.modal.cbi-modal>.cbi-map{flex:0 0 auto;min-width:0;max-width:100%;' +
		'overflow:visible!important}' +
		/* No button-row rule: upstream .button-row/.right layout
		   and position (end of modal content) apply as-is. */
		'.modal .cbi-map,.modal .cbi-section,.modal .cbi-section-node,' +
		'.modal .cbi-section-node-tabbed,.modal .cbi-tabcontainer,.modal .cbi-value{' +
		'min-width:0!important;max-width:100%}' +
		/* Tab bars stay in their own section (no sticky): a modal
		   has several sections each with its own tabmenu; pinning
		   to top would detach tabs from their heading and mix up
		   which parameters belong to which section. Only the tab
		   row itself pans horizontally. */
		'.cbi-tabmenu,ul.cbi-tabmenu,.tabs{display:flex!important;flex-wrap:nowrap!important;' +
		'overflow-x:auto!important;overflow-y:hidden;max-width:100%;min-width:0;' +
		'-webkit-overflow-scrolling:touch;scrollbar-width:thin;' +
		'overscroll-behavior-x:contain}' +
		'.cbi-tabmenu li,.tabs li{flex:0 0 auto!important}' +
		'.cbi-tabmenu li:last-child,.tabs li:last-child{margin-right:12px}' +
		'.cbi-page-actions,.cbi-section-actions{display:flex!important;flex-wrap:wrap!important;' +
		'gap:8px;justify-content:flex-end;max-width:100%}' +
		'input,select,textarea{max-width:100%!important}' +
		'.btn,button{max-width:100%;white-space:normal}' +
		'.tr,.cbi-section-table-row{max-width:100%}}' +
		'#cbi-wireless .cbi-section-table-row{overflow:hidden;border-radius:12px;' +
		'background:var(--surface-muted)!important}' +
		'#cbi-wireless .cbi-section-table-row>.td{background:var(--surface-muted)!important;' +
		'border-top:0!important}' +
		'#cbi-wireless [data-name="_badge"],#cbi-wireless [data-name="_stat"]{min-height:72px}' +
		'#cbi-wireless .ifacebadge img{width:32px;height:32px}' +
		'.av5-guest-row{position:relative;border-left:6px solid #f59e0b!important;' +
		'background:rgba(245,158,11,.08)!important}' +
		'#cbi-wireless .av5-guest-row>.td,' +
		'#cbi-wireless .av5-guest-row>.td>div,' +
		'#cbi-wireless .av5-guest-row .cbi-section-actions,' +
		'#cbi-wireless .av5-guest-row .cbi-section-actions>div{' +
		'background:transparent!important;border-top:0!important}' +
		'.av5-guest-tag{display:inline-block;margin-top:6px;' +
		'background:#f59e0b;color:#fff;border-radius:6px;' +
		'padding:2px 8px;font-size:12px;white-space:nowrap;pointer-events:none}' +
		'#av5-top{position:fixed;right:18px;bottom:96px;z-index:9999;width:44px;height:44px;' +
		'border-radius:50%;border:none;cursor:pointer;background:rgba(0,0,0,.35);color:#fff;' +
		'font-size:20px;line-height:1;display:flex;align-items:center;justify-content:center;' +
		'padding:0;touch-action:none;backdrop-filter:blur(4px);opacity:0;' +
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
	b.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" ' +
		'stroke="currentColor" stroke-width="2.5" stroke-linecap="round" ' +
		'stroke-linejoin="round" style="display:block" aria-hidden="true">' +
		'<line x1="4" y1="3" x2="20" y2="3"/>' +
		'<polyline points="5 13 12 6 19 13"/>' +
		'<line x1="12" y1="6" x2="12" y2="21"/></svg>';
	b.title = '回到顶部';
	b.onclick = function () {
		window.scrollTo({ top: 0, behavior: 'smooth' });
		document.querySelectorAll('*').forEach(function (el) {
			if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior: 'smooth' });
		});
	};
	// Draggable: move >6px suppresses click; position remembered.
	try {
		var saved = JSON.parse(localStorage.getItem('av5-top-pos') || 'null');
		if (saved && isFinite(saved.x) && isFinite(saved.y)) {
			b.style.left = Math.min(Math.max(0, saved.x), innerWidth - 44) + 'px';
			b.style.top = Math.min(Math.max(0, saved.y), innerHeight - 44) + 'px';
			b.style.right = 'auto'; b.style.bottom = 'auto';
		}
	} catch (e) {}
	var drag = null, suppressClick = false;
	b.addEventListener('pointerdown', function (ev) {
		var r = b.getBoundingClientRect();
		drag = { dx: ev.clientX - r.left, dy: ev.clientY - r.top,
			sx: ev.clientX, sy: ev.clientY, moved: false };
		b.setPointerCapture(ev.pointerId);
	});
	b.addEventListener('pointermove', function (ev) {
		if (!drag) return;
		if (Math.abs(ev.clientX - drag.sx) + Math.abs(ev.clientY - drag.sy) > 6)
			drag.moved = true;
		if (!drag.moved) return;
		var x = Math.min(Math.max(0, ev.clientX - drag.dx), innerWidth - 44);
		var y = Math.min(Math.max(0, ev.clientY - drag.dy), innerHeight - 44);
		b.style.left = x + 'px'; b.style.top = y + 'px';
		b.style.right = 'auto'; b.style.bottom = 'auto';
	});
	b.addEventListener('pointerup', function () {
		if (drag && drag.moved) {
			suppressClick = true;
			try { localStorage.setItem('av5-top-pos', JSON.stringify(
				{ x: b.offsetLeft, y: b.offsetTop })); } catch (e) {}
		}
		drag = null;
	});
	b.addEventListener('click', function (ev) {
		if (suppressClick) { suppressClick = false; ev.stopImmediatePropagation(); }
	}, true);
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

	// Anti-flash poll updates: upstream wireless poll_status replaces
	// badge/stat innerHTML every poll (dom.content) and rebuilds the
	// assoc table (cbi_update_table); recreated nodes/icons repaint
	// and the guest tag (inside the wiped badge cell) blinked back
	// 300ms later via MutationObserver. __av5Content keeps the DOM:
	// identical content = no-op; same structure = update only the
	// differing text nodes (numbers) and img src in place.
	function av5Texts(root, out) {
		root.childNodes.forEach(function (n) {
			if (n.nodeType === 3) out.push(n);
			else if (n.nodeType === 1) av5Texts(n, out);
		});
		return out;
	}
	function av5Tags(root, out) {
		root.childNodes.forEach(function (n) {
			if (n.nodeType === 1) { out.push(n.tagName); av5Tags(n, out); }
		});
		return out;
	}
	window.__av5Content = function (el, node) {
		if (!el || node == null) return;
		var tmp = document.createElement('div');
		tmp.appendChild(node.nodeType ? node : document.createTextNode(node));
		var oldImgs = el.querySelectorAll('img'), newImgs = tmp.querySelectorAll('img');
		var sameImgs = oldImgs.length === newImgs.length;
		if (sameImgs) oldImgs.forEach(function (im, i) {
			if (im.getAttribute('src') !== newImgs[i].getAttribute('src')) sameImgs = false;
		});
		if (sameImgs && el.textContent === tmp.textContent && el.childNodes.length)
			return;
		var ot = av5Texts(el, []), nt = av5Texts(tmp, []);
		if (ot.length === nt.length && ot.length &&
			av5Tags(el, []).join() === av5Tags(tmp, []).join()) {
			ot.forEach(function (t, i) {
				if (t.nodeValue !== nt[i].nodeValue) t.nodeValue = nt[i].nodeValue;
			});
			oldImgs.forEach(function (im, i) {
				if (newImgs[i] && im.getAttribute('src') !== newImgs[i].getAttribute('src'))
					im.setAttribute('src', newImgs[i].getAttribute('src'));
			});
			return;
		}
		el.textContent = '';
		while (tmp.firstChild) el.appendChild(tmp.firstChild);
	};
	// Assoc table: same rows/structure -> text-only in-place update.
	if (typeof window.cbi_update_table === 'function' && !window.__av5TableWrapped) {
		window.__av5TableWrapped = true;
		var origUpdate = window.cbi_update_table;
		window.cbi_update_table = function (table, rows, placeholder) {
			if (!table || table.id !== 'wifi_assoclist_table' || !rows || !rows.length)
				return origUpdate.apply(this, arguments);
			var cur = table.querySelectorAll('.tr:not(.table-titles)');
			if (cur.length !== rows.length)
				return origUpdate.apply(this, arguments);
			var flat = [];
			rows.forEach(function (r) { r.forEach(function (c) {
				flat.push(typeof c === 'string' ? c : (c && c.textContent || '')); }); });
			var curTexts = [];
			cur.forEach(function (r) { r.querySelectorAll('.td').forEach(function (c) {
				curTexts.push(c.textContent); }); });
			if (flat.length !== curTexts.length)
				return origUpdate.apply(this, arguments);
			var idx = 0, changed = false;
			cur.forEach(function (r) { r.querySelectorAll('.td').forEach(function (c) {
				var want = flat[idx++];
				if (c.textContent !== want) {
					var ts = av5Texts(c, []);
					if (ts.length === 1) { ts[0].nodeValue = want; changed = true; }
					else if (!ts.length) { c.textContent = want; changed = true; }
					else changed = 'rebuild';
				}
			}); });
			if (changed === 'rebuild') return origUpdate.apply(this, arguments);
		};
	}

	// Guest WiFi distinction: identify by data-sid guest_radio*
	// only (no text scan). Tag sits in the badge cell under the
	// signal icon: poll only rewrites [data-name=_badge] > div,
	// so a sibling tag in the cell is never wiped or blinked.
	// Observer disconnects while marking; already-marked = no-op.
	if (/\/network\/wireless/.test(window.location.pathname)) {
		var observer = null, pending = null;
		var markGuest = function () {
			var rows = document.querySelectorAll(
				'.cbi-section-table-row[data-sid^="guest_radio"]:not(.av5-guest-row)');
			if (!rows.length) return;
			if (observer) observer.disconnect();
			rows.forEach(function (row) {
				row.classList.add('av5-guest-row');
				var cell = row.querySelector('[data-name="_badge"]');
				if (cell && !cell.querySelector('.av5-guest-tag')) {
					var tag = document.createElement('span');
					tag.className = 'av5-guest-tag';
					tag.textContent = '访客 WiFi';
					cell.appendChild(tag);
				}
			});
			if (observer) observer.observe(document.body,
				{ childList: true, subtree: true });
		};
		markGuest();
		observer = new MutationObserver(function () {
			if (pending) return;
			pending = window.setTimeout(function () {
				pending = null;
				markGuest();
			}, 300);
		});
		observer.observe(document.body, { childList: true, subtree: true });
	}
})();

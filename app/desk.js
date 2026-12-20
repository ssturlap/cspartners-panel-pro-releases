/* PanelPro Web — desktop shell (screens ≥ 1024 px wide). Interface only.
 *
 * Phones keep the one-column app. On a computer every screen is shown inside an app frame:
 * a sidebar (account space, sections, the open project's views), a title bar that carries the
 * screen's actions, menus that drop down where you click, and number boxes you type into
 * (same calculations as the keypad: 600-18, 2400/3…).
 */
(function () {
  'use strict';
  var A = null;
  var MQ = window.matchMedia ? window.matchMedia('(min-width: 1024px)') : null;
  var lastClick = null;   // the element the last menu / number box was opened from
  var ES = {
    'Dashboard': 'Inicio', 'Renders': 'Renders', 'Project manual': 'Manual del proyecto', 'Hardware': 'Accesorios', 'Accessories': 'Accesorios', 'Module catalog': 'Catálogo de módulos', 'Projects': 'Proyectos', 'Search projects': 'Buscar proyectos', 'Modules': 'Módulos', 'Updated': 'Actualizado',
    'Name': 'Nombre', 'Client': 'Cliente', 'Project': 'Proyecto', 'Type a size or a calculation': 'Escriba una medida o un cálculo',
    'Enter to set · Esc to cancel': 'Enter para fijar · Esc para cancelar', 'Add module': 'Agregar módulo',
    'No modules yet': 'Aún no hay módulos', 'Pick a module on the left, or add one.': 'Elija un módulo a la izquierda o agregue uno.',
    'Project menu': 'Menú del proyecto', 'Composition': 'Composición', 'Cut list': 'Lista de corte', 'Cutting plan': 'Plan de corte',
    'Public gallery': 'Galería pública', 'Materials': 'Materiales', 'Companies': 'Empresas', 'Settings': 'Ajustes', 'Account': 'Cuenta',
    'Sign in': 'Iniciar sesión', 'No projects match.': 'Ningún proyecto coincide.'
  };
  function t(s) { return A.lang() === 'es' && ES[s] ? ES[s] : A.t(s); }
  function on() { return !!(MQ && MQ.matches); }
  // a tablet (wide screen, a finger instead of a mouse): the same app with a touch layout — an icon
  // strip instead of the sidebar, projects as cards, bigger buttons (0.3.125). Settings can force it.
  var TQ = window.matchMedia ? window.matchMedia('(pointer: coarse) and (hover: none)') : null;
  function tab() {
    var f = null;
    try { f = JSON.parse(localStorage.getItem('panelpro.web.tablet')); } catch (e) { f = null; }
    if (f === 'on') { return on(); }
    if (f === 'off') { return false; }
    return on() && !!(TQ && TQ.matches);
  }
  function mark() { document.body.classList.toggle('desk', on()); document.body.classList.toggle('tab', tab()); }
  // the words under the icons of the tablet strip
  var SHORT = { 'Dashboard': ['Home', 'Inicio'], 'Projects': ['Projects', 'Proyectos'], 'Modules': ['Modules', 'Módulos'], 'Composition': ['Compose', 'Composición'],
    'Cut list': ['Cut list', 'Corte'], 'Cutting plan': ['Plan', 'Plan'], 'Project manual': ['Manual', 'Manual'], 'Renders': ['Renders', 'Renders'],
    'Materials': ['Materials', 'Materiales'], 'Accessories': ['Hardware', 'Accesorios'], 'Module catalog': ['Catalog', 'Catálogo'],
    'Public gallery': ['Gallery', 'Galería'], 'Companies': ['Companies', 'Empresas'], 'Settings': ['Settings', 'Ajustes'] };
  function short(k) { var x = SHORT[k]; return x ? x[A.lang() === 'es' ? 1 : 0] : t(k); }
  function esc(s) { return A.esc(s); }
  function cloud() { return window.PPCloud && window.PPCloud.on ? window.PPCloud : null; }

  // ------------------------------------------------------------------ frame
  var ICON = {
    home: '<path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
    hardware: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    projects: '<path d="M3 6.5h7l2 2h9v10.5H3z"/>',
    materials: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 4v16"/>',
    gallery: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 3.5 5.2 3.5 8.5s-1 6.1-3.5 8.5c-2.5-2.4-3.5-5.2-3.5-8.5s1-6.1 3.5-8.5z"/>',
    companies: '<path d="M4 20V8l6-3v15M10 20V10h10v10M4 20h16M13 13h1M17 13h1M13 16h1M17 16h1"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
    modules: '<rect x="4" y="4" width="7" height="16" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    compose: '<path d="M3 20h18M5 20V11h6v9M13 20V6h6v14"/>',
    cut: '<path d="M8 4v16M4 8h16M14 12h6M14 16h6"/>',
    opt: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M11 5v14M11 12h10"/>',
    doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 11h7M9 14h7M9 17h5"/>',
    gallery: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-8 8"/>'
  };
  function ico(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>'; }
  function navItem(href, key, k, active, sub) {
    var label = t(k);
    return '<a class="dk-nav' + (active ? ' on' : '') + (sub ? ' sub' : '') + '" href="' + href + '" title="' + esc(label) + '">' + ico(key) +
      '<span class="nl">' + esc(label) + '</span><span class="ns">' + esc(short(k)) + '</span></a>';
  }
  function sidebar() {
    var h = location.hash.replace(/^#\/?/, ''), p = h.split('/').map(decodeURIComponent);
    var C = cloud(), sp = C && C.space && C.space(), u = C && C.user && C.user();
    var site = p[0] === 'site' && p[1] ? A.site(p[1]) : null;
    var out = '<div class="dk-brand"><span class="dk-mark"><i></i><i></i><i></i></span><span><b>CS<span class="acc">Partners</span></b> · Panel Pro</span><em class="dk-app">PanelPro</em></div>';
    if (sp) { out += '<button type="button" class="dk-space" id="dkSpace"><small>' + esc(t('Projects')) + '</small><span>' + esc(sp.name) + '</span><em>▾</em></button>'; }
    out += '<nav class="dk-navs">' + navItem('#/', 'home', 'Dashboard', !p[0]) +
      navItem('#/projects', 'projects', 'Projects', p[0] === 'projects' || p[0] === 'site');
    // the open project's sections are tabs under its title (0.3.126), not in the sidebar
    out += navItem('#/materials', 'materials', 'Materials', p[0] === 'materials');
    out += navItem('#/hardware', 'hardware', 'Accessories', p[0] === 'hardware');
    out += navItem('#/catalog', 'modules', 'Module catalog', p[0] === 'catalog');
    if (C) {
      out += navItem('#/gallery', 'gallery', 'Public gallery', p[0] === 'gallery');
    }
    out += navItem('#/settings', 'settings', 'Settings', p[0] === 'settings') + '</nav>';
    if (u) {
      out += '<a class="dk-user' + (p[0] === 'account' || p[0] === 'plans' || p[0] === 'dev' || p[0] === 'companies' || p[0] === 'company' ? ' on' : '') + '" href="#/account">' +
        (u.photoURL ? '<img alt="" src="' + esc(u.photoURL) + '" referrerpolicy="no-referrer">' : '<i>' + esc((u.displayName || u.email || '?')[0]) + '</i>') +
        '<span><b>' + esc(u.displayName || u.email) + '</b><small>' + esc(C.planLine()) + '</small></span></a>';
    }
    // version and Check for updates, under the user (moved here from Settings)
    out += '<div class="dk-upd"' + (u ? '' : ' style="margin-top:auto"') + '><button type="button" id="dkUpd" class="dk-updbtn">' + esc(A.t('Check for updates')) + '</button>' +
      '<span class="dk-ver" title="PanelPro Web ' + esc(A.version) + '">v' + esc(A.version) + '</span></div>';
    return out;
  }
  function wrap(html) {
    // sign-in and loading screens fill the window, without the app frame
    if (/^<div class="(signin|empty)"/.test(html)) { return html; }
    return '<div class="dk"><aside class="dk-side">' + sidebar() + '</aside><div class="dk-main">' + html + '</div></div>';
  }
  // After a screen is drawn: its bottom action bar moves into the title bar; the rest scrolls.
  function after(screen) {
    var main = screen.querySelector('.dk-main');
    if (!main) { return; }
    var top = main.querySelector(':scope > header.top');
    var body = document.createElement('div');
    body.className = 'dk-body';
    Array.prototype.slice.call(main.childNodes).forEach(function (n) { if (n !== top) { body.appendChild(n); } });
    main.appendChild(body);
    if (top) { dockInto(top, body); }
    var sp = screen.querySelector('#dkSpace');
    if (sp) { sp.onclick = function () { cloud().spaceMenu(); }; }
    // the avatar: a small menu — My account, Companies (no longer in the side menu, 0.3.165), and
    // Suggest changes to the app (when the account may)
    var av = screen.querySelector('.dk-user');
    if (av) {
      av.onclick = function (e) {
        var sug = A.suggestItem && A.suggestItem();
        e.preventDefault();
        A.menu(null, [
          { label: A.t('My account'), icon: 'user', run: function () { location.hash = '#/account'; } },
          { label: cloud().t('Companies'), icon: 'building', run: function () { location.hash = '#/companies'; } },
          sug
        ].filter(Boolean), { x: e.clientX, y: e.clientY });
      };
    }
    var up = screen.querySelector('#dkUpd');
    if (up) { up.onclick = function () { A.checkUpdate(up); }; }
    if (tab()) { requestAnimationFrame(function () { lineUp(screen); }); }
  }
  // tablet strip (0.3.139): the logo as tall as the title bar, and the first item (Home) level with
  // the first thing on the page (Add module, the list…), so the strip lines up with the screen
  function lineUp(screen) {
    var side = screen.querySelector('.dk-side'), top = screen.querySelector('.dk-main > header.top');
    var brand = side && side.querySelector('.dk-brand'), navs = side && side.querySelector('.dk-navs');
    if (!side || !top || !brand || !navs) { return; }
    var tabs = top.querySelector('.ptabs'), tr = top.getBoundingClientRect(), sr = side.getBoundingClientRect();
    var barH = tabs ? tabs.getBoundingClientRect().top - tr.top : tr.height;
    if (tr.height < 20) { barH = 112; tr = sr; }   // a screen without a title bar (Home): the logo keeps its own height
    brand.style.height = Math.round(barH) + 'px';
    brand.style.marginTop = Math.round(tr.top - sr.top) + 'px';
    navs.style.marginTop = '0px';
    var first = navs.querySelector('.dk-nav'), body = screen.querySelector('.dk-main > .dk-body');
    var target = screen.querySelector('.dk-body .ws-add, .dk-body .cpick-row, .dk-body .page > :first-child');
    var want = target ? target.getBoundingClientRect().top : (body ? body.getBoundingClientRect().top + 14 : 0);
    var gap = want - first.getBoundingClientRect().top;
    if (gap > 0 && gap < 160) { navs.style.marginTop = Math.round(gap) + 'px'; }
  }
  // a .dock directly in the scrolling body → its buttons go to the right of the title bar
  function dockInto(top, body) {
    var dock = body.querySelector(':scope > .dock');
    if (!dock) { return; }
    var box = top.querySelector('.dk-actions');
    if (!box) {
      box = document.createElement('div'); box.className = 'dk-actions';
      var more = top.querySelector('#moreBtn');
      top.insertBefore(box, more || null);
    }
    Array.prototype.slice.call(dock.children).forEach(function (b) { box.appendChild(b); });
    dock.remove();
  }
  function fixDock() {
    var main = document.querySelector('.dk-main');
    if (!main) { return; }
    var top = main.querySelector(':scope > header.top'), body = main.querySelector(':scope > .dk-body');
    var stray = main.querySelector(':scope > .dock') || document.querySelector('#screen > .dock');
    if (stray && body) { body.appendChild(stray); }
    if (top && body) { dockInto(top, body); }
  }

  // ------------------------------------------------------------------ menus that open where you click
  function menu(title, items, at) {
    var m = document.createElement('div');
    m.className = 'menu pop';
    m.innerHTML = '<div class="menu-sheet" role="menu">' + (title ? '<div class="menu-title">' + esc(title) + '</div>' : '') +
      items.map(function (it, i) { return '<button type="button" role="menuitem" data-i="' + i + '" class="' + (it.danger ? 'danger' : '') + '">' + A.menuItemHtml(it) + '</button>'; }).join('') + '</div>';
    document.body.appendChild(m);
    if (at) {                    // at the mouse (a right-click), kept inside the window
      var bx = m.firstChild, w = bx.offsetWidth, h = bx.offsetHeight;
      bx.style.left = Math.max(8, Math.min(at.x, innerWidth - w - 8)) + 'px';
      bx.style.top = Math.max(8, Math.min(at.y, innerHeight - h - 8)) + 'px';
    } else { place(m.firstChild, 'menu'); }
    var close = function () { m.remove(); document.removeEventListener('keydown', key, true); };
    var key = function (e) {
      var bs = Array.prototype.slice.call(m.querySelectorAll('button')), i = bs.indexOf(document.activeElement);
      if (e.key === 'Escape') { close(); e.preventDefault(); e.stopPropagation(); }
      else if (e.key === 'ArrowDown') { (bs[i + 1] || bs[0]).focus(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { (bs[i - 1] || bs[bs.length - 1]).focus(); e.preventDefault(); }
    };
    document.addEventListener('keydown', key, true);
    m.addEventListener('mousedown', function (e) { if (e.target === m) { close(); } });
    m.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) { return; }
      close();
      items[+b.getAttribute('data-i')].run();
    });
    var first = m.querySelector('button'); if (first) { first.focus({ preventScroll: true }); }
  }
  // next to the element that was clicked, kept inside the window
  function place(box, kind) {
    var r = lastClick && lastClick.isConnected ? lastClick.getBoundingClientRect() : null;
    var w = box.offsetWidth, h = box.offsetHeight, W = innerWidth, H = innerHeight;
    var x, y;
    if (r) {
      x = kind === 'pad' ? r.right - w : r.left;
      if (x + w > W - 8) { x = r.right - w; }
      y = r.bottom + 6;
      if (y + h > H - 8) { y = r.top - h - 6; }
    } else { x = (W - w) / 2; y = Math.max(60, (H - h) / 3); }
    box.style.left = Math.max(8, Math.min(x, W - w - 8)) + 'px';
    box.style.top = Math.max(8, Math.min(y, H - h - 8)) + 'px';
  }

  // ------------------------------------------------------------------ number boxes (instead of the phone keypad)
  // opts as the app's openPad: label, value (mm or plain), unit, chips, auto, allowZero, done(v)
  function pad(opts) {
    var k = opts.unit ? 1 : A.uk(), unit = opts.unit || A.U();
    var old = document.querySelector('.dpad-wrap'); if (old) { old.remove(); }
    var w = document.createElement('div');
    w.className = 'dpad-wrap';
    var val = opts.value == null || opts.value === 'auto' ? '' : A.fmt(Number(opts.value) / k), md = opts.modes ? opts.modes.value : null;
    w.innerHTML = '<div class="dpad" role="dialog" aria-label="' + esc(opts.label) + '"><label>' + esc(opts.label) + '</label>' +
      (opts.modes ? '<div class="dpad-modes seg">' + opts.modes.list.map(function (o) { return '<button type="button" data-mode="' + o[0] + '" aria-pressed="' + (md === o[0]) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="dpad-in"><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value="' + esc(val) + '" placeholder="' + esc(t('Type a size or a calculation')) + '"><span>' + esc(unit) + '</span></div>' +
      '<div class="dpad-res"></div>' +
      ((opts.chips || []).length ? '<div class="dpad-chips">' + opts.chips.map(function (c) { var v = A.fmt(c / k); return '<button type="button" data-chip="' + v + '">' + v + '</button>'; }).join('') + '</div>' : '') +
      '<div class="dpad-foot"><small>' + esc(t('Enter to set · Esc to cancel')) + '</small>' +
      (opts.auto ? '<button type="button" class="btn small" data-auto>' + esc(A.t('Auto')) + '</button>' : '') +
      '<button type="button" class="btn small primary" data-set>' + esc(A.t('Set')) + '</button></div></div>';
    document.body.appendChild(w);
    var box = w.firstChild, inp = box.querySelector('input'), res = box.querySelector('.dpad-res');
    place(box, 'pad');
    var close = function () { w.remove(); };
    var calc = window.PanelProWeb.calc;
    var show = function () {
      var e = inp.value.trim(), v = calc(e);
      res.classList.toggle('bad', e !== '' && isNaN(v));
      res.textContent = e === '' ? '' : isNaN(v) ? A.t('Not a valid calculation') : /[-+*/]/.test(e.replace(/^-/, '')) ? '= ' + A.fmt(v) + ' ' + unit : '';
    };
    var set = function () {
      var v = calc(inp.value.trim());
      if (v == null) { res.classList.add('bad'); res.textContent = A.t('Enter a size'); return; }
      if (isNaN(v) || v < 0 || (v === 0 && !opts.allowZero)) { res.classList.add('bad'); res.textContent = A.t('Not a valid calculation'); return; }
      close();
      opts.done(Math.round(v * k * 1000) / 1000, md);
    };
    inp.addEventListener('input', show);
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { set(); e.preventDefault(); }
      else if (e.key === 'Escape') { close(); e.preventDefault(); e.stopPropagation(); }
    });
    w.addEventListener('mousedown', function (e) { if (e.target === w) { close(); } });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) { return; }
      if (b.hasAttribute('data-mode')) {
        md = b.getAttribute('data-mode');
        box.querySelectorAll('[data-mode]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        inp.value = A.fmt(opts.modes.values[md] / k); show(); inp.focus(); inp.select();
      } else if (b.hasAttribute('data-chip')) { inp.value = b.getAttribute('data-chip'); show(); inp.focus(); }
      else if (b.hasAttribute('data-auto')) { close(); opts.done('auto'); }
      else if (b.hasAttribute('data-set')) { set(); }
    });
    inp.focus(); inp.select();
  }

  // ------------------------------------------------------------------ start
  function init() {
    A = window.PPApp;
    mark();
    // remember what was clicked, so menus and number boxes open next to it
    document.addEventListener('pointerdown', function (e) {
      var b = e.target.closest && e.target.closest('button, a, [role="button"]');
      if (b && !b.closest('.menu, .dpad-wrap')) { lastClick = b; }
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { var b = document.activeElement; if (b && b.tagName === 'BUTTON') { lastClick = b; } }
    }, true);
    if (MQ) {
      var flip = function () { mark(); A.route(); };
      if (MQ.addEventListener) { MQ.addEventListener('change', flip); } else if (MQ.addListener) { MQ.addListener(flip); }
    }
  }

  window.PPDesk = { on: on, tab: tab, wrap: wrap, after: after, fixDock: fixDock, menu: menu, pad: pad, init: init, t: t };
})();

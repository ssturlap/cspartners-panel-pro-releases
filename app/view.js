/* PanelPro shared 3D view: the client's page (view only). ?s=<link>[&v=<version>]
 * Reads the shared model from the shareView function (cloud/functions/index.js) and draws it with
 * the same 3D view as the apps: turn, zoom, open / close doors and drawers, sizes on / off. */
(function () {
  'use strict';
  var ES = true;   // Spanish unless the maker's app was in English or the visitor picks English
  var TX = {
    'Loading the 3D view…': 'Cargando la vista 3D…', 'This link is no longer shared.': 'Este enlace ya no está compartido.', 'No such link.': 'Este enlace no existe.',
    'Could not open this link.': 'No se pudo abrir este enlace.', 'Open doors': 'Abrir puertas', 'Close doors': 'Cerrar puertas', 'Open drawers': 'Abrir gavetas',
    'Close drawers': 'Cerrar gavetas', 'Sizes': 'Medidas', 'Front': 'Frente', 'Fit': 'Ajustar', 'Overall size': 'Medidas generales', 'Width': 'Ancho', 'Height': 'Alto',
    'Depth': 'Fondo', 'Materials': 'Materiales', 'Renders': 'Imágenes', 'Version': 'Versión', 'latest': 'la más reciente', 'Drag to turn · pinch or scroll to zoom': 'Arrastre para girar · pellizque o use la rueda para acercar',
    'Prepared for': 'Preparado para', 'Language': 'Idioma', 'Dimensions in mm': 'Medidas en mm', 'Dimensions in cm': 'Medidas en cm', 'Doors': 'Puertas', 'Drawers': 'Gavetas', 'Zoom in': 'Acercar', 'Zoom out': 'Alejar', 'Zoom +': 'Acercar', 'Zoom −': 'Alejar', 'Reset': 'Reiniciar', 'Details': 'Detalles',
    'Open the doors': 'Abrir las puertas', 'Close the doors': 'Cerrar las puertas', 'Open the drawers': 'Abrir las gavetas', 'Close the drawers': 'Cerrar las gavetas',
    'Show the sizes': 'Mostrar las medidas', 'Hide the sizes': 'Ocultar las medidas', 'Look from the front': 'Ver de frente', 'Back to the starting view': 'Volver a la vista inicial',
    'Sizes, materials and pictures': 'Medidas, materiales e imágenes', 'Made with': 'Hecho con', 'Melamine': 'Melamina', 'Plywood': 'Contrachapado', '3D view': 'Vista 3D', 'Composition': 'Composición', 'Module': 'Módulo', '2D': '2D', '3D': '3D', 'Front drawing (2D)': 'Dibujo de frente (2D)', 'Back to the 3D view': 'Volver a la vista 3D', 'Front': 'Frente', 'Right': 'Derecha', 'Back': 'Atrás', 'Left': 'Izquierda', 'Pictures': 'Imágenes', 'See the pictures': 'Ver las imágenes'
  };
  function t(s) { return ES && TX[s] ? TX[s] : s; }
  window.I18N = { t: t };   // the 3D view's own labels ("Dimensions in mm")
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var ICON = {
    door: '<rect x="4" y="3.5" width="10" height="17" rx="1"/><path d="M14 4.5l6 2v13l-6-1.5M11 12h.01"/>',
    drawer: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 12h18M10 8.5h4M10 15.5h4"/>',
    sizes: '<path d="M3.5 15.5 15.5 3.5l5 5-12 12z"/><path d="M7.5 11.5l2 2M10.5 8.5l2 2M13.5 5.5l2 2"/>',
    front: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 12h16"/>',
    fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    zin: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/>',
    zout: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/>',
    iso: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    pics: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8 8"/>',
    v2d: '<rect x="3.5" y="5" width="17" height="14" rx="1"/><path d="M3.5 12h17M12 5v14"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'
  };
  var q = new URLSearchParams(location.search), sid = q.get('s') || '', want = q.get('v');
  var fb = window.PP_FIREBASE || {}, API = 'https://us-central1-' + (fb.projectId || 'panelpro-bf92e') + '.cloudfunctions.net/shareView';
  $('vMsgT').textContent = t('Loading the 3D view…');
  // Opened inside the installed PanelPro app (the link is in the app's scope, so the phone opens it
  // there): a way back to the app — back to where you were, or to your projects (0.3.127). Clients,
  // in their browser, never see it.
  (function () {
    var inApp = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    var b = $('vBack');
    if (!inApp || !b) { return; }
    b.hidden = false;
    b.title = ES ? 'Volver a PanelPro' : 'Back to PanelPro';
    b.onclick = function () {
      var same = false;
      try { same = !!document.referrer && new URL(document.referrer).origin === location.origin && !/view\.html/.test(document.referrer); } catch (e) { same = false; }
      if (same && history.length > 1) { history.back(); } else { location.href = 'index.html#/projects'; }
    };
  })();
  document.documentElement.lang = ES ? 'es' : 'en';
  function fail(msg) { $('vMsg').innerHTML = '<b>' + esc(t(msg)) + '</b>'; $('vMsg').hidden = false; }

  var D = null, ready = false, mode = '3d', dims2 = true, side2 = 'front', RENDH = '', units = { k: 1, name: 'mm' };
  function fmt(v) { return String(Math.round(v / units.k * 10) / 10) + ' ' + units.name; }
  function load(v) {
    $('vMsg').hidden = false;
    fetch(API + '?s=' + encodeURIComponent(sid) + (v ? '&v=' + encodeURIComponent(v) : '')).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) { throw new Error(j.error || 'Could not open this link.'); } return j; });
    }).then(show, function (e) { fail(e.message || 'Could not open this link.'); });
  }
  function show(d) {
    D = d;
    var m = d.model || {};
    // the page speaks the language the maker's app was in when the model was shared
    var pick = picked();
    if (pick) { ES = pick === 'es'; } else if (m.lang === 'es' || m.lang === 'en') { ES = m.lang === 'es'; }
    document.documentElement.lang = ES ? 'es' : 'en';
    langBtns();
    units = m.units === 'cm' ? { k: 10, name: 'cm' } : { k: 1, name: 'mm' };
    header(d);
    draw(m);
    side(d, m);
  }
  function header(d) {
    var m = d.model || {};
    document.title = (d.title || t('3D view')) + (d.brand && d.brand.name ? ' — ' + d.brand.name : '');
    if (m.dims) { $('vDim').textContent = fmt(m.dims.w).replace(/ \w+$/, '') + ' × ' + fmt(m.dims.h).replace(/ \w+$/, '') + ' × ' + fmt(m.dims.d); $('vDim').hidden = false; }
    $('vTitle').textContent = d.title || t('3D view');
    $('vSub').textContent = [d.client ? t('Prepared for') + ' ' + d.client : '', new Date(d.at).toLocaleDateString(ES ? 'es' : 'en', { dateStyle: 'medium' })].filter(Boolean).join(' · ');
    $('vLogo').innerHTML = d.brand && d.brand.logo ? '<img alt="' + esc(d.brand.name || '') + '" src="' + esc(d.brand.logo) + '">' : '';
    var sel = $('vVer');
    sel.hidden = (d.versions || []).length < 2;
    sel.innerHTML = (d.versions || []).map(function (x, i) {
      return '<option value="' + x.v + '"' + (x.v === d.v ? ' selected' : '') + '>' + t('Version') + ' ' + x.v + ' · ' +
        new Date(x.at).toLocaleDateString(ES ? 'es' : 'en', { dateStyle: 'medium' }) + (i === 0 ? ' (' + t('latest') + ')' : '') + '</option>';
    }).join('');
    sel.onchange = function () { load(this.value); };
  }
  // EN / ES in the top bar: the viewer's own choice wins (remembered on this device)
  function picked() { try { return localStorage.getItem('pp.view.lang'); } catch (e) { return null; } }
  function langBtns() {
    document.querySelectorAll('.vh-lang button').forEach(function (b) {
      b.setAttribute('aria-pressed', String((b.getAttribute('data-l') === 'es') === ES));
      b.onclick = function () {
        var l = b.getAttribute('data-l');
        try { localStorage.setItem('pp.view.lang', l); } catch (e) { /* this browser keeps nothing */ }
        ES = l === 'es';
        if (D) { var m = D.model || {}; relabel(D, m); } else { langBtns(); }
      };
    });
  }
  // the words again in the other language (the 3D view stays as it is)
  function relabel(d, m) {
    document.documentElement.lang = ES ? 'es' : 'en';
    langBtns();
    header(d);
    tools(m);
    if (mode === '2d') { draw2d(m); }
    side(d, m);
    if (window.P3D && window.P3D.dimsOn && window.P3D.dimsOn()) { window.P3D.setDimUnits(units.k, units.name); }
  }
  function matFn(m) {
    var mats = m.mats || {};
    return function (n) { return mats[n] || { color: '#d8d2c4', alpha: 1 }; };
  }
  function draw(m) {
    var P3D = window.P3D;
    if (!P3D || !P3D.ok) { fail('Could not open this link.'); return; }
    if (!ready) { P3D.init($('stage')); ready = true; window.addEventListener('resize', function () { P3D.resize(); }); }
    var urls = Object.keys(m.mats || {}).map(function (k) { return m.mats[k].thumb; }).filter(Boolean);
    P3D.loadTex(urls, function () {
      // a picture that could not load: that material shows its colour instead
      Object.keys(m.mats || {}).forEach(function (k) {
        var x = m.mats[k];
        if (x.thumb && !P3D.texReady(x.thumb)) { delete x.thumb; x.color = x.avg || '#d8d2c4'; }
      });
      P3D.setDimUnits(units.k, units.name);
      P3D.setSoft(m.soft !== false);
      P3D.setHeights(m.rows || []);
      P3D.update(m.parts || [], matFn(m), m.movers || [], m.places || null);
      $('vMsg').hidden = true;
      if (mode === '2d') { draw2d(m); }
      tools(m);
      // frame it once the page has its final layout
      requestAnimationFrame(function () { P3D.resize(); P3D.reset('iso'); });
    });
  }
  // the view buttons: icon + one word; the full meaning on hover / for screen readers
  // ---- the 2D view: the front drawing, every board as it is seen from the front (doors closed)
  function n1(v) { return Math.round(v * 10) / 10; }
  // a board's box in its module's own axes: [[x0, y0, z0], [x1, y1, z1]]
  function partBox(p) {
    if (p.shape === 'cyl') {
      var c = p.center, r = p.r || 0, L = p.len || 0;
      if (p.axis === 'z') { return [[c[0] - r, c[1] - r, c[2]], [c[0] + r, c[1] + r, c[2] + L]]; }
      if (p.axis === 'x') { return [[c[0], c[1] - r, c[2] - r], [c[0] + L, c[1] + r, c[2] + r]]; }
      return [[c[0] - r, c[1], c[2] - r], [c[0] + r, c[1] + L, c[2] + r]];
    }
    if (!p.pts) { return null; }
    var us = p.pts.map(function (q) { return q[0]; }), vs = p.pts.map(function (q) { return q[1]; });
    var u0 = Math.min.apply(0, us), u1 = Math.max.apply(0, us), v0 = Math.min.apply(0, vs), v1 = Math.max.apply(0, vs), a = p.pos, b = p.pos + p.thk;
    if (p.axis === 'y') { return [[u0, a, v0], [u1, b, v1]]; }
    if (p.axis === 'x') { return [[a, u0, v0], [b, u1, v1]]; }
    return [[u0, v0, a], [u1, v1, b]];
  }
  // each board seen from one side of the room (front, right, back, left — 0.3.132): its outline
  // (across, up) and how near the viewer it starts. Front and back: the board's true outline; the sides: its box.
  function viewOf(p, places, v) {
    var R = window.PPReports, q = p.grp && places ? places[p.grp] : null;
    var bx = partBox(p);
    if (!bx) { return null; }
    var px = q ? q.x || 0 : 0, py = q ? q.y || 0 : 0, pz = q ? q.z || 0 : 0, a = (q ? q.rz || 0 : 0) * Math.PI / 180;
    var cs = Math.cos(a), sn = Math.sin(a);
    var xs = [], ys = [];
    [[bx[0][0], bx[0][1]], [bx[1][0], bx[0][1]], [bx[0][0], bx[1][1]], [bx[1][0], bx[1][1]]].forEach(function (c) {
      xs.push(cs * c[0] - sn * c[1] + px); ys.push(sn * c[0] + cs * c[1] + py);
    });
    var mn = function (l) { return Math.min.apply(0, l); }, mx = function (l) { return Math.max.apply(0, l); };
    // across: what runs left → right for the viewer; near: smaller = nearer the viewer
    var ax = { front: [mn(xs), mx(xs)], back: [-mx(xs), -mn(xs)], right: [mn(ys), mx(ys)], left: [-mx(ys), -mn(ys)] }[v];
    var near = { front: mn(ys), back: -mx(ys), right: -mx(xs), left: mn(xs) }[v];
    var z0 = bx[0][2] + pz, z1 = bx[1][2] + pz;
    if ((v === 'front' || v === 'back') && Math.abs(sn) < 1e-6) {
      var g = null;
      try { g = R.frontPoly(p); } catch (e) { g = null; }
      if (!g) { return null; }
      var sg = v === 'front' ? 1 : -1;
      return { near: near, pts: g.map(function (k) { return [sg * (cs * k[0] + px), k[1] + pz]; }) };
    }
    if (p.shape === 'cyl' && v !== 'front' && v !== 'back' && p.axis === 'z') { /* a leg: its box is fine */ }
    return { near: near, pts: [[ax[0], z0], [ax[1], z0], [ax[1], z1], [ax[0], z1]] };
  }
  function draw2d(m) {
    var R = window.PPReports, box = $('v2d');
    if (!R || !box) { return; }
    var mats = m.mats || {}, RO = R.ORDER, polys = [], x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    (m.parts || []).filter(function (p) { return p.role !== 'wall'; }).map(function (p) { return { p: p, f: viewOf(p, m.places, side2) }; }).filter(function (o) { return o.f; }).sort(function (a, b) {   // a space's walls: 3D only (in 2D they would hide the furniture)
      return (b.f.near - a.f.near) || (RO.indexOf(a.p.role) - RO.indexOf(b.p.role));
    }).forEach(function (o) {
      var p = o.p, g = o.f.pts;
      g.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); });
      var mi = mats[p.mat] || {}, fill = p.role === 'hardware' ? '#9aa4a8' : (mi.avg || mi.color || '#ece7db');
      polys.push('<polygon points="' + g.map(function (q) { return n1(q[0]) + ',' + n1(-q[1]); }).join(' ') + '" fill="' + fill + '"' + (mi.alpha != null && mi.alpha < 1 ? ' fill-opacity="' + mi.alpha + '"' : '') + '/>');
    });
    if (x0 > x1) { box.innerHTML = ''; return; }
    var W = x1 - x0, H = z1 - z0, fs = Math.max(W, H) / 38, out = '';
    if (dims2) {
      var dl = function (ax, ay, bx, by, txt, tx, ty, rot) {
        return '<line x1="' + n1(ax) + '" y1="' + n1(ay) + '" x2="' + n1(bx) + '" y2="' + n1(by) + '"/>' +
          '<line x1="' + n1(ax - (ay === by ? 0 : fs * .4)) + '" y1="' + n1(ay - (ay === by ? fs * .4 : 0)) + '" x2="' + n1(ax + (ay === by ? 0 : fs * .4)) + '" y2="' + n1(ay + (ay === by ? fs * .4 : 0)) + '"/>' +
          '<line x1="' + n1(bx - (ay === by ? 0 : fs * .4)) + '" y1="' + n1(by - (ay === by ? fs * .4 : 0)) + '" x2="' + n1(bx + (ay === by ? 0 : fs * .4)) + '" y2="' + n1(by + (ay === by ? fs * .4 : 0)) + '"/>' +
          '<text x="' + n1(tx) + '" y="' + n1(ty) + '" font-size="' + n1(fs) + '"' + (rot ? ' transform="rotate(-90 ' + n1(tx) + ' ' + n1(ty) + ')"' : '') + '>' + esc(fmt(txt)) + '</text>';
      };
      out = '<g class="d2dim">' + dl(x0, -z0 + fs * 1.6, x1, -z0 + fs * 1.6, W, (x0 + x1) / 2, -z0 + fs * 1.6 + fs * 1.25) +
        dl(x0 - fs * 1.6, -z1, x0 - fs * 1.6, -z0, H, x0 - fs * 1.6 - fs * .5, (-z1 - z0) / 2, true) + '</g>';
    }
    var pad = fs * 4;
    var sides = ['front', 'right', 'back', 'left'], cap = { front: 'Front', right: 'Right', back: 'Back', left: 'Left' };
    box.innerHTML = '<div class="v2sides" role="group">' + sides.map(function (k) {
      return '<button type="button" data-v="' + k + '"' + (k === side2 ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + esc(t(cap[k])) + '</button>';
    }).join('') + '</div>' + '<svg viewBox="' + [x0 - pad, -z1 - pad * .6, W + pad * 1.6, H + pad * 1.6].map(n1).join(' ') + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' +
      '<g class="d2pt">' + polys.join('') + '</g>' + out + '</svg>';
    box.querySelectorAll('.v2sides button').forEach(function (b) { b.onclick = function () { side2 = b.getAttribute('data-v'); draw2d(m); }; });
  }
  function setMode(m, md) {
    mode = md;
    $('v2d').hidden = md !== '2d';
    $('stage').classList.toggle('is2d', md === '2d');   // the drawing has its own sizes
    if (md === '2d') { draw2d(m); } else if (window.P3D) { window.P3D.resize(); }
    tools(m);
  }

  function tools(m) {
    var P3D = window.P3D, n = { door: 0, drawer: 0 };
    if (mode === '2d') {
      var b2 = btn('to3d', 'iso', t('3D'), t('Back to the 3D view')) + btn('sizes', 'sizes', t('Sizes'), dims2 ? t('Hide the sizes') : t('Show the sizes'), dims2) +
        (RENDH ? btn('pics', 'pics', t('Pictures'), t('See the pictures'), null, 'pics') : '') +
        btn('info', 'info', t('Details'), t('Sizes, materials and pictures'), null, 'info');
      var bx = $('vTools');
      bx.innerHTML = b2;
      bx.querySelectorAll('.tool').forEach(function (b) {
        b.onclick = function () {
          var a = b.getAttribute('data-a');
          if (a === 'to3d') { setMode(m, '3d'); }
          else if (a === 'sizes') { dims2 = !dims2; draw2d(m); tools(m); }
          else if (a === 'info') { fillSheet(); $('vSheet').hidden = false; }
          else if (a === 'pics') { fillSheet(true); $('vSheet').hidden = false; }
        };
      });
      return;
    }
    (m.movers || []).forEach(function (x) { n[x.kind] = (n[x.kind] || 0) + 1; });
    var dOpen = P3D.isOpen('door'), wOpen = P3D.isOpen('drawer'), dims = P3D.dimsOn();
    var h = btn('to2d', 'v2d', t('2D'), t('Front drawing (2D)'));
    if (n.door) { h += btn('door', 'door', t('Doors'), dOpen ? t('Close the doors') : t('Open the doors'), dOpen); }
    if (n.drawer) { h += btn('drawer', 'drawer', t('Drawers'), wOpen ? t('Close the drawers') : t('Open the drawers'), wOpen); }
    h += btn('sizes', 'sizes', t('Sizes'), dims ? t('Hide the sizes') : t('Show the sizes'), dims) +
      btn('zin', 'zin', t('Zoom +'), t('Zoom in')) + btn('zout', 'zout', t('Zoom −'), t('Zoom out')) +
      btn('iso', 'iso', t('Reset'), t('Back to the starting view')) +
      (RENDH ? btn('pics', 'pics', t('Pictures'), t('See the pictures'), null, 'pics') : '') +
      btn('info', 'info', t('Details'), t('Sizes, materials and pictures'), null, 'info');
    var box = $('vTools');
    box.innerHTML = h;
    box.querySelectorAll('.tool').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-a');
        if (a === 'to2d') { setMode(m, '2d'); }
        else if (a === 'door' || a === 'drawer') { P3D.toggle(a); setTimeout(function () { tools(m); }, 30); }
        else if (a === 'sizes') { P3D.setDims(!P3D.dimsOn()); P3D.zoomExtents(); tools(m); }
        else if (a === 'zin') { P3D.zoomBy(0.8); }
        else if (a === 'zout') { P3D.zoomBy(1.25); }
        else if (a === 'pics') { fillSheet(true); $('vSheet').hidden = false; }
        else if (a === 'info') { fillSheet(); $('vSheet').hidden = false; }
        else { P3D.reset('iso'); }
      };
    });
  }
  function btn(a, icon, label, title, pressed, cls) {
    return '<button type="button" class="tool' + (cls ? ' ' + cls : '') + '" data-a="' + a + '" title="' + esc(title) + '" aria-label="' + esc(title) + '"' +
      (pressed != null ? ' aria-pressed="' + !!pressed + '"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[icon] + '</svg><span>' + esc(label) + '</span></button>';
  }
  var TYPE = { melamine: 'Melamine', mdf: 'MDF', plywood: 'Plywood' };
  function side(d, m) {
    var h = '<div class="card langcard"><h2>' + t('Language') + '</h2><div class="vh-lang" role="group" aria-label="' + esc(t('Language')) + '">' +
      '<button type="button" data-l="en">EN</button><button type="button" data-l="es">ES</button></div></div>';
    if (m.dims) {
      h += '<div class="card"><h2>' + t('Overall size') + '</h2><div class="dims"><div><small>' + t('Width') + '</small><b>' + fmt(m.dims.w) + '</b></div>' +
        '<div><small>' + t('Height') + '</small><b>' + fmt(m.dims.h) + '</b></div><div><small>' + t('Depth') + '</small><b>' + fmt(m.dims.d) + '</b></div></div></div>';
    }
    // the boards in view (not metal, glass, the mattress…)
    var used = {};
    (m.parts || []).forEach(function (p) { if (p.mat && p.cut !== false && p.role !== 'hardware' && !p.deco) { used[p.mat] = (used[p.mat] || 0) + 1; } });
    var names = Object.keys(used).sort(function (a, b) { return used[b] - used[a]; });
    if (names.length) {
      h += '<div class="card"><h2>' + t('Materials') + '</h2>' + names.map(function (n) {
        var x = (m.mats || {})[n] || {}, brand = x.brand || '', label = x.label || n.replace(/^PanelPro /, '');
        if (brand && label.toUpperCase().indexOf(brand.toUpperCase() + ' ') === 0) { label = label.slice(brand.length + 1); }
        var bg = 'background-color:' + esc(x.avg || x.color || '#ddd') + (x.thumb ? ';background-image:url(\'' + esc(x.thumb) + '\')' : '');
        return '<div class="mat"><span class="sw" style="' + bg + '"></span><div>' + (brand ? '<small>' + esc(brand) + '</small>' : '') + '<b>' + esc(label) + '</b>' +
          (x.type ? '<span>' + esc(t(TYPE[x.type] || x.type)) + '</span>' : '') + '</div></div>';
      }).join('') + '</div>';
    }
    var pics = [];
    (d.renders || []).forEach(function (r) { (r.versions || []).slice().reverse().forEach(function (v) { pics.push({ rid: r.rid, v: v.v }); }); });
    RENDH = '';
    if (pics.length) {
      RENDH = '<div class="card"><h2>' + t('Renders') + '</h2><div class="rends">' + pics.map(function (p) {
        var u = API + '?s=' + encodeURIComponent(sid) + '&rid=' + encodeURIComponent(p.rid) + '&rv=' + p.v;
        return '<button type="button" data-u="' + esc(u) + '"><img loading="lazy" alt="" src="' + esc(u) + '"></button>';
      }).join('') + '</div></div>';
      h += '<div class="card"><h2>' + t('Renders') + '</h2><div class="rends">' + pics.map(function (p) {
        var u = API + '?s=' + encodeURIComponent(sid) + '&rid=' + encodeURIComponent(p.rid) + '&rv=' + p.v;
        return '<button type="button" data-u="' + esc(u) + '"><img loading="lazy" alt="" src="' + esc(u) + '"></button>';
      }).join('') + '</div></div>';
    }
    h += '<p class="made">' + esc(t('Made with')) + ' <b>CSPARTNERS</b> PANEL PRO</p>';
    $('vSide').innerHTML = h;
    wireRends($('vSide'));
    if (!$('vSheet').hidden) { fillSheet(); }
    langBtns();
    if (window.P3D && $('vTools').innerHTML) { tools(m); }   // the Pictures button, now that the pictures are known
  }
  function fillSheet(picsOnly) { $('vSheetBody').innerHTML = picsOnly ? RENDH : $('vSide').innerHTML; wireRends($('vSheetBody')); langBtns(); }
  function wireRends(root) {
    root.querySelectorAll('.rends button').forEach(function (b) {
      b.onclick = function () { var lb = $('vLb'); lb.querySelector('img').src = b.getAttribute('data-u'); lb.hidden = false; };
    });
  }
  $('vSheet').onclick = function (e) { if (e.target === this || e.target.classList.contains('sheet-x')) { this.hidden = true; } };
  $('vLb').onclick = function (e) { if (e.target === this || e.target.classList.contains('lb-x')) { this.hidden = true; } };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { $('vLb').hidden = true; $('vSheet').hidden = true; } });
  langBtns();
  if (!sid) { fail('No such link.'); } else { load(want); }
})();

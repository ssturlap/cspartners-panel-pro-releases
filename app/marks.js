/* PanelPro Web — Mark & note (developer only).
 * A pin button: tap it, tap anything on the screen and type what needs changing; a numbered pin stays
 * there. Notes are kept on this device across screens until they are sent. "Send to Claude" makes one
 * picture per few notes (the screen at the time, the pin and an outline on what was tapped, the note
 * under it, and what the thing is: its setting, section and screen) and shares it (phone share sheet)
 * or downloads it and copies the notes as text (computer).
 * Shown to developer accounts; on a copy without accounts, open the app once with ?marks in its address.
 */
(function () {
  'use strict';
  var KEY = 'panelpro.web.marks', FLAG = 'panelpro.web.marks.on';
  var ES = {
    'Mark & note': 'Marcar y anotar', 'Mark something': 'Marcar algo', 'Tap what needs changing': 'Toque lo que hay que cambiar',
    'Cancel': 'Cancelar', 'Save': 'Guardar', 'What should change here?': '¿Qué hay que cambiar aquí?',
    'My notes': 'Mis notas', 'Send to Claude': 'Enviar a Claude', 'Clear all': 'Borrar todas', 'Delete': 'Eliminar',
    'No notes yet.': 'Todavía no hay notas.', 'Making the pictures…': 'Preparando las imágenes…',
    'Picture downloaded and notes copied — drop the picture into the Claude chat and paste.': 'Imagen descargada y notas copiadas: suelte la imagen en el chat de Claude y pegue.',
    'Delete all notes?': '¿Borrar todas las notas?', 'Note saved': 'Nota guardada', 'Go there': 'Ir allí',
    'notes': 'notas', 'note': 'nota', 'Mark more': 'Marcar más', 'Done': 'Listo', 'Close': 'Cerrar'
  };
  function t(s) { return document.documentElement.lang === 'es' || (window.PPApp && window.PPApp.lang && window.PPApp.lang() === 'es') ? (ES[s] || s) : s; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function store(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); }
    catch (e) {   // full: drop the oldest pictures, keep the words
      list.forEach(function (n, i) { if (i < list.length - 3) { delete n.shot; } });
      try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e2) { /* nothing more to do */ }
    }
  }
  if (/[?&]marks\b/.test(location.search)) { try { localStorage.setItem(FLAG, '1'); } catch (e) { /* private mode */ } }
  function allowed() {
    var C = window.PPCloud;
    if (C && C.on && C.isDev && C.isDev()) { return true; }
    try { return localStorage.getItem(FLAG) === '1'; } catch (e) { return false; }
  }

  var css = document.createElement('style');
  css.textContent =
    '#mkBtn{position:fixed;left:10px;bottom:96px;z-index:9000;width:46px;height:46px;border-radius:50%;border:0;background:#f3c623;color:#231d00;' +
    'box-shadow:0 4px 14px rgba(0,0,0,.25);font:700 20px/46px system-ui;cursor:pointer;padding:0}' +
    '@media(min-width:900px){#mkBtn{left:auto;right:18px;bottom:18px}}' +
    '#mkBtn b{position:absolute;right:-4px;top:-4px;min-width:20px;height:20px;border-radius:10px;background:#1d2a30;color:#fff;font:700 11px/20px system-ui;padding:0 5px}' +
    '#mkBtn b:empty{display:none}' +
    'body.mk-on #mkBtn{background:#1d2a30;color:#f3c623}' +
    '#mkBar{position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:9002;background:#1d2a30;color:#fff;border-radius:999px;padding:8px 8px 8px 16px;' +
    'display:flex;gap:10px;align-items:center;white-space:nowrap;font:600 13px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.3)}' +
    '@media(max-width:520px){#mkBar{top:auto;bottom:150px;font-size:12px}}' +
    '#mkBar button{border:0;border-radius:999px;padding:6px 12px;font:600 12.5px system-ui;cursor:pointer;background:#f3c623;color:#231d00}' +
    '#mkHi{position:fixed;z-index:9001;pointer-events:none;border:2px solid #e8453c;background:rgba(232,69,60,.08);border-radius:4px;display:none}' +
    '.mk-pin{position:absolute;z-index:8999;width:26px;height:26px;margin:-37px 0 0 -13px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#e8453c;' +
    'color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.35);cursor:pointer;border:2px solid #fff}' +
    '.mk-pin span{display:block;transform:rotate(45deg);font:700 12px/22px system-ui;text-align:center}' +
    '#mkSheet{position:fixed;inset:0;z-index:9003;background:rgba(20,28,32,.45);display:flex;align-items:flex-end;justify-content:center}' +
    '#mkSheet .mk-box{background:#fff;color:#1d2a30;width:min(560px,100%);max-height:85vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px;font:14px/1.4 system-ui}' +
    '@media(min-width:700px){#mkSheet{align-items:center}#mkSheet .mk-box{border-radius:14px}}' +
    '#mkSheet h3{margin:0 0 4px;font-size:15px}#mkSheet .mk-what{color:#5d6b71;font-size:12.5px;margin-bottom:10px}' +
    '#mkSheet textarea{width:100%;min-height:96px;box-sizing:border-box;border:1px solid #d8dfe2;border-radius:8px;padding:8px;font:14px/1.4 system-ui;resize:vertical}' +
    '#mkSheet .mk-btns{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}' +
    '#mkSheet .mk-btns button{border:1px solid #d8dfe2;background:#fff;border-radius:8px;padding:8px 14px;font:600 13px system-ui;cursor:pointer}' +
    '#mkSheet .mk-btns .go{background:#f3c623;border-color:#d9a900;color:#231d00}' +
    '#mkSheet .mk-btns .danger{color:#d64545;margin-right:auto}' +
    '#mkSheet .mk-item{display:grid;grid-template-columns:28px 1fr auto;gap:8px;padding:8px 0;border-top:1px dashed #d8dfe2;align-items:start}' +
    '#mkSheet .mk-item i{font-style:normal;background:#e8453c;color:#fff;border-radius:50%;width:22px;height:22px;text-align:center;font:700 12px/22px system-ui}' +
    '#mkSheet .mk-item small{display:block;color:#5d6b71}' +
    '#mkSheet .mk-item button{border:0;background:none;color:#5d6b71;cursor:pointer;font-size:12px;padding:2px 4px}';
  document.head.appendChild(css);

  var on = false, hi = null, bar = null, btn = null;

  // ------------------------------------------------------------------ what was tapped
  function labelOf(el) {
    var box = el.closest('.field, .row, .acc, .mcard, .ed-sec, .qtyrow, .measure button, label, button, section');
    var txt = '';
    if (box) {
      var lab = box.querySelector(':scope > span, :scope > label, .lbl, .acc-t, .nm, b, h2, h3');
      txt = lab ? (lab.innerText || lab.textContent || '') : (box.innerText || box.textContent || '').split('\n')[0];
    }
    if (!txt) { txt = (el.getAttribute('aria-label') || el.title || el.textContent || '').trim(); }
    return txt.replace(/\s+/g, ' ').slice(0, 80);
  }
  function attrsOf(el) {
    var out = [], n = el, depth = 0;
    while (n && n !== document.body && depth < 6) {
      Array.prototype.forEach.call(n.attributes || [], function (a) {
        if (/^data-(key|sel|dim|sec|pc|unit|tab|acch|acc|chip|len|bool|mat|v|pk|move|vis)$/.test(a.name) && out.length < 4) { out.push(a.name.slice(5) + '=' + a.value); }
      });
      if (n.id && out.length < 4 && !/^(screen|app)$/.test(n.id)) { out.push('#' + n.id); }
      n = n.parentElement; depth += 1;
    }
    return out.join(' · ');
  }
  function txt(el) { return el ? (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) : ''; }
  function crumbs() {
    var parts = [];
    var hs = Array.prototype.filter.call(document.querySelectorAll('#screen header.top h1'), function (h) { return !h.closest('nav, aside, .side, .sidebar'); });
    if (hs.length) { parts.push(txt(hs[hs.length - 1])); }
    var un = document.querySelector('.ed-unit.on');
    if (un) { parts.push(txt(un)); }
    var sec = document.querySelector('.ed-mi.on b');
    if (sec) { parts.push(txt(sec)); }
    var pc = document.querySelector('.ed-sub.on');
    if (pc) { parts.push(txt(pc)); }
    return parts.filter(function (x, i, a) { return x && a.indexOf(x) === i; }).join(' › ');
  }

  // ------------------------------------------------------------------ mark mode
  function setOn(v) {
    on = v;
    document.body.classList.toggle('mk-on', on);
    if (on) {
      bar = document.createElement('div'); bar.id = 'mkBar';
      bar.innerHTML = '<span>📍 ' + esc(t('Tap what needs changing')) + '</span><button type="button">' + esc(t('Done')) + '</button>';
      bar.querySelector('button').onclick = function (e) { e.stopPropagation(); setOn(false); };
      document.body.appendChild(bar);
      hi = document.createElement('div'); hi.id = 'mkHi'; document.body.appendChild(hi);
    } else {
      if (bar) { bar.remove(); bar = null; }
      if (hi) { hi.remove(); hi = null; }
    }
  }
  function ours(el) { return !el || el.closest('#mkBtn, #mkBar, #mkSheet, .mk-pin'); }
  function outline(el) {
    if (!hi) { return; }
    if (!el || ours(el)) { hi.style.display = 'none'; return; }
    var r = el.getBoundingClientRect();
    hi.style.display = 'block';
    hi.style.left = r.left - 2 + 'px'; hi.style.top = r.top - 2 + 'px'; hi.style.width = r.width + 4 + 'px'; hi.style.height = r.height + 4 + 'px';
  }
  function target(el) {
    return el.closest('[data-key], [data-sel], [data-dim], [data-acch], [data-unit], [data-sec], [data-pc], button, .field, label, input, select, .mcard, section') || el;
  }
  document.addEventListener('mousemove', function (e) { if (on) { outline(target(e.target)); } }, true);
  ['click', 'pointerdown', 'mousedown', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (!on || ours(e.target)) { return; }
      e.preventDefault(); e.stopPropagation();
      if (ev !== 'click') { return; }
      var el = target(e.target);
      outline(el);
      var r = el.getBoundingClientRect();
      ask(el, { x: e.clientX, y: e.clientY }, r);
    }, true);
  });

  // ------------------------------------------------------------------ the note
  function ask(el, at, rect) {
    var what = labelOf(el), where = crumbs(), keys = attrsOf(el);
    sheet('<h3>' + esc(t('What should change here?')) + '</h3><div class="mk-what">' + esc([where, what].filter(Boolean).join(' › ')) + '</div>' +
      '<textarea id="mkTxt"></textarea><div class="mk-btns"><button type="button" data-x>' + esc(t('Cancel')) + '</button>' +
      '<button type="button" class="go" data-ok>' + esc(t('Save')) + '</button></div>', function (box, close) {
      var ta = box.querySelector('#mkTxt'); setTimeout(function () { ta.focus(); }, 50);
      box.querySelector('[data-x]').onclick = close;
      box.querySelector('[data-ok]').onclick = function () {
        var txt = ta.value.trim();
        if (!txt) { ta.focus(); return; }
        close();
        var list = load();
        var n = { n: (list.reduce(function (a, x) { return Math.max(a, x.n); }, 0)) + 1, note: txt, what: what, where: where, keys: keys,
          route: location.hash || '#/', sx: window.scrollX, sy: window.scrollY,
          x: at.x + window.scrollX, y: at.y + window.scrollY, vw: window.innerWidth, vh: window.innerHeight,
          rect: [rect.left, rect.top, rect.width, rect.height], at: Date.now(),
          version: (window.PPApp && window.PPApp.version) || '' };
        list.push(n); store(list); pins(); count();
        snap(n, function () { toastMsg(t('Note saved') + ' #' + n.n); });
      };
    });
  }

  // the screen as it is now, with the pin and the outline (kept small so a few fit on the phone)
  function lib(cb) {
    if (window.html2canvas) { cb(); return; }
    var s = document.createElement('script'); s.src = 'vendor/html2canvas.min.js'; s.onload = cb; s.onerror = function () { cb(); };
    document.head.appendChild(s);
  }
  function snap(n, done) {
    lib(function () {
      if (!window.html2canvas) { done(); return; }
      var hideEls = [bar, hi, btn].concat(Array.prototype.slice.call(document.querySelectorAll('.mk-pin'))).filter(Boolean);
      hideEls.forEach(function (x) { x.style.visibility = 'hidden'; });
      // the outline and the pin as page elements for the capture, so they sit exactly on what was tapped
      var r = n.rect, box = document.createElement('div'), pin = document.createElement('div');
      box.style.cssText = 'position:absolute;z-index:9998;pointer-events:none;border:3px solid #e8453c;border-radius:4px;left:' + (r[0] - 4 + window.scrollX) + 'px;top:' +
        (r[1] - 4 + window.scrollY) + 'px;width:' + (r[2] + 2) + 'px;height:' + (r[3] + 2) + 'px';
      pin.className = 'mk-pin'; pin.style.left = n.x + 'px'; pin.style.top = n.y + 'px'; pin.style.zIndex = 9999; pin.innerHTML = '<span>' + n.n + '</span>';
      document.body.appendChild(box); document.body.appendChild(pin);
      function tidy() { hideEls.forEach(function (x) { x.style.visibility = ''; }); box.remove(); pin.remove(); }
      var scale = Math.min(1100 / window.innerWidth, Math.max(window.devicePixelRatio || 1, 2));
      window.html2canvas(document.body, { x: window.scrollX, y: window.scrollY, width: window.innerWidth, height: window.innerHeight,
        windowWidth: document.documentElement.clientWidth, scale: scale, useCORS: true, logging: false,
        ignoreElements: function (el) { return el.id === 'mkSheet' || el.id === 'mkBar' || el.id === 'mkHi' || el.id === 'mkBtn'; } }).then(function (cv) {
        tidy();
        var list = load(), it = list.find(function (x) { return x.n === n.n; });
        if (it) { it.shot = cv.toDataURL('image/jpeg', 0.72); store(list); }
        done();
      }, function () { tidy(); done(); });
    });
  }
  // ------------------------------------------------------------------ pins on the page
  function pins() {
    document.querySelectorAll('.mk-pin').forEach(function (p) { p.remove(); });
    if (!allowed()) { return; }
    var here = location.hash || '#/';
    load().forEach(function (n) {
      if (n.route !== here || Math.abs(n.vw - window.innerWidth) > 40) { return; }
      var p = document.createElement('div'); p.className = 'mk-pin'; p.title = n.note;
      p.style.left = n.x + 'px'; p.style.top = n.y + 'px';
      p.innerHTML = '<span>' + n.n + '</span>';
      p.onclick = function (e) { e.stopPropagation(); listSheet(); };
      document.body.appendChild(p);
    });
  }
  window.addEventListener('hashchange', function () { setTimeout(pins, 400); });
  window.addEventListener('resize', function () { clearTimeout(pins._t); pins._t = setTimeout(pins, 200); });

  // ------------------------------------------------------------------ the list, sending
  function sheet(html, wire) {
    var old = document.getElementById('mkSheet'); if (old) { old.remove(); }
    var ov = document.createElement('div'); ov.id = 'mkSheet';
    ov.innerHTML = '<div class="mk-box">' + html + '</div>';
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) { close(); } });
    document.body.appendChild(ov);
    wire(ov.querySelector('.mk-box'), close);
  }
  function listSheet() {
    var list = load();
    sheet('<h3>' + esc(t('My notes')) + ' (' + list.length + ')</h3>' +
      (list.length ? list.map(function (n) {
        return '<div class="mk-item"><i>' + n.n + '</i><div>' + esc(n.note) + '<small>' + esc([n.where, n.what].filter(Boolean).join(' › ')) + '</small></div>' +
          '<div><button type="button" data-go="' + n.n + '">' + esc(t('Go there')) + '</button><button type="button" data-del="' + n.n + '">✕</button></div></div>';
      }).join('') : '<p class="mk-what">' + esc(t('No notes yet.')) + '</p>') +
      '<div class="mk-btns">' + (list.length ? '<button type="button" class="danger" data-clear>' + esc(t('Clear all')) + '</button>' : '') +
      '<button type="button" data-mark>📍 ' + esc(t('Mark more')) + '</button>' +
      (list.length ? '<button type="button" class="go" data-send>' + esc(t('Send to Claude')) + '</button>' : '') + '</div>', function (box, close) {
      box.querySelectorAll('[data-del]').forEach(function (b) {
        b.onclick = function () { store(load().filter(function (x) { return String(x.n) !== b.getAttribute('data-del'); })); pins(); count(); listSheet(); };
      });
      box.querySelectorAll('[data-go]').forEach(function (b) {
        b.onclick = function () {
          var n = load().find(function (x) { return String(x.n) === b.getAttribute('data-go'); });
          close(); if (n) { location.hash = n.route; setTimeout(function () { window.scrollTo(n.sx || 0, n.sy || 0); pins(); }, 500); }
        };
      });
      var cl = box.querySelector('[data-clear]');
      if (cl) { cl.onclick = function () { if (window.confirm(t('Delete all notes?'))) { store([]); pins(); count(); close(); } }; }
      box.querySelector('[data-mark]').onclick = function () { close(); setOn(true); };
      var sd = box.querySelector('[data-send]');
      if (sd) { sd.onclick = function () { close(); send(); }; }
    });
  }

  function textOf(list) {
    return 'PanelPro Web notes (' + ((window.PPApp && window.PPApp.version) || '') + ', ' + new Date().toLocaleString() + ')\n' +
      list.map(function (n) {
        return '\n' + n.n + '. ' + n.note + '\n   on: ' + [n.where, n.what].filter(Boolean).join(' › ') +
          '\n   ' + [n.keys, n.route, n.vw + '×' + n.vh].filter(Boolean).join(' · ');
      }).join('\n');
  }
  function wrap(g, text, x, y, w, lh) {
    var words = String(text).split(/\s+/), line = '', lines = 0;
    words.forEach(function (wd) {
      var test = line ? line + ' ' + wd : wd;
      if (g.measureText(test).width > w && line) { g.fillText(line, x, y + lines * lh); lines += 1; line = wd; } else { line = test; }
    });
    if (line) { g.fillText(line, x, y + lines * lh); lines += 1; }
    return lines * lh;
  }
  function loadImg(src) {
    return new Promise(function (res) { if (!src) { res(null); return; } var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src; });
  }
  // one picture per 3 notes: each note's screen, then its words
  function pictures(list) {
    var W = 1100, groups = [];
    for (var i = 0; i < list.length; i += 3) { groups.push(list.slice(i, i + 3)); }
    return Promise.all(groups.map(function (grp, gi) {
      return Promise.all(grp.map(function (n) { return loadImg(n.shot); })).then(function (imgs) {
        var meas = document.createElement('canvas').getContext('2d');
        var blocks = grp.map(function (n, k) {
          var im = imgs[k], iw = im ? Math.min(W - 40, im.width) : 0, ih = im ? Math.round(im.height * iw / im.width) : 0;
          meas.font = '600 22px system-ui';
          var th = wrap(meas, n.n + '. ' + n.note, 0, -9999, W - 40, 30);
          return { n: n, im: im, iw: iw, ih: ih, h: 20 + th + 30 + 26 + ih + 24 };
        });
        var H = 60 + blocks.reduce(function (a, b) { return a + b.h; }, 0);
        var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        var g = cv.getContext('2d');
        g.fillStyle = '#eef1f2'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#1d2a30'; g.fillRect(0, 0, W, 50);
        g.fillStyle = '#f3c623'; g.font = '700 20px system-ui'; g.textBaseline = 'top';
        g.fillText('PanelPro Web — ' + t('notes') + ' ' + (gi + 1) + '/' + groups.length + '  ·  ' + ((window.PPApp && window.PPApp.version) || ''), 20, 14);
        var y = 60;
        blocks.forEach(function (b) {
          g.fillStyle = '#1d2a30'; g.font = '600 22px system-ui';
          y += 10; y += wrap(g, b.n.n + '. ' + b.n.note, 20, y, W - 40, 30);
          g.fillStyle = '#5d6b71'; g.font = '15px system-ui';
          g.fillText([b.n.where, b.n.what].filter(Boolean).join(' › ').slice(0, 130), 20, y + 4);
          g.fillText([b.n.keys, b.n.route].filter(Boolean).join(' · ').slice(0, 130), 20, y + 26);
          y += 56;
          if (b.im) { var ix = (W - b.iw) / 2; g.drawImage(b.im, ix, y, b.iw, b.ih); g.strokeStyle = '#c9d1d4'; g.strokeRect(ix, y, b.iw, b.ih); }
          y += b.ih + 24;
        });
        return new Promise(function (res) { cv.toBlob(function (bl) { res(new File([bl], 'panelpro-notes-' + (gi + 1) + '.jpg', { type: 'image/jpeg' })); }, 'image/jpeg', 0.85); });
      });
    }));
  }
  function send() {
    var list = load();
    if (!list.length) { return; }
    toastMsg(t('Making the pictures…'));
    var text = textOf(list);
    pictures(list).then(function (files) {
      if (navigator.canShare && navigator.canShare({ files: files }) && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) {
        navigator.share({ files: files, text: text, title: 'PanelPro notes' }).catch(function () {});
        return;
      }
      files.forEach(function (f, i) {
        setTimeout(function () {
          var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name;
          document.body.appendChild(a); a.click(); a.remove();
        }, i * 400);
      });
      if (navigator.clipboard) { navigator.clipboard.writeText(text).catch(function () {}); }
      toastMsg(t('Picture downloaded and notes copied — drop the picture into the Claude chat and paste.'));
    });
  }
  function toastMsg(m) { if (window.PPApp && window.PPApp.toast) { window.PPApp.toast(m); } }
  function count() { if (btn) { btn.querySelector('b').textContent = load().length || ''; } }

  // ------------------------------------------------------------------ the button
  function ensure() {
    var ok = allowed();
    if (ok && !btn) {
      btn = document.createElement('button'); btn.id = 'mkBtn'; btn.type = 'button'; btn.title = t('Mark & note');
      btn.innerHTML = '📍<b></b>';
      btn.onclick = function (e) {
        e.stopPropagation();
        if (on) { setOn(false); return; }
        if (load().length) { listSheet(); } else { setOn(true); }
      };
      document.body.appendChild(btn); count(); pins();
    } else if (!ok && btn) { btn.remove(); btn = null; setOn(false); pins(); }
  }
  // the account signs in a little after start: look again for a while
  var tries = 0;
  (function poll() { ensure(); if (tries++ < 60) { setTimeout(poll, 2000); } })();
  window.PPMarks = { send: send, list: load, open: listSheet };
})();

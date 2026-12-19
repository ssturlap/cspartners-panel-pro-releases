/* CSPARTNERS PANEL PRO — PanelPro Web: Spaces (0.3.146).
 * A space is a room drawn by its walls; modules are placed along the walls, their backs against them.
 * Data (in the project): s.spaces = [{ id, name, pts: [[x, y]…] (mm, plan, y up), closed,
 *   walls: [{ id, name, h, t }] (wall i runs from pts[i] to pts[i + 1], the last one back to pts[0] when closed),
 *   items: [{ id, mid | lid (a composition, linked — part 2), wall (wall id), x (from the wall's left end, as seen
 *   from inside), z (off the floor), mx (mirrored) }] }].
 * The walls' inner faces are the drawn lines; their thickness goes outward. The cut list counts what the spaces
 * hold (app.js countMap). Interface only: the modules are built by the shared core (A.buildModule). */
(function () {
  'use strict';
  var A, P3D = null, SP = null;
  function t(k) { return A.t(k); }
  function esc(v) { return A.esc(v); }
  function L(v) { return A.L(v); }
  function U() { return A.U(); }
  function num(v) {
    var x = window.PP_CALC ? window.PP_CALC(v) : parseFloat(String(v).replace(',', '.'));
    return x == null || !isFinite(x) ? null : x * A.uk();
  }
  function r1(v) { return Math.round(v * 10) / 10; }

  // ------------------------------------------------------------------ geometry
  function nWalls(sp) { var n = (sp.pts || []).length; return n < 2 ? 0 : (sp.closed ? n : n - 1); }
  function seg(sp, i) { var p = sp.pts, a = p[i], b = p[(i + 1) % p.length]; return [a, b]; }
  function lenOf(sp, i) { var s = seg(sp, i); return Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]); }
  function area(sp) {
    var p = sp.pts || [], a = 0;
    for (var i = 0; i < p.length; i++) { var q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }
    return a / 2;
  }
  // a wall as seen from inside the room: its left end, the direction to its right end, the way into the room
  function wallView(sp, i) {
    var s = seg(sp, i), L0 = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) || 1;
    var ccw = area(sp) > 0, a = ccw ? s[1] : s[0], b = ccw ? s[0] : s[1];
    var u = [(b[0] - a[0]) / L0, (b[1] - a[1]) / L0];
    return { p0: a, u: u, nin: [u[1], -u[0]], len: L0, rz: Math.atan2(u[1], u[0]) * 180 / Math.PI };
  }
  function wallIx(sp, id) { return sp.walls.findIndex(function (w) { return w.id === id; }); }
  function modOf(id) { return SP.site.modules.find(function (m) { return m.id === id; }); }
  function resOf(it) {
    var m = modOf(it.mid);
    if (!m) { return null; }
    var r = A.buildModule(m);
    if (r && it.mx) { r = A.mirroredBuild(r, true, false); }
    return r;
  }
  function bbOf(r) {
    var b = r && r.bbox;
    return b && b[0] && b[1] ? { x0: b[0][0], y0: b[0][1], z0: b[0][2], x1: b[1][0], y1: b[1][1], z1: b[1][2] } : { x0: 0, y0: 0, z0: 0, x1: 600, y1: 600, z1: 720 };
  }
  function layOf(id) { return (SP.site.layouts || []).find(function (l) { return l.id === id; }); }
  function rotXY(deg, x, y) { var a = deg * Math.PI / 180, c = Math.cos(a), s2 = Math.sin(a); return [c * x - s2 * y, s2 * x + c * y]; }
  // an item's pieces: a module alone, or a composition (linked: it follows the composition) as one block;
  // b = the block's box (x along the wall, y towards it — the back is y1 —, z up)
  var GEO = {};
  function geo(it) {
    if (it.mid) {
      var r = resOf(it);
      return r ? { b: bbOf(r), mods: [{ mid: it.mid, res: r, place: { x: 0, y: 0, z: 0, rz: 0 } }] } : null;
    }
    var l = layOf(it.lid);
    if (!l || !window.PPCompose || !PPCompose.pieces) { return null; }
    var key = l.id + '|' + JSON.stringify(l.items) + '|' + JSON.stringify(l.comps || []) + '|' + l.items.map(function (li) { var m = modOf(li.mid); return m ? m.updated : 0; }).join(',');
    if (GEO[l.id] && GEO[l.id].key === key) { return GEO[l.id].g; }
    var ps = PPCompose.pieces(SP.site, l), g = null;
    if (ps && ps.length) {
      var b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
      ps.forEach(function (p) {
        var q = bbOf(p.res);
        [[q.x0, q.y0], [q.x1, q.y0], [q.x0, q.y1], [q.x1, q.y1]].forEach(function (c) {
          var w = rotXY(p.place.rz, c[0], c[1]);
          b.x0 = Math.min(b.x0, p.place.x + w[0]); b.x1 = Math.max(b.x1, p.place.x + w[0]);
          b.y0 = Math.min(b.y0, p.place.y + w[1]); b.y1 = Math.max(b.y1, p.place.y + w[1]);
        });
        b.z0 = Math.min(b.z0, p.place.z + q.z0); b.z1 = Math.max(b.z1, p.place.z + q.z1);
      });
      g = { b: b, mods: ps };
    }
    GEO[l.id] = { key: key, g: g };
    return g;
  }
  function boxOf(it) { var g = geo(it); return g ? g.b : { x0: 0, y0: 0, z0: 0, x1: 600, y1: 600, z1: 720 }; }
  function itemName(it) {
    if (it.lid) { var l = layOf(it.lid); return l ? l.name : t('Composition'); }
    var m = modOf(it.mid); return m ? (m.params.name || t('Module')) : '';
  }
  // where an item sits in the room: its block's frame (the place of a lone module's group in 3D)
  function placeOf(sp, it) {
    var i = wallIx(sp, it.wall), g = geo(it);
    if (i < 0 || !g) { return null; }
    var w = wallView(sp, i), b = g.b, ax = it.x - b.x0;
    return { g: g, b: b, place: { x: w.p0[0] + w.u[0] * ax + w.nin[0] * b.y1, y: w.p0[1] + w.u[1] * ax + w.nin[1] * b.y1, z: (it.z || 0) - b.z0, rz: w.rz } };
  }

  // ------------------------------------------------------------------ data
  function newSpace(s) {
    s.spaces = s.spaces || [];
    var sp = { id: A.uid(), name: t('Space') + ' ' + (s.spaces.length + 1), pts: [], closed: false, walls: [], items: [] };
    s.spaces.push(sp);
    save(s);
    return sp;
  }
  function save(s) { A.normSite(s); A.touch(s); A.persist(); }
  function hashOf(s, sp) { return '#/site/' + encodeURIComponent(s.id) + '/spaces' + (sp ? '/' + encodeURIComponent(sp.id) : ''); }

  // a small plan of a space (cards, the 3D tab's corner)
  function planMini(s, sp) {
    var p = sp.pts || [];
    if (p.length < 2) { return '<span class="sp-empty">' + esc(t('No walls yet')) + '</span>'; }
    var xs = p.map(function (q) { return q[0]; }), ys = p.map(function (q) { return q[1]; });
    var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys), pad = Math.max(x1 - x0, y1 - y0) * 0.12 + 200;
    var keep = SP; SP = { site: s, sp: sp };
    var foot = (sp.items || []).map(function (it) { return footPoly(sp, it); }).filter(Boolean).map(function (pts) {
      return '<polygon points="' + pts.map(function (q) { return r1(q[0]) + ',' + r1(-q[1]); }).join(' ') + '" fill="#e2d4b4" stroke="#1d2a30" stroke-width="12"/>';
    }).join('');
    SP = keep;
    return '<svg viewBox="' + [x0 - pad, -y1 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2].map(r1).join(' ') + '" preserveAspectRatio="xMidYMid meet">' + foot +
      '<polyline points="' + p.concat(sp.closed ? [p[0]] : []).map(function (q) { return r1(q[0]) + ',' + r1(-q[1]); }).join(' ') + '" fill="none" stroke="#1d2a30" stroke-width="' + r1(Math.max(x1 - x0, y1 - y0) / 40) + '" stroke-linejoin="miter"/></svg>';
  }
  function footPoly(sp, it) {
    var o = placeOf(sp, it);
    if (!o) { return null; }
    var a = o.place.rz * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), b = o.b;
    return [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(function (q) { return [o.place.x + c * q[0] - sn * q[1], o.place.y + sn * q[0] + c * q[1]]; });
  }

  // ------------------------------------------------------------------ the list
  function list(s) {
    A = window.PPApp;
    s.spaces = s.spaces || [];
    A.show(
      '<header class="top"><button type="button" class="icon-btn" id="back" aria-label="' + esc(t('Back')) + '">‹</button>' +
      '<h1>' + esc(t('Spaces')) + '<span class="sub">' + esc(s.name) + '</span></h1></header>' +
      '<div class="clist"><button type="button" class="btn primary" id="spNew">+ ' + esc(t('New space')) + '</button>' +
      (s.spaces.length ? '<div class="clist-rows">' + s.spaces.map(function (sp, i) {
        var nm = (sp.items || []).length;
        return '<div class="clist-row ccard" data-open="' + i + '"><span class="ccard-pic sp-pic">' + planMini(s, sp) + '</span>' +
          '<span class="ccard-foot"><span class="grow"><b>' + esc(sp.name) + '</b><small>' + nWalls(sp) + ' ' + esc(t(nWalls(sp) === 1 ? 'wall' : 'walls')) + ' · ' +
          nm + ' ' + esc(t(nm === 1 ? 'module' : 'modules')) + '</small></span>' +
          '<button type="button" class="icon-btn" data-more="' + i + '" aria-label="' + esc(t('More')) + '">⋯</button></span></div>';
      }).join('') + '</div>' :
        '<div class="empty"><h2>' + esc(t('Draw your first space')) + '</h2><p>' + esc(t('Draw the walls of a room, then place your modules along them. When a project has spaces, the cut list counts what they hold.')) + '</p></div>') +
      '</div>'
    );
    document.getElementById('back').onclick = function () { A.go('#/site/' + encodeURIComponent(s.id)); };
    document.getElementById('spNew').onclick = function () { A.go(hashOf(s, newSpace(s))); };
    document.querySelectorAll('[data-open]').forEach(function (r) {
      r.onclick = function (e) { if (e.target.closest('[data-more]')) { return; } A.go(hashOf(s, s.spaces[Number(r.getAttribute('data-open'))])); };
    });
    document.querySelectorAll('[data-more]').forEach(function (b) {
      b.onclick = function () {
        var sp = s.spaces[Number(b.getAttribute('data-more'))];
        A.menu(sp.name, [
          { label: t('Rename'), icon: 'edit', run: function () { rename(s, sp, function () { list(s); }); } },
          { label: t('Delete'), icon: 'trash', danger: true, run: function () {
            A.ask({ title: t('Delete this space?'), text: sp.name + '. ' + t('Its modules stay in the project.'), ok: t('Delete'), danger: true }).then(function (ok) {
              if (!ok) { return; }
              s.spaces = s.spaces.filter(function (x) { return x !== sp; }); save(s); list(s);
            });
          } }
        ]);
      };
    });
  }
  function rename(s, sp, done) {
    A.ask({ title: t('Name of the space'), input: sp.name, ok: t('Save') }).then(function (v) {
      if (!v) { return; }
      v = String(v).trim();
      if (v) { sp.name = v; save(s); }
      done();
    });
  }

  // ------------------------------------------------------------------ the editor
  function render(s, sid) {
    A = window.PPApp; P3D = window.P3D;
    s.spaces = s.spaces || [];
    var sp = s.spaces.find(function (x) { return x.id === sid; });
    if (!sp) { list(s); return; }
    var keep = SP && SP.sp && SP.sp.id === sp.id && SP.site.id === s.id ? SP : null;   // by id: a sync redraws with fresh objects
    VB = null;
    SP = { site: s, sp: sp, tab: keep && (keep.tab === 'plan' || keep.tab === '3d' || keep.tab < nWalls(sp)) ? keep.tab : 'plan', sel: keep && typeof keep.tab === 'number' ? keep.sel : null, selC: null, draw: keep ? keep.draw : false, sketch: false, hover: null };
    A.show(
      '<header class="top"><button type="button" class="icon-btn" id="back" aria-label="' + esc(t('Back')) + '">‹</button>' +
      '<h1>' + esc(sp.name) + '<span class="sub">' + esc(s.name) + '</span></h1>' +
      '<button type="button" class="btn small primary csave" id="spSave">' + esc(t('Save')) + '</button>' +
      '<button type="button" class="icon-btn" id="spMore" aria-label="' + esc(t('More')) + '">⋯</button></header>' +
      '<div class="compose spc"><aside class="cpick" id="spPick"></aside><div class="cview view3d" id="spView"><div id="spTabs" class="ctabs sp-tabs"></div>' +
      '<svg id="spSvg" class="csvg" preserveAspectRatio="xMidYMid meet"></svg><div class="sp-start" id="spStart"></div>' +
      '<div class="dim-note sp-note" id="spNote"></div>' +
      '<div class="view-tools" id="spTools"></div><div class="sp-acts" id="spActs"></div><div class="sp-peek" id="spPeek"></div></div>' +
      '<div class="cpanel" id="spPanel"></div></div>'
    );
    document.getElementById('back').onclick = function () { A.go(hashOf(s)); };
    document.getElementById('spSave').onclick = function () { save(s); A.saveNow(s); };
    document.getElementById('spMore').onclick = function () {
      A.menu(sp.name, [{ label: t('Rename'), icon: 'edit', run: function () { rename(s, sp, function () { render(s, sp.id); }); } }]);
    };
    draw();
  }
  function curWall() { return typeof SP.tab === 'number' ? SP.tab : -1; }
  function tabs() {
    var sp = SP.sp, h = '<button type="button" data-tab="plan" aria-pressed="' + (SP.tab === 'plan') + '">' + esc(t('Plan')) + '</button>';
    for (var i = 0; i < nWalls(sp); i++) { h += '<button type="button" data-tab="' + i + '" aria-pressed="' + (SP.tab === i) + '">' + esc(sp.walls[i].name) + '</button>'; }
    if (nWalls(sp) && A.has3d()) { h += '<button type="button" data-tab="3d" aria-pressed="' + (SP.tab === '3d') + '">3D</button>'; }
    var box = document.getElementById('spTabs');
    box.innerHTML = h;
    box.querySelectorAll('[data-tab]').forEach(function (b) {
      b.onclick = function () { var v = b.getAttribute('data-tab'); SP.tab = v === 'plan' || v === '3d' ? v : Number(v); SP.sel = null; SP.selC = null; SP.psel = null; SP.draw = false; SP.sketch = false; draw(); };
    });
  }
  function draw() {
    tabs();
    var view = document.getElementById('spView'), svg = document.getElementById('spSvg'), host = view.querySelector('.view3d-host');
    var is3d = SP.tab === '3d';
    svg.style.display = is3d ? 'none' : '';
    if (is3d) { if (!host) { view.insertBefore(A.viewer(), view.firstChild); } draw3d(); }
    else if (host) { host.remove(); }
    if (SP.tab === 'plan') { drawPlan(); } else if (!is3d) { drawWall(); }
    start(); tools(); pick(); panel();
  }
  function tools() {
    var box = document.getElementById('spTools'), h = '';
    if ((SP.tab === '3d' || SP.tab === 'plan') && SP.sp.items.length && !SP.draw && !SP.sketch) {
      h += A.vtBtn('spRender', 'render', t('Render (AI)')) + A.vtBtn('spShare', 'share', t('Share 3D view'));
    }
    if (SP.tab === 'plan' && nWalls(SP.sp) && !SP.sp.closed) { h += '<button type="button" class="vt vt-txt' + (SP.draw ? ' on' : '') + '" id="spDraw" aria-pressed="' + SP.draw + '"><b class="vt-t">✎</b>' + A.vtTip(t('Add walls')) + '</button>'; }
    box.innerHTML = h;
    var rb = document.getElementById('spRender'), sb = document.getElementById('spShare');
    if (sb) { sb.onclick = function () { A.openShare(SP.site, shareTarget(), 'comp', shareTitle(), shareData); }; }
    if (rb) {
      rb.onclick = function () {
        if (!A.has3d()) { A.toast(t('The 3D view is not available on this device.')); return; }
        var go = function () {
          A.openRender.target = shareTarget();
          var ps = [];
          SP.sp.items.forEach(function (it) { var g = geo(it); if (g) { g.mods.forEach(function (pc) { var m = modOf(pc.mid); if (m) { ps.push(m.params); } }); } });
          // the picture: solid walls, and none of those standing between the camera and the room
          // (see-through walls in front made the AI put modules against the wrong wall)
          A.openRender(SP.site, shareTitle(), ps, roomDims, null, { before: renderWalls, after: function () { var m = roomModel(true); P3D.update(m.parts, wallMats, m.movers, m.places); } });
        };
        if (SP.tab !== '3d') { SP.tab = '3d'; SP.sel = null; SP.psel = null; draw(); setTimeout(go, 400); } else { go(); }   // renders start from the 3D view
      };
    }
    var d = document.getElementById('spDraw');
    if (d) { d.onclick = function () { SP.draw = !SP.draw; SP.sel = null; draw(); }; }
    acts();
    var note = document.getElementById('spNote');
    note.textContent = SP.tab === 'plan' ? (SP.sketch ? t('Drag your finger around the room in one stroke. End where you started to close it.') :
      SP.draw ? t('Tap the corners of the room: the walls snap straight. Tap the first corner to close it.') :
      nWalls(SP.sp) ? t('Tap a wall to type its length, or a corner for its angle. Open a wall (tabs above) to place modules. Dimensions in ' + U()) : '')
      : SP.tab === '3d' ? t('The whole room. Open a wall to place or move its modules.') : t('Drag the modules along the wall. Dimensions in ' + U());
    note.style.display = note.textContent ? 'block' : 'none';
  }

  // the plan's buttons, on the drawing itself (no side panel on the plan)
  function acts() {
    var box = document.getElementById('spActs'), sp = SP.sp, h = '';
    var cid = curWall() >= 0 ? SP.sel : SP.tab === 'plan' ? SP.psel : null, onPlan = SP.tab === 'plan';
    var cur = cid ? sp.items.find(function (x) { return x.id === cid; }) : null;
    if (cur) {
      h = '<span class="sp-aname">' + (cur.lid ? '⧉ ' : '') + esc(itemName(cur)) + '</span>' +
        '<button type="button" data-pa="pos">' + esc(t('Position')) + '…</button>' +
        (cur.lid ? '' : '<button type="button" data-pa="mx" aria-pressed="' + !!cur.mx + '">⇆ ' + esc(t('Mirror')) + '</button>') +
        '<button type="button" data-pa="edit"><span class="sp-long">' + esc(t(cur.lid ? 'Edit composition' : 'Edit module')) + '</span><span class="sp-short">' + esc(t('Edit')) + '</span></button>' +
        (onPlan ? '<button type="button" data-pa="openw">' + esc(t('Open wall')) + '</button>' : '') +
        '<button type="button" class="dang" data-pa="rm">' + esc(t('Remove')) + '</button>' +
        '<button type="button" data-pa="unsel" aria-label="' + esc(t('Close')) + '">✕</button>';
    } else if (curWall() >= 0) {
      h = '<button type="button" class="sp-addb" data-pa="addm">+ ' + esc(t('Add module')) + '</button>' +
        '<button type="button" class="pri" data-pa="walldone">✓ ' + esc(t('Done with this wall')) + '</button>';
    }
    else if (SP.tab === 'plan') {
      if (SP.sketch || (SP.draw && !nWalls(sp))) { h = '<button type="button" data-pa="cancel">' + esc(t('Cancel')) + '</button>'; }
      else if (nWalls(sp)) {
        h = misfitNote(sp) +
          (!sp.closed && sp.pts.length > 2 && !SP.draw ? '<button type="button" class="pri" data-pa="close">' + esc(t('Close the room')) + '</button>' : '') +
          (SP.draw ? '<button type="button" class="pri" data-pa="stop">✓ ' + esc(t('Done')) + '</button>' : '') +
          '<button type="button" data-pa="again">' + esc(t('Draw again')) + '</button>' +
          '<button type="button" data-pa="dellast">' + esc(t('Delete the last wall')) + '</button>';
      }
    }
    box.innerHTML = h;
    box.style.display = h ? '' : 'none';
    peek(onPlan ? cur : null);
    box.querySelectorAll('[data-pa]').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-pa');
        if (a === 'walldone') { SP.tab = 'plan'; SP.sel = null; draw(); }
        else if (a === 'unsel') { if (onPlan) { SP.psel = null; drawPlan(); } else { SP.sel = null; drawWall(); } acts(); }
        else if (a === 'openw' && cur) { SP.tab = wallIx(sp, cur.wall); SP.sel = cur.id; SP.psel = null; draw(); }
        else if (a === 'pos' && cur) { posModal(cur); }
        else if (a === 'mx' && cur) { cur.mx = !cur.mx; done(); }
        else if (a === 'edit' && cur) { A.go('#/site/' + encodeURIComponent(SP.site.id) + (cur.lid ? '/compose/' + encodeURIComponent(cur.lid) : '/m/' + encodeURIComponent(cur.mid))); }
        else if (a === 'rm' && cur) { sp.items = sp.items.filter(function (x) { return x !== cur; }); SP.sel = null; SP.psel = null; done(); }
        else if (a === 'addm') { addMenu(); }
        else if (a === 'cancel' || a === 'stop') { SP.draw = false; SP.sketch = false; draw(); }
        else if (a === 'close') { closeRoom(); }
        else if (a === 'again') { startOver(); }
        else if (a === 'dellast') { removeLastWall(); }
      };
    });
  }
  // a small 3D picture of the module chosen on the plan (bottom right), to tell modules apart at a glance
  var PEEK = {};
  function peekShot(it) {
    var g = geo(it);
    if (!g || !P3D || !P3D.snapshot) { return null; }
    var parts = [], movers = [], places = {};
    g.mods.forEach(function (pc, k) {
      var grp = 'p' + k, pre = grp + ':';
      places[grp] = pc.place;
      pc.res.parts.forEach(function (q) { var c = Object.assign({}, q, { grp: grp }); if (q.mover) { c.mover = pre + q.mover; } parts.push(c); });
      (pc.res.movers || []).forEach(function (m) { movers.push(Object.assign({}, m, { id: pre + m.id, grp: grp })); });
    });
    try { return { url: P3D.snapshot(parts, A.matInfo, movers, { places: places, w: 440, h: 340 }), parts: parts }; } catch (e) { return null; }
  }
  function peek(it) {
    var box = document.getElementById('spPeek');
    if (!box) { return; }
    if (!it || !A.has3d()) { box.style.display = 'none'; box.innerHTML = ''; return; }
    var key = (it.lid || it.mid) + '|' + (it.mx ? 1 : 0), m = it.mid ? modOf(it.mid) : null;
    key += '|' + (m ? m.updated : JSON.stringify((layOf(it.lid) || {}).items));
    var show = function (url) {
      box.style.display = '';
      box.innerHTML = '<div class="sp-peek-t">' + (it.lid ? '⧉ ' : '') + esc(itemName(it)) + '</div>' + (url ? '<img alt="" src="' + url + '">' : '<span class="sp-peek-wait">…</span>');
    };
    if (PEEK[key]) { show(PEEK[key]); return; }
    show(null);
    setTimeout(function () {
      var r = peekShot(it);
      if (!r || !r.url) { box.style.display = 'none'; return; }
      PEEK[key] = r.url;
      if (SP.psel === it.id) { show(r.url); }
      // the materials: once their textures are in, the picture again with them
      var urls = [];
      r.parts.forEach(function (p) { var i = A.matInfo(p.mat); if (i && i.thumb && urls.indexOf(i.thumb) < 0 && P3D.texReady && !P3D.texReady(i.thumb)) { urls.push(i.thumb); } });
      if (urls.length && P3D.loadTex) {
        P3D.loadTex(urls, function () { var r2 = peekShot(it); if (r2 && r2.url) { PEEK[key] = r2.url; if (SP.psel === it.id) { show(r2.url); } } });
      }
    }, 20);
  }
  function addMenu() {
    var codes = A.codesOf(SP.site);
    A.menu(t('Add module'), SP.site.modules.filter(function (m) { return !m.comp; }).map(function (m) {
      return { label: (codes[m.id] ? codes[m.id] + ' · ' : '') + (m.params.name || t('Module')), icon: 'plus', run: function () { addItem(m.id); } };
    }).concat((SP.site.layouts || []).filter(function (l) { return l.items.length; }).map(function (l) {
      return { label: '⧉ ' + l.name + ' (' + t('composition') + ')', icon: 'layout', run: function () { addItem(null, l.id); } };
    })));
  }
  // touch screens: the window's number boxes use the app's own keypad, not the system keyboard
  function touchPad() { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
  function keypad(wrap, onOk) {
    var nums = [].slice.call(wrap.querySelectorAll('input[inputmode="decimal"]'));
    if (!touchPad() || !nums.length) { return false; }
    var cur = nums[0], fresh = true;
    var pick = function (inp) { nums.forEach(function (x) { x.classList.toggle('sp-kfocus', x === inp); }); cur = inp; fresh = true; };
    nums.forEach(function (inp) {
      inp.readOnly = true; inp.setAttribute('inputmode', 'none');
      inp.addEventListener('click', function (e) { e.preventDefault(); pick(inp); });
    });
    var pad = document.createElement('div');
    pad.className = 'sp-kpad';
    pad.innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map(function (k) {
      return '<button type="button" data-kk="' + k + '"' + (k === '⌫' ? ' aria-label="' + esc(t('Delete')) + '"' : '') + '>' + k + '</button>';
    }).join('');
    var foot = wrap.querySelector('.sp-mfoot');
    foot.parentNode.insertBefore(pad, foot);
    pad.addEventListener('click', function (e) {
      var b = e.target.closest('[data-kk]'); if (!b || !cur) { return; }
      var k = b.getAttribute('data-kk'), v = fresh ? '' : cur.value;
      fresh = false;
      if (k === '⌫') { v = v.slice(0, -1); } else if (k === '.') { if (v.indexOf('.') < 0) { v = (v || '0') + '.'; } } else { v = (v === '0' ? '' : v) + k; }
      cur.value = v;
      cur.dispatchEvent(new Event('input', { bubbles: true }));
    });
    pick(nums[0]);
    return true;
  }
  // a module's place on its wall, typed
  function posModal(it) {
    var old = document.querySelector('.sp-mwrap'); if (old) { old.remove(); }
    var uk = A.uk(), v = function (x) { return String(Math.round(x / uk * 10) / 10); };
    var wrap = document.createElement('div');
    wrap.className = 'sp-mwrap';
    wrap.innerHTML = '<div class="sp-modal" role="dialog"><h3>' + (it.lid ? '⧉ ' : '') + esc(itemName(it)) + '</h3>' +
      '<div class="sp-mrow"><label><span>' + esc(t('From the left')) + ' (' + esc(U()) + ')</span><input data-mf="x" inputmode="decimal" autocomplete="off" value="' + v(it.x) + '"></label>' +
      '<label><span>' + esc(t('Off the floor')) + ' (' + esc(U()) + ')</span><input data-mf="z" inputmode="decimal" autocomplete="off" value="' + v(it.z || 0) + '"></label></div>' +
      '<div class="sp-mfoot"><span class="grow"></span><button type="button" class="btn small" data-m="cancel">' + esc(t('Cancel')) + '</button>' +
      '<button type="button" class="btn small primary" data-m="ok">' + esc(t('Set')) + '</button></div></div>';
    document.body.appendChild(wrap);
    var kp = keypad(wrap);
    var ok = function () {
      var x = num(wrap.querySelector('[data-mf="x"]').value), z = num(wrap.querySelector('[data-mf="z"]').value);
      if (x != null) { it.x = Math.max(0, x); }
      if (z != null) { it.z = Math.max(0, z); }
      wrap.remove(); clampItems(); done();
    };
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap) { wrap.remove(); return; }
      var b = e.target.closest('[data-m]'); if (!b) { return; }
      if (b.getAttribute('data-m') === 'ok') { ok(); } else { wrap.remove(); }
    });
    wrap.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); ok(); } else if (e.key === 'Escape') { wrap.remove(); } });
    if (!kp) { setTimeout(function () { try { var f = wrap.querySelector('input'); f.focus(); f.select(); } catch (x) { /* ignore */ } }, 50); }
  }
  // a wall's settings in one window: its sizes and the way in to place modules
  function wallModal(i) {
    var sp = SP.sp, w = sp.walls[i];
    if (!w) { return; }
    var old = document.querySelector('.sp-mwrap'); if (old) { old.remove(); }
    var last = i === nWalls(sp) - 1, uk = A.uk(), v = function (x) { return String(Math.round(x / uk * 10) / 10); };
    var wrap = document.createElement('div');
    wrap.className = 'sp-mwrap';
    wrap.innerHTML = '<div class="sp-modal" role="dialog" aria-label="' + esc(w.name) + '"><h3>' + esc(w.name) + (w.fixed ? ' <small>✓ ' + esc(t('measured')) + '</small>' : '') + '</h3>' +
      '<label class="sp-mbig"><span>' + esc(t('Length')) + '</span><input data-mf="len" inputmode="decimal" autocomplete="off" value="' + v(lenOf(sp, i)) + '"><em>' + esc(U()) + '</em></label>' +
      '<div class="sp-mrow"><label><span>' + esc(t('Height')) + '</span><input data-mf="h" inputmode="decimal" autocomplete="off" value="' + v(w.h || 2600) + '"></label>' +
      '<label><span>' + esc(t('Thickness')) + '</span><input data-mf="t" inputmode="decimal" autocomplete="off" value="' + v(w.t || 150) + '"></label></div>' +
      '<label class="sp-mname"><span>' + esc(t('Name')) + '</span><input data-mf="name" autocomplete="off" value="' + esc(w.name) + '"></label>' +
      '<p class="meta-line">' + esc(t('The walls not measured yet adjust to keep the room closed.')) + '</p>' +
      '<button type="button" class="btn primary sp-mopen" data-m="open">' + esc(t('Open wall to add modules')) + ' →</button>' +
      '<div class="sp-mfoot">' + (last ? '<button type="button" class="btn small danger" data-m="del">' + esc(t('Delete this wall')) + '</button>' : '') +
      '<span class="grow"></span><button type="button" class="btn small" data-m="cancel">' + esc(t('Cancel')) + '</button>' +
      '<button type="button" class="btn small primary" data-m="ok">' + esc(t('Set')) + '</button></div></div>';
    document.body.appendChild(wrap);
    var kp = keypad(wrap);
    var get = function (k) { return wrap.querySelector('[data-mf="' + k + '"]'); };
    var close = function () { wrap.remove(); SP.sel = null; drawPlan(); };
    var apply = function () {
      var L1 = num(get('len').value), H1 = num(get('h').value), T1 = num(get('t').value), nm = get('name').value.trim();
      if (nm) { w.name = nm; }
      if (H1 != null && H1 > 0) { w.h = Math.max(300, H1); }
      if (T1 != null && T1 >= 0) { w.t = T1; }
      if (L1 != null && L1 > 0 && Math.abs(L1 - lenOf(sp, i)) > 0.5) { setLen(i, L1); }
      else if (L1 != null && L1 > 0 && !w.fixed && get('len').getAttribute('data-touched')) { w.fixed = true; w.len = lenOf(sp, i); }
    };
    get('len').addEventListener('input', function () { get('len').setAttribute('data-touched', '1'); });
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap) { close(); return; }
      var b = e.target.closest('[data-m]'); if (!b) { return; }
      var a = b.getAttribute('data-m');
      if (a === 'cancel') { close(); }
      else if (a === 'ok') { apply(); wrap.remove(); SP.sel = null; done(); }
      else if (a === 'open') { apply(); wrap.remove(); SP.tab = i; SP.sel = null; save(SP.site); draw(); }
      else if (a === 'del') { wrap.remove(); removeLastWall(); }
    });
    wrap.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); apply(); wrap.remove(); SP.sel = null; done(); }
      else if (e.key === 'Escape') { close(); }
    });
    if (!kp) { setTimeout(function () { try { get('len').focus(); get('len').select(); } catch (x) { /* ignore */ } }, 50); }
  }

  // ---- the plan: draw the walls
  var VB = null;
  function svgPt(e) {
    var svg = document.getElementById('spSvg'), pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    var q = pt.matrixTransform(svg.getScreenCTM().inverse());
    return [q.x, -q.y];
  }
  // svg units per screen pixel, so text keeps a steady size on big and small screens
  function perPx(vb) {
    var svg = document.getElementById('spSvg'), w = svg.clientWidth || 600, h = svg.clientHeight || 400;
    return Math.max(vb[2] / w, vb[3] / h);
  }
  function drawPlan() {
    var sp = SP.sp, svg = document.getElementById('spSvg'), p = sp.pts;
    var xs = p.map(function (q) { return q[0]; }), ys = p.map(function (q) { return q[1]; });
    if (!VB || !SP.draw) {   // while drawing, the view holds still under the finger
      var x0 = p.length ? Math.min.apply(0, xs) : 0, x1 = p.length ? Math.max.apply(0, xs) : 4000, y0 = p.length ? Math.min.apply(0, ys) : 0, y1 = p.length ? Math.max.apply(0, ys) : 3000;
      var w = Math.max(x1 - x0, 3000), hh = Math.max(y1 - y0, 2400), pad = Math.max(w, hh) * 0.18 + 400;
      VB = [(x0 + x1) / 2 - w / 2 - pad, -(y0 + y1) / 2 - hh / 2 - pad * 1.6, w + pad * 2, hh + pad * 2.6];   // more room above: the buttons sit there
    }
    var k = Math.min(Math.max(VB[2], VB[3]) / 100, perPx(VB) * 5.5), h = '';
    // a 500 mm grid
    var g0x = Math.floor(VB[0] / 500) * 500, g0y = Math.floor(VB[1] / 500) * 500;
    for (var gx = g0x; gx < VB[0] + VB[2]; gx += 500) { h += '<line x1="' + gx + '" y1="' + VB[1] + '" x2="' + gx + '" y2="' + (VB[1] + VB[3]) + '" class="sp-grid"/>'; }
    for (var gy = g0y; gy < VB[1] + VB[3]; gy += 500) { h += '<line x1="' + VB[0] + '" y1="' + gy + '" x2="' + (VB[0] + VB[2]) + '" y2="' + gy + '" class="sp-grid"/>'; }
    // the walls: their thickness outward, joined at the corners, hatched like a drawing's cut walls
    var hs = r1(k * 1.4);
    h += '<defs><pattern id="spHatch" patternUnits="userSpaceOnUse" width="' + hs + '" height="' + hs + '" patternTransform="rotate(45)">' +
      '<rect width="' + hs + '" height="' + hs + '" fill="#fff"/><line x1="0" y1="0" x2="0" y2="' + hs + '" stroke="#1d2a30" stroke-width="' + r1(k * 0.28) + '"/></pattern>' +
      '<pattern id="spHatchOn" patternUnits="userSpaceOnUse" width="' + hs + '" height="' + hs + '" patternTransform="rotate(45)">' +
      '<rect width="' + hs + '" height="' + hs + '" fill="#fdf3cf"/><line x1="0" y1="0" x2="0" y2="' + hs + '" stroke="#d9a900" stroke-width="' + r1(k * 0.36) + '"/></pattern></defs>';
    var OC = outerCorners(sp);
    for (var i = 0; i < nWalls(sp); i++) {
      var wv = wallView(sp, i), wl = sp.walls[i], tt = wl.t || 150, s0 = wv.p0, s1 = [s0[0] + wv.u[0] * wv.len, s0[1] + wv.u[1] * wv.len];
      var o = function (q, d) { return [q[0] - wv.nin[0] * d, q[1] - wv.nin[1] * d]; };
      var ia = i, ib = (i + 1) % p.length, poly = [p[ia], p[ib], OC[ib][i] || o(s1, tt), OC[ia][i] || o(s0, tt)];
      h += '<polygon class="sp-wall' + (SP.sel === i ? ' on' : '') + '" data-wall="' + i + '" points="' + poly.map(function (q) { return r1(q[0]) + ',' + r1(-q[1]); }).join(' ') + '"/>';
      var off = -(tt + k * 3.2), mx = (s0[0] + s1[0]) / 2 + wv.nin[0] * off, my = (s0[1] + s1[1]) / 2 + wv.nin[1] * off;   // outside the wall, clear of the modules
      var ang = -Math.atan2(wv.u[1], wv.u[0]) * 180 / Math.PI;   // along the wall, never upside down
      if (ang > 90) { ang -= 180; } else if (ang < -90) { ang += 180; }
      h += '<text class="sp-lbl" x="' + r1(mx) + '" y="' + r1(-my) + '" font-size="' + r1(k * 2.6) + '" dominant-baseline="middle" transform="rotate(' + r1(ang) + ' ' + r1(mx) + ' ' + r1(-my) + ')">' + esc(wl.name) + ' · ' + (wl.guess && !wl.fixed ? '≈' : '') + esc(L(Math.round(wv.len))) + (wl.fixed ? ' ✓' : '') + '</text>';
    }
    // what stands against them
    (sp.items || []).forEach(function (it) {
      var f = footPoly(sp, it);
      if (!f) { return; }
      h += '<polygon class="sp-foot' + (SP.psel === it.id ? ' on' : '') + '" data-fitem="' + esc(it.id) + '" points="' + f.map(function (q) { return r1(q[0]) + ',' + r1(-q[1]); }).join(' ') + '"/>';
      var lb = footLabel(sp, it, k);
      if (lb) { h += '<text class="sp-flab" data-flab="' + esc(it.id) + '" x="' + lb.x + '" y="' + lb.y + '" font-size="' + lb.fs + '" dominant-baseline="middle" transform="' + lb.tr + '">' + esc(lb.txt) + '</text>'; }
    });
    p.forEach(function (q, j) {
      h += '<g data-corner="' + j + '"><circle class="sp-chit" cx="' + r1(q[0]) + '" cy="' + r1(-q[1]) + '" r="' + r1(k * 3.2) + '"/>' +
        '<circle class="sp-corner' + (j === 0 && SP.draw && p.length > 2 && !sp.closed ? ' first' : '') + (SP.selC === j ? ' on' : '') + '" cx="' + r1(q[0]) + '" cy="' + r1(-q[1]) + '" r="' + r1(k * 1.3) + '"/></g>';
    });
    if (SP.draw && SP.hover && p.length) {
      var l = p[p.length - 1];
      h += '<line class="sp-rubber" x1="' + r1(l[0]) + '" y1="' + r1(-l[1]) + '" x2="' + r1(SP.hover[0]) + '" y2="' + r1(-SP.hover[1]) + '" stroke-width="' + r1(k * 0.8) + '"/>' +
        '<text class="sp-lbl" x="' + r1(SP.hover[0]) + '" y="' + r1(-SP.hover[1] - k * 3) + '" font-size="' + r1(k * 2.6) + '">' + esc(L(Math.hypot(SP.hover[0] - l[0], SP.hover[1] - l[1]))) + '</text>';
    }
    svg.setAttribute('viewBox', VB.map(r1).join(' '));
    svg.innerHTML = h;
    var stroke = null, line = null;
    svg.onpointerdown = function (e) {
      var fi = !SP.sketch && !SP.draw && e.target.closest('[data-fitem]');
      if (fi) {
        var it0 = sp.items.find(function (x) { return x.id === fi.getAttribute('data-fitem'); }), wi0 = it0 ? wallIx(sp, it0.wall) : -1;
        if (!it0 || wi0 < 0) { return; }
        var q0 = svgPt(e), wv0 = wallView(sp, wi0);
        SP.fdrag = { it: it0, off: (q0[0] - wv0.p0[0]) * wv0.u[0] + (q0[1] - wv0.p0[1]) * wv0.u[1] - it0.x, moved: false, x0: q0 };
        try { svg.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
        e.preventDefault();
        return;
      }
      if (!SP.sketch) { return; }
      e.preventDefault();
      try { svg.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      stroke = [svgPt(e)];
      line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      line.setAttribute('class', 'sp-ink'); line.setAttribute('stroke-width', r1(k * 0.9));
      svg.appendChild(line);
    };
    svg.onpointermove = function (e) {
      if (SP.fdrag) { planDrag(svgPt(e)); return; }
      if (SP.sketch) {
        if (!stroke) { return; }
        var q = svgPt(e), l = stroke[stroke.length - 1];
        if (Math.hypot(q[0] - l[0], q[1] - l[1]) > perPx(VB) * 3) { stroke.push(q); line.setAttribute('points', stroke.map(function (z) { return r1(z[0]) + ',' + r1(-z[1]); }).join(' ')); }
        return;
      }
      if (!SP.draw || !sp.pts.length || sp.closed) { return; }
      SP.hover = snap(svgPt(e)); drawPlan();
    };
    svg.onpointerup = svg.onpointercancel = function () {
      if (SP.fdrag) {
        var fd = SP.fdrag; SP.fdrag = null; SP.justSketched = Date.now();
        if (fd.moved) { save(SP.site); drawPlan(); shareKick(); return; }
        SP.psel = SP.psel === fd.it.id ? null : fd.it.id; drawPlan(); acts(); return;   // a tap chooses it here, on the plan
      }
      if (!SP.sketch || !stroke) { return; }
      var st = stroke; stroke = null;
      SP.justSketched = Date.now();
      if (!fromSketch(sp, st)) { if (line) { line.remove(); } A.toast(t('Draw a longer line around the room.')); return; }
      SP.sketch = false; VB = null; done();
    };
    svg.onpointerleave = function () { if (SP.hover) { SP.hover = null; drawPlan(); } };
    svg.onclick = function (e) {
      if (SP.sketch || (SP.justSketched && Date.now() - SP.justSketched < 400)) { return; }
      if (SP.draw && !sp.closed) { addCorner(svgPt(e)); return; }
      var c = e.target.closest('[data-corner]'), w = e.target.closest('[data-wall]');
      if (SP.psel) { SP.psel = null; acts(); }
      SP.selC = c && cornerOk(sp, Number(c.getAttribute('data-corner'))) ? Number(c.getAttribute('data-corner')) : null;
      SP.sel = SP.selC == null && w ? Number(w.getAttribute('data-wall')) : null;
      drawPlan(); panel();
      // the number pad straight away: type the real size and the room adjusts
      if (SP.sel != null) {
        wallModal(SP.sel);
      } else if (SP.selC != null) {
        var ci = SP.selC;
        A.openPad({ label: t('Corner') + ' ' + (ci + 1) + ' · ' + t('Inside angle'), value: Math.round(angleAt(sp, ci) * 10) / 10, unit: '°', done: function (v) { if (v > 0) { setAngle(sp, ci, v); done(); } } });
      }
    };
  }
  // straight walls: the next corner keeps the longer of the two directions, on a 10 mm step
  function snap(q) {
    var p = SP.sp.pts;
    if (!p.length) { return [Math.round(q[0] / 50) * 50, Math.round(q[1] / 50) * 50]; }
    var l = p[p.length - 1], dx = q[0] - l[0], dy = q[1] - l[1];
    if (p.length > 2 && Math.hypot(q[0] - p[0][0], q[1] - p[0][1]) < Math.max(VB[2], VB[3]) / 30) { return p[0].slice(); }
    var c = Math.abs(dx) >= Math.abs(dy) ? [l[0] + Math.round(dx / 10) * 10, l[1]] : [l[0], l[1] + Math.round(dy / 10) * 10];
    // …and in line with an earlier corner when it is close to it (so the room closes square)
    var free = Math.abs(dx) >= Math.abs(dy) ? 0 : 1, tol = Math.max(VB[2], VB[3]) / 40;
    p.forEach(function (o) { if (Math.abs(c[free] - o[free]) < tol) { c[free] = o[free]; } });
    return c;
  }
  function addCorner(q) {
    var sp = SP.sp, p = sp.pts, c = snap(q);
    if (p.length && Math.hypot(c[0] - p[p.length - 1][0], c[1] - p[p.length - 1][1]) < 50) { return; }
    if (p.length > 2 && c[0] === p[0][0] && c[1] === p[0][1]) {
      // square the last corner to the first one, so the closing wall is straight too
      var l = p[p.length - 1], pv = p[p.length - 2];
      if (l[0] !== p[0][0] && l[1] !== p[0][1]) { if (l[0] === pv[0]) { l[1] = p[0][1]; } else { l[0] = p[0][0]; } }
      sp.closed = true; sp.walls.push(newWall(sp)); SP.draw = false; SP.hover = null; done(); return; }
    p.push(c);
    if (p.length > 1) { sp.walls.push(newWall(sp)); }
    done();
  }
  // ---- walls as edges: direction + length; a typed size keeps the room closed
  function edges(sp) {
    var E = [];
    for (var i = 0; i < nWalls(sp); i++) { var g = seg(sp, i), l = Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]) || 1; E.push({ u: [(g[1][0] - g[0][0]) / l, (g[1][1] - g[0][1]) / l], l: l }); }
    return E;
  }
  function rebuild(sp, E) {
    var p = [sp.pts[0].slice()], n = sp.closed ? E.length - 1 : E.length;
    for (var j = 0; j < n; j++) { var q = p[p.length - 1]; p.push([r1(q[0] + E[j].u[0] * E[j].l), r1(q[1] + E[j].u[1] * E[j].l)]); }
    sp.pts = p;
  }
  // the smallest length changes of the free walls (their angles kept) that close the room
  function closeUp(E, free) {
    var rx = 0, ry = 0, a = 0, b = 0, c = 0;
    E.forEach(function (e) { rx += e.u[0] * e.l; ry += e.u[1] * e.l; });
    free.forEach(function (j) { var u = E[j].u; a += u[0] * u[0]; b += u[0] * u[1]; c += u[1] * u[1]; });
    var eps = (a + c) * 1e-9 + 1e-12; a += eps; c += eps;
    var det = a * c - b * b;
    if (!free.length || Math.abs(det) < 1e-15) { return; }
    var lx = (-c * rx + b * ry) / det, ly = (b * rx - a * ry) / det;
    free.forEach(function (j) { var u = E[j].u; E[j].l = Math.max(50, E[j].l + u[0] * lx + u[1] * ly); });
  }
  function freeOf(sp, skip) { var f = []; sp.walls.forEach(function (w, j) { if (j !== skip && !w.fixed) { f.push(j); } }); return f; }
  // a hand sketch → straight walls: fewer points, near-90°/45° corners made exact, closed when it ends where it began
  function fromSketch(sp, st) {
    var tol = Math.max(VB[2], VB[3]) / 28, total = 0;
    for (var i = 1; i < st.length; i++) { total += Math.hypot(st[i][0] - st[i - 1][0], st[i][1] - st[i - 1][1]); }
    if (st.length < 3 || total < tol * 4) { return false; }
    var xs = st.map(function (z) { return z[0]; }), ys = st.map(function (z) { return z[1]; });
    var size = Math.max(Math.max.apply(0, xs) - Math.min.apply(0, xs), Math.max.apply(0, ys) - Math.min.apply(0, ys));
    var closed = Math.hypot(st[0][0] - st[st.length - 1][0], st[0][1] - st[st.length - 1][1]) < Math.max(tol * 3, size * 0.22);
    var p = rdp(st, tol);
    if (closed) { p[p.length - 1] = p[0].slice(); }
    var q = [p[0]];   // corners too close together become one
    for (var j = 1; j < p.length; j++) { var l = q[q.length - 1]; if (Math.hypot(p[j][0] - l[0], p[j][1] - l[1]) > tol) { q.push(p[j]); } else if (j === p.length - 1 && closed) { q[q.length - 1] = p[j]; } }
    if (closed) { q.pop(); }
    var changed = true;   // nearly straight corners go away
    while (changed && q.length > (closed ? 3 : 2)) {
      changed = false;
      for (var k = closed ? 0 : 1; k < (closed ? q.length : q.length - 1); k++) {
        var a = q[(k - 1 + q.length) % q.length], b = q[k], c = q[(k + 1) % q.length];
        if (Math.abs(turnOf([b[0] - a[0], b[1] - a[1]], [c[0] - b[0], c[1] - b[1]])) < 14) { q.splice(k, 1); changed = true; break; }
      }
    }
    if (q.length < (closed ? 3 : 2)) { return false; }
    var n = closed ? q.length : q.length - 1, E = [];
    for (var e = 0; e < n; e++) {
      var s0 = q[e], s1 = q[(e + 1) % q.length], dx = s1[0] - s0[0], dy = s1[1] - s0[1], ang = Math.atan2(dy, dx) * 180 / Math.PI;
      var sn = Math.round(ang / 45) * 45; ang = Math.abs(ang - sn) < 11 ? sn : Math.round(ang / 5) * 5;
      var rad = ang * Math.PI / 180, u = [Math.cos(rad), Math.sin(rad)];
      E.push({ u: u, l: Math.max(100, Math.round((dx * u[0] + dy * u[1]) / 10) * 10) });
    }
    sp.items = []; sp.walls = []; sp.closed = closed;
    sp.pts = [[Math.round(q[0][0] / 50) * 50, Math.round(q[0][1] / 50) * 50]];
    if (closed) { closeUp(E, E.map(function (x, i2) { return i2; })); }
    rebuild(sp, E);
    sp.pts = sp.pts.map(function (z) { return [Math.round(z[0] / 10) * 10, Math.round(z[1] / 10) * 10]; });   // round corners keep square walls square
    for (var w = 0; w < E.length; w++) { var nw = newWall(sp); nw.guess = true; sp.walls.push(nw); }
    return true;
  }
  function rdp(p, eps) {
    if (p.length < 3) { return p.slice(); }
    var a = p[0], b = p[p.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L0 = Math.hypot(dx, dy), best = -1, bi = 0;
    for (var i = 1; i < p.length - 1; i++) {
      var d = L0 ? Math.abs(dy * p[i][0] - dx * p[i][1] + b[0] * a[1] - b[1] * a[0]) / L0 : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]);
      if (d > best) { best = d; bi = i; }
    }
    if (best <= eps) { return [a, b]; }
    return rdp(p.slice(0, bi + 1), eps).slice(0, -1).concat(rdp(p.slice(bi), eps));
  }
  function turnOf(u, v) { return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI; }
  var SHAPES = {
    rect: [[0, 0], [3600, 0], [3600, 3000], [0, 3000]],
    l: [[0, 0], [3600, 0], [3600, 1600], [1800, 1600], [1800, 3000], [0, 3000]],
    u: [[0, 0], [3600, 0], [3600, 3000], [2600, 3000], [2600, 1400], [1000, 1400], [1000, 3000], [0, 3000]]
  };
  function fromShape(sp, k) {
    sp.items = []; sp.walls = []; sp.closed = true;
    sp.pts = SHAPES[k].map(function (q) { return q.slice(); });
    for (var w = 0; w < sp.pts.length; w++) { var nw = newWall(sp); nw.guess = true; sp.walls.push(nw); }
  }
  // a corner's inside angle (closed rooms: every corner; open: the ones between two walls)
  // the outer corner of each wall end: where the outer faces of two walls meet (mitred), else straight out
  function outerCorners(sp) {
    var p = sp.pts, n = nWalls(sp), out = p.map(function () { return {}; }), sg = area(sp) >= 0 ? 1 : -1;
    if (!sp.closed && n) {   // an open room: which side is inside comes from the shape it would make if closed
      var a2 = 0; for (var z = 0; z < p.length; z++) { var q0 = p[z], q1 = p[(z + 1) % p.length]; a2 += q0[0] * q1[1] - q1[0] * q0[1]; } sg = a2 >= 0 ? 1 : -1;
    }
    var W = [];
    for (var i = 0; i < n; i++) {
      var g = seg(sp, i), l = Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]) || 1, u = [(g[1][0] - g[0][0]) / l, (g[1][1] - g[0][1]) / l];
      var t2 = sp.walls[i] ? (sp.walls[i].t || 150) : 150, nv = [u[1] * sg * t2, -u[0] * sg * t2];
      W.push({ u: u, nv: nv, t: t2 });
      out[i][i] = [g[0][0] + nv[0], g[0][1] + nv[1]];
      out[(i + 1) % p.length][i] = [g[1][0] + nv[0], g[1][1] + nv[1]];
    }
    for (var j = 0; j < p.length; j++) {
      var ai = j - 1, bi = j;
      if (sp.closed) { ai = (j - 1 + n) % n; } else if (j === 0 || j === p.length - 1) { continue; }
      var A0 = W[ai], B0 = W[bi]; if (!A0 || !B0) { continue; }
      var pa = [p[j][0] + A0.nv[0], p[j][1] + A0.nv[1]], pb = [p[j][0] + B0.nv[0], p[j][1] + B0.nv[1]];
      var den = A0.u[0] * B0.u[1] - A0.u[1] * B0.u[0];
      if (Math.abs(den) < 1e-6) { continue; }
      var tt = ((pb[0] - pa[0]) * B0.u[1] - (pb[1] - pa[1]) * B0.u[0]) / den, X = [pa[0] + A0.u[0] * tt, pa[1] + A0.u[1] * tt];
      if (Math.hypot(X[0] - p[j][0], X[1] - p[j][1]) > Math.max(A0.t, B0.t) * 4) { continue; }   // very sharp corner: no long spike
      out[j][ai] = X; out[j][bi] = X;
    }
    return out;
  }
  // a module dragged on the plan: it slides along the nearest wall (its back against it)
  function planDrag(q) {
    var sp = SP.sp, fd = SP.fdrag, it = fd.it;
    if (!fd.moved && Math.hypot(q[0] - fd.x0[0], q[1] - fd.x0[1]) < perPx(VB) * 8) { return; }
    var best = -1, bd = 1e18;
    for (var i = 0; i < nWalls(sp); i++) {
      var g = seg(sp, i), dx = g[1][0] - g[0][0], dy = g[1][1] - g[0][1], l2 = dx * dx + dy * dy || 1;
      var tt = Math.max(0, Math.min(1, ((q[0] - g[0][0]) * dx + (q[1] - g[0][1]) * dy) / l2));
      var d = Math.hypot(q[0] - g[0][0] - dx * tt, q[1] - g[0][1] - dy * tt);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) { return; }
    if (sp.walls[best].id !== it.wall) { var b0 = boxOf(it); fd.off = (b0.x1 - b0.x0) / 2; it.wall = sp.walls[best].id; }
    var wv = wallView(sp, best), b = boxOf(it), w = b.x1 - b.x0, W = wv.len, tol = Math.max(VB[2], VB[3]) / 80;
    var x = (q[0] - wv.p0[0]) * wv.u[0] + (q[1] - wv.p0[1]) * wv.u[1] - fd.off;
    var xs = [0, W - w];
    sp.items.forEach(function (o) { if (o !== it && o.wall === it.wall && Math.abs((o.z || 0) - (it.z || 0)) < 1) { var ob = boxOf(o); xs.push(o.x + ob.x1 - ob.x0, o.x - w); } });
    xs.forEach(function (v) { if (Math.abs(x - v) < tol) { x = v; } });
    it.x = r1(Math.max(0, Math.min(W - w, x)));
    fd.moved = true;
    var el = document.querySelector('#spSvg [data-fitem="' + it.id + '"]'), f = footPoly(sp, it);   // only its outline moves
    if (el && f) {
      el.setAttribute('points', f.map(function (z) { return r1(z[0]) + ',' + r1(-z[1]); }).join(' '));
      var tx = document.querySelector('#spSvg [data-flab="' + it.id + '"]'), lb = footLabel(sp, it, Math.min(Math.max(VB[2], VB[3]) / 100, perPx(VB) * 5.5));
      if (tx && lb) { tx.setAttribute('x', lb.x); tx.setAttribute('y', lb.y); tx.setAttribute('font-size', lb.fs); tx.setAttribute('transform', lb.tr); tx.textContent = lb.txt; }
    } else { drawPlan(); }
  }
  // the name (or code) inside a module's outline on the plan, along its wall, never upside down
  function footLabel(sp, it, k) {
    var o = placeOf(sp, it);
    if (!o) { return null; }
    var b = o.b, wv = wallView(sp, wallIx(sp, it.wall)), w = b.x1 - b.x0, d = b.y1 - b.y0;
    var c = [o.place.x + 0, o.place.y + 0], mid = rotXY(o.place.rz, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    c = [c[0] + mid[0], c[1] + mid[1]];
    var codes = SP.codes || (SP.codes = A.codesOf(SP.site)), code = it.lid ? '⧉' : (codes[it.mid] || ''), name = itemName(it);
    var fs = Math.min(k * 2.1, d * 0.42), full = (it.lid ? '⧉ ' : (code ? code + ' · ' : '')) + name, txt = full;
    if (full.length * fs * 0.62 > w * 0.92) { txt = it.lid ? '⧉ ' + name : (code || name); }
    if (txt.length * fs * 0.62 > w * 0.92) { fs = Math.max(k * 0.9, w * 0.92 / (txt.length * 0.62)); }
    var ang = -wv.rz; if (ang > 90) { ang -= 180; } else if (ang < -90) { ang += 180; }
    return { x: r1(c[0]), y: r1(-c[1]), fs: r1(fs), txt: txt, tr: 'rotate(' + r1(ang) + ' ' + r1(c[0]) + ' ' + r1(-c[1]) + ')' };
  }
  function closeRoom() {
    var sp = SP.sp;
    if (sp.closed || sp.pts.length < 3) { return; }
    sp.closed = true; var nw = newWall(sp); nw.guess = true; sp.walls.push(nw);
    // the new wall straight (near-square or 45° made exact); the walls not measured yet take up the difference
    var E = edges(sp), e = E[E.length - 1], ang = Math.atan2(e.u[1], e.u[0]) * 180 / Math.PI, sn = Math.round(ang / 45) * 45;
    if (Math.abs(ang - sn) < 11 && Math.abs(ang - sn) > 0.01) {
      var rad = sn * Math.PI / 180; e.u = [Math.cos(rad), Math.sin(rad)];
      closeUp(E, freeOf(sp, -1)); rebuild(sp, E);
      sp.pts = sp.pts.map(function (z) { return [Math.round(z[0] / 10) * 10, Math.round(z[1] / 10) * 10]; });
    }
    clampItems();
    SP.draw = false; SP.sel = null; SP.selC = null; done();
  }
  function cornerOk(sp, k) { return sp.closed ? nWalls(sp) > 2 : k > 0 && k < sp.pts.length - 1; }
  function angleAt(sp, k) {
    var E = edges(sp), n = E.length, a = E[(k - 1 + n) % n], b = E[k % n], tr = turnOf(a.u, b.u);
    return sp.closed && area(sp) < 0 ? 180 + tr : 180 - tr;
  }
  function setAngle(sp, k, v) {
    if (!(v > 5 && v < 355)) { return; }
    var E = edges(sp), n = E.length, cw = sp.closed && area(sp) < 0;
    var d = ((cw ? v - 180 : 180 - v) - turnOf(E[(k - 1 + n) % n].u, E[k % n].u)) * Math.PI / 180, c = Math.cos(d), s2 = Math.sin(d);
    var last = sp.closed ? k : n - 1;   // closed room: only the wall after the corner turns (an angled wall); open: everything after it
    for (var j = k; j <= last; j++) { var u = E[j].u; E[j].u = [u[0] * c - u[1] * s2, u[0] * s2 + u[1] * c]; }
    if (sp.closed) { closeUp(E, freeOf(sp, -1)); }
    rebuild(sp, E); clampItems();
  }
  // measured walls that the others could not keep (the room does not close with those numbers)
  function misfits(sp) {
    var out = [];
    sp.walls.forEach(function (w, j) { if (w.fixed && w.len && j < nWalls(sp) && Math.abs(lenOf(sp, j) - w.len) > 2) { out.push(w.name + ': ' + L(lenOf(sp, j)) + ' ≠ ' + L(w.len)); } });
    return out;
  }
  function newWall(sp) { return { id: A.uid(), name: t('Wall') + ' ' + (sp.walls.length + 1), h: 2600, t: 150 }; }
  function done() { save(SP.site); draw(); shareKick(); }
  // a wall's length typed: the corners after it move along with it
  function setLen(i, v) {
    var sp = SP.sp, s = seg(sp, i), L0 = lenOf(sp, i);
    if (!v || v < 50 || !L0) { return; }
    sp.walls[i].fixed = true; sp.walls[i].len = v;
    if (sp.closed) {   // the room stays closed: the walls not measured yet take up the difference
      var E = edges(sp); E[i].l = v; closeUp(E, freeOf(sp, i)); rebuild(sp, E); clampItems(); return;
    }
    var u = [(s[1][0] - s[0][0]) / L0, (s[1][1] - s[0][1]) / L0], d = v - L0;
    for (var j = i + 1; j < sp.pts.length; j++) { sp.pts[j] = [r1(sp.pts[j][0] + u[0] * d), r1(sp.pts[j][1] + u[1] * d)]; }
    clampItems();
  }
  function clampItems() {
    var sp = SP.sp;
    sp.items.forEach(function (it) {
      var i = wallIx(sp, it.wall), g = geo(it);
      if (i < 0 || !g) { return; }
      var b = g.b, w = b.x1 - b.x0;
      it.x = Math.max(0, Math.min(it.x, lenOf(sp, i) - w));
    });
  }
  function removeLastWall() {
    var sp = SP.sp, w = sp.walls.pop();
    if (!w) { return; }
    if (sp.closed) { sp.closed = false; } else { sp.pts.pop(); }
    if (sp.pts.length === 1 && !sp.walls.length) { sp.pts = []; }
    SP.selC = null;
    sp.items = sp.items.filter(function (it) { return it.wall !== w.id; });
    SP.sel = null;
    done();
  }

  // ---- the start: a shape, a sketch, or corner by corner
  function shapeIcon(k) {
    return '<svg viewBox="-300 -3300 4200 3600" aria-hidden="true"><polygon points="' + SHAPES[k].map(function (q) { return q[0] + ',' + (-q[1]); }).join(' ') + '"/></svg>';
  }
  function start() {
    var box = document.getElementById('spStart'), sp = SP.sp;
    var on = SP.tab === 'plan' && !nWalls(sp) && !SP.draw && !SP.sketch;
    box.style.display = on ? '' : 'none';
    if (!on) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="sp-start-in"><h3>' + esc(t('Start with a shape')) + '</h3><div class="sp-shapes">' +
      [['rect', 'Rectangle'], ['l', 'L-shaped'], ['u', 'U-shaped']].map(function (x) { return '<button type="button" data-shape="' + x[0] + '">' + shapeIcon(x[0]) + '<span>' + esc(t(x[1])) + '</span></button>'; }).join('') +
      '</div><h3>' + esc(t('Or draw your own')) + '</h3>' +
      '<button type="button" class="btn primary" data-go="sketch">✎ ' + esc(t('Sketch by hand')) + '</button>' +
      '<button type="button" class="btn" data-go="corners">' + esc(t('Tap the corners')) + '</button>' +
      '<p class="meta-line">' + esc(t('Then tap each wall and type its real length; the room adjusts.')) + '</p></div>';
    box.querySelectorAll('[data-shape]').forEach(function (b) { b.onclick = function () { fromShape(sp, b.getAttribute('data-shape')); VB = null; done(); }; });
    box.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { if (b.getAttribute('data-go') === 'sketch') { SP.sketch = true; } else { SP.draw = true; } VB = null; draw(); }; });
  }
  function startOver() {
    var sp = SP.sp;
    A.menu(t('Draw the room again?'), [{ label: t('Delete the walls and start again'), icon: 'trash', danger: true, run: function () {
      sp.pts = []; sp.walls = []; sp.items = []; sp.closed = false; SP.sel = null; SP.selC = null; SP.draw = false; SP.sketch = false; VB = null; done();
    } }]);
  }

  // ---- a wall: the modules along it
  var WV = null;
  function wallItems(i) { var id = SP.sp.walls[i].id; return SP.sp.items.filter(function (it) { return it.wall === id; }); }
  function drawWall() {
    var sp = SP.sp, i = curWall(), svg = document.getElementById('spSvg');
    if (i < 0 || i >= nWalls(sp)) { SP.tab = 'plan'; draw(); return; }
    var W = lenOf(sp, i), H = sp.walls[i].h || 2600, k = Math.max(W, H) / 100, R = window.PPReports;
    WV = [-k * 8, -H - k * 16, W + k * 16, H + k * 38];   // room above for the buttons on the drawing
    var kf = Math.min(k, perPx(WV) * 5.5);   // text size
    var h = '<rect class="sp-wallbg" x="0" y="' + (-H) + '" width="' + r1(W) + '" height="' + r1(H) + '"/>' +
      '<line class="sp-floor" x1="' + r1(-k * 6) + '" y1="0" x2="' + r1(W + k * 6) + '" y2="0"/>';
    var codes = SP.codes || (SP.codes = A.codesOf(SP.site));
    wallItems(i).forEach(function (it) {
      var gg = geo(it);
      if (!gg) { return; }
      var b = gg.b, polys = '', labels = '';
      // farthest pieces first, so the nearer ones cover them
      gg.mods.slice().sort(function (a, c) { return c.place.y - a.place.y; }).forEach(function (pc) {
        var ox = it.x - b.x0 + pc.place.x, oz = (it.z || 0) - b.z0 + pc.place.z, rz = ((Math.round(pc.place.rz) % 360) + 360) % 360, q = bbOf(pc.res);
        if (rz) {   // a piece turned inside the composition: its outline seen from the front
          var xs = [[q.x0, q.y0], [q.x1, q.y0], [q.x0, q.y1], [q.x1, q.y1]].map(function (c) { return rotXY(rz, c[0], c[1])[0]; });
          var a0 = Math.min.apply(0, xs), a1 = Math.max.apply(0, xs);
          polys += '<rect x="' + r1(ox + a0) + '" y="' + r1(-(oz + q.z1)) + '" width="' + r1(a1 - a0) + '" height="' + r1(q.z1 - q.z0) + '" fill="#e6dfcf"/>';
        } else {
          pc.res.parts.slice().sort(function (a, c) { return (box(c).y0 - box(a).y0); }).forEach(function (p) {
            if (p.deco) { return; }
            var g = null;
            try { g = R.frontPoly(p); } catch (e) { g = null; }
            if (!g) { return; }
            var mi = A.matInfo(p.mat) || {};
            polys += '<polygon points="' + g.map(function (z) { return r1(z[0] + ox) + ',' + r1(-(z[1] + oz)) + ''; }).join(' ') + '" fill="' + (p.role === 'hardware' ? '#9aa4a8' : (mi.avg || mi.color || '#ece7db')) + '"/>';
          });
        }
        if (it.lid && codes[pc.mid]) {
          var cx = ox + (rz ? 0 : (q.x0 + q.x1) / 2), cz = oz + (q.z0 + q.z1) / 2;
          labels += '<text class="sp-code sp-subcode" x="' + r1(cx) + '" y="' + r1(-cz) + '" font-size="' + r1(kf * 1.9) + '">' + esc(codes[pc.mid]) + '</text>';
        }
      });
      var W2 = b.x1 - b.x0, H2 = b.z1 - b.z0, top = -(it.z || 0) - H2;
      h += '<g class="sp-item' + (it.lid ? ' sp-comp' : '') + (SP.sel === it.id ? ' on' : '') + '" data-item="' + esc(it.id) + '">' + polys + labels +
        '<rect class="sp-hit" x="' + r1(it.x) + '" y="' + r1(top) + '" width="' + r1(W2) + '" height="' + r1(H2) + '"/>' +
        (it.lid ? '<text class="sp-code sp-cname" x="' + r1(it.x + W2 / 2) + '" y="' + r1(top - kf * 1.2) + '" font-size="' + r1(kf * 2.2) + '">⧉ ' + esc(itemName(it)) + '</text>'
          : '<text class="sp-code" x="' + r1(it.x + W2 / 2) + '" y="' + r1(-(it.z || 0) - H2 / 2) + '" font-size="' + r1(kf * 2.4) + '">' + esc(codes[it.mid] || '') + '</text>') + '</g>';
    });
    // sizes under the floor: each module, then the wall
    var row = wallItems(i).map(function (it) { var b = boxOf(it); return [it.x, it.x + b.x1 - b.x0]; }).sort(function (a, c) { return a[0] - c[0]; });
    var dim = function (a, c, y, txt) {
      return '<line class="sp-dim" x1="' + r1(a) + '" y1="' + r1(y) + '" x2="' + r1(c) + '" y2="' + r1(y) + '"/>' +
        '<line class="sp-dim" x1="' + r1(a) + '" y1="' + r1(y - k) + '" x2="' + r1(a) + '" y2="' + r1(y + k) + '"/><line class="sp-dim" x1="' + r1(c) + '" y1="' + r1(y - k) + '" x2="' + r1(c) + '" y2="' + r1(y + k) + '"/>' +
        '<text class="sp-dtx" x="' + r1((a + c) / 2) + '" y="' + r1(y - k * 0.8) + '" font-size="' + r1(kf * 2.2) + '">' + esc(txt) + '</text>';
    };
    row.forEach(function (q) { h += dim(q[0], q[1], k * 5, L(q[1] - q[0])); });
    h += dim(0, W, k * 11, L(W)) + '<text class="sp-dtx" x="' + r1(-k * 3) + '" y="' + r1(-H / 2) + '" font-size="' + r1(kf * 2.2) + '" transform="rotate(-90 ' + r1(-k * 3) + ' ' + r1(-H / 2) + ')">' + esc(L(H)) + '</text>';
    svg.setAttribute('viewBox', WV.map(r1).join(' '));
    svg.innerHTML = h;
    svg.onpointermove = null; svg.onpointerleave = null; svg.onclick = null;
    wireDrag(svg, i);
  }
  function box(p) {
    if (p.shape === 'cyl') { return { y0: (p.center || [0, 0])[1] - (p.r || 0) }; }
    if (!p.pts) { return { y0: 0 }; }
    if (p.axis === 'y') { return { y0: p.pos }; }
    var k = p.axis === 'x' ? 0 : 1;
    return { y0: Math.min.apply(0, p.pts.map(function (q) { return q[k]; })) };
  }
  // dragging a module along the wall: the drag lives outside the drawing (redraws used to forget it), and while
  // the finger moves only the dragged group is shifted (no full redraw), so it follows the finger smoothly
  var WD = null;
  function wireDrag(svg, i) {
    svg.onpointerdown = function (e) {
      var g = e.target.closest('[data-item]');
      if (!g) { if (SP.sel) { SP.sel = null; drawWall(); panel(); acts(); } return; }
      var it = SP.sp.items.find(function (x) { return x.id === g.getAttribute('data-item'); });
      if (!it) { return; }
      var q = svgPt(e), b = boxOf(it), W = lenOf(SP.sp, i), H = SP.sp.walls[i].h || 2600;
      var xs = [0, W - (b.x1 - b.x0)], zs = [0];
      wallItems(i).forEach(function (o) {
        if (o === it) { return; }
        var ob = boxOf(o), ow = ob.x1 - ob.x0, oh = ob.z1 - ob.z0;
        xs.push(o.x + ow, o.x - (b.x1 - b.x0), o.x); zs.push((o.z || 0) + oh, (o.z || 0) - (b.z1 - b.z0));
      });
      WD = { it: it, g: g, x0: it.x, z0: it.z || 0, px: q[0], pz: q[1], w: b.x1 - b.x0, h: b.z1 - b.z0, W: W, H: H, xs: xs, zs: zs, tol: Math.max(W, H) / 60, moved: false, pid: e.pointerId };
      try { svg.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      e.preventDefault();
    };
    svg.onpointermove = function (e) {
      if (!WD) { return; }
      var q = svgPt(e), dx = q[0] - WD.px, dz = q[1] - WD.pz;
      if (!WD.moved && Math.hypot(dx, dz) < WD.tol / 2) { return; }
      if (!WD.moved) { WD.moved = true; SP.sel = WD.it.id; WD.g.classList.add('on'); }
      var x = WD.x0 + dx, z = Math.max(0, WD.z0 + dz);
      WD.xs.forEach(function (v) { if (Math.abs(x - v) < WD.tol) { x = v; } });
      WD.zs.forEach(function (v) { if (v >= 0 && Math.abs(z - v) < WD.tol) { z = v; } });
      x = Math.max(0, Math.min(WD.W - WD.w, x)); z = Math.max(0, Math.min(WD.H - WD.h, z));
      WD.it.x = r1(x); WD.it.z = r1(z);
      WD.g.setAttribute('transform', 'translate(' + r1(x - WD.x0) + ' ' + r1(-(z - WD.z0)) + ')');
    };
    svg.onpointerup = svg.onpointercancel = function () {
      if (!WD) { return; }
      var d = WD; WD = null;
      if (d.moved) { save(SP.site); shareKick(); } else { SP.sel = d.it.id; }   // a tap chooses it
      drawWall(); panel(); acts();
    };
  }
  // put a module on the open wall: on the floor, after the last one (or where it fits)
  function addItem(mid, lid) {
    var sp = SP.sp, i = curWall();
    if (i < 0) { return; }
    var it = lid ? { id: A.uid(), lid: lid, wall: sp.walls[i].id, x: 0, z: 0 } : { id: A.uid(), mid: mid, wall: sp.walls[i].id, x: 0, z: 0 };
    var g = geo(it);
    if (!g) { A.toast(t(lid ? 'This composition has no modules yet.' : 'This module cannot be built.')); return; }
    var b = g.b, w = b.x1 - b.x0, W = lenOf(sp, i), end = 0;
    wallItems(i).forEach(function (o) { if ((o.z || 0) < 1) { var ob = boxOf(o); end = Math.max(end, o.x + ob.x1 - ob.x0); } });
    if (end + w > W + 0.5) { A.toast(t('It does not fit on the floor of this wall: placed at its end; move it where it goes.')); end = Math.max(0, W - w); }
    it.x = r1(end);
    sp.items.push(it);
    SP.sel = null;   // added: ready for the next one (tap it to move or change it)
    save(SP.site);
    draw();
  }

  // ---- the 3D view: the whole room (its walls see-through)
  // the room for 3D, a share link or a render: every module where it stands (walls optional)
  function roomModel(withWalls) {
    var sp = SP.sp, parts = [], movers = [], places = {};
    // the walls: their plan outline (joined at the corners like the plan) raised to each wall's height
    var OC = withWalls ? outerCorners(sp) : null;
    for (var i = 0; withWalls && i < nWalls(sp); i++) {
      var wl = sp.walls[i], g0 = seg(sp, i), ia = i, ib = (i + 1) % sp.pts.length, g = 'wall' + i;
      var oa = OC[ia][i], ob = OC[ib][i];
      if (!oa || !ob) { continue; }
      var quad = [g0[0], g0[1], ob, oa];
      // a counter-clockwise outline for the 3D shape
      var ar = 0; for (var q = 0; q < 4; q++) { var A0 = quad[q], B0 = quad[(q + 1) % 4]; ar += A0[0] * B0[1] - B0[0] * A0[1]; }
      if (ar < 0) { quad.reverse(); }
      places[g] = { x: 0, y: 0, z: 0, rz: 0 };
      parts.push({ name: wl.name, role: 'wall', mat: '__wall', axis: 'z', pts: quad.map(function (z) { return [r1(z[0]), r1(z[1])]; }), pos: 0, thk: wl.h || 2600, grp: g, cut: false });
    }
    sp.items.forEach(function (it) {
      var o = placeOf(sp, it);
      if (!o) { return; }
      o.g.mods.forEach(function (pc, k) {
        var grp = it.id + '#' + k, pre = grp + ':', w = rotXY(o.place.rz, pc.place.x, pc.place.y);
        places[grp] = { x: o.place.x + w[0], y: o.place.y + w[1], z: o.place.z + pc.place.z, rz: o.place.rz + pc.place.rz };
        pc.res.parts.forEach(function (q) { var c = Object.assign({}, q, { grp: grp }); if (q.mover) { c.mover = pre + q.mover; } parts.push(c); });
        (pc.res.movers || []).forEach(function (m) { movers.push(Object.assign({}, m, { id: pre + m.id, grp: grp })); });
      });
    });
    return { parts: parts, movers: movers, places: places };
  }
  function roomDims() {
    var sp = SP.sp, xs = sp.pts.map(function (q) { return q[0]; }), ys = sp.pts.map(function (q) { return q[1]; });
    var h = sp.walls.reduce(function (a, w) { return Math.max(a, w.h || 2600); }, 0);
    return xs.length ? { w: Math.max.apply(0, xs) - Math.min.apply(0, xs), h: h, d: Math.max.apply(0, ys) - Math.min.apply(0, ys) } : null;
  }
  function shareTarget() { return 's:' + SP.sp.id; }
  function shareTitle() { return SP.sp.name + ' · ' + SP.site.name; }
  function shareData() { var m = roomModel(true); m.dims = roomDims(); return m; }   // the client's link: the room, its walls see-through, and the furniture
  function shareKick() { if (A.shareRefresh && SP.site.shares && SP.site.shares[shareTarget()]) { A.shareRefresh(SP.site, shareTarget(), shareTitle(), shareData); } }
  function wallMats(n) { return n === '__wall' ? { color: '#d9d4ca', alpha: 0.28 } : n === '__wallR' ? { color: '#f1eee8', alpha: 1 } : A.matInfo(n); }
  function renderWalls() {
    var sp = SP.sp, m = roomModel(true), cp = P3D.viewPos ? P3D.viewPos() : null, sg = 1;
    var a2 = 0; for (var z = 0; z < sp.pts.length; z++) { var q0 = sp.pts[z], q1 = sp.pts[(z + 1) % sp.pts.length]; a2 += q0[0] * q1[1] - q1[0] * q0[1]; } sg = a2 >= 0 ? 1 : -1;
    m.parts = m.parts.filter(function (p) {
      if (p.role !== 'wall') { return true; }
      var i = Number(String(p.grp).replace('wall', '')), g = seg(sp, i), dx = g[1][0] - g[0][0], dy = g[1][1] - g[0][1], l = Math.hypot(dx, dy) || 1;
      var out = [dy / l * sg, -dx / l * sg];   // the wall's outer side
      if (cp && (cp[0] - g[0][0]) * out[0] + (cp[1] - g[0][1]) * out[1] > 0) { return false; }   // the camera is outside it: it would hide the room
      p.mat = '__wallR';
      return true;
    });
    P3D.update(m.parts, wallMats, m.movers, m.places);
  }
  function draw3d() {
    if (!A.has3d()) { return; }
    var m = roomModel(true), parts = m.parts, movers = m.movers, places = m.places;
    var mats = wallMats;
    P3D.setGroupDrag(null); P3D.setGroupMenu(null);
    P3D.update(parts, mats, movers, places);
    requestAnimationFrame(function () { P3D.resize(); P3D.reset('iso'); });
  }

  // ---- the left list (modules to place) and the right panel
  function pick() {
    var box = document.getElementById('spPick'), i = curWall();
    box.classList.toggle('sp-off', i < 0);   // plan and 3D: no side list (its hint is in the note under the view)
    if (i < 0) { box.innerHTML = ''; return; }
    var s = SP.site, codes = A.codesOf(s), on = {};
    SP.sp.items.forEach(function (it) { var k = it.lid || it.mid; on[k] = (on[k] || 0) + 1; });
    var lays = (s.layouts || []).filter(function (l) { return l.items.length; });
    var mods = s.modules.filter(function (m) { return !m.comp; }).sort(A.codeSort(codes));
    box.innerHTML = '<h3 class="cpick-h">' + esc(t('Project modules')) + '</h3>' + mods.map(function (m) {
      return '<button type="button" class="cpick-row" data-addm="' + esc(m.id) + '"><span class="code">' + esc(codes[m.id] || '?') + '</span>' +
        '<span class="grow"><b>' + esc(m.params.name || t('Module')) + '</b><small>' + esc(A.dimsOf(m.params)) + '</small>' +
        (on[m.id] ? '<span class="cpick-n">' + on[m.id] + ' ' + esc(t('in this space')) + '</span>' : '') + '</span><span class="cpick-plus">+</span></button>';
    }).join('') +
      (lays.length ? '<h3 class="cpick-h">' + esc(t('Project compositions')) + '</h3>' + lays.map(function (l) {
        return '<button type="button" class="cpick-row" data-addl="' + esc(l.id) + '"><span class="code sp-lcode">⧉</span>' +
          '<span class="grow"><b>' + esc(l.name) + '</b><small>' + esc(l.items.length + ' ' + t(l.items.length === 1 ? 'module' : 'modules')) + ' · ' + esc(t('linked')) + '</small>' +
          (on[l.id] ? '<span class="cpick-n">' + on[l.id] + ' ' + esc(t('in this space')) + '</span>' : '') + '</span><span class="cpick-plus">+</span></button>';
      }).join('') : '') +
      '<p class="meta-line">' + esc(t('Tap a module or a composition to put it on this wall, on the floor after the others. Drag it where it goes; it snaps to the wall\u2019s ends, the floor and the other modules. A composition stays linked: change it in Composition and it changes here.')) + '</p>';
    box.querySelectorAll('[data-addm]').forEach(function (b) { b.onclick = function () { addItem(b.getAttribute('data-addm')); }; });
    box.querySelectorAll('[data-addl]').forEach(function (b) { b.onclick = function () { addItem(null, b.getAttribute('data-addl')); }; });
  }
  function panel() {
    var box = document.getElementById('spPanel'), sp = SP.sp, i = curWall(), h = '', idle = false;
    if (SP.tab === 'plan' && false) {
      var w = sp.walls[SP.sel], last = SP.sel === nWalls(sp) - 1, closing = false;
      h = '<h3 class="sp-ph">' + esc(w.name) + '</h3>' +
        row(t('Name'), '<input class="text-in" data-wf="name" value="' + esc(w.name) + '">') +
        row(t('Length'), closing ? '<b>' + esc(L(lenOf(sp, SP.sel))) + '</b>' : '<input class="text-in num" data-wf="len" inputmode="decimal" value="' + esc(String(r1(lenOf(sp, SP.sel) / A.uk()))) + '">') +
        row(t('Height'), '<input class="text-in num" data-wf="h" inputmode="decimal" value="' + esc(String(r1((w.h || 2600) / A.uk()))) + '">') +
        row(t('Thickness'), '<input class="text-in num" data-wf="t" inputmode="decimal" value="' + esc(String(r1((w.t || 150) / A.uk()))) + '">') +
        '<div class="crow"><button type="button" class="btn small primary" data-act="open" style="flex:1">' + esc(t('Open wall')) + '</button></div>' +
        (last ? '<div class="crow"><button type="button" class="btn small danger" data-act="dellast" style="flex:1">' + esc(t('Delete this wall')) + '</button></div>' : '') +
        (w.fixed ? '<p class="meta-line">✓ ' + esc(t('Measured. The walls not measured yet adjust to keep the room closed.')) + '</p>' : '') + misfitNote(sp);
    } else if (SP.tab === 'plan' && false) {
      h = '<h3 class="sp-ph">' + esc(t('Corner')) + ' ' + (SP.selC + 1) + '</h3>' +
        row(t('Inside angle'), '<input class="text-in num" data-cf="ang" inputmode="decimal" value="' + esc(String(Math.round(angleAt(sp, SP.selC) * 10) / 10)) + '"><span class="sp-unit">°</span>') +
        '<p class="meta-line">' + esc(t('The walls after this corner turn; the ones not measured yet adjust.')) + '</p>' + misfitNote(sp);
    } else if (i >= 0) {
      idle = true; h = '';   // a wall: its buttons are on the drawing (acts)
    } else if (i >= 0 && SP.sel) {
      var it = sp.items.find(function (x) { return x.id === SP.sel; }), m = it && (it.lid ? layOf(it.lid) : modOf(it.mid));
      if (!it || !m) { SP.sel = null; return panel(); }
      h = '<h3 class="sp-ph">' + (it.lid ? '⧉ ' : '') + esc(itemName(it)) + '</h3>' + (it.lid ? '<p class="meta-line">' + esc(t('Composition, linked: change it in Composition and it changes here.')) + '</p>' : '') +
        row(t('From the left'), '<input class="text-in num" data-if="x" inputmode="decimal" value="' + esc(String(r1(it.x / A.uk()))) + '">') +
        row(t('Off the floor'), '<input class="text-in num" data-if="z" inputmode="decimal" value="' + esc(String(r1((it.z || 0) / A.uk()))) + '">') +
        (it.lid ? '' : '<div class="crow"><button type="button" class="btn small" data-act="mx" aria-pressed="' + !!it.mx + '" style="flex:1">' + esc(t('Mirror left ↔ right')) + '</button></div>') +
        '<div class="crow"><button type="button" class="btn small" data-act="edit" style="flex:1">' + esc(t(it.lid ? 'Edit composition' : 'Edit module')) + '</button>' +
        '<button type="button" class="btn small danger" data-act="rm" style="flex:1">' + esc(t('Remove from the wall')) + '</button></div>' +
        '<div class="crow sp-addm"><button type="button" class="btn small primary" data-act="addm" style="flex:1">+ ' + esc(t('Add module')) + '</button></div>';
    } else if (i >= 0) {
      idle = true;
      h = '<div class="crow"><button type="button" class="btn small primary" data-act="addm" style="flex:1">+ ' + esc(t('Add module')) + '</button></div>';
    } else if (SP.tab === 'plan') {
      idle = true; h = '';   // the plan's buttons are on the drawing (acts)
    } else { idle = true; }
    box.innerHTML = h;
    box.classList.toggle('idle', idle);
    box.classList.toggle('sp-none', !h);
    box.querySelectorAll('[data-wf]').forEach(function (inp) {
      inp.onchange = function () {
        var k = inp.getAttribute('data-wf'), w = sp.walls[SP.sel];
        if (k === 'name') { w.name = inp.value.trim() || w.name; }
        else { var v = num(inp.value); if (v == null) { return; } if (k === 'len') { setLen(SP.sel, v); } else if (k === 'h') { w.h = Math.max(300, v); } else { w.t = Math.max(0, v); } }
        done();
      };
    });
    box.querySelectorAll('[data-cf]').forEach(function (inp) {
      inp.onchange = function () { var v = parseFloat(String(inp.value).replace(',', '.')); if (!isFinite(v)) { return; } setAngle(sp, SP.selC, v); done(); };
    });
    var fx = SP.focus && box.querySelector(SP.focus === 'len' ? '[data-wf="len"]' : '[data-cf]');
    if (fx) { SP.focus = null; setTimeout(function () { try { fx.focus(); fx.select(); } catch (x) { /* ignore */ } }, 60); }
    box.querySelectorAll('[data-if]').forEach(function (inp) {
      inp.onchange = function () {
        var it = sp.items.find(function (x) { return x.id === SP.sel; }), v = num(inp.value);
        if (!it || v == null) { return; }
        it[inp.getAttribute('data-if')] = Math.max(0, v); clampItems(); done();
      };
    });
    box.querySelectorAll('[data-act]').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-act'), it = sp.items.find(function (x) { return x.id === SP.sel; });
        if (a === 'open') { SP.tab = SP.sel; SP.sel = null; draw(); }
        else if (a === 'dellast') { removeLastWall(); }
        else if (a === 'draw') { SP.draw = !SP.draw; draw(); }
        else if (a === 'cancel') { SP.draw = false; SP.sketch = false; draw(); }
        else if (a === 'again') { startOver(); }
        else if (a === 'close') { closeRoom(); }
        else if (a === 'mx' && it) { it.mx = !it.mx; done(); }
        else if (a === 'edit' && it) { A.go('#/site/' + encodeURIComponent(SP.site.id) + (it.lid ? '/compose/' + encodeURIComponent(it.lid) : '/m/' + encodeURIComponent(it.mid))); }
        else if (a === 'rm' && it) { sp.items = sp.items.filter(function (x) { return x !== it; }); SP.sel = null; done(); }
        else if (a === 'addm') { addMenu(); }
        else if (false) {
          var codes = A.codesOf(SP.site);
          A.menu(t('Add module'), SP.site.modules.filter(function (m) { return !m.comp; }).map(function (m) {
            return { label: (codes[m.id] ? codes[m.id] + ' · ' : '') + (m.params.name || t('Module')), icon: 'plus', run: function () { addItem(m.id); } };
          }).concat((SP.site.layouts || []).filter(function (l) { return l.items.length; }).map(function (l) {
            return { label: '⧉ ' + l.name + ' (' + t('composition') + ')', icon: 'layout', run: function () { addItem(null, l.id); } };
          })));
        }
      };
    });
  }
  function misfitNote(sp) {
    var m = misfits(sp);
    return m.length ? '<p class="sp-warn">' + esc(t('The room does not close with these measurements:')) + ' ' + esc(m.join(' · ')) + '</p>' : '';
  }
  function row(label, ctl) { return '<div class="frow-f sp-row"><span class="flbl">' + esc(label) + '</span>' + ctl + '</div>'; }

  window.PPSpaces = { list: list, render: render, countLine: null, shareData: function () { return SP && SP.sp ? shareData() : null; } };
})();

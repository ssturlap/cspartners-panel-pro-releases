/* CSPARTNERS PANEL PRO — 3D module preview (three.js r149, bundled in ui/vendor).
 *
 * Coordinates are the builder's millimetres: x = width (left → right),
 * y = depth (front y = 0 → back), z = up. The viewer stands at −y.
 *
 * Navigation follows SketchUp:
 *   middle-drag orbit (always around the centre of the module or composition) · Shift + middle-drag pan · wheel zoom toward that centre ·
 *   double-click middle = centre on point · O / H / Z pick the left-drag tool ·
 *   Shift+Z zoom extents · Esc back to orbit. Left-drag orbits by default
 *   (trackpads); Shift + left-drag pans.
 */
(function () {
  'use strict';
  var T = window.THREE;
  // speed: how fast the mouse turns and zooms the view (1 = the plugin's; PanelPro Web sets it slower)
  var P3D = { ok: !!T, speed: { orbit: 1, zoom: 1 } };
  window.P3D = P3D;
  if (!T) { return; }

  var host, renderer, scene, persp, ortho, root, lightDir;
  var target = new T.Vector3(), useOrtho = false, orthoHalf = 500;
  var dirty = true, hover = false, leftTool = 'orbit', drag = null, skipUp = false;
  var matCache = {}, texCache = {};
  var FOV = 35;
  var bbox = new T.Box3();
  var hasView = false;
  // doors / drawers: id → { data, group, f (0 closed … 1 open), anim }
  var MOV = {}, soft = true;
  var OPEN_MS = 450, CLOSE_MS = 750, QUICK_MS = 350;

  // ------------------------------------------------------------------ setup
  P3D.init = function (el) {
    host = el;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });   // alpha: a photo can show behind (renders)
    } catch (e) { P3D.ok = false; return false; }
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.setClearColor(0xffffff, clearA);
    host.appendChild(renderer.domElement);
    scene = new T.Scene();
    persp = new T.PerspectiveCamera(FOV, 1, 1, 100000);
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, -100000, 100000);
    persp.up.set(0, 0, 1); ortho.up.set(0, 0, 1);
    scene.add(new T.HemisphereLight(0xffffff, 0xb9b2a6, 0.75));
    lightDir = new T.DirectionalLight(0xffffff, 0.55);
    lightDir.position.set(-0.6, -1, 1.3);
    scene.add(lightDir);
    root = new T.Group();
    scene.add(root);
    wire(renderer.domElement);
    P3D.resize();
    loop();
    return true;
  };

  // ------------------------------------------------------------------ AI renders
  // A photo of the room behind the 3D view (url or null): the background goes see-through and the
  // photo fills the view (CSS cover, centred) so the furniture can be placed on it.
  var backdrop = null;
  // The view's own background: 1 = white (default), 0 = see-through (the page's background shows).
  var clearA = 1;
  P3D.setClear = function (a) { clearA = a; if (renderer) { renderer.setClearColor(0xffffff, backdrop ? 0 : clearA); dirty = true; } };
  P3D.setBackdrop = function (url) {
    backdrop = url || null;
    if (!renderer || !host) { return; }
    host.style.backgroundImage = backdrop ? 'url("' + backdrop + '")' : '';
    host.style.backgroundSize = backdrop ? 'cover' : '';
    host.style.backgroundPosition = backdrop ? 'center' : '';
    renderer.setClearColor(0xffffff, backdrop ? 0 : clearA);
    dirty = true;
  };
  // The view as it is now (same camera, no dimension lines), w px wide: a canvas. transparent:
  // the background left see-through (to lay over a photo).
  P3D.capture = function (opts) {
    opts = opts || {};
    if (!renderer || !host) { return null; }
    var hw = host.clientWidth || 300, hh = host.clientHeight || 200;
    var w = Math.round(opts.w || 1600), h = Math.round(w * hh / hw);
    var r;
    try { r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return null; }
    r.setPixelRatio(1); r.setSize(w, h, false); r.setClearColor(0xffffff, opts.transparent ? 0 : 1);
    var c = cam().clone();
    if (c.isPerspectiveCamera) { c.aspect = w / h; } else { syncOrtho(); c = ortho.clone(); }
    c.updateProjectionMatrix();
    var dv = dimsGroup ? dimsGroup.visible : null;
    if (dimsGroup) { dimsGroup.visible = false; }
    r.render(scene, c);
    if (dimsGroup) { dimsGroup.visible = dv; }
    var out = document.createElement('canvas');
    out.width = w; out.height = h;
    out.getContext('2d').drawImage(r.domElement, 0, 0);
    r.dispose();
    return out;
  };

  // where the camera stands (model coordinates, z up): Spaces leave out the walls between it and the room in renders
  P3D.viewPos = function () { var c = cam(); return c ? [c.position.x, c.position.y, c.position.z] : null; };

  P3D.resize = function () {
    if (!renderer || !host) { return; }
    var w = host.clientWidth || 300, h = host.clientHeight || 200;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px';
    renderer.domElement.style.height = h + 'px';
    persp.aspect = w / h;
    persp.updateProjectionMatrix();
    sizeLabels();
    dirty = true;
  };

  function cam() { return useOrtho ? ortho : persp; }

  function syncOrtho() {
    var w = host.clientWidth || 300, h = host.clientHeight || 200, a = w / h;
    ortho.left = -orthoHalf * a; ortho.right = orthoHalf * a; ortho.top = orthoHalf; ortho.bottom = -orthoHalf;
    ortho.position.copy(persp.position);
    ortho.quaternion.copy(persp.quaternion);
    ortho.updateProjectionMatrix();
  }

  function loop() {
    requestAnimationFrame(loop);
    if (animate()) { dirty = true; }
    if (!dirty || !renderer) { return; }
    dirty = false;
    // the camera went round to another side: move the dimension lines to the sides now in view
    if (dimsGroup && dimsSide().join(',') !== dimsKey) { buildDims(); }
    persp.lookAt(target);
    if (useOrtho) { syncOrtho(); }
    renderer.render(scene, cam());
  }

  // ------------------------------------------------------------------ materials
  function hashColor(name) {
    var h = 7;
    for (var i = 0; i < name.length; i++) { h = (h * 31 + name.charCodeAt(i)) % 16777216; }
    return 'rgb(' + (120 + h % 120) + ',' + (120 + Math.floor(h / 256) % 120) + ',' + (120 + Math.floor(h / 65536) % 120) + ')';
  }

  // info: { color, alpha, thumb, tex_w, tex_h } or null
  function material(name, info) {
    var key = name + '|' + (info ? [info.color, info.alpha, info.thumb ? info.thumb.length : 0, info.tex_w].join(',') : '');
    if (matCache[key]) { return matCache[key]; }
    var m = new T.MeshLambertMaterial({ color: info ? info.color : hashColor(name), side: T.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    if (name === 'PanelPro Glass' && (!info || info.alpha >= 1)) { info = { color: info ? info.color : '#8c643e', alpha: 0.45 }; m.color.set(info.color); }
    if (info && info.alpha < 1) { m.transparent = true; m.opacity = Math.max(0.15, info.alpha); m.depthWrite = false; }
    if (info && info.thumb && info.tex_w) {
      var tex = texCache[info.thumb];
      if (!tex) {
        tex = new T.TextureLoader().load(info.thumb, function () { dirty = true; });
        tex.wrapS = tex.wrapT = T.RepeatWrapping;
        texCache[info.thumb] = tex;
      }
      m.map = tex;
      m.color.set(0xffffff);
      m.userData.texmm = [info.tex_w, info.tex_h || info.tex_w];
    }
    matCache[key] = m;
    return m;
  }

  // ------------------------------------------------------------------ diagnostic view
  // Flat colours by kind of part (no textures), to see how the pieces sit against each other.
  // Hardware and the mattress keep their own look. [key, colour, legend label]
  var diagOn = false, lastUpdate = null, legendEl = null;
  var DIAG = {
    deco: ['#e53935', 'Decorative / fronts'], ledge: ['#00bcd4', 'Top ledge'], support: ['#d63bd6', 'Ledge supports'],
    inner: ['#f4e04d', 'Inner rails / bands'], nailer: ['#2ecc40', 'Nailers'], beam: ['#8c8c8c', 'Centre beam'],
    leg: ['#3044ff', 'Legs'], cleg: ['#ff66d9', 'Centre legs'], deck: ['#e3c99b', 'Slats / deck / cross beams'],
    base: ['#555b60', 'Base / toe kick'], head: ['#ff8c1a', 'Headboard'], side: ['#ffcc33', 'Sides / partitions'],
    hz: ['#4da6ff', 'Bottom / top / stretchers'], back: ['#b0b0b0', 'Back'], shelf: ['#7ed6a5', 'Shelves'],
    drawer: ['#ffb74d', 'Drawer boxes'], frame: ['#8d6e63', 'Face frame'], top: ['#00bcd4', 'Decorative top']
  };
  function diagKey(p) {
    var n = String(p.name || '');
    if (p.role === 'hardware' || p.shape === 'cyl' || p.deco) { return null; }
    if (n === 'Headboard') { return 'head'; }
    if (n === 'Ledge') { return 'ledge'; }
    if (n === 'Ledge support') { return 'support'; }
    if (n === 'Side rail' || n === 'End rail') { return 'inner'; }
    if (n === 'Nailer' || n === 'Centre nailer') { return 'nailer'; }
    if (n === 'Centre beam') { return 'beam'; }
    if (n === 'Leg') { return 'leg'; }
    if (n === 'Centre leg') { return 'cleg'; }
    if (/^(Slat|Deck|Cross beam|Bearer)$/.test(n)) { return 'deck'; }
    if (n === 'Top (solid)') { return 'top'; }
    if (p.role === 'base' || /^Base /.test(n)) { return 'base'; }
    if (p.role === 'front' || p.role === 'skin' || n === 'Skirt' || n === 'Head band') { return 'deco'; }
    if (p.role === 'back') { return 'back'; }
    if (p.role === 'drawer') { return 'drawer'; }
    if (p.role === 'frame') { return 'frame'; }
    if (p.role === 'shelf' || /shelf/i.test(n)) { return 'shelf'; }
    if (/^(Bottom|Top|Front stretcher|Rear stretcher|Plinth rail|Kick frame side)$/.test(n)) { return 'hz'; }
    return 'side';
  }
  function diagClass(p) { var k = diagKey(p); return k ? [k, DIAG[k][0], DIAG[k][1]] : null; }
  function diagLegend(used) {
    if (!host) { return; }
    if (!legendEl) {
      legendEl = document.createElement('div');
      legendEl.className = 'p3d-legend';
      legendEl.style.cssText = 'position:absolute;left:8px;top:8px;z-index:2;font:600 11px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;' +
        'color:#26343a;background:rgba(255,255,255,.9);padding:6px 9px;border-radius:8px;pointer-events:none;max-width:60%;';
      if (getComputedStyle(host).position === 'static') { host.style.position = 'relative'; }
      host.appendChild(legendEl);
    }
    var keys = Object.keys(DIAG).filter(function (k) { return used && used[k]; });
    var tr = function (x) { return window.I18N && window.I18N.t ? window.I18N.t(x) : x; };
    legendEl.innerHTML = keys.map(function (k) {
      return '<div style="display:flex;align-items:center;gap:6px"><i style="width:11px;height:11px;border-radius:2px;border:1px solid rgba(0,0,0,.35);background:' + DIAG[k][0] + '"></i>' + tr(DIAG[k][1]) + '</div>';
    }).join('');
    legendEl.style.display = diagOn && keys.length ? '' : 'none';
  }
  // Diagnostic view on / off (redraws with the last parts)
  P3D.setDiag = function (on) {
    diagOn = !!on;
    if (renderer && lastUpdate) { P3D.update.apply(null, lastUpdate); } else if (legendEl) { legendEl.style.display = 'none'; }
  };
  P3D.diagOn = function () { return diagOn; };

  // ------------------------------------------------------------------ geometry
  function to3(axis, w, u, v) {
    if (axis === 'x') { return [w, u, v]; }
    if (axis === 'y') { return [u, w, v]; }
    return [u, v, w];
  }
  var PLANE = { x: ['y', 'z'], y: ['x', 'z'], z: ['x', 'y'] };

  function prismGeometry(p, texmm) {
    var a = p.axis, w0 = p.pos, w1 = p.pos + p.thk, pts = p.pts, n = pts.length;
    var pos = [], uv = [];
    var tu = texmm ? texmm[0] : 1000, tv = texmm ? texmm[1] : 1000;
    var grainIsV = PLANE[a][1] === p.grain;
    function capUV(q) { return grainIsV ? [q[1] / tu, q[0] / tv] : [q[0] / tu, q[1] / tv]; }
    var contour = pts.map(function (q) { return new T.Vector2(q[0], q[1]); });
    var tris = T.ShapeUtils.triangulateShape(contour, []);
    [[w0, true], [w1, false]].forEach(function (cap) {
      tris.forEach(function (t) {
        var idx = cap[1] ? [t[0], t[2], t[1]] : t;
        idx.forEach(function (i) { pos.push.apply(pos, to3(a, cap[0], pts[i][0], pts[i][1])); uv.push.apply(uv, capUV(pts[i])); });
      });
    });
    var s = 0;
    for (var i = 0; i < n; i++) {
      var A = pts[i], B = pts[(i + 1) % n];
      var len = Math.sqrt((B[0] - A[0]) * (B[0] - A[0]) + (B[1] - A[1]) * (B[1] - A[1]));
      var quad = [[A, w0, s], [B, w0, s + len], [B, w1, s + len], [A, w1, s]];
      [0, 1, 2, 0, 2, 3].forEach(function (k) {
        var q = quad[k];
        pos.push.apply(pos, to3(a, q[1], q[0][0], q[0][1]));
        uv.push(q[2] / tu, (q[1] - w0) / tv);
      });
      s += len;
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (p.rz && p.rc) {              // a part turned about the vertical through rc (clothes hangers)
      g.translate(-p.rc[0], -p.rc[1], 0); g.rotateZ(T.MathUtils.degToRad(p.rz)); g.translate(p.rc[0], p.rc[1], 0);
    }
    g.computeVertexNormals();
    return g;
  }

  function cylGeometry(p) {
    var g = new T.CylinderGeometry(p.r, p.r, p.len, 18);
    if (p.axis === 'z') { g.rotateX(Math.PI / 2); }
    else if (p.axis === 'x') { g.rotateZ(-Math.PI / 2); }
    var c = p.center, h = p.len / 2;
    var off = p.axis === 'x' ? [h, 0, 0] : p.axis === 'y' ? [0, h, 0] : [0, 0, h];
    g.translate(c[0] + off[0], c[1] + off[1], c[2] + off[2]);
    return g;
  }

  // ------------------------------------------------------------------ doors & drawers
  function easeOpen(t) { return 1 - Math.pow(1 - t, 3); }
  function easeSoft(t) { // steady, then the damper settles the last ~12 %
    if (t < 0.65) { return 0.88 * (t / 0.65); }
    var s = (t - 0.65) / 0.35;
    return 0.88 + 0.12 * (1 - Math.pow(1 - s, 4));
  }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function place(m) {
    var d = m.data, g = m.group, f = m.f;
    g.matrixAutoUpdate = false;
    if (d.kind === 'drawer') {
      g.matrix.makeTranslation(0, -(d.travel || 0) * f, 0);
    } else {
      var p = d.pivot || [0, 0, 0];
      var ax = d.axis === 'x' ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1);
      var r = new T.Matrix4().makeRotationAxis(ax, T.MathUtils.degToRad(d.angle * f));
      g.matrix.makeTranslation(p[0], p[1], p[2]).multiply(r).multiply(new T.Matrix4().makeTranslation(-p[0], -p[1], -p[2]));
    }
    g.matrixWorldNeedsUpdate = true;
  }

  // returns true while something is moving
  function animate() {
    var now = performance.now(), busy = false;
    Object.keys(MOV).forEach(function (id) {
      var m = MOV[id], a = m.anim;
      if (!a) { return; }
      if (now < a.t0) { busy = true; return; }   // waiting for its turn
      var t = Math.min(1, (now - a.t0) / a.ms);
      var e = a.to > a.from ? easeOpen(t) : (a.soft ? easeSoft(t) : easeInOut(t));
      m.f = a.from + (a.to - a.from) * e;
      place(m);
      if (t >= 1) { m.anim = null; m.f = a.to; } else { busy = true; }
    });
    return busy;
  }

  // delay (ms): start later than now — used to run several one after another.
  function moveTo(m, to, delay) {
    var from = m.f;
    if (Math.abs(from - to) < 1e-6 && !m.anim) { return 0; }
    var opening = to > from;
    var ms = opening ? OPEN_MS : (soft ? CLOSE_MS : QUICK_MS);
    m.anim = { from: from, to: to, t0: performance.now() + (delay || 0), soft: !opening && soft, ms: ms };
    return ms;
  }

  // Drawers top to bottom, doors left to right; each starts a quarter of the way into the one before.
  function moveAll(list, to) {
    ['drawer', 'door'].forEach(function (kind) {
      var mine = list.filter(function (m) { return m.data.kind === kind; });
      mine.sort(function (a, b) {
        var p = a.data.at || [0, 0], q = b.data.at || [0, 0];
        return kind === 'drawer' ? (q[1] - p[1]) || (p[0] - q[0]) : (p[0] - q[0]) || (q[1] - p[1]);
      });
      var delay = 0;
      mine.forEach(function (m) { delay += moveTo(m, to, delay) / 4; });
    });
  }

  function goal(m) { return m.anim ? m.anim.to : m.f; }

  // kind: 'door' | 'drawer' | 'all'. Opens all of that kind if any is closed, else closes them.
  P3D.toggle = function (kind) {
    var list = Object.keys(MOV).map(function (k) { return MOV[k]; })
      .filter(function (m) { return kind === 'all' || m.data.kind === kind; });
    if (!list.length) { return null; }
    var open = list.some(function (m) { return goal(m) < 0.5; });
    moveAll(list, open ? 1 : 0);
    return open;
  };
  P3D.isOpen = function (kind) {
    var list = Object.keys(MOV).map(function (k) { return MOV[k]; })
      .filter(function (m) { return kind === 'all' || m.data.kind === kind; });
    return list.length > 0 && list.every(function (m) { return goal(m) > 0.5; });
  };
  P3D.count = function (kind) {
    return Object.keys(MOV).filter(function (k) { return kind === 'all' || MOV[k].data.kind === kind; }).length;
  };
  P3D.setSoft = function (v) { soft = v !== false; };

  var EDGE = new T.LineBasicMaterial({ color: 0x2a2723, transparent: true, opacity: 0.55 });

  // parts: builder parts (already filtered for visibility); mats: name → info
  // movers: builder movers [{id, kind, pivot, axis, angle, travel}]; open state
  // (and any motion in progress) carries over when the module is rebuilt.
  // places (optional, the whole room): key → { x, y, z, rz (degrees) }; parts and movers with
  // .grp = key are drawn in that module's own axes, moved and turned to its place.
  function placeGroups(places, parent) {
    var G = {};
    Object.keys(places || {}).forEach(function (k) {
      var q = places[k], g = new T.Group();
      g.position.set(q.x || 0, q.y || 0, q.z || 0);
      g.rotation.z = T.MathUtils.degToRad(q.rz || 0);
      parent.add(g);
      G[k] = g;
    });
    return G;
  }
  // ------------------------------------------------------------------ moving placed modules (PanelPro Web, computer)
  // P3D.setGroupDrag(fn): modules (place groups) can be moved. Right-click one: the app's menu
  // (P3D.setGroupMenu(fn(key, {x, y}))); its "Move" calls P3D.moveGroup(key): the module follows the
  // mouse along the floor (Alt held: up and down), its sides snapping to the other modules and the
  // floor; a click puts it down (fn(key, { x, y, z, rz })), Esc puts it back. Left-drag only ever
  // turns the view. Off unless the app turns it on.
  var PGcur = {}, groupDrag = null, groupMenu = null, moving = null;
  P3D.setGroupDrag = function (fn) { groupDrag = fn || null; if (!fn) { cancelMove(); } };
  P3D.setGroupMenu = function (fn) { groupMenu = fn || null; };
  P3D.moveGroup = function (key) {
    cancelMove();
    var g = PGcur[key];
    if (!g || !groupDrag) { return false; }
    moving = { key: key, g: g, pos0: g.position.clone(), start: g.position.clone(), hit: null, alt: null };
    if (renderer) { renderer.domElement.style.cursor = 'move'; }
    return true;
  };
  P3D.moving = function () { return !!moving; };
  function cancelMove() {
    if (!moving) { return; }
    moving.g.position.copy(moving.start);
    moving = null;
    if (renderer) { renderer.domElement.style.cursor = ''; }
    dirty = true;
  }
  // the module follows the mouse; a new reference whenever Alt is pressed or let go
  function followMouse(ev) {
    var gd = moving, up = !!ev.altKey;
    if (!gd.hit || gd.alt !== up) {
      gd.alt = up;
      gd.pos0 = gd.g.position.clone();
      gd.box0 = gBox(gd.g);
      gd.others = Object.keys(PGcur).filter(function (k) { return PGcur[k] !== gd.g; }).map(function (k) { return gBox(PGcur[k]); });
      var c = gd.box0.getCenter(new T.Vector3());
      gd.floor = new T.Plane(new T.Vector3(0, 0, 1), -gd.box0.min.z);
      var n = persp.position.clone().sub(target); n.z = 0;
      if (n.lengthSq() < 1e-6) { n.set(0, -1, 0); }
      gd.wall = new T.Plane().setFromNormalAndCoplanarPoint(n.normalize(), c);
      var h = rayOn(ev, up ? gd.wall : gd.floor);
      if (!h) { return; }
      gd.hit = h;
      return;
    }
    moveGroup(gd, ev);
  }
  function groupAt(ev) {
    if (!groupDrag) { return null; }
    var c = cam();
    persp.lookAt(target);
    if (useOrtho) { syncOrtho(); }
    c.updateMatrixWorld();
    root.updateMatrixWorld(true);
    var rc = new T.Raycaster();
    rc.setFromCamera(ndc(ev), c);
    var hits = rc.intersectObjects(meshes(), false);
    if (!hits.length) { return null; }
    var o = hits[0].object;
    while (o && o.parent !== root) { o = o.parent; }
    if (!o) { return null; }
    var key = Object.keys(PGcur).filter(function (k) { return PGcur[k] === o; })[0];
    return key == null ? null : { key: key, g: o, hit: hits[0].point.clone() };
  }
  function rayOn(ev, plane) {
    var c = cam(), rc = new T.Raycaster(), p = new T.Vector3();
    c.updateMatrixWorld();
    rc.setFromCamera(ndc(ev), c);
    return rc.ray.intersectPlane(plane, p) ? p : null;
  }
  function gBox(g) { g.updateMatrixWorld(true); return new T.Box3().setFromObject(g); }
  function moveGroup(gd, ev) {
    var up = !!ev.altKey, p = rayOn(ev, up ? gd.wall : gd.floor);
    if (!p) { return; }
    var d = p.sub(gd.hit), tol = 14 * worldPerPixel(), b = gd.box0;
    if (up) { d.x = 0; d.y = 0; } else { d.z = 0; }
    // snap: sides to the other modules' sides, the bottom to the floor or onto a module
    function snap(a0, a1, axis, list) {
      var best = null;
      list.forEach(function (v) {
        [[a0, v], [a1, v]].forEach(function (q) { var off = q[1] - q[0]; if (Math.abs(off) < tol && (best === null || Math.abs(off) < Math.abs(best))) { best = off; } });
      });
      return best;
    }
    if (!up) {
      var xs = [], ys = [];
      gd.others.forEach(function (o) { xs.push(o.min.x, o.max.x); ys.push(o.min.y, o.max.y); });
      var sx = snap(b.min.x + d.x, b.max.x + d.x, 'x', xs), sy = snap(b.min.y + d.y, b.max.y + d.y, 'y', ys);
      if (sx !== null) { d.x += sx; }
      if (sy !== null) { d.y += sy; }
    } else {
      var zs = [0];
      gd.others.forEach(function (o) { zs.push(o.min.z, o.max.z); });
      var sz = snap(b.min.z + d.z, b.max.z + d.z, 'z', zs);
      if (sz !== null) { d.z += sz; }
    }
    gd.g.position.set(Math.round((gd.pos0.x + d.x) * 10) / 10, Math.round((gd.pos0.y + d.y) * 10) / 10, Math.round((gd.pos0.z + d.z) * 10) / 10);
    gd.moved = true;
    dirty = true;
  }
  P3D.update = function (parts, mats, movers, places) {
    if (!renderer) { return; }
    lastUpdate = [parts, mats, movers, places];
    function dispose(o) {
      o.children.slice().forEach(dispose);
      if (o.geometry) { o.geometry.dispose(); }
    }
    root.children.slice().forEach(function (o) { root.remove(o); dispose(o); });
    bbox.makeEmpty();
    var old = MOV, PG = placeGroups(places, root);
    PGcur = PG; moving = null;
    MOV = {};
    (movers || []).forEach(function (d) {
      var g = new T.Group();
      g.userData.moverId = d.id;
      (PG[d.grp] || root).add(g);
      var o = old[d.id];
      MOV[d.id] = { data: d, group: g, f: o ? o.f : 0, anim: o ? o.anim : null };
      place(MOV[d.id]);
    });
    var used = {};
    parts.forEach(function (p) {
      var dc = diagOn ? diagClass(p) : null;
      if (dc) { used[dc[0]] = dc; }
      var info = dc ? { color: dc[1], alpha: 1 } : mats(p.mat);
      var m = material(dc ? '__diag:' + dc[0] : (p.mat || ''), info);
      var g = p.shape === 'cyl' ? cylGeometry(p) : prismGeometry(p, m.userData.texmm);
      var parent = p.mover && MOV[p.mover] ? MOV[p.mover].group : (PG[p.grp] || root);
      var mesh = new T.Mesh(g, m);
      if (p.pid != null && p.shape !== 'cyl' && p.role !== 'hardware' && !p.deco) { mesh.userData.part = p; }
      parent.add(mesh);
      if (p.shape !== 'cyl') { parent.add(new T.LineSegments(new T.EdgesGeometry(g, 25), EDGE)); }
      g.computeBoundingBox();
      if (p.deco === 'grain') { /* grain arrows sit just off the face: not part of the size */ }
      else if (PG[p.grp]) { PG[p.grp].updateMatrixWorld(true); bbox.union(g.boundingBox.clone().applyMatrix4(PG[p.grp].matrixWorld)); }
      else { bbox.union(g.boundingBox); }
    });
    buildDims();
    diagLegend(used);
    if (!hasView && !bbox.isEmpty()) { P3D.reset('iso'); hasView = true; }
    dirty = true;
  };

  // ------------------------------------------------------------------ overall dimension lines
  // Width, height and depth of everything drawn (doors, top, legs included; doors closed), as
  // dimension lines beside the module with the size in mm. Off unless the app turns it on.
  var dimsOn = false, dimsGroup = null, dimsKey = '';
  // extra height lines [[z0, z1, column]] beside the overall height (set before update)
  var extraH = [], extraW = [];
  P3D.setHeights = function (list) { extraH = Array.isArray(list) ? list : []; };
  P3D.setWidths = function (list) { extraW = Array.isArray(list) ? list : []; };
  // Dimension labels are plain numbers; one note in the corner names the unit.
  var dimUnit = { k: 1, name: 'mm' }, noteEl = null;
  function dimNote() {
    if (!host) { return; }
    if (!noteEl) {
      noteEl = document.createElement('div');
      noteEl.className = 'p3d-note';
      noteEl.style.cssText = 'position:absolute;left:8px;bottom:8px;z-index:2;font:600 11.5px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;' +
        'color:#3c4a50;background:rgba(255,255,255,.85);padding:2px 7px;border-radius:6px;pointer-events:none;';
      if (getComputedStyle(host).position === 'static') { host.style.position = 'relative'; }
      host.appendChild(noteEl);
    }
    var en = 'Dimensions in ' + dimUnit.name;
    noteEl.textContent = window.I18N && window.I18N.t ? window.I18N.t(en) : en;
    noteEl.style.display = dimsOn && !bbox.isEmpty() ? '' : 'none';
  }
  // units of the labels: k = millimetres per unit (10 for cm)
  P3D.setDimUnits = function (k, name) {
    dimUnit = { k: k || 1, name: name || 'mm' };
    dimsKey = ''; buildDims(); dirty = true;
  };
  // Which side of the module the camera is on: [-1 left / +1 right, -1 front / +1 back].
  function dimsSide() {
    var c = bbox.getCenter(new T.Vector3()), p = cam().position;
    if (useOrtho) { p = persp.position; }
    return [p.x < c.x - 1e-6 ? -1 : 1, p.y < c.y + 1e-6 ? -1 : 1];
  }
  var DIM_LINE = new T.LineBasicMaterial({ color: 0x1d2a30 });
  function dimLabel(txt, h) {
    var c = document.createElement('canvas'), x = c.getContext('2d');
    var fs = 64;
    x.font = '700 ' + fs + 'px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    var tw = Math.ceil(x.measureText(txt).width);
    c.width = tw + 36; c.height = fs + 28;
    x.font = '700 ' + fs + 'px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    x.fillStyle = 'rgba(255,255,255,0.92)';
    var r = 14, w = c.width, hh = c.height;
    x.beginPath(); x.moveTo(r, 0); x.lineTo(w - r, 0); x.quadraticCurveTo(w, 0, w, r); x.lineTo(w, hh - r);
    x.quadraticCurveTo(w, hh, w - r, hh); x.lineTo(r, hh); x.quadraticCurveTo(0, hh, 0, hh - r); x.lineTo(0, r);
    x.quadraticCurveTo(0, 0, r, 0); x.fill();
    x.strokeStyle = 'rgba(29,42,48,0.35)'; x.lineWidth = 3; x.stroke();
    x.fillStyle = '#1d2a30'; x.textBaseline = 'middle'; x.textAlign = 'center';
    x.fillText(txt, w / 2, hh / 2 + 2);
    var tex = new T.CanvasTexture(c);
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false }));
    sp.userData.aspect = w / hh;
    sp.renderOrder = 10;
    return sp;
  }
  function buildDims() {
    if (dimsGroup) {
      scene.remove(dimsGroup);
      dimsGroup.traverse(function (o) {
        if (o.geometry) { o.geometry.dispose(); }
        if (o.material && o.material.map) { o.material.map.dispose(); o.material.dispose(); }
      });
      dimsGroup = null;
    }
    dimNote();
    if (!dimsOn || bbox.isEmpty()) { return; }
    var mn = bbox.min, mx = bbox.max, size = bbox.getSize(new T.Vector3());
    var big = Math.max(size.x, size.y, size.z);
    var off = Math.max(60, big * 0.09), tick = Math.max(12, big * 0.018), lh = Math.max(40, big * 0.055);
    var pts = [];
    dimsGroup = new T.Group();
    function seg(a, b) { pts.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    // a → b measured, drawn moved out along o (unit vector)
    function dim(a, b, o, value, col) {
      var f = 1 + ((col || 1) - 1) * 1.6;   // further out for each extra column
      var o1 = o.clone().multiplyScalar(off * f), gap = o.clone().multiplyScalar(off * 0.15), over = o.clone().multiplyScalar(off * (f + 0.12));
      var A = a.clone().add(o1), B = b.clone().add(o1);
      seg(a.clone().add(gap), a.clone().add(over));
      seg(b.clone().add(gap), b.clone().add(over));
      seg(A, B);
      var dir = B.clone().sub(A).normalize();
      var tk = dir.clone().add(o).normalize().multiplyScalar(tick / 2);
      seg(A.clone().sub(tk), A.clone().add(tk));
      seg(B.clone().sub(tk), B.clone().add(tk));
      var lbl = dimLabel(String(Math.round(value / dimUnit.k * 10) / 10), lh);
      lbl.position.copy(A).add(B).multiplyScalar(0.5).add(o.clone().multiplyScalar(lh * 0.75));
      dimsGroup.add(lbl);
    }
    var V = function (x, y, z) { return new T.Vector3(x, y, z); };
    // Put each line on a side the camera sees, so the module never hides it: width along the
    // floor on the near face (front or back), depth along the floor on the near side (left or
    // right), height up the far corner of that side (the edge of the module's outline).
    var k = dimsSide();
    var sx = k[0], sy = k[1];
    var xs = sx < 0 ? mn.x : mx.x, ys = sy < 0 ? mn.y : mx.y, yf = sy < 0 ? mx.y : mn.y;
    // extra widths (a bed under a wider headboard), then the overall
    var wcols = 0, wsame = false;
    extraW.forEach(function (q) {
      wcols = Math.max(wcols, q[2] || 1);
      if (Math.abs(q[0] - mn.x) < 0.5 && Math.abs(q[1] - mx.x) < 0.5) { wsame = true; }
      if (q[1] - q[0] > 0.5) { dim(V(q[0], ys, mn.z), V(q[1], ys, mn.z), V(0, sy, 0), q[1] - q[0], q[2] || 1); }
    });
    if (!wsame) { dim(V(mn.x, ys, mn.z), V(mx.x, ys, mn.z), V(0, sy, 0), size.x, wcols + 1); }   // width
    // extra heights (a bed: clearance, side rails, frame, with the mattress), in columns, then the overall
    var cols = 0, same = false;
    extraH.forEach(function (h) {
      cols = Math.max(cols, h[2] || 1);
      if (Math.abs(h[0] - mn.z) < 0.5 && Math.abs(h[1] - mx.z) < 0.5) { same = true; }
      if (h[1] - h[0] > 0.5) { dim(V(xs, yf, h[0]), V(xs, yf, h[1]), V(sx, 0, 0), h[1] - h[0], h[2] || 1); }
    });
    if (!same) { dim(V(xs, yf, mn.z), V(xs, yf, mx.z), V(sx, 0, 0), size.z, cols + 1); }       // height
    dim(V(xs, mn.y, mn.z), V(xs, mx.y, mn.z), V(sx, 0, 0), size.y);   // depth
    dimsKey = k.join(',');
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    dimsGroup.add(new T.LineSegments(g, DIM_LINE));
    scene.add(dimsGroup);
    sizeLabels();
  }
  // Labels keep the same size on screen (about 20 px tall) at any zoom and on any screen.
  function sizeLabels() {
    if (!dimsGroup || !host) { return; }
    var k = 20 / (host.clientHeight || 300) * 2 * Math.tan(T.MathUtils.degToRad(FOV) / 2);
    dimsGroup.children.forEach(function (o) { if (o.isSprite) { o.scale.set(k * o.userData.aspect, k, 1); } });
  }
  // Turn the overall dimension lines on / off (PanelPro Web shows them; the plugin leaves them off).
  P3D.setDims = function (on) {
    dimsOn = !!on;
    if (renderer) { buildDims(); dirty = true; }
  };
  P3D.dimsOn = function () { return dimsOn; };
  function viewBox() {
    // what is on screen now: open doors and pulled-out drawers reach past the closed module
    var b = root ? new T.Box3().setFromObject(root) : bbox.clone();
    if (b.isEmpty()) { b = bbox.clone(); }
    if (dimsGroup) { b.union(new T.Box3().setFromObject(dimsGroup)); }
    return b;
  }

  // ------------------------------------------------------------------ still pictures
  // Draw a module on a hidden canvas and return it as a JPEG data URL (module manual).
  // opts: { open: true → doors / drawers at their open position, w, h, dir: [x, y, z] }
  var snapR = null;
  function texReady(url) {
    var t = texCache[url];
    return !!(t && t.image && (t.image.complete === undefined || t.image.complete) && (t.image.naturalWidth || t.image.width));
  }
  // Load these texture images (for stills), then call done (once, also when some fail).
  P3D.loadTex = function (urls, done) {
    var left = 0, fired = false;
    function one() { left--; if (left <= 0 && !fired) { fired = true; done(); } }
    (urls || []).forEach(function (u) {
      if (!u || texReady(u)) { return; }
      left++;
      var tex = texCache[u];
      if (tex && tex.image) { tex.image.addEventListener('load', one); tex.image.addEventListener('error', one); return; }
      tex = new T.TextureLoader().load(u, function () { dirty = true; one(); }, undefined, one);
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      texCache[u] = tex;
    });
    if (!left) { fired = true; done(); }
  };
  P3D.texReady = texReady;
  // stills have their own textured materials (a texture of their own on the still renderer)
  var snapMats = {};
  function snapMaterial(info) {
    var key = info.thumb + '|' + info.tex_w + '|' + info.tex_h;
    if (snapMats[key]) { return snapMats[key]; }
    var tex = new T.Texture(texCache[info.thumb].image);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.needsUpdate = true;
    var m = new T.MeshLambertMaterial({ color: 0xffffff, map: tex, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    m.userData.texmm = [info.tex_w, info.tex_h || info.tex_w];
    snapMats[key] = m;
    return m;
  }
  P3D.snapshot = function (parts, mats, movers, opts) {
    opts = opts || {};
    var w = opts.w || 900, h = opts.h || 700;
    try {
      if (!snapR) {
        snapR = new T.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
        snapR.setClearColor(0xffffff, 1);
      }
      snapR.setPixelRatio(1);
      snapR.setSize(w, h, false);
    } catch (e) { return null; }
    var sc = new T.Scene();
    sc.add(new T.HemisphereLight(0xffffff, 0xb9b2a6, 0.75));
    var dl = new T.DirectionalLight(0xffffff, 0.55);
    dl.position.set(-0.6, -1, 1.3);
    sc.add(dl);
    var groups = {}, box = new T.Box3(), geos = [], PG = placeGroups(opts.places, sc);
    (movers || []).forEach(function (d) {
      var g = new T.Group();
      (PG[d.grp] || sc).add(g);
      place({ data: d, group: g, f: opts.open ? 1 : 0 });
      groups[d.id] = g;
    });
    parts.forEach(function (p) {
      var info = mats(p.mat);
      // stills: the texture when it is already loaded (P3D.loadTex), else the board's own colour
      var tx = info && info.thumb && texReady(info.thumb);
      if (info && info.thumb && !tx) { info = { color: info.avg || info.color, alpha: info.alpha }; }
      var m = tx ? snapMaterial(info) : material(p.mat || '', info);
      var g = p.shape === 'cyl' ? cylGeometry(p) : prismGeometry(p, tx ? m.userData.texmm : null);
      geos.push(g);
      var parent = p.mover && groups[p.mover] ? groups[p.mover] : (PG[p.grp] || sc);
      parent.add(new T.Mesh(g, m));
      if (p.shape !== 'cyl') { var eg = new T.EdgesGeometry(g, 25); geos.push(eg); parent.add(new T.LineSegments(eg, EDGE)); }
    });
    sc.updateMatrixWorld(true);
    box.setFromObject(sc);
    if (box.isEmpty()) { return null; }
    var cam = new T.PerspectiveCamera(FOV, w / h, 1, 100000);
    cam.up.set(0, 0, 1);
    var dir = new T.Vector3().fromArray(opts.dir || [-1, -1.35, 0.9]).normalize();
    var c = box.getCenter(new T.Vector3()), r = box.getBoundingSphere(new T.Sphere()).radius;
    var fov = T.MathUtils.degToRad(FOV) / 2, fit = Math.min(fov, Math.atan(Math.tan(fov) * w / h));
    cam.position.copy(c).addScaledVector(dir, r / Math.sin(fit) * 1.02);
    cam.lookAt(c);
    snapR.render(sc, cam);
    var url = snapR.domElement.toDataURL('image/jpeg', 0.88);
    geos.forEach(function (g) { g.dispose(); });
    return url;
  };

  // ------------------------------------------------------------------ views
  function fit(dir, keepDir) {
    if (bbox.isEmpty()) { return; }
    var vb = viewBox();
    var c = centre();                      // turn around the model's centre (not the dimension lines')
    var sphere = vb.getBoundingSphere(new T.Sphere());
    sphere.radius += sphere.center.distanceTo(c);
    var d = keepDir ? persp.position.clone().sub(target).normalize() : dir.clone().normalize();
    // fit to the narrower of the two view angles: a tall, narrow view crops the sides otherwise
    var asp = (host.clientWidth || 300) / (host.clientHeight || 200);
    var half = Math.min(T.MathUtils.degToRad(FOV) / 2, Math.atan(Math.tan(T.MathUtils.degToRad(FOV) / 2) * asp));
    var dist = sphere.radius / Math.sin(half) * 1.02;
    target.copy(c);
    persp.position.copy(c).addScaledVector(d, dist);
    var size = vb.getSize(new T.Vector3());
    var a = (host.clientWidth || 300) / (host.clientHeight || 200);
    orthoHalf = Math.max(size.z / 2, size.x / 2 / a, size.y / 2 / a) * 1.12;
    if (!keepDir) { orthoHalf = Math.max(size.z / 2, size.x / 2 / a) * 1.12; }
    dirty = true;
  }

  // 'front' = straight-on parallel projection; 'iso' = 3D view from front-left, above.
  P3D.reset = function (mode) {
    if (mode === 'front') { useOrtho = true; fit(new T.Vector3(0, -1, 0)); }
    else { useOrtho = false; fit(new T.Vector3(-1, -1.35, 0.9)); }
    dirty = true;
  };

  P3D.zoomExtents = function () { fit(null, true); };
  // zoom in (factor < 1) or out (> 1) towards the centre — for + / − buttons
  P3D.zoomBy = function (f) { zoom(f); };

  // ------------------------------------------------------------------ navigation
  function viewH() { return host.clientHeight || 200; }
  function worldPerPixel() {
    if (useOrtho) { return (2 * orthoHalf) / viewH(); }
    var dist = persp.position.distanceTo(target);
    return 2 * dist * Math.tan(T.MathUtils.degToRad(FOV) / 2) / viewH();
  }

  // leaving the parallel Front view: put the perspective camera where it shows the same area
  function toPerspective() {
    if (!useOrtho) { return; }
    var d = persp.position.clone().sub(target).normalize();
    var dist = orthoHalf / Math.tan(T.MathUtils.degToRad(FOV) / 2);
    persp.position.copy(target).addScaledVector(d, dist);
    useOrtho = false;
  }

  // The orbit point: the centre of everything drawn (one module, or the whole composition), with
  // doors and drawers closed. Zoom goes towards it; after a pan the next turn swings back to it.
  function centre() { return bbox.isEmpty() ? target.clone() : bbox.getCenter(new T.Vector3()); }
  function orbit(dx, dy) {
    toPerspective();
    target.copy(centre());
    var off = persp.position.clone().sub(target);
    off.applyAxisAngle(new T.Vector3(0, 0, 1), -dx * 0.008 * P3D.speed.orbit);
    var right = new T.Vector3().crossVectors(off, new T.Vector3(0, 0, 1)).normalize();
    var test = off.clone().applyAxisAngle(right, -dy * 0.008 * P3D.speed.orbit);
    var ang = test.angleTo(new T.Vector3(0, 0, 1));
    if (ang > 0.03 && ang < Math.PI - 0.03) { off = test; }
    persp.position.copy(target).add(off);
    dirty = true;
  }

  function pan(dx, dy) {
    var k = worldPerPixel();
    persp.lookAt(target);
    persp.updateMatrixWorld();
    var right = new T.Vector3().setFromMatrixColumn(persp.matrixWorld, 0);
    var up = new T.Vector3().setFromMatrixColumn(persp.matrixWorld, 1);
    var move = right.multiplyScalar(-dx * k).add(up.multiplyScalar(dy * k));
    persp.position.add(move);
    target.add(move);
    dirty = true;
  }

  function ndc(ev) {
    var r = renderer.domElement.getBoundingClientRect();
    return new T.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  }

  // Point under the cursor: on the model if hit, else on the plane through the target.
  function pointAt(ev) {
    var c = cam();
    persp.lookAt(target);
    if (useOrtho) { syncOrtho(); }
    c.updateMatrixWorld();
    var rc = new T.Raycaster();
    rc.setFromCamera(ndc(ev), c);
    var hits = rc.intersectObjects(meshes(), false);
    if (hits.length) { return hits[0].point; }
    var n = persp.position.clone().sub(target).normalize();
    var plane = new T.Plane().setFromNormalAndCoplanarPoint(n, target);
    var p = new T.Vector3();
    return rc.ray.intersectPlane(plane, p) ? p : target.clone();
  }

  function meshes() {
    var out = [];
    root.traverse(function (o) { if (o.isMesh) { out.push(o); } });
    return out;
  }

  // Panel under the cursor (its builder part: pid, name, role, mat, mkey…) or null.
  function partAt(ev) {
    var c = cam();
    persp.lookAt(target);
    if (useOrtho) { syncOrtho(); }
    c.updateMatrixWorld();
    root.updateMatrixWorld(true);
    var rc = new T.Raycaster();
    rc.setFromCamera(ndc(ev), c);
    var hits = rc.intersectObjects(meshes(), false);
    for (var i = 0; i < hits.length; i++) { if (hits[i].object.userData.part) { return hits[i].object.userData.part; } }
    return null;
  }
  P3D.partAt = partAt;

  // Outline the panel(s) with this pid (and group, in a composition); null clears.
  var hlLines = [];
  var HL = new T.LineBasicMaterial({ color: 0xff6a1a, depthTest: false, transparent: true });
  P3D.highlight = function (pid, grp) {
    hlLines.forEach(function (l) { if (l.parent) { l.parent.remove(l); } l.geometry.dispose(); });
    hlLines = [];
    if (pid != null) {
      meshes().forEach(function (o) {
        var p = o.userData.part;
        if (!p || p.pid !== pid || (grp != null && p.grp !== grp)) { return; }
        var l = new T.LineSegments(new T.EdgesGeometry(o.geometry, 1), HL);
        l.renderOrder = 999;
        o.add(l);
        hlLines.push(l);
      });
    }
    dirty = true;
  };

  // Door / drawer under the cursor (or null).
  function moverAt(ev) {
    var c = cam();
    persp.lookAt(target);
    if (useOrtho) { syncOrtho(); }
    c.updateMatrixWorld();
    root.updateMatrixWorld(true);
    var rc = new T.Raycaster();
    rc.setFromCamera(ndc(ev), c);
    var hits = rc.intersectObjects(meshes(), false);
    if (!hits.length) { return null; }
    var o = hits[0].object;
    while (o && o !== root) { if (o.userData.moverId) { return MOV[o.userData.moverId]; } o = o.parent; }
    return null;
  }

  function zoom(factor) {
    // towards the orbit point (the view's centre), never towards the cursor: the point stays put
    if (useOrtho) {
      orthoHalf = Math.max(5, orthoHalf * factor);
    } else {
      var np = target.clone().add(persp.position.clone().sub(target).multiplyScalar(factor));
      if (np.distanceTo(target) > 5) { persp.position.copy(np); }
    }
    dirty = true;
  }

  function wire(el) {
    el.tabIndex = 0;
    el.addEventListener('mouseenter', function () { hover = true; });
    el.addEventListener('mouseleave', function () { hover = false; });
    // right-click a panel: the app's panel menu (Change material…), if it has one
    el.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      if (moving) { cancelMove(); return; }
      if (groupMenu) { var gm = groupAt(e); if (gm) { groupMenu(gm.key, { x: e.clientX, y: e.clientY }); return; } }
      if (!P3D.onPartMenu) { return; }
      var p = partAt(e);
      if (p) { P3D.onPartMenu(p, { x: e.clientX, y: e.clientY }); }
    });
    el.addEventListener('mousedown', function (e) {
      if (e.button === 1) { e.preventDefault(); } // no autoscroll
      if (e.button !== 0 && e.button !== 1) { return; }
      if (moving && e.button === 0) {           // "Move": this click puts the module down
        e.preventDefault();
        var mv = moving; moving = null; el.style.cursor = '';
        if (!mv.start.equals(mv.g.position) && groupDrag) {
          groupDrag(mv.key, { x: mv.g.position.x, y: mv.g.position.y, z: mv.g.position.z, rz: T.MathUtils.radToDeg(mv.g.rotation.z) });
        }
        drag = null; skipUp = true;
        return;
      }
      var mode;
      if (e.button === 1) { mode = e.shiftKey ? 'pan' : 'orbit'; }
      else { mode = e.shiftKey ? 'pan' : leftTool; }
      drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, mode: mode, button: e.button };
      el.focus();
    });
    // a left click without dragging opens / closes the door or drawer under the cursor
    el.addEventListener('mouseup', function (e) {
      if (skipUp) { skipUp = false; return; }
      if (e.button !== 0 || !drag || drag.button !== 0) { return; }
      if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 4) { return; }
      var m = moverAt(e);
      if (m) { moveTo(m, goal(m) > 0.5 ? 0 : 1); dirty = true; if (P3D.onMotion) { P3D.onMotion(); } }
    });
    el.addEventListener('mousemove', function (e) {
      if (moving) { followMouse(e); return; }
      if (drag) { return; }
      el.style.cursor = moverAt(e) ? 'pointer' : '';
    });
    window.addEventListener('mousemove', function (e) {
      if (!drag) { return; }
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.mode === 'orbit') { orbit(dx, dy); }
      else if (drag.mode === 'pan') { pan(dx, dy); }
      else if (drag.mode === 'zoom') { zoom(Math.exp(dy * 0.006 * P3D.speed.zoom), null); }
    });
    window.addEventListener('mouseup', function () { drag = null; });
    el.addEventListener('wheel', function (e) {
      e.preventDefault();
      var dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      zoom(Math.exp(dy * 0.0015 * P3D.speed.zoom), e);
    }, { passive: false });
    // double-click middle button: centre on that point
    var lastMid = 0;
    el.addEventListener('mouseup', function (e) {
      if (e.button !== 1) { return; }
      var now = Date.now();
      if (now - lastMid < 350) {
        var p = pointAt(e);
        var shift = p.clone().sub(target);
        target.add(shift); persp.position.add(shift);
        dirty = true;
      }
      lastMid = now;
    });
    el.addEventListener('auxclick', function (e) { if (e.button === 1) { e.preventDefault(); } });
    document.addEventListener('keydown', function (e) {
      if (!hover || !host || host.offsetParent === null) { return; }
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') { return; }
      var k = e.key.toLowerCase();
      if (moving && k === 'escape') { cancelMove(); e.preventDefault(); e.stopPropagation(); return; }
      if (k === 'z' && (e.ctrlKey || e.metaKey)) { return; }   // undo / redo: the app's
      if (k === 'z' && e.shiftKey) { P3D.zoomExtents(); }
      else if (k === 'o') { leftTool = 'orbit'; }
      else if (k === 'h') { leftTool = 'pan'; }
      else if (k === 'z') { leftTool = 'zoom'; }
      else if (k === 'escape') { leftTool = 'orbit'; }
      else { return; }
      if (P3D.onTool) { P3D.onTool(leftTool); }
      e.preventDefault();
    });
    wireTouch(el);
    if (window.ResizeObserver) { new ResizeObserver(function () { P3D.resize(); }).observe(host); }
    else { window.addEventListener('resize', function () { P3D.resize(); }); }
  }

  // Touch screens (PanelPro Web on a phone): one finger turns, two fingers pinch to zoom
  // and drag to pan, a tap opens / closes the door or drawer under it, a double tap fits
  // the module to the view. Mouse handling above is unchanged.
  function wireTouch(el) {
    el.style.touchAction = 'none';
    var t = null; // { x, y, x0, y0, time, moved, dist, mx, my, long }
    var lastTap = 0, longT = null;
    function pt(touch) { return { clientX: touch.clientX, clientY: touch.clientY }; }
    function two(e) {
      var a = e.touches[0], b = e.touches[1];
      return { dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
               mx: (a.clientX + b.clientX) / 2, my: (a.clientY + b.clientY) / 2 };
    }
    el.addEventListener('touchstart', function (e) {
      e.preventDefault();
      clearTimeout(longT);
      if (e.touches.length === 1) {
        var p = e.touches[0];
        t = { x: p.clientX, y: p.clientY, x0: p.clientX, y0: p.clientY, time: Date.now(), moved: false };
        // press and hold a panel: the app's panel menu (Change material…)
        if (P3D.onPartMenu) {
          var at = pt(p), tt = t;
          longT = setTimeout(function () {
            if (t !== tt || t.moved) { return; }
            var q = partAt(at);
            if (q) { t.long = true; if (navigator.vibrate) { try { navigator.vibrate(15); } catch (er) { /* */ } } P3D.onPartMenu(q, { x: at.clientX, y: at.clientY }); }
          }, 550);
        }
      } else if (e.touches.length === 2) {
        var g = two(e);
        t = { pinch: true, dist: g.dist, mx: g.mx, my: g.my, moved: true };
      }
    }, { passive: false });
    el.addEventListener('touchmove', function (e) {
      e.preventDefault();
      if (!t) { return; }
      if (e.touches.length === 2) {
        var g = two(e);
        if (!t.pinch) { t = { pinch: true, dist: g.dist, mx: g.mx, my: g.my, moved: true }; return; }
        if (g.dist > 0 && t.dist > 0) { zoom(t.dist / g.dist, { clientX: g.mx, clientY: g.my }); }
        pan(g.mx - t.mx, g.my - t.my);
        t.dist = g.dist; t.mx = g.mx; t.my = g.my;
      } else if (e.touches.length === 1 && !t.pinch) {
        var p = e.touches[0];
        var dx = p.clientX - t.x, dy = p.clientY - t.y;
        t.x = p.clientX; t.y = p.clientY;
        if (Math.abs(p.clientX - t.x0) + Math.abs(p.clientY - t.y0) > 8) { t.moved = true; }
        if (t.moved) { orbit(dx, dy); }
      }
    }, { passive: false });
    el.addEventListener('touchend', function (e) {
      e.preventDefault();
      if (!t) { return; }
      if (e.touches.length > 0) { // one finger of a pinch lifted: carry on turning with the other
        if (t.pinch && e.touches.length === 1) {
          var q = e.touches[0];
          t = { x: q.clientX, y: q.clientY, x0: q.clientX, y0: q.clientY, time: Date.now(), moved: true };
        }
        return;
      }
      clearTimeout(longT);
      if (t.long) { t = null; return; }
      if (!t.moved && Date.now() - t.time < 400) {
        var now = Date.now();
        var m = moverAt(pt(e.changedTouches[0]));
        if (m) {
          moveTo(m, goal(m) > 0.5 ? 0 : 1); dirty = true;
          if (P3D.onMotion) { P3D.onMotion(); }
        } else if (now - lastTap < 350) {
          P3D.zoomExtents();
        }
        lastTap = now;
      }
      t = null;
    }, { passive: false });
    el.addEventListener('touchcancel', function () { clearTimeout(longT); t = null; });
  }

  P3D.tool = function () { return leftTool; };
  P3D.redraw = function () { dirty = true; };
})();

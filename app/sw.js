/* PanelPro Web — offline cache. The build writes the cache names and file lists.
 * LIB = Ruby (ruby.wasm) + vendored libraries: named by their content, so an update downloads
 *       them again only when they really change (they are ~19 MB).
 * APP = the screens and the shared module engine code: small, refreshed with every update. */
var CACHE = 'panelpro-app-0.3.178-9618e79829';
var FILES = ["./","app.css","app.js","catalog/materials.json","cloud.js","compform.js","compose.js","desk.js","engine.js","engine/lib.json","export.js","fields.js","firebase-config.js","fulltext.js","i18n.js","icons/icon-180.png","icons/icon-192.png","icons/icon-512-maskable.png","icons/icon-512.png","manifest.webmanifest","manual.js","marks.js","materials.js","nooks.js","preview3d.js","render.js","reports.js","room.js","runpanels.js","spaces.js","stone/granite_black.jpg","stone/granite_grey.jpg","stone/marble_black.jpg","stone/marble_white.jpg","view.css","view.html","view.js"];
var LIB = 'panelpro-lib-beb07d73e2';
var LIB_FILES = ["engine/ruby.wasm","vendor/firebase.js","vendor/html2canvas.LICENSE","vendor/html2canvas.min.js","vendor/jszip.LICENSE.md","vendor/jszip.min.js","vendor/pdf-lib.LICENSE.md","vendor/pdf-lib.min.js","vendor/ruby-wasm.LICENSE.txt","vendor/ruby-wasm.umd.js","vendor/three.LICENSE.txt","vendor/three.min.js"];
var CAT = 'panelpro-catalog'; // catalog textures: kept once seen (they are many and rarely change)

function fill(name, list) {
  return caches.open(name).then(function (c) {
    return Promise.all(list.map(function (f) {
      return c.match(f).then(function (hit) { return hit || c.add(new Request(f, { cache: 'reload' })); });
    }));
  });
}

self.addEventListener('install', function (e) {
  e.waitUntil(Promise.all([fill(LIB, LIB_FILES), fill(CACHE, FILES)]).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('panelpro-') === 0 && k !== CACHE && k !== LIB && k !== CAT; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Cache first (the app works with no signal); anything not cached goes to the network.
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) { return; }
  // the client's shared 3D view (view.html) is its own page, always fresh from the network
  if (/\/view\.(html|js|css)$/.test(new URL(req.url).pathname)) { return; }
  var key = req.mode === 'navigate' ? './' : req;
  if (/\/catalog\/(tex|nrm|thumb)\//.test(req.url)) {
    e.respondWith(caches.open(CAT).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) { if (res.ok) { c.put(req, res.clone()); } return res; });
      });
    }));
    return;
  }
  e.respondWith(caches.match(key, { ignoreSearch: true }).then(function (hit) { return hit || fetch(req); }));
});

// App-shell cache: works offline after the first visit. Large wink files are cached on first use.
const C = 'msn3898-v11', F = ['./', 'index.html', 'styles.css', 'app.js', 'features.js', 'more.js', 'games.js', 'online.js','multiplayer.js','newyear.js', 'config.js', 'emoticons.js', 'art.js', 'assets/brand/icon.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && /\/assets\//.test(e.request.url)) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request)));
});

// notifications: tapping one opens the chat; real push messages (later step) are shown here too
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { }
  // if the app is open in front, it shows the message itself; otherwise show a notification
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    if (cs.some(c => c.visibilityState === 'visible')) return;
    return self.registration.showNotification(d.title || 'MSN3898', { body: d.body || 'New message', icon: 'assets/brand/icon-192.png', badge: 'assets/brand/icon-192.png', tag: d.id || 'msn', renotify: true, data: { id: d.id } });
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const id = e.notification.data && e.notification.data.id;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { const c = cs[0]; if (c) { c.postMessage({ open: id }); return c.focus(); } return self.clients.openWindow('./'); }));
});

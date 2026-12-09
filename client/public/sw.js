/*
 * Kalyana Neram service worker - makes the site installable and shows an offline page.
 * Privacy: API responses (profiles, contacts, notifications) and member photos are NEVER cached.
 * Only the app shell (hashed /assets files, icons, default pictures) is cached.
 */
const VERSION = 'kn-v2';
const SHELL = ['/offline.html', '/icons/icon-192.png', '/icons/icon-512.png', '/default-male.png', '/default-female.png', '/favicon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isShellAsset = (url) => url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || /^\/(default-(male|female)|favicon|logo-mark|apple-touch-icon)\.png$/.test(url.pathname);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // fonts, Cloudinary photos: browser default
  if (url.pathname.startsWith('/api/')) return; // never cache member data

  // Pages: always fresh from the network; offline page when there is no connection.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
    return;
  }
  // Hashed build files and icons never change: cache-first.
  if (isShellAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(request, copy));
            }
            return res;
          })
      )
    );
  }
});

/* ---------------- Push notifications ---------------- */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Kalyana Neram', body: event.data?.text() || '' };
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      // The site is open and focused: the in-app pop-up (with sound) already shows it.
      if (wins.some((w) => w.focused)) return undefined;
      return self.registration.showNotification(data.title || 'Kalyana Neram', {
        body: data.body || '',
        icon: data.icon || '/icons/icon-192.png',
        badge: data.badge || '/icons/icon-192.png',
        tag: data.tag, // same event again replaces the old pop-up instead of stacking
        renotify: Boolean(data.tag),
        data: { url: data.url || '/dashboard' },
      });
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/dashboard', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) return open.focus().then((w) => w.navigate(target));
      return self.clients.openWindow(target);
    })
  );
});

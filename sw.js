// busca sempre a versão nova; sem internet, usa a cópia guardada
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((r) => { if (r.ok) { const c = r.clone(); caches.open('grau').then((k) => k.put(e.request, c)); } return r; })
      .catch(() => caches.match(e.request))
  );
});

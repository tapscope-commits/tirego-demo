/* TIRE GO service worker — учебный прототип.
 * Кэширует только публичные статические ресурсы этого приложения (same-origin GET).
 * Пользовательские данные хранятся в localStorage и в кэш не попадают. */
const VERSION = 'v1.60.3';
const PREFIX = 'tglab-'; // дизайн-лаборатория: свой кэш
const CACHE = `${PREFIX}${VERSION}`;
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/favicon-48.png', './brand/tirego-logo-96.png', './brand/tirego-mark-96.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Удаляем только устаревшие кэши ЭТОГО приложения
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE && k !== `${PREFIX}ocr`).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // внешние запросы не трогаем
  if (req.mode === 'navigate') {
    // network-first для HTML, офлайн — из кэша
    event.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./'))),
    );
    return;
  }
  // Движок распознавания фото (ocr/, ~15 МБ): загружается по первому нажатию «Сфотографировать»,
  // дальше берётся из отдельного кэша без повторной загрузки (имена файлов не меняются между версиями пакета)
  if (url.pathname.includes('/ocr/')) {
    event.respondWith(caches.open(`${PREFIX}ocr`).then((cache) => cache.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }))));
    return;
  }
  // stale-while-revalidate для статических ресурсов
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(req).then((cached) => {
        const net = fetch(req).then((res) => { if (res.ok && res.type === 'basic') cache.put(req, res.clone()); return res; }).catch(() => cached);
        return cached || net;
      }),
    ),
  );
});

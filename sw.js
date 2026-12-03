/* غذائي — العمل دون إنترنت.
   عند أي تعديل على الملفات غيّر رقم CACHE ليصل التحديث للمستخدمين. */
'use strict';
const CACHE = 'ghithai-v2.0.0';

// ملفات لا يعمل التطبيق بدونها: إن تعذّر تحميل أحدها لا نثبّت النسخة الجديدة ويبقى القديم يعمل
const CORE = [
  './',
  './index.html',
  './app.css',
  './fonts/alexandria-arabic-wght-normal.woff2',
  './fonts/alexandria-latin-wght-normal.woff2',
  ...['icons', 'data', 'store', 'photos', 'ui', 'router', 'charts', 'home', 'log', 'foods', 'stats', 'activity', 'settings', 'onboarding', 'app'].map((n) => `./js/${n}.js`),
];
// ملفات مفيدة، ولا نفشل التثبيت بسببها
const SOFT = [
  './manifest.webmanifest',
  './favicon.svg',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  ...Array.from({ length: 65 }, (_, i) => `./foods/${String(i + 1).padStart(2, '0')}.jpg`),
];

const fresh = (url) => fetch(new Request(url, { cache: 'reload' }));

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        CORE.map(async (url) => {
          const res = await fresh(url);
          if (!res.ok) throw new Error(`${url}: ${res.status}`);
          await cache.put(url, res);
        }),
      );
      await Promise.all(
        SOFT.map((url) =>
          fresh(url)
            .then((res) => (res.ok ? cache.put(url, res) : null))
            .catch(() => {}),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // نحذف نسخ غذائي القديمة فقط، دون المساس بتطبيقات أخرى على نفس النطاق
      for (const key of await caches.keys()) if (key.startsWith('ghithai-') && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

const scope = new URL('./', self.location).pathname;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(scope)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (req.mode === 'navigate') return (await cache.match('./index.html')) || fetch(req);
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') cache.put(req, res.clone());
        return res;
      } catch {
        return Response.error();
      }
    })(),
  );
});

// 한겨레중학교 3D 반탈출 — 최소 서비스 워커 (PWA 앱 설치 + 앱 껍데기 오프라인 캐시)
// · GitHub Pages 하위 경로(/hangyeore-3d-school/)에서도 스코프가 정확히 맞도록 상대 경로만 사용
const VERSION = 'hangyeore3d-v3-2026-12-20-err1';
const CORE = [
  './',
  './index.html',
  './css/style.css',
  './manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/hero-school.jpg',
  './js/app.js',
  './js/vendor/three.module.min.js',
  './js/vendor/xlsx.full.min.js',
  './js/data/school.js',
  './js/data/questions.js',
  './js/data/i18n-dict.js',
  './js/data/sources.js',
  './js/core/i18n.js',
  './js/core/ui.js',
  './js/core/sfx.js',
  './js/core/pwa.js',
  './js/core/error-reporter.js?v=20261220-err1',
  './js/core/store.js',
  './js/core/voice.js',
  './js/core/excel.js',
  './js/three/engine.js',
  './js/three/avatar.js',
  './js/three/school3d.js',
  './js/screens/common.js',
  './js/screens/home.js',
  './js/screens/play.js',
  './js/screens/quizonly.js',
  './js/screens/admin.js',
];
const CORE_PATHS = new Set(CORE.map((p) => new URL(p, self.location.href).pathname));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => Promise.all(CORE.map((u) => cache.add(u).catch(() => {})))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isCore = CORE_PATHS.has(url.pathname) || (req.mode === 'navigate' && url.pathname.endsWith('/hangyeore-3d-school/'));
  if (!isCore) return; // 나머지는 서비스 워커가 가로채지 않습니다
  event.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});

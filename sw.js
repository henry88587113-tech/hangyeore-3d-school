// 한겨레중학교 3D 반탈출 — 최소 서비스 워커 (PWA 앱 설치 + 앱 껍데기 오프라인 캐시)
// · GitHub Pages 하위 경로(/hangyeore-3d-school/)에서도 스코프가 정확히 맞도록 상대 경로만 사용
const VERSION = 'hangyeore3d-v14-2026-12-22-autowalk1';
const V = '20261222-autowalk1';
const CORE = [
  './',
  './index.html',
  `./css/style.css?v=${V}`,
  './manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/hero-school.jpg',
  `./js/app.js?v=${V}`,
  './js/vendor/three.module.min.js',
  './js/vendor/xlsx.full.min.js',
  `./js/data/school.js?v=${V}`,
  `./js/data/questions.js?v=${V}`,
  `./js/data/i18n-dict.js?v=${V}`,
  `./js/data/sources.js?v=${V}`,
  `./js/core/i18n.js?v=${V}`,
  `./js/core/ui.js?v=${V}`,
  `./js/core/sfx.js?v=${V}`,
  `./js/core/pwa.js?v=${V}`,
  `./js/core/error-reporter.js?v=${V}`,
  `./js/core/webgl-fallback.js?v=${V}`,
  `./js/core/store.js?v=${V}`,
  `./js/core/voice.js?v=${V}`,
  `./js/core/neural-tts.js?v=${V}`,
  `./js/core/action-queue.js?v=${V}`,
  `./js/core/control-mode.js?v=${V}`,
  `./js/core/excel.js?v=${V}`,
  `./js/three/engine.js?v=${V}`,
  `./js/three/avatar.js?v=${V}`,
  `./js/three/school3d.js?v=${V}`,
  `./js/screens/common.js?v=${V}`,
  `./js/screens/home.js?v=${V}`,
  `./js/screens/play.js?v=${V}`,
  `./js/screens/quizonly.js?v=${V}`,
  `./js/screens/admin.js?v=${V}`,
];
const CORE_PATHS = new Set(CORE.map((p) => new URL(p, self.location.href).pathname));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => Promise.all(CORE.map((u) => cache.add(new Request(new URL(u, self.location.href).href, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting())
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
  const isNav = req.mode === 'navigate' && url.pathname.endsWith('/hangyeore-3d-school/');
  const isAppCode = url.pathname.startsWith(new URL('./js/', self.location.href).pathname) || url.pathname.startsWith(new URL('./css/', self.location.href).pathname);
  const isCore = CORE_PATHS.has(url.pathname) || isNav || isAppCode;
  if (!isCore) return; // 나머지는 서비스 워커가 가로채지 않습니다
  // network-first 유지: 온라인이면 항상 네트워크에서 새 파일을 받고, 오프라인일 때만 캐시를 씁니다.
  event.respondWith(
    fetch(req, CORE_PATHS.has(url.pathname) || isNav ? { cache: 'no-cache' } : undefined).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(req)
      .then((hit) => hit || caches.match(req, { ignoreSearch: true }))
      .then((hit) => hit || (isNav ? caches.match('./index.html') : undefined)))
  );
});

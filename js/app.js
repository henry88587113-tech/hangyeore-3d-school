// 한겨레중학교 3D 반탈출 — 앱 라우터 (#/ , #/play, #/play?mode=quiz, #/admin)
import { mountHome } from './screens/home.js?v=20261222-autowalk1';
import { mountPlay } from './screens/play.js?v=20261222-autowalk1';
import { mountQuizOnly } from './screens/quizonly.js?v=20261222-autowalk1';
import { mountAdmin } from './screens/admin.js?v=20261222-autowalk1';
import { closeModal } from './core/ui.js?v=20261222-autowalk1';
import { getLang, setLang, LANGS } from './core/i18n.js?v=20261222-autowalk1';
import { initPwa } from './core/pwa.js?v=20261222-autowalk1';
import * as store from './core/store.js?v=20261222-autowalk1';

const root = document.getElementById('app');
let cleanup = null;
let current = { name: 'home' };

function parseHash() {
  const raw = (location.hash || '#/').replace(/^#/, '');
  const [pathPart, queryStr] = raw.split('?');
  const path = pathPart || '/';
  const query = {};
  new URLSearchParams(queryStr || '').forEach((v, k) => { query[k] = v; });
  let m;
  if (path === '/' || path === '') return { name: 'home', query };
  if (path.match(/^\/play\/?$/)) {
    if (query.mode === 'quiz') return { name: 'quiz', query };
    return { name: 'play', query };
  }
  if (path.match(/^\/quiz\/?$/)) return { name: 'quiz', query };
  if (path.match(/^\/admin\/?$/)) return { name: 'admin', query };
  if ((m = path.match(/^\/room\/([A-Za-z0-9_-]+)\/?$/))) return { name: 'play', query, params: { code: m[1] } };
  return { name: 'home', query };
}

function render() {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  try { closeModal(); } catch (_) {}
  document.body.classList.remove('play-mode');
  const route = parseHash();
  current = route;
  const rerender = () => render();

  if (route.name === 'play') {
    document.body.classList.add('play-mode');
    const inst = mountPlay(root, { query: route.query, params: route.params || {}, rerender });
    cleanup = inst && inst.cleanup ? () => inst.cleanup() : null;
    if (inst && inst.debug) window.__hyPlay = inst.debug;
    window.__hyRoute = 'play';
    return;
  }
  if (route.name === 'quiz') {
    document.body.classList.add('play-mode');
    const inst = mountQuizOnly(root, { query: route.query, rerender });
    cleanup = inst && inst.cleanup ? () => inst.cleanup() : null;
    if (inst && inst.debug) window.__hyQuiz = inst.debug;
    window.__hyRoute = 'quiz';
    return;
  }
  if (route.name === 'admin') { mountAdmin(root, { rerender, query: route.query }); window.__hyRoute = 'admin'; }
  else { mountHome(root, { rerender }); window.__hyRoute = 'home'; }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

window.addEventListener('hashchange', render);
render();

setTimeout(() => {
  const b = document.getElementById('boot-loading');
  if (b) { b.classList.add('done'); setTimeout(() => b.remove(), 420); }
}, 220);

initPwa();
document.documentElement.lang = ({ ko: 'ko', en: 'en', ja: 'ja', zh: 'zh-CN', vi: 'vi', id: 'id', es: 'es' })[getLang()] || 'ko';

// QA · 개발용 훅
window.__hy = {
  store,
  route: () => window.__hyRoute,
  goto(hash) { location.hash = hash; },
  getLang, setLang, langs: LANGS,
};

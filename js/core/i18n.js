// 한겨레중학교 3D 반탈출 — 7개국어(i18n) 엔진 (KO · EN · JA · ZH · VI · ID · ES)
import { DICT, LANGS } from '../data/i18n-dict.js?v=20261222-autowalk1';

const IDX = { en: 1, ja: 2, zh: 3, vi: 4, id: 5, es: 6 };
const LS_KEY = 'hy3d_lang_v1';
const listeners = new Set();

export { LANGS };

function detectLang() {
  try {
    const saved = localStorage.getItem(LS_KEY);
    if (saved && LANGS.some((l) => l.code === saved)) return saved;
  } catch (_) {}
  const nav = (navigator.language || 'ko').slice(0, 2).toLowerCase();
  return LANGS.some((l) => l.code === nav) ? nav : 'ko';
}
let lang = detectLang();

export function getLang() { return lang; }
export function langInfo(code = lang) { return LANGS.find((l) => l.code === code) || LANGS[0]; }
export function setLang(code) {
  if (!LANGS.some((l) => l.code === code)) return;
  lang = code;
  try { localStorage.setItem(LS_KEY, code); } catch (_) {}
  document.documentElement.lang = langInfo().htmlLang;
  applyDocTitle();
  listeners.forEach((fn) => { try { fn(code); } catch (e) { console.error(e); } });
}
// 문서 제목(브라우저 탭)도 현재 언어로 — EN 등에서 한국어 제목 누출 방지
export function applyDocTitle() {
  try { document.title = t('doc.title'); } catch (_) {}
}
export function onLangChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// 한 줄 번역. vars 로 {name} 치환.
export function t(key, vars) {
  const row = DICT[key];
  let s = row ? (lang === 'ko' ? row[0] : (row[IDX[lang]] ?? row[0])) : key;
  if (vars) s = String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
}
// 배열로 주어진 [ko,en,...] 값에서 현재 언어 고르기
export function pick(arr) {
  if (!arr) return '';
  if (typeof arr === 'string') return arr;
  if (lang === 'ko') return arr[0];
  return arr[IDX[lang]] ?? arr[0] ?? '';
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

try { applyDocTitle(); } catch (_) {}

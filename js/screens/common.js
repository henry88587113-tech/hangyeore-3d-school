// 한겨레중학교 3D 반탈출 — 공통 헤더(← PLAY ON 3D 허브 링크) · 출처 · 사용법 · 푸터
import { t, getLang, setLang, LANGS, esc } from '../core/i18n.js?v=20261222-autowalk1';
import { openModal, ICON_X } from '../core/ui.js?v=20261222-autowalk1';
import { PHOTO_SOURCES, CODE_SOURCES } from '../data/sources.js?v=20261222-autowalk1';
import { installButtonHtml, mountInstallButtons } from '../core/pwa.js?v=20261222-autowalk1';

export const HUB_URL = 'https://henry88587113-tech.github.io/playon-3d/#/rentals';

// 내장 반(1-1·2-3 …)은 언어별 이름으로, 관리자가 만든 반은 입력한 이름 그대로 표시
export function roomDisplayName(r) {
  if (!r) return '';
  return r.builtin ? t('room.name', { code: r.code }) : (r.name || '');
}
export const HUB_HOME = 'https://henry88587113-tech.github.io/playon-3d/#/';

function langDropHtml() {
  const cur = LANGS.find((l) => l.code === getLang()) || LANGS[0];
  return `<label class="lang-pick" title="Language">
    <span class="lp-globe" aria-hidden="true">🌐</span>
    <span class="lp-label" data-lang-label>${esc(cur.name)}</span>
    <span class="lp-caret" aria-hidden="true">▾</span>
    <select class="lang-select" id="lang-select" aria-label="Language">
      ${LANGS.map((l) => `<option value="${l.code}"${getLang() === l.code ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}
    </select>
  </label>`;
}

export function header(active = 'home') {
  const nav = [
    ['home', '#/', `🏫 ${t('nav.lobby').replace('🏫 ', '')}`],
    ['play', '#/play', `🏫 ${t('nav.play')}`],
    ['quiz', '#/play?mode=quiz', `📝 ${t('home.ctaQuiz').replace('📝 ', '')}`],
    ['admin', '#/admin', `🛠️ ${t('nav.admin')}`],
  ];
  return `
  <header class="topbar notranslate" translate="no">
    <a class="hub-link" href="${HUB_URL}" id="hub-back-link">${esc(t('nav.hub'))}</a>
    <a class="brand" href="#/">
      <span class="brand-ico">🏫</span>
      <span>${esc(t('brand.name'))}<small>${esc(t('brand.sub'))}</small></span>
    </a>
    <nav class="topnav">
      <a class="hub-home-link" href="${HUB_HOME}" id="hub-home-link" title="PLAY ON 3D">${esc(t('nav.hubHome'))}</a>
      ${nav.map(([id, href, label]) => `<a href="${href}" class="${active === id ? 'on' : ''}" data-nav="${id}">${esc(label)}</a>`).join('')}
      <button type="button" id="nav-how">${esc('❓ ' + t('nav.guide'))}</button>
    </nav>
    <div class="header-tools">
      <div class="langbar" id="langbar">${langDropHtml()}</div>
      <span data-install-slot></span>
    </div>
  </header>`;
}

export function bindHeader(root, { rerender }) {
  root.querySelector('#lang-select')?.addEventListener('change', (e) => {
    const code = e.target.value;
    if (code === getLang()) return;
    setLang(code);
    if (rerender) rerender();
  });
  root.querySelector('#nav-how')?.addEventListener('click', openHowTo);
  mountInstallButtons(root);
}

export function pwaButton(cls = '') { return installButtonHtml(cls); }

export function sourceButton() {
  return `<button type="button" class="src-btn notranslate" translate="no" id="src-open">${esc(t('src.title'))}</button>`;
}
export function bindSource(root) {
  root.querySelector('#src-open')?.addEventListener('click', openSources);
}

export function openSources() {
  const lang = getLang();
  const rows = PHOTO_SOURCES.map((s) => `
    <tr>
      <td>${esc(s.file)}</td>
      <td>${esc(lang === 'ko' ? s.ko : s.en)}</td>
      <td><span class="lic-chip">${esc(s.lic)}</span></td>
      <td>${esc(s.author)}</td>
      <td><a href="${esc(s.page)}" target="_blank" rel="noopener">Wikimedia</a></td>
    </tr>`).join('');
  openModal(`
    <button class="x" data-close aria-label="${esc(t('common.close'))}">${ICON_X}</button>
    <h3>${esc(t('src.title'))}</h3>
    <p>${esc(t('src.sub'))}</p>
    <p style="margin-top:10px;font-weight:900;color:var(--navy)">${esc(t('src.code'))}</p>
    <div style="margin-top:6px">
      ${CODE_SOURCES.map((c) => `<div style="font-size:13px;margin-top:4px"><b>${esc(c.name)}</b> · <span class="lic-chip">${esc(c.lic)}</span> · <a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url)}</a></div>`).join('')}
      <div style="font-size:13px;margin-top:4px">${esc(t('src.koreanfont'))}</div>
      <div style="font-size:13px;margin-top:4px">${esc(t('src.own'))}</div>
    </div>
    <p style="margin-top:12px;font-weight:900;color:var(--navy)">${esc(t('src.photo'))} · ${esc(t('src.use'))}</p>
    <div style="max-height:40vh;overflow:auto;border:1px solid var(--line);border-radius:14px;margin-top:6px">
      <table class="src-table">
        <thead><tr><th>${esc(t('src.photo'))}</th><th>${esc(t('src.use'))}</th><th>${esc(t('src.license'))}</th><th>${esc(t('src.author'))}</th><th>${esc(t('src.source'))}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`, { wide: true });
}

export function openHowTo() {
  openModal(`
    <button class="x" data-close aria-label="${esc(t('common.close'))}">${ICON_X}</button>
    <h3>${esc(t('how.title'))}</h3>
    <div class="pwa-steps" style="margin-top:12px">
      ${[1, 2, 3, 4].map((i) => `
        <div class="pwa-step">
          <div class="pwa-step-icon" style="font-size:26px">${['🔑', '🚪', '🪜', '🏁'][i - 1]}</div>
          <div><b>${esc(t(`how.s${i}t`))}</b><p>${esc(t(`how.s${i}d`))}</p></div>
        </div>`).join('')}
    </div>
    <div class="pwa-note" style="margin-top:8px">${esc(t('play.keyHint'))}</div>
    <div style="margin-top:8px;font-weight:900;font-size:12.5px;color:#0c7a4c;background:#ecfdf5;border:1.5px solid #a7f3d0;border-radius:12px;padding:9px 11px;text-align:left">${esc(t('how.auto'))}</div>
    <button type="button" class="btn btn-blue" style="width:100%;margin-top:10px" data-close>${esc(t('common.ok'))}</button>`);
}

export function footer() {
  return `<footer class="site-foot notranslate" translate="no">
    <span>${esc(t('home.foot'))}</span>
    <span>© 2026 HANGYEORE MIDDLE SCHOOL · 3D CLASS ESCAPE · <a href="${HUB_HOME}">${esc(t('foot.hubHome'))}</a> · <a href="${HUB_URL}">${esc(t('foot.hubRentals'))}</a></span>
  </footer>`;
}

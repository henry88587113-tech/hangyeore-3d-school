// 한겨레중학교 3D 반탈출 — 홈(랜딩) 화면
import { t, esc } from '../core/i18n.js?v=20261222-autowalk1';
import { header, bindHeader, sourceButton, bindSource, footer, HUB_URL, roomDisplayName } from './common.js?v=20261222-autowalk1';
import { FLOORS } from '../data/school.js?v=20261222-autowalk1';
import { QUESTIONS } from '../data/questions.js?v=20261222-autowalk1';
import * as store from '../core/store.js?v=20261222-autowalk1';

export function mountHome(root, { rerender }) {
  const rooms = store.activeRooms();
  const prog = store.getProgress();
  const done = new Set((prog && prog.done) || []);
  const plays = store.listPlays().filter((p) => !p.demo);

  const floorCards = FLOORS.map((f) => {
    const fr = rooms.filter((r) => Number(r.floor) === f.floor);
    const chips = fr.map((r) => {
      const ok = done.has(r.code);
      return `<span class="class-chip ${ok ? 'done' : ''}"><b>${esc(r.code)}</b><small>${esc(roomDisplayName(r))}</small>${ok ? ' ✅' : ''}</span>`;
    }).join('');
    return `
      <div class="floor-card" style="--fc:${f.color}">
        <div class="fc-top">
          <span class="fc-badge">${esc(t('home.floorLabel', { n: f.floor }))}</span>
          <span class="fc-grade">${esc(t('home.gradeLabel', { n: f.grade }))}</span>
        </div>
        <div class="fc-classes">${chips || '<span class="class-chip">—</span>'}</div>
        <div class="fc-desc">${f.floor === 3 ? `🏁 ${esc(t('home.exitLabel'))}` : `🪜 → ${esc(t('home.floorLabel', { n: f.floor + 1 }))}`}</div>
        <a class="btn btn-blue btn-sm" href="#/play?floor=${f.floor}">${esc(t('home.enterFloor'))}</a>
      </div>`;
  }).join('');

  const howCards = [1, 2, 3].map((i) => `
    <div class="stepcard">
      <div class="num">${i}</div>
      <b>${esc(t(`home.step${i}t`).replace(/^[①②③]\s*/, ''))}</b>
      <span>${esc(t(`home.step${i}d`))}</span>
    </div>`).join('');

  root.innerHTML = `
  ${header('home')}
  <div class="wrap">
    <section class="hero">
      <div class="hero-bg" style="background-image:url('./assets/hero-school.jpg')"></div>
      <div class="hero-shade"></div>
      <div class="hero-inner">
        <span class="hero-badge">${esc(t('home.badge'))}</span>
        <h1>${esc(t('home.title'))}</h1>
        <p class="lead">${esc(t('home.lead'))}</p>
        <div class="hero-cta">
          <a class="btn btn-blue btn-big" href="#/play" id="cta-start">${esc(t('home.ctaStart'))}</a>
          <a class="btn btn-amber btn-big" href="#/play?mode=quiz" id="cta-quiz">${esc(t('home.ctaQuiz'))}</a>
          <a class="btn btn-white btn-big" href="#/admin" id="cta-admin">${esc(t('home.ctaAdmin'))}</a>
        </div>
        <div class="hero-stats">
          <span>🏫 ${esc(t('home.stat1'))}</span>
          <span>📚 ${esc(t('home.stat2'))}</span>
          <span>🌏 ${esc(t('home.stat3'))}</span>
          <span>${esc(t('home.stat4'))}</span>
        </div>
      </div>
      <div class="hero-scene-tags">
        <span>1F · 1-1 / 1-2 / 1-3</span>
        <span>2F · 2-1 / 2-2 / 2-3</span>
        <span>3F · 3-1 / 3-2 / 3-3 + EXIT</span>
      </div>
    </section>

    ${plays.length ? `<div class="resume-bar">
      <span>▶ ${esc(t('play.cleared', { d: done.size, t: rooms.length }))} · ${esc(t('admin.colPlays'))} ${plays.length}</span>
      <a class="btn btn-blue btn-sm" href="#/play">${esc(t('nav.play'))} →</a>
    </div>` : ''}

    <section class="section">
      <div class="sec-head">
        <div><h2>🗺️ ${esc(t('home.floorTitle'))}</h2><p>${esc(t('home.floorSub'))}</p></div>
      </div>
      <div class="floor-grid">${floorCards}</div>
    </section>

    <section class="section">
      <div class="sec-head"><div><h2>🪜 ${esc(t('home.howTitle'))}</h2></div></div>
      <div class="steps3">${howCards}</div>
    </section>

    <section class="section">
      <div class="feat-grid">
        <div class="feat admin-feat">
          <div class="fi">🛠️</div>
          <h3>${esc(t('home.adminFeatTitle'))}</h3>
          <p>${esc(t('home.adminFeatDesc'))}</p>
          <div class="row" style="margin-top:10px"><a class="btn btn-navy btn-sm" href="#/admin">${esc(t('nav.admin'))} →</a></div>
        </div>
        <div class="feat">
          <div class="fi">🎤</div>
          <h3>${esc(t('voice.chips'))}</h3>
          <p>${esc(t('home.voiceHint'))}</p>
          <div class="chip-row" style="margin-top:8px">
            ${['voice.cmdStairs', 'voice.cmdFloor2', 'voice.cmdClass12', 'voice.cmdBoard'].map((k) => `<span class="chip">${esc(t(k))}</span>`).join('')}
          </div>
        </div>
        <div class="feat">
          <div class="fi">🎮</div>
          <h3>${esc(t('admin.hubTitle').replace('🎮 ', ''))}</h3>
          <p>${esc(t('admin.hubDesc'))}</p>
          <div class="row" style="margin-top:10px"><a class="btn btn-white btn-sm" href="${HUB_URL}" target="_blank" rel="noopener">${esc(t('admin.hubBtn'))}</a></div>
        </div>
      </div>
    </section>
  </div>
  ${sourceButton()}
  ${footer()}`;

  bindHeader(root, { rerender });
  bindSource(root);
  window.scrollTo({ top: 0, behavior: 'auto' });
}

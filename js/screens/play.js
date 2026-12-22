// 한겨레중학교 3D 반탈출 — 3D 플레이 화면 (교실·복도·진짜 계단 이동 + 문제 풀이 + 음성 명령 + 폴백 칩)
import { createEngine, attachOrbit, THREE, canvasTex } from '../three/engine.js?v=20261222-autowalk1';
import { createSchool, floorY, H_FLOOR, COR_H, ROOM_H } from '../three/school3d.js?v=20261222-autowalk1';
import { createAvatar } from '../three/avatar.js?v=20261222-autowalk1';
import { t, getLang, esc } from '../core/i18n.js?v=20261222-autowalk1';
import { openModal, closeModal, isModalOpen, toast, fmtTime, shuffle, ICON_X, ICON_RESET } from '../core/ui.js?v=20261222-autowalk1';
import { buildRoundPlan, QUESTIONS } from '../data/questions.js?v=20261222-autowalk1';
import { SUBJECTS, subjectById, floorInfo, SUBJECT_IDS } from '../data/school.js?v=20261222-autowalk1';
import * as sfx from '../core/sfx.js?v=20261222-autowalk1';
import * as store from '../core/store.js?v=20261222-autowalk1';
import { speechSupported, createRecognizer, parseCommand, parseCommandChain } from '../core/voice.js?v=20261222-autowalk1';
import { createActionQueue } from '../core/action-queue.js?v=20261222-autowalk1';
import { mountModeToggle, getControlMode } from '../core/control-mode.js?v=20261222-autowalk1';
import { triggerInstall } from '../core/pwa.js?v=20261222-autowalk1';
import { roomDisplayName } from './common.js?v=20261222-autowalk1';
import { reportWebGLError, showWebGLFallback } from '../core/webgl-fallback.js?v=20261222-autowalk1';
import { speak as speakNeural, stopSpeak as stopNeuralSpeak } from '../core/neural-tts.js?v=20261222-autowalk1';

const VOICE_CHIPS = [
  ['voice.cmdStairs', '계단 올라가'], ['voice.cmdFloor2', '2층 가'], ['voice.cmdFloor3', '3층 가'],
  ['voice.cmdClass12', '1-2반 들어가'], ['voice.cmdQuiz', '문제 풀어'], ['voice.cmdOpen', '문 열어'],
  ['voice.cmdBoard', '칠판 봐'], ['voice.cmdSit', '앉아'], ['voice.cmdStand', '일어나'], ['voice.cmdOut', '나와'],
];

// 연속 명령 칩 — "일어나서 1-2반 들어가" 처럼 여러 동작을 한 번에 (공통 정밀 이동 시스템)
const CHAIN_CHIPS = [
  ['vmode.chip1', '일어나서 1-2반 들어가'], ['vmode.chip2', '의자에 앉아'], ['vmode.chip3', '칠판 봐'],
  ['vmode.chip4', '2층 올라가서 2-1반 가'], ['vmode.chip5', '인사해'], ['vmode.chip6', '손 흔들어'],
];

export function mountPlay(root, { query = {}, onExit } = {}) {
  let cleanedUp = false;
  const roomsAll = (() => { const r = store.activeRooms(); return r.length ? r : store.listRooms(); })();
  const roomsOnFloor = (f) => roomsAll.filter((r) => Number(r.floor) === Number(f));
  const floorsWithRooms = [...new Set(roomsAll.map((r) => Number(r.floor)))].sort((a, b) => a - b);
  const lastFloor = floorsWithRooms[floorsWithRooms.length - 1] || 3;

  // ---------- 학습자 / 진행 상태 ----------
  let savedName = String(query.name || store.getSavedName() || '').trim().slice(0, 20);
  if (savedName) store.saveName(savedName);

  const state = {
    learner: savedName || '—',
    score: 0, answers: [], startedAt: Date.now(), finished: false, saved: false,
    done: new Set(), open: new Set(), floor: 1, exitOpen: false,
    stairsOpen: { 1: false, 2: false, 3: false },
    autoWalkUsed: false, // 🚶 자동 이동을 1회 이상 사용한 판 → [자동 안내 완주] 배지
  };
  let plans = {};
  let restoredPlanIds = null;
  let custom = store.listCustom();

  function planToIds(p) {
    const o = {};
    Object.keys(p || {}).forEach((k) => { o[k] = (p[k] || []).map((q) => q.id); });
    return o;
  }
  // 저장해 둔 출제 순서(planIds)로 같은 문제 세트를 복원 — 새로고침 후에도 한 판 중복 출제 0건 유지
  function plansFromIds(ids) {
    if (!ids || typeof ids !== 'object') return null;
    const all = new Map();
    QUESTIONS.forEach((q) => all.set(q.id, q));
    custom.forEach((q) => all.set(q.id, q));
    const out = {};
    for (const code of Object.keys(ids)) {
      const arr = [];
      for (const id of ids[code] || []) { const q = all.get(id); if (!q) return null; arr.push({ ...q, classCode: code }); }
      if (arr.length !== 5) return null;
      out[code] = arr;
    }
    return Object.keys(out).length === roomsAll.length ? out : null;
  }

  function restoreOrInit() {
    const roomsKey = roomsAll.map((r) => r.code).sort().join(',');
    const prog = store.getProgress();
    let startFloor = floorsWithRooms[0] || 1;
    if (prog && prog.learner === state.learner && prog.roomsKey === roomsKey && Array.isArray(prog.done)) {
      state.done = new Set(prog.done.filter((c) => roomsAll.some((r) => r.code === c)));
      state.open = new Set((prog.open || []).filter((c) => roomsAll.some((r) => r.code === c) && !state.done.has(c)));
      state.score = Number(prog.score) || 0;
      state.answers = Array.isArray(prog.answers) ? prog.answers : [];
      state.startedAt = prog.startedAt ? new Date(prog.startedAt).getTime() : Date.now();
      state.autoWalkUsed = !!prog.autoWalkUsed;
      startFloor = Number(prog.floor) || floorsWithRooms[0] || 1;
      if (!floorsWithRooms.includes(startFloor)) startFloor = floorsWithRooms[0] || 1;
      if (prog.planIds) restoredPlanIds = prog.planIds;
    }
    if (query.floor) {
      const qf = Number(query.floor);
      if (floorsWithRooms.includes(qf)) startFloor = Math.min(Math.max(startFloor, 1), qf); // 이미 도달한 층 안에서만
    }
    state.floor = startFloor;
    recomputeUnlocks();
  }

  function recomputeUnlocks() {
    floorsWithRooms.forEach((f) => {
      const fr = roomsOnFloor(f);
      state.stairsOpen[f] = f < lastFloor && fr.length > 0 && fr.every((r) => state.done.has(r.code));
    });
    state.stairsOpen[3] = false;
    state.exitOpen = roomsAll.length > 0 && roomsAll.every((r) => state.done.has(r.code));
  }

  function saveProgress() {
    store.saveProgress({
      learner: state.learner, roomsKey: roomsAll.map((r) => r.code).sort().join(','),
      done: [...state.done], open: [...state.open], floor: state.floor, score: state.score,
      answers: state.answers, startedAt: new Date(state.startedAt).toISOString(), updatedAt: new Date().toISOString(),
      planIds: Object.keys(plans || {}).length ? planToIds(plans) : (restoredPlanIds || null),
      autoWalkUsed: !!state.autoWalkUsed,
    });
  }

  function nextClass() { return roomsAll.find((r) => !state.done.has(r.code)) || null; }

  // ---------- 이름 입력 모달 ----------
  function showNameModal() {
    pauseTimer(); // 이름을 정하기 전에는 타이머를 멈춰 둔다 (모달에 머문 시간이 기록에 들어가지 않게)
    openModal(`
      <div class="name-modal">
        <button class="x" data-close aria-label="${esc(t('common.close'))}">${ICON_X}</button>
        <h3>🏫 ${esc(t('play.nameTitle'))}</h3>
        <p>${esc(t('play.nameSub'))}</p>
        <div class="field"><input id="nm-input" maxlength="20" placeholder="${esc(t('play.namePh'))}" autocomplete="off"></div>
        <div class="mode-pills">
          <button type="button" class="mode-pill on" data-mode="3d">${esc(t('mode.3d'))}</button>
          <button type="button" class="mode-pill" data-mode="quiz">${esc(t('mode.quiz'))}</button>
        </div>
        <button type="button" class="btn btn-blue btn-big" id="nm-go" style="width:100%;margin-top:12px">${esc(t('play.nameGo'))}</button>
        <button type="button" class="btn btn-ghost" id="nm-skip" style="width:100%;margin-top:8px">${esc(t('play.nameSkip'))}</button>
      </div>`, {
      onMount: () => {
        const inp = document.querySelector('#nm-input');
        let settled = false;
        const finish = (name) => {
          if (settled) return; settled = true;
          if (name) { store.saveName(name); state.learner = name; }
          else { state.learner = t('play.guest'); }
          // 이름 확정/건너뛰기 후에만 타이머 시작
          state.startedAt = Date.now(); timerPaused = false;
          closeModal();
          restoreOrInit(); startGame();
          const tEl = root.querySelector('#pg-time'); if (tEl) tEl.textContent = '00:00';
        };
        const go = () => {
          const v = inp.value.trim();
          if (!v) { toast(t('play.nameErr')); inp.focus(); return; }
          finish(v);
        };
        document.querySelector('#nm-go')?.addEventListener('click', go);
        document.querySelector('#nm-skip')?.addEventListener('click', () => finish(''));
        inp?.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
        // ✕·배경 클릭도 '이름 없이 바로 체험'과 같이 바로 시작
        document.querySelector('#modal-root .x')?.addEventListener('click', () => finish(''));
        document.querySelector('#modal-root')?.addEventListener('click', (e) => { if (e.target && e.target.id === 'modal-root') finish(''); });
        document.querySelectorAll('.name-modal .mode-pill').forEach((b) => b.addEventListener('click', () => {
          if (b.dataset.mode === 'quiz') { settled = true; timerPaused = false; closeModal(); location.hash = '#/play?mode=quiz'; return; }
          document.querySelectorAll('.name-modal .mode-pill').forEach((x) => x.classList.toggle('on', x === b));
        }));
        setTimeout(() => inp && inp.focus(), 60);
      },
    });
  }

  // ---------- DOM ----------
  root.innerHTML = `
  <div class="play-page notranslate" translate="no">
    <div class="play-top">
      <button type="button" class="pt-btn" id="pg-back">${esc(t('play.leave'))}</button>
      <span class="pt-title">🏫 ${esc(t('play.title'))}</span>
      <span class="pt-pill hide-sm" id="pg-floor">1층</span>
      <span class="pt-pill hide-sm">👤 <b>${esc(state.learner)}</b></span>
      <span class="pt-pill">⭐ <b id="pg-score">0</b></span>
      <span class="pt-pill">⏱ <b id="pg-time">00:00</b></span>
      <span class="spacer"></span>
      <button type="button" class="pt-btn" id="pg-sound">${sfx.isMuted() ? '🔇' : '🔊'}</button>
      <button type="button" class="pt-btn hide-sm" id="pg-install">📲</button>
    </div>
    <div class="play-stage">
      <div class="play-canvas-wrap" id="pg-canvas"></div>
      <div class="nav-task" id="pg-nav" role="status" aria-live="polite">
        <span class="nt-badge" id="pg-nav-badge">${esc(t('nav.badge'))}</span>
        <span class="nt-main" id="pg-nav-text"></span>
        <span class="nt-meta" id="pg-nav-meta"></span>
        <button type="button" class="nt-go" id="pg-nav-go">${esc(t('nav.go'))}</button>
      </div>
      <div class="floor-badge" id="pg-floor-badge">🏫 1층</div>
      <div class="stage-bar" id="pg-stagebar" role="group"></div>
      <div class="exit-hint" id="pg-exit-hint">🔒 EXIT</div>
      <div class="vmode-bar" id="pg-vmode"></div>
      <div class="vcmd-dock" id="pg-vcmd">
        <div class="vcmd-row">
          <input type="text" class="vcmd-input" id="pg-vcmd-input" maxlength="120" autocomplete="off" spellcheck="false" enterkeyhint="send" placeholder="">
          <button type="button" class="vcmd-send" id="pg-vcmd-send">▶</button>
          <button type="button" class="vcmd-mic" id="pg-vcmd-mic">🎤</button>
        </div>
        <div class="vcmd-chips" id="pg-vcmd-chips"></div>
      </div>
      <div class="kbd-pad" id="pg-kbdpad" role="group">
        <button type="button" class="kp-btn kp-up" data-kdir="up" aria-label="${esc(t('play.up'))}">▲</button>
        <button type="button" class="kp-btn kp-left" data-kdir="left" aria-label="${esc(t('play.left'))}">◀</button>
        <span class="kp-mid">이동</span>
        <button type="button" class="kp-btn kp-right" data-kdir="right" aria-label="${esc(t('play.right'))}">▶</button>
        <button type="button" class="kp-btn kp-down" data-kdir="down" aria-label="${esc(t('play.down'))}">▼</button>
      </div>
      <div class="move-hint" id="pg-movehint"></div>
      <div class="assistant-bubble hide" id="pg-bubble"></div>
      <button type="button" class="near-cta" id="pg-nearcta" hidden><span class="nc-main">${esc(t('ux.clickHere'))}</span><span class="nc-sub" id="pg-nearcta-sub"></span></button>
      <div class="quick-chips" id="pg-quick" aria-label="${esc(t('ux.quickMove'))}"></div>
      <div class="cam-ctl" id="pg-camctl" role="group" aria-label="${esc(t('cam.group'))}">
        <button type="button" class="cam-btn" data-cam="left" aria-label="${esc(t('cam.left'))}" title="${esc(t('cam.left'))}">◀</button>
        <button type="button" class="cam-btn cam-reset" data-cam="reset" aria-label="${esc(t('cam.reset'))}" title="${esc(t('cam.reset'))}">${ICON_RESET}</button>
        <button type="button" class="cam-btn" data-cam="right" aria-label="${esc(t('cam.right'))}" title="${esc(t('cam.right'))}">▶</button>
      </div>
      <button type="button" class="room-out-btn" id="pg-roomout" hidden>${esc(t('ux.roomOut'))}</button>
      <div class="fade-cover" id="pg-fade"></div>
      <div class="stage-toast" id="pg-stagetoast"></div>
    </div>
    <div class="bottom-nav" id="pg-bottomnav">
      <button type="button" class="panel-slim" id="pg-panelslim" aria-expanded="false"><span class="ps-text" id="pg-panelslim-text"></span><span class="ps-act" id="pg-panelslim-act"></span></button>
      <button type="button" class="autowalk-btn" id="pg-autowalk" aria-pressed="false" hidden><span class="aw-ic" id="pg-autowalk-ic" aria-hidden="true">🚶</span><span class="aw-lb" id="pg-autowalk-lb"></span><span class="aw-tag" id="pg-autowalk-tag">OFF</span></button>
    </div>
    <div class="play-panel" id="pg-panel"></div>
  </div>`;

  const stage = root.querySelector('.play-stage');
  const canvasWrap = root.querySelector('#pg-canvas');
  const panel = root.querySelector('#pg-panel');
  const bubble = root.querySelector('#pg-bubble');
  const stageBar = root.querySelector('#pg-stagebar');
  const exitHint = root.querySelector('#pg-exit-hint');
  const fadeEl = root.querySelector('#pg-fade');
  const stageToastEl = root.querySelector('#pg-stagetoast');
  const vmodeHost = root.querySelector('#pg-vmode');
  const vcmdInput = root.querySelector('#pg-vcmd-input');
  const vcmdSend = root.querySelector('#pg-vcmd-send');
  const vcmdMic = root.querySelector('#pg-vcmd-mic');
  const vcmdChips = root.querySelector('#pg-vcmd-chips');
  const kbdPad = root.querySelector('#pg-kbdpad');
  const moveHintEl = root.querySelector('#pg-movehint');
  const navEl = root.querySelector('#pg-nav');
  const navTextEl = root.querySelector('#pg-nav-text');
  const navMetaEl = root.querySelector('#pg-nav-meta');
  const navGoEl = root.querySelector('#pg-nav-go');
  const navBadgeEl = root.querySelector('#pg-nav-badge');
  const nearCta = root.querySelector('#pg-nearcta');
  const nearCtaSub = root.querySelector('#pg-nearcta-sub');
  const quickEl = root.querySelector('#pg-quick');
  const panelSlim = root.querySelector('#pg-panelslim');
  const panelSlimText = root.querySelector('#pg-panelslim-text');
  const panelSlimAct = root.querySelector('#pg-panelslim-act');
  const roomOutBtn = root.querySelector('#pg-roomout');
  const camCtl = root.querySelector('#pg-camctl');
  const bottomNav = root.querySelector('#pg-bottomnav');
  const autoBtn = root.querySelector('#pg-autowalk');
  const autoBtnLb = root.querySelector('#pg-autowalk-lb');
  const autoBtnTag = root.querySelector('#pg-autowalk-tag');
  const autoBtnIc = root.querySelector('#pg-autowalk-ic');

  // ---------- 모바일 심플 내비게이션: 하단 패널은 기본 접힘(1줄 슬림 바 + ▲ 펼치기) ----------
  let panelExpanded = false;
  function applyPanelUi() {
    // 태블릿 가로(1024·1100 이하)까지는 모바일 심플 내비(접힘 슬림 바)로 — 3D 학교가 화면 대부분을 차지
    const small = window.innerWidth <= 1100;
    panel.classList.toggle('desktop', window.innerWidth >= 1101);
    panel.classList.toggle('m-collapsed', small && !panelExpanded);
    panelSlim.classList.toggle('is-open', small && panelExpanded);
    panelSlim.setAttribute('aria-expanded', panelExpanded ? 'true' : 'false');
    panelSlimAct.textContent = panelExpanded ? t('ux.collapse') : t('ux.expand');
    syncBottomUi();
  }
  panelSlim.addEventListener('click', () => { panelExpanded = !panelExpanded; applyPanelUi(); if (panelExpanded) panel.scrollTop = 0; sfx.sfxTap(); try { panelSlim.blur(); } catch (_) {} });
  function onWinResize() { applyPanelUi(); updateNavTask(true); syncBottomUi(); }
  window.addEventListener('resize', onWinResize);

  // ---------- 하단 UI 겹침 0: 노란 [👆 클릭하세요] 버튼이 보이면 토스트·말풍선을 그 위로 올린다 ----------
  //  · 레이아웃이 모드(말로/자판)·가로/세로·패널 펼침에 따라 달라지므로 실제 rect 를 재서 CSS 변수로 넘긴다.
  function syncBottomUi() {
    if (cleanedUp) return;
    const docEl = document.documentElement;
    const vh = window.innerHeight || 0;
    const sr = stage.getBoundingClientRect();
    const ctaOn = !nearCta.hidden;
    document.body.classList.toggle('hy-cta-on', ctaOn);
    let toastBottom = Math.max(22, vh - sr.bottom + 12); // 하단 슬림 바·패널 위
    let bubbleBottom = 12;
    const ctaGap = vh < 480 ? 8 : 14; // 짧은 가로 화면에서는 목표 배지와 토스트 사이 공간을 남기게
    if (ctaOn) {
      const cr = nearCta.getBoundingClientRect();
      toastBottom = Math.max(toastBottom, vh - cr.top + ctaGap);
      bubbleBottom = Math.max(12, sr.bottom - cr.top + ctaGap);
    }
    docEl.style.setProperty('--hy-bubble-bottom', `${Math.round(bubbleBottom)}px`);
    // 말풍선이 실제로 보이면 토스트를 말풍선 위로 한 층 더 올린다 (데스크톱에서 토스트↔말풍선 겹침 0)
    if (bubble && !bubble.classList.contains('hide')) {
      const bcs = getComputedStyle(bubble);
      if (bcs.display !== 'none' && bcs.visibility !== 'hidden') {
        const br = bubble.getBoundingClientRect();
        if (br.width > 1 && br.height > 1) toastBottom = Math.max(toastBottom, vh - br.top + 10);
      }
    }
    docEl.style.setProperty('--hy-toast-bottom', `${Math.round(toastBottom)}px`);
    // 오른쪽 시선 회전 필(◀ 🔄 ▶)은 우하단 퀵 칩 바로 위에 — 실제 높이를 재서 CSS 변수로 넘긴다(겹침 0)
    if (window.innerWidth <= 1100) {
      const qr = quickEl.getBoundingClientRect();
      const qTop = qr.height > 1 ? sr.bottom - qr.top : 58;
      docEl.style.setProperty('--hy-cam-bottom', `${Math.max(52, Math.round(qTop + 6))}px`);
    } else {
      docEl.style.removeProperty('--hy-cam-bottom');
    }
  }
  applyPanelUi();

  // ---------- 3D ----------
  let engine;
  try {
    engine = createEngine(canvasWrap);
  } catch (err) {
    // WebGL을 열 수 없는 기기·브라우저: 친절한 안내 + [다시 시도] + [📝 2D 문제 풀이만 바로 열기]
    console.warn('[play 3D]', err && err.message);
    reportWebGLError(err);
    try { closeModal(); } catch (_) {}
    showWebGLFallback(root, { quizHref: '#/play?mode=quiz' });
    return { cleanup: () => {}, debug: window.__hyPlay = null };
  }
  const isSmall = window.innerWidth <= 720;
  const school = createSchool(engine.scene, { rooms: roomsAll });
  const avatar = createAvatar({});
  engine.scene.add(avatar.root);

  // ---------- 목표 방향 안내 (바닥의 실시간 화살표 + 황금 링 · 빛기둥 · 바운스 핀) — 20261222-autowalk1 ----------
  const guide = (() => {
    const group = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.70, 48), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 30; group.add(ring);
    const innerMat = new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.46, 36), innerMat);
    inner.rotation.x = -Math.PI / 2; inner.position.y = 0.002; inner.renderOrder = 29; group.add(inner);
    const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe082', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.32, 2.6, 20, 1, true), beamMat);
    beam.renderOrder = 28; group.add(beam);
    const pinTex = canvasTex(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(cx, 48, 33, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 25, 71); ctx.lineTo(cx, 114); ctx.lineTo(cx + 25, 71); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3d2500'; ctx.font = '900 44px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('↓', cx, 50);
    });
    const pinMat = new THREE.SpriteMaterial({ map: pinTex, transparent: true, depthWrite: false, depthTest: false });
    const pin = new THREE.Sprite(pinMat);
    pin.scale.set(0.62, 0.62, 1); pin.renderOrder = 33; group.add(pin);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.72); shape.lineTo(-0.42, 0.18); shape.lineTo(-0.15, 0.18); shape.lineTo(-0.15, -0.5); shape.lineTo(0.15, -0.5); shape.lineTo(0.15, 0.18); shape.lineTo(0.42, 0.18); shape.closePath();
    const shapeGeo = new THREE.ShapeGeometry(shape);
    const arrowGlowMat = new THREE.MeshBasicMaterial({ color: '#8ef3ff', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
    const arrowGlow = new THREE.Mesh(shapeGeo, arrowGlowMat);
    arrowGlow.rotation.x = Math.PI / 2; arrowGlow.scale.set(1.35, 1.35, 1); arrowGlow.renderOrder = 31;
    const arrowMat = new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
    const arrow = new THREE.Mesh(shapeGeo, arrowMat);
    arrow.rotation.x = Math.PI / 2; arrow.position.y = 0.01; arrow.renderOrder = 32;
    const arrowPivot = new THREE.Group(); arrowPivot.add(arrowGlow, arrow); group.add(arrowPivot);
    group.visible = false;
    engine.scene.add(group);
    let goal = null;
    return {
      setGoal(g) { goal = g; if (!g) group.visible = false; },
      update(g, pos, floor, arrived = false) {
        goal = g;
        if (!g) { group.visible = false; return; }
        group.visible = true;
        const y = floorY(floor);
        const dx = g.x - pos.x, dz = g.z - pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const now = performance.now();
        // 목표 비콘: 황금 링(도착 시 초록) + 빛기둥 + 바운스 핀
        const baseColor = arrived ? '#34d399' : '#fbbf24';
        ringMat.color.set(baseColor); innerMat.color.set(baseColor);
        beamMat.color.set(arrived ? '#6ee7b7' : '#ffe082');
        pinMat.color.set(arrived ? '#b6ffd9' : '#ffffff');
        ring.visible = true;
        ring.position.set(g.x, y + 0.05, g.z);
        ring.scale.setScalar(1 + Math.sin(now * 0.004) * 0.12);
        ringMat.opacity = 0.68 + Math.sin(now * 0.004) * 0.22;
        inner.position.set(g.x, y + 0.047, g.z);
        innerMat.opacity = 0.16 + Math.sin(now * 0.004) * 0.06;
        beam.position.set(g.x, y + 1.32, g.z);
        beamMat.opacity = 0.11 + Math.sin(now * 0.0022) * 0.045;
        pin.position.set(g.x, y + 2.08 + Math.abs(Math.sin(now * 0.0026)) * 0.32, g.z);
        pinMat.rotation = Math.sin(now * 0.0017) * 0.06;
        // 바닥 화살표: 플레이어 → 목표 방향 (도착하면 숨김)
        const showArrow = !arrived && d > 0.9;
        arrowPivot.visible = showArrow;
        if (showArrow) {
          const off = 1.0 + Math.sin(now * 0.004) * 0.12;
          arrowPivot.position.set(pos.x + (dx / d) * off, y + 0.06, pos.z + (dz / d) * off);
          arrowPivot.rotation.y = Math.atan2(dx, dz);
          arrowMat.opacity = 0.78 + Math.sin(now * 0.005) * 0.18;
          arrowGlowMat.opacity = 0.22 + Math.sin(now * 0.005) * 0.1;
          const gs = 1.35 + Math.sin(now * 0.004) * 0.08;
          arrowGlow.scale.set(gs, gs, 1);
        }
      },
      get goal() { return goal; },
      get arrowVisible() { return arrowPivot.visible; },
      get visible() { return group.visible; },
      // QA용: 바닥 화살표의 월드 꼭대기·꼬리 좌표 (목표 방향 검증)
      get arrowWorld() {
        if (!arrowPivot.visible) return null;
        arrow.updateWorldMatrix(true, false);
        const tip = new THREE.Vector3(0, 0.72, 0).applyMatrix4(arrow.matrixWorld);
        const base = new THREE.Vector3(0, -0.5, 0).applyMatrix4(arrow.matrixWorld);
        return { tip: [tip.x, tip.y, tip.z], base: [base.x, base.y, base.z] };
      },
    };
  })();
  const orbit = attachOrbit(engine.camera, engine.renderer.domElement, {
    target: new THREE.Vector3(0, 1.2, 0), startTheta: -1.55, startPolar: 1.32, startDist: isSmall ? 7.8 : 6.4,
    minDist: 2.4, maxDist: 12, minPolar: 0.62, maxPolar: 2.0,
    dragThreshold: 7, rotateSpeedX: 0.0060, rotateSpeedY: 0.0042,
    autoApply: false, // 카메라 위치는 updateCamera 가 lookYaw/lookPitch + 벽 충돌(boom)로 매 프레임 계산
    onTap: (e) => handleCanvasTap(e),
  });

  // ---------- 그래프(길찾기): 복도 · 교실 문 · 실제 계단 ----------
  const nodes = new Map();
  const edges = new Map();
  function addNode(id, pos) { nodes.set(id, pos); edges.set(id, []); }
  function link(a, b, gate = null) { edges.get(a).push({ to: b, gate }); edges.get(b).push({ to: a, gate }); }
  (function buildGraph() {
    floorsWithRooms.forEach((f) => {
      const y = floorY(f);
      addNode(`cor_${f}_L`, new THREE.Vector3(-12.4, y, 0.05));
      addNode(`cor_${f}_R`, new THREE.Vector3(12.4, y, 0.05));
      let prev = `cor_${f}_L`;
      roomsOnFloor(f).forEach((r) => {
        const L = school.layout[r.code];
        addNode(`cor_${f}_${r.code}`, new THREE.Vector3(L.doorX, y, 0.08));
        addNode(`door_${r.code}`, new THREE.Vector3(L.doorX, y, -1.12));
        addNode(`room_${r.code}`, new THREE.Vector3(L.cx, y, -3.25));
        // 등록 지점: 교실 의자(정확한 좌표·좌판 높이 y 착석), 교실 왼쪽 통로, 칠판 정면
        const seat = school.seats[r.code];
        if (seat) addNode(`seat_${r.code}`, new THREE.Vector3(seat.x, y, seat.z));
        addNode(`aisle_${r.code}`, new THREE.Vector3(L.cx - L.roomW / 2 + 0.55, y, -3.35));
        addNode(`aisleF_${r.code}`, new THREE.Vector3(L.cx - L.roomW / 2 + 0.55, y, -6.45));
        addNode(`board_${r.code}`, new THREE.Vector3(L.cx, y, -6.45));
        link(prev, `cor_${f}_${r.code}`);
        link(`cor_${f}_${r.code}`, `door_${r.code}`);
        link(`door_${r.code}`, `room_${r.code}`);
        if (seat) link(`room_${r.code}`, `seat_${r.code}`);
        link(`room_${r.code}`, `aisle_${r.code}`);
        link(`aisle_${r.code}`, `aisleF_${r.code}`);
        link(`aisleF_${r.code}`, `board_${r.code}`);
        prev = `cor_${f}_${r.code}`;
      });
      link(prev, `cor_${f}_R`);
    });
    floorsWithRooms.forEach((f) => {
      if (f >= lastFloor) return;
      const st = school.stairsPath(f);
      addNode(`st_${f}_a`, st.a); addNode(`st_${f}_b`, st.b); addNode(`st_${f}_c`, st.c); addNode(`st_${f}_d`, st.d);
      const gate = () => !!state.stairsOpen[f];
      link(`cor_${f}_R`, `st_${f}_a`, gate);
      link(`st_${f}_a`, `st_${f}_b`);
      link(`st_${f}_b`, `st_${f}_c`);
      link(`st_${f}_c`, `st_${f}_d`);
      link(`st_${f}_d`, `cor_${floorsWithRooms[floorsWithRooms.indexOf(f) + 1] || (f + 1)}_R`, gate);
    });
    if (floorsWithRooms.includes(3)) {
      addNode('exit', new THREE.Vector3(-13.15, floorY(3), 0.05));
      link('cor_3_L', 'exit', () => state.exitOpen);
    }
  })();

  function findPath(from, to) {
    if (!nodes.has(from) || !nodes.has(to)) return null;
    if (from === to) return [from];
    const q = [from]; const prev = new Map([[from, null]]);
    while (q.length) {
      const cur = q.shift();
      for (const e of edges.get(cur) || []) {
        if (e.gate && !e.gate()) continue;
        if (prev.has(e.to)) continue;
        prev.set(e.to, cur);
        if (e.to === to) {
          const path = [to]; let p = cur;
          while (p != null) { path.unshift(p); p = prev.get(p); }
          return path;
        }
        q.push(e.to);
      }
    }
    return null;
  }

  let curNode = null;
  function setAvatarAtNode(id) {
    const p = nodes.get(id); if (!p) return;
    avatar.root.position.copy(p);
    curNode = id;
  }
  function goTo(nodeId, { onArrive = null, speed = 2.45, force = true, auto = false } = {}) {
    // 다른 이동(바로 안내·퀵 칩·터치 등)이 들어오면 자동 이동은 즉시 끄고 제어권을 사용자에게 돌린다
    if (!auto && (autoWalk.on || autoWalk.active)) stopAutoWalkByUser('user');
    if (avatar.isSeated) { const n = nodes.get(curNode) || nodes.get(nearestNode(avatar.root.position)); avatar.forceStand(n ? n.y : floorY(state.floor)); }
    if (avatar.isMoving) {
      if (!force) return false;
      avatar.cancelWalk();
      curNode = null;
    }
    if (!nodes.has(nodeId)) return false;
    if (!curNode || !nodes.has(curNode)) curNode = resolveStartNode();
    const path = findPath(curNode, nodeId);
    if (!path) return null;
    if (path.length === 1) { curNode = nodeId; onArrive && onArrive(); return true; }
    const pts = path.slice(1).map((id) => nodes.get(id));
    camModeOverride = null;
    resetLook(); // 자동 이동(지금 할 일·퀵 칩) 시작 → 시선을 부드럽게 정면으로
    avatar.walkPath(pts, { speed, onArrive: () => { curNode = nodeId; onArrive && onArrive(); } });
    return true;
  }
  function nearestNode(pos) {
    let best = null, bd = 1e9;
    nodes.forEach((p, id) => { const d = p.distanceToSquared(pos); if (d < bd) { bd = d; best = id; } });
    return best;
  }
  // 자유 이동(자판·D패드) 뒤에는 curNode 가 비어 있음 — 교실 안이면 의자 노드(seat)가 아니라 교실 노드에서 출발해야
  // 문으로 바로 나가 다음 반으로 걸어갈 수 있음.
  function resolveStartNode() {
    if (curNode && nodes.has(curNode)) return curNode;
    const ap = avatar.root.position;
    if (ap.z < -2.05) {
      const room = roomOfAvatar();
      if (room && nodes.has(`room_${room.code}`)) return `room_${room.code}`;
    }
    return nearestNode(ap);
  }

  // ---------- 카메라 모드 + 사용자 360° 시선(look.yaw · look.pitch) ----------
  let curCamMode = 'corridor';
  let camModeOverride = null;      // 'board'
  let camTargetOverride = null;
  const _tv = new THREE.Vector3();
  const _roomCamGoal = new THREE.Vector3();
  const _roomTgtGoal = new THREE.Vector3();
  const _offV = new THREE.Vector3();

  // 사용자가 드래그·◀▶ 버튼으로 정한 시선 오프셋 — 손을 떼도 그대로 유지된다(스냅백 없음).
  //   look.yaw  : 기본 카메라 방향 기준 좌우 360° 자유 회전(rad · 랩어라운드)
  //   look.pitch: 기본 상하 기울기 기준 위아래 오프셋(rad · ±0.55 제한 → 뒤집히지 않음)
  const LOOK_PITCH_MAX = 0.55;
  const PHI_MIN = 0.72, PHI_MAX = 1.95;
  const look = { yaw: 0, pitch: 0 };
  let lookHoming = false;          // 자동 이동(지금 할 일)·↺ 시선 초기화 → 부드럽게 정면(0)으로
  let baseThetaCur = -1.55, curBaseTheta = -1.55;
  let basePhi = 1.32, baseDist = isSmall ? 7.8 : 6.4;

  // 오른쪽 ◀ 🔄 ▶ 시선 회전 필 — 꾹 누르면 연속 회전(약 3초에 한 바퀴) · 톡 누르면 한 칸(≈30°)
  const ROT_SPEED = 2.1;         // rad/s
  const ROT_TAP_STEP = 0.52;     // rad (≈ 30°)
  let rotHold = null;            // { dir, id, btn, applied }

  function resetLook(instant = false) {
    if (instant) { look.yaw = 0; look.pitch = 0; lookHoming = false; }
    else lookHoming = true;
  }
  function wrapRad(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function angDiff(a, b) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return d; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function roomOfAvatar() {
    const L = Object.values(school.layout).find((x) => Math.abs(x.cx - avatar.root.position.x) < x.roomW / 2 + 0.3 && Math.abs(floorY(x.floor) - avatar.root.position.y) < 1.6);
    return L || null;
  }
  function boardRoom() {
    const fr = roomsOnFloor(state.floor);
    const nc = nextClass();
    const code = nc && nc.floor === state.floor ? nc.code : (fr[0] && fr[0].code);
    return code ? school.layout[code] : Object.values(school.layout)[0];
  }

  // 카메라 계산 — 매 프레임 "기본 구도 + 사용자 시선(look)" 으로 새로 만든다.
  // · 예전 코드는 손을 떼면(theta 유지 중이 아닐 때) 기본 각도로 강제로 되돌려서
  //   180°를 넘기거나 교실 안에서 드래그하면 시점이 스냅백했다 → 이제 look 은 손을 떼도 유지.
  // · 카메라 위치는 목표점 주위 궤도(360°) + 벽/바닥/천장 충돌(boom) — 좁은 복도·교실에서도
  //   벽 밖으로 새지 않고 끊김 없이 한 바퀴 돈다.
  let camSideX = -1; // 복도에서 벽에 막혀 카메라를 복도 축(x)으로 밀어낼 때의 방향(직전 값 유지)
  function updateCamera(dt, realDt = dt) {
    const ap = avatar.root.position;
    const rdt = Math.max(dt, realDt || dt);
    let mode = 'corridor';
    if (camModeOverride === 'board') mode = 'board';
    else if (ap.z < -1.65 && roomOfAvatar()) mode = 'room';
    else if (state.floor === 3 && ap.x < -11.2 && Math.abs(ap.y - floorY(3)) < 1.2) mode = 'exit';
    if (mode !== curCamMode) {
      // 모드가 바뀌면(교실 진입·복귀 등) 기본 구도가 달라지므로 사용자 시선은 정면으로
      curCamMode = mode;
      look.yaw = 0; look.pitch = 0; lookHoming = false;
    }
    const k = Math.min(1, rdt * (mode === 'corridor' ? 3.4 : 3.6));

    // 각 모드의 기본 카메라 구도(기준 시선·상하각·거리·목표점)와 카메라가 머무는 상자(벽 안쪽)
    let baseTheta, phiGoal, distGoal, bounds;
    if (mode === 'room') {
      // 교실 안 카메라 — 기본은 칠판 쪽(방 뒤)에서 문 쪽을 바라보는 구도 (아바타+문이 한 화면)
      const L = roomOfAvatar() || boardRoom();
      const x0 = L.cx - L.roomW / 2, x1 = L.cx + L.roomW / 2, y0 = floorY(L.floor);
      const bias = -0.45 * clamp((ap.z + 7.0) / 3.0, 0.4, 1);
      _roomCamGoal.set(L.cx, y0 + 2.55, -8.05);
      _roomTgtGoal.set(clamp(ap.x + bias, x0 + 0.55, x1 - 0.55), y0 + 1.05, clamp(ap.z + 0.3, -7.95, -2.35));
      _tv.copy(_roomTgtGoal);
      _offV.copy(_roomCamGoal).sub(_roomTgtGoal);
      const dGoal = Math.max(1.2, _offV.length());
      phiGoal = Math.acos(clamp(_offV.y / dGoal, -1, 1));
      baseTheta = Math.atan2(_offV.x, _offV.z);
      distGoal = dGoal;
      bounds = { x0: x0 + 0.38, x1: x1 - 0.38, y0: y0 + 0.45, y1: y0 + ROOM_H - 0.22, z0: -8.02, z1: -2.18 };
    } else if (mode === 'exit') {
      _tv.set(-13.25, floorY(3) + 1.45, 0);
      phiGoal = 1.36; distGoal = isSmall ? 6.2 : 5.3; baseTheta = Math.PI / 2;
      bounds = { x0: -13.75, x1: 18.55, y0: floorY(3) + 0.45, y1: floorY(3) + COR_H - 0.25, z0: -1.78, z1: 1.78 };
    } else if (mode === 'board') {
      const L = (camTargetOverride && school.layout[camTargetOverride]) || boardRoom();
      _tv.set(L.cx, floorY(L.floor) + 1.6, -7.95);
      phiGoal = 1.5; distGoal = isSmall ? 4.6 : 4.05; baseTheta = 0;
      const x0 = L.cx - L.roomW / 2, x1 = L.cx + L.roomW / 2, y0 = floorY(L.floor);
      bounds = { x0: x0 + 0.38, x1: x1 - 0.38, y0: y0 + 0.45, y1: y0 + ROOM_H - 0.22, z0: -8.02, z1: -2.18 };
    } else {
      // 복도 — 아바타 왼쪽에서 복도 길(+x)을 바라보는 기본 구도
      const dDist = isSmall ? 7.8 : 6.4;
      let tx = ap.x;
      if (tx - dDist * 0.92 < -13.5) tx = -13.5 + dDist * 0.92; // 왼쪽 끝(1-1 문 앞)에서도 카메라가 벽에 막히지 않게 시선 중심을 오른쪽으로
      // 시선을 돌리는 동안(드래그·◀▶·유지된 look)에는 중심을 아바타로 → 한 바퀴 어느 각도에서도 아바타가 화면 안에 남는다
      const orbitBlend = clamp(Math.abs(look.yaw) / 0.5, 0, 1);
      _tv.set(ap.x + (tx - ap.x) * (1 - orbitBlend), ap.y + 1.2, ap.z + 0.16);
      phiGoal = 1.32; distGoal = dDist; baseTheta = -1.55;
      bounds = { x0: -13.75, x1: 18.55, y0: ap.y + 0.45, y1: ap.y + COR_H - 0.25, z0: -1.45, z1: 1.72 };
    }

    // 목표점 · 기본 시선각 · 기본 상하각 · 거리 부드럽게 추적
    //  · 목표점이 벽 상자 밖으로 나가면(아바타가 창가 벽에 붙을 때 등) boom 이 0으로 무너져 카메라가 반대편으로 튀었음 → 목표점을 상자 안으로 클램프
    _tv.x = clamp(_tv.x, bounds.x0 + 0.05, bounds.x1 - 0.05);
    _tv.z = clamp(_tv.z, bounds.z0 + 0.05, bounds.z1 - 0.2);
    orbit.state.target.lerp(_tv, k);
    baseThetaCur += angDiff(baseThetaCur, baseTheta) * Math.min(1, rdt * 6);
    const kr = Math.min(1, rdt * (mode === 'room' ? 6 : 3));
    basePhi += (phiGoal - basePhi) * kr;
    baseDist += (distGoal - baseDist) * kr;
    curBaseTheta = baseThetaCur;

    if (orbit.isDragging()) {
      // 드래그 중: 엔진(attachOrbit)이 갱신한 theta/phi 에서 사용자 시선 오프셋을 읽는다
      look.yaw = wrapRad(orbit.state.theta - baseThetaCur);
      look.pitch = clamp(orbit.state.phi - basePhi, -LOOK_PITCH_MAX, LOOK_PITCH_MAX);
      lookHoming = false;
    } else {
      if (rotHold) {
        // ◀ ▶ 회전 버튼을 누르고 있는 동안 연속 회전
        const d = rotHold.dir * ROT_SPEED * Math.min(rdt, 0.1);
        look.yaw = wrapRad(look.yaw + d);
        rotHold.applied += Math.abs(d);
        lookHoming = false;
      }
      if (lookHoming) {
        // 자동 이동(지금 할 일)·↺ 시선 초기화 → 부드럽게 정면으로
        const homeK = Math.min(0.62, Math.min(rdt, 0.10) * 6.5); // 프레임이 한 번 튀어도(0.5s) 한 프레임에 확 꺾이지 않게 상한
        look.yaw += angDiff(look.yaw, 0) * homeK;
        look.pitch += (0 - look.pitch) * homeK;
        if (Math.abs(look.yaw) < 0.012 && Math.abs(look.pitch) < 0.012) { look.yaw = 0; look.pitch = 0; lookHoming = false; }
      }
    }

    const theta = baseThetaCur + look.yaw;
    const phi = clamp(basePhi + look.pitch, PHI_MIN, PHI_MAX);
    orbit.state.theta = theta;
    orbit.state.phi = phi;
    orbit.state.dist = baseDist;

    // 궤도 위 카메라 위치 + 벽/바닥/천장 충돌(boom): 목표점에서 카메라 방향으로 나가다 상자에 닿으면 그만큼 당긴다
    const tgt = orbit.state.target;
    const ox = Math.sin(phi) * Math.sin(theta), oy = Math.cos(phi), oz = Math.sin(phi) * Math.cos(theta);
    let t = baseDist;
    if (ox > 1e-5) t = Math.min(t, (bounds.x1 - tgt.x) / ox); else if (ox < -1e-5) t = Math.min(t, (bounds.x0 - tgt.x) / ox);
    if (oy > 1e-5) t = Math.min(t, (bounds.y1 - tgt.y) / oy); else if (oy < -1e-5) t = Math.min(t, (bounds.y0 - tgt.y) / oy);
    if (oz > 1e-5) t = Math.min(t, (bounds.z1 - tgt.z) / oz); else if (oz < -1e-5) t = Math.min(t, (bounds.z0 - tgt.z) / oz);
    t = Math.max(0.8, Math.min(t, baseDist));
    const cam = engine.camera;
    let cx = clamp(tgt.x + ox * t, bounds.x0, bounds.x1);
    let cy = clamp(tgt.y + oy * t, bounds.y0, bounds.y1);
    let cz = clamp(tgt.z + oz * t, bounds.z0, bounds.z1);
    // 🛡️ 20261222-autowalk1: 회전 시 벽 충돌로 카메라가 아바타 몸통 속으로 파고들던 문제 수리
    //  · 아바타와의 수평 거리 하한(MIN_CAM_DIST) 보장 — 복도는 x축으로 길기 때문에 모자란 거리만큼 복도 축(x)으로 밀어낸다
    //  · z 는 벽 안쪽(bounds)을 절대 벗어나지 않는다 → 몸통 속·벽 밖 모두 0
    const MIN_CAM_DIST = mode === 'corridor' ? (isSmall ? 3.2 : 3.0) : 1.8;
    const hx = cx - ap.x, hz = cz - ap.z;
    const hd = Math.hypot(hx, hz);
    if (mode === 'corridor' && Math.abs(ox) > 0.35) camSideX = ox >= 0 ? 1 : -1;
    if (hd < MIN_CAM_DIST) {
      // 궤도 방향(ox,oz) 기준으로 밀어내기 — 벽에 막혀 줄어든 현재 벡터(hx,hz)가 아니라 원래 보려던 방향을 쓴다
      const ol = Math.hypot(ox, oz) || 1;
      const ux = ox / ol, uz = oz / ol;
      let nx = clamp(ap.x + ux * MIN_CAM_DIST, bounds.x0, bounds.x1);
      let nz = clamp(ap.z + uz * MIN_CAM_DIST, bounds.z0, bounds.z1);
      const ddz = nz - ap.z;
      if (Math.hypot(nx - ap.x, ddz) < MIN_CAM_DIST - 0.001) {
        // 벽(z)에 막혀 모자라면 복도 축(x)으로 밀기 — 경계에 막히면 반대 방향으로
        const need = Math.sqrt(Math.max(0, MIN_CAM_DIST * MIN_CAM_DIST - ddz * ddz));
        nx = clamp(ap.x + camSideX * need, bounds.x0, bounds.x1);
        if (Math.hypot(nx - ap.x, ddz) < MIN_CAM_DIST - 0.001) nx = clamp(ap.x - camSideX * need, bounds.x0, bounds.x1);
      }
      cx = nx; cz = nz;
      cy = clamp(tgt.y + oy * MIN_CAM_DIST, bounds.y0, bounds.y1);
    }
    cam.position.set(cx, cy, cz);
    cam.lookAt(tgt);
  }

  // ---------- 오른쪽 시선 회전 필(◀ 🔄 ▶) — 톡/꾹 · 멀티터치 독립(pointerId + 캡처) ----------
  function endRotHold(e) {
    if (!rotHold) return;
    if (e && e.pointerId != null && rotHold.id != null && e.pointerId !== rotHold.id) return;
    const { btn, applied, dir } = rotHold;
    rotHold = null;
    btn.classList.remove('active');
    // 톡 눌렀을 때도 한 칸(≈30°)은 확실히 돌아가게 남은 양을 채운다
    if (applied < ROT_TAP_STEP) { look.yaw = wrapRad(look.yaw + dir * (ROT_TAP_STEP - applied)); lookHoming = false; }
  }
  camCtl?.querySelectorAll('.cam-btn').forEach((btn) => {
    const kind = btn.dataset.cam;
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    if (kind === 'reset') {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        try { btn.blur(); } catch (_) {}
        sfx.sfxTap();
        resetLook();
        stageToast(`↺ ${t('cam.resetToast')}`, 1100);
      });
      return;
    }
    const dir = kind === 'left' ? 1 : -1; // ◀ = 시점 왼쪽 회전 · ▶ = 시점 오른쪽 회전
    btn.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button > 0) return;
      e.preventDefault(); sfx.sfxTap();
      try { btn.setPointerCapture && btn.setPointerCapture(e.pointerId); } catch (_) {}
      if (rotHold && rotHold.btn) rotHold.btn.classList.remove('active');
      rotHold = { dir, id: e.pointerId, btn, applied: 0 };
      btn.classList.add('active');
      lookHoming = false;
    });
    btn.addEventListener('pointerup', endRotHold);
    btn.addEventListener('pointercancel', endRotHold);
    btn.addEventListener('lostpointercapture', endRotHold);
  });

  // ---------- HUD ----------
  // 🏁 3스테이지 층 진행 바 (20261222-autowalk1) — 1층 → 2층 → 3층 → EXIT, 지금 단계는 빛나고, 끝난 층은 ✓
  function floorStats(f) {
    const fr = roomsOnFloor(f);
    const d = fr.filter((r) => state.done.has(r.code)).length;
    return { total: fr.length, done: d, complete: fr.length > 0 && d === fr.length };
  }
  // 지금 진행 중인(아직 안 끝난) 첫 번째 층 · 모든 층을 끝냈으면 null → EXIT 가 현재 단계
  function activeFloorStage() {
    const f = floorsWithRooms.find((fl) => !floorStats(fl).complete);
    return f === undefined ? null : f;
  }
  function stageTrackHtml() {
    const active = activeFloorStage();
    const parts = [];
    floorsWithRooms.forEach((f, i) => {
      const st = floorStats(f);
      const cls = st.complete ? 'done' : (f === active ? 'cur' : 'lock');
      const ico = st.complete ? '✓' : (f === active ? '📍' : '🔒');
      const cnt = f === active ? `(${st.done}/${st.total})` : (st.complete ? `${st.done}/${st.total}` : '');
      parts.push(`<span class="sb-node ${cls}" data-stage="floor-${f}"><span class="sb-ico">${ico}</span><span class="sb-lb">${esc(t('home.floorLabel', { n: f }))}</span>${cnt ? `<span class="sb-cnt">${esc(cnt)}</span>` : ''}</span>`);
      const isLast = i === floorsWithRooms.length - 1;
      const linkDone = isLast ? state.exitOpen : st.complete;
      parts.push(`<span class="sb-link ${linkDone ? 'done' : ''}" aria-hidden="true">→</span>`);
    });
    const exitCur = active === null;
    const exitCls = state.exitOpen ? `${exitCur ? 'cur' : 'done'} exit open` : 'lock exit';
    const exitIco = state.exitOpen ? '🚪' : '🏁';
    parts.push(`<span class="sb-node ${exitCls}" data-stage="exit"><span class="sb-ico">${exitIco}</span><span class="sb-lb">EXIT</span></span>`);
    return parts.join('');
  }
  function stageSubHtml() {
    const total = roomsAll.length;
    const d = state.done.size;
    let left = '';
    if (state.exitOpen) {
      left = `<span class="sb-keys open">${esc(t('stage.exitOpen'))}</span>`;
    } else {
      const f = activeFloorStage() ?? state.floor;
      const st = floorStats(f);
      left = `<span class="sb-keys">${esc(t('stage.keysLeft', { floor: t('home.floorLabel', { n: f }), n: Math.max(0, st.total - st.done) }))}</span>`;
    }
    return `${left}<span class="sb-sep" aria-hidden="true">·</span><span class="sb-total">${esc(t('stage.total', { d, t: total }))}</span>`;
  }
  function renderStageBar() {
    if (!stageBar) return;
    stageBar.setAttribute('aria-label', t('stage.label'));
    stageBar.innerHTML = `<div class="sb-track">${stageTrackHtml()}</div><div class="sb-sub">${stageSubHtml()}</div>`;
    stageBar.dataset.floor = String(state.floor);
    stageBar.dataset.active = String(activeFloorStage() ?? 'exit');
  }
  function updateHud() {
    const sc = root.querySelector('#pg-score'); if (sc) sc.textContent = String(state.score);
    const fl = root.querySelector('#pg-floor'); if (fl) fl.textContent = t('play.floorBadge', { n: state.floor, g: floorInfo(state.floor).grade });
    const fb = root.querySelector('#pg-floor-badge');
    if (fb) fb.innerHTML = `🏫 <b>${esc(t('home.floorLabel', { n: state.floor }))}</b> · ${esc(t('home.gradeLabel', { n: floorInfo(state.floor).grade }))}`;
    if (state.exitOpen) { exitHint.textContent = `🚪 ${t('play.exitToast').replace('🚪 ', '')}`; exitHint.classList.add('open'); }
    else { exitHint.textContent = `🔒 EXIT`; exitHint.classList.remove('open'); }
    renderStageBar();
    renderQuickChips();
    updateNavTask(true);
  }

  // 우하단 빠른 이동 칩 — 현재 층 교실(다음 목표 강조) 로 바로 걸어가기 (독도 전시관 퀵 칩과 동일 감성)
  function renderQuickChips() {
    if (!quickEl) return;
    const fr = roomsOnFloor(state.floor);
    const nc = nextClass();
    quickEl.innerHTML = fr.map((r) => {
      const cls = state.done.has(r.code) ? 'done' : state.open.has(r.code) ? 'open' : (nc && nc.code === r.code ? 'now' : '');
      const icon = state.done.has(r.code) ? '✅' : state.open.has(r.code) ? '🚪' : (nc && nc.code === r.code ? '🔑' : '🔒');
      return `<button type="button" class="quick-chip ${cls}" data-qclass="${esc(r.code)}"><span class="qc-ic">${icon}</span>${esc(r.code)}</button>`;
    }).join('') + (state.exitOpen ? `<button type="button" class="quick-chip open" data-qexit="1"><span class="qc-ic">🚪</span>EXIT</button>` : '');
    quickEl.querySelectorAll('.quick-chip').forEach((b) => b.addEventListener('click', () => {
      sfx.sfxTap();
      try { b.blur(); } catch (_) {}
      if (b.dataset.qexit) { camModeOverride = null; queue.cancel(); if (goTo('exit', { speed: 3.0 }) === null) toast(t('voice.noPath')); return; }
      const code = b.dataset.qclass;
      if (state.done.has(code)) { toast(t('play.alreadyDone')); return; }
      queue.cancel(); camModeOverride = null;
      const ok = goTo(`door_${code}`, { speed: 3.0 });
      if (ok === null) toast(t('voice.noPath'));
    }));
    syncBottomUi();
  }

  function setBubble(txt) { bubble.textContent = txt; bubble.classList.remove('hide'); }
  function hideBubble() { bubble.classList.add('hide'); }
  function stageToast(txt, ms = 1600, mode = '') {
    stageToastEl.textContent = txt;
    stageToastEl.classList.toggle('arr', mode === 'arr');
    stageToastEl.classList.add('on');
    clearTimeout(stageToast._t); stageToast._t = setTimeout(() => stageToastEl.classList.remove('on'), ms);
  }
  function burst(emoji) {
    for (let i = 0; i < 5; i++) {
      const el = document.createElement('div'); el.className = 'emoji-burst'; el.textContent = emoji;
      el.style.left = `${36 + Math.random() * 28}%`; el.style.top = `${38 + Math.random() * 20}%`; el.style.animationDelay = `${i * 0.08}s`;
      stage.appendChild(el); setTimeout(() => el.remove(), 1800);
    }
  }

  // ---------- 패널 ----------
  function currentObjective() {
    const nc = nextClass();
    if (!nc) {
      if (state.exitOpen && state.floor === 3) {
        return { kind: 'exit', title: t('play.actExit'), sub: t('play.descExit'), label: t('play.actExit'), act: () => doExit() };
      }
      return { kind: 'done', title: t('play.descDone'), sub: '', label: t('play.goHome'), act: () => leave() };
    }
    if (state.open.has(nc.code)) {
      return { kind: 'enter', code: nc.code, title: t('play.actEnter', { name: nc.code }), sub: t('play.descEnter', { name: nc.code }), label: t('play.actEnter', { name: nc.code }), act: () => enterClass(nc.code) };
    }
    if (nc.floor === state.floor) {
      return { kind: 'quiz', code: nc.code, title: t('play.actQuiz', { name: nc.code }), sub: t('play.descQuiz', { name: nc.code }), label: t('play.actQuiz', { name: nc.code }), act: () => openQuiz(nc.code) };
    }
    const fr = roomsOnFloor(state.floor);
    const allDone = fr.length && fr.every((r) => state.done.has(r.code));
    if (allDone && state.stairsOpen[state.floor] && state.floor < lastFloor) {
      const nf = floorsWithRooms[floorsWithRooms.indexOf(state.floor) + 1] || (state.floor + 1);
      return { kind: 'stairs', title: t('play.actStairs', { floor: nf }), sub: t('play.descStairs', { floor: state.floor }), label: t('play.actStairs', { floor: nf }), act: () => goUp() };
    }
    if (state.exitOpen && state.floor === 3) {
      return { kind: 'exit', title: t('play.actExit'), sub: t('play.descExit'), label: t('play.actExit'), act: () => doExit() };
    }
    // 그 밖의 경우(다른 층 반이 다음 목표) → 계단으로
    const nf = Math.min(lastFloor, state.floor + 1);
    return { kind: 'stairs', title: t('play.actStairs', { floor: nf }), sub: t('play.descStairs', { floor: state.floor }), label: t('play.actStairs', { floor: nf }), act: () => goUp() };
  }

  // ---------- 모바일 심플 내비게이션: 맨 위 1줄 목표 배지 + 목표 앞 [👆 클릭하세요] ----------
  function goalForObjective(obj = currentObjective()) {
    const fl = state.floor;
    if (obj.kind === 'quiz' || obj.kind === 'enter') {
      const code = obj.code;
      const L = school.layout[code];
      const roomGoal = obj.kind === 'enter';
      const p = roomGoal
        ? (nodes.get(`room_${code}`) || new THREE.Vector3(L.cx, floorY(fl), -3.25))
        : (nodes.get(`door_${code}`) || new THREE.Vector3(L.doorX, floorY(fl), -1.12));
      return {
        kind: obj.kind, x: p.x, z: p.z, near: roomGoal ? 1.7 : 2.05,
        label: roomGoal ? t('ux.goRoom', { name: code }) : t('ux.goClass', { name: code }),
        sub: obj.kind === 'quiz' ? t('ux.subQuiz', { name: code }) : t('ux.subEnter', { name: code }),
        act: () => (obj.kind === 'quiz' ? openQuiz(code) : enterClass(code)),
      };
    }
    if (obj.kind === 'stairs') {
      const nf = floorsWithRooms[floorsWithRooms.indexOf(fl) + 1] || (fl + 1);
      const p = nodes.get(`st_${fl}_a`) || new THREE.Vector3(13.6, floorY(fl), 0.9);
      return { kind: 'stairs', x: p.x, z: p.z, near: 2.6, label: t('ux.goStairs', { floor: nf }), sub: t('ux.subStairs', { floor: nf }), act: () => goUp() };
    }
    if (obj.kind === 'exit') {
      const p = nodes.get('exit') || new THREE.Vector3(-13.15, floorY(3), 0.05);
      return { kind: 'exit', x: p.x, z: p.z, near: 2.6, label: t('ux.goExit'), sub: t('ux.subExit'), act: () => doExit() };
    }
    return null;
  }
  let lastNavKey = '';
  let nearKey = '';
  let lastNavText = '';
  let navGoalCur = null;
  let navArrivedCur = false;
  // 🧭 시선(카메라) 기준 8방향 — 앞쪽 ↑ / 오른쪽 앞 ↗ / 오른쪽 → … (20261222-autowalk1)
  const _navFwd = new THREE.Vector3();
  function navDirText(dx, dz) {
    engine.camera.getWorldDirection(_navFwd);
    let fx = _navFwd.x, fz = _navFwd.z;
    const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    const rx = -fz, rz = fx; // 카메라 기준 오른쪽
    const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
    let idx = Math.round(ang / (Math.PI / 4));
    if (idx < 0) idx += 8;
    idx %= 8;
    const key = 'nav.d' + idx;
    return t(key);
  }
  function navArriveRadius(kind) {
    return kind === 'stairs' ? 1.6 : kind === 'exit' ? 1.5 : 1.15;
  }
  function updateNavTask(force = false) {
    if (cleanedUp) return;
    const obj = currentObjective();
    const goal = goalForObjective(obj);
    const key = [obj.kind, obj.code || '', obj.floor || '', state.floor, state.done.size, state.open.size, state.exitOpen ? 1 : 0, getLang(), goal ? 1 : 0].join('|');
    if (force || key !== lastNavKey) {
      lastNavKey = key;
      lastNavText = '';
      // 1줄 '지금 할 일' 미션 큐(본문) + 방향·거리(메타) — 20261222-autowalk1
      navTextEl.textContent = obj.title || obj.label || '';
      navEl.dataset.kind = obj.kind || '';
      if (!goal) {
        navMetaEl.textContent = '';
        navEl.classList.add('is-done');
        navEl.classList.remove('arrived');
      }
      panelSlimText.textContent = `📍 ${obj.title || obj.label || ''}`;
      if (goal) nearCtaSub.textContent = goal.sub;
      guide.setGoal(goal);
      if (navGoEl) navGoEl.hidden = !goal;
      renderStageBar();
    }
    if (goal) {
      const ap = avatar.root.position;
      const dx = goal.x - ap.x, dz = goal.z - ap.z;
      const d = Math.hypot(dx, dz);
      const near = d <= goal.near;
      const arrived = d <= navArriveRadius(goal.kind);
      const navTxt = arrived
        ? t('nav.arrivedShort')
        : t('nav.distDir', { dist: d.toFixed(1), dir: navDirText(dx, dz) });
      if (navTxt !== lastNavText) { lastNavText = navTxt; navMetaEl.textContent = navTxt; }
      navEl.classList.remove('is-done');
      navEl.classList.toggle('arrived', arrived);
      if (arrived && !navArrivedCur && !quizOpen) { try { sfx.sfxCorrect(); } catch (_) {} }
      navGoalCur = goal; navArrivedCur = arrived;
      if (navEl.dataset.dist !== d.toFixed(1)) navEl.dataset.dist = d.toFixed(1);
      const nk = goal.kind + (near ? '1' : '0') + '|' + goal.sub;
      if (nk !== nearKey) {
        nearKey = nk;
        nearCta.hidden = !near;
        nearCta.classList.toggle('on', near);
        nearCta.dataset.kind = goal.kind;
        nearCta.dataset.sub = goal.sub;
        syncBottomUi();
      }
    } else {
      navGoalCur = null; navArrivedCur = false;
      if (navGoEl) navGoEl.hidden = true;
      if (nearKey !== 'none') {
        nearKey = 'none';
        nearCta.hidden = true;
        nearCta.classList.remove('on');
        syncBottomUi();
      }
    }
    if (roomOutBtn) {
      const inRoom = !!insideRoom();
      roomOutBtn.hidden = !inRoom;
      roomOutBtn.classList.toggle('on', inRoom);
    }
    guide.update(goal, avatar.root.position, state.floor, navArrivedCur);
    if (autoBtn && autoBtn.hidden !== !autoWalkAllowed()) syncAutoBtn(); // 향후 배틀 모드 진입(window.__hyBattleMode) 즉시 반영
    syncBottomUi(); // [👆 클릭하세요] 등장 애니메이션·리사이즈·모드 전환 뒤에도 토스트/말풍선과 항상 14px 이상 띄움
  }
  // [🧭 바로 안내] — 현재 목표까지 자동으로 걸어가요 (20261222-autowalk1)
  function guideToGoal() {
    if (cleanedUp) return;
    const obj = currentObjective();
    const goal = goalForObjective(obj);
    if (!goal) return;
    try { navGoEl && navGoEl.blur(); } catch (_) {}
    sfx.sfxTap();
    queue.cancel();
    camModeOverride = null;
    if (obj.kind === 'quiz') {
      const ok = goTo(`door_${obj.code}`, { speed: 3.0 });
      if (ok === null) toast(t('voice.noPath'));
    } else if (obj.kind === 'enter') enterClass(obj.code);
    else if (obj.kind === 'stairs') goUp();
    else if (obj.kind === 'exit') doExit();
    else if (obj.kind === 'done') leave();
  }
  navGoEl?.addEventListener('click', guideToGoal);

  // =========================================================================
  // 🚶 자동 이동 — 혼자 방탈출·훈련 모드 전용 (20261222-autowalk1 · 성헌님 10번 원칙)
  //  · [🚶 자동 이동] 토글 ON → 다음 목표(교실 문 · 계단 · EXIT)까지 기존 바닥 화살표·웨이포인트
  //    길찾기 그래프를 그대로 따라 부드럽게 걷고, 도착하면 자동 정지한다.
  //  · 문제는 절대 자동으로 풀지 않는다 — 도착 후 문을 눌러 사용자가 직접 문제를 푼다.
  //  · 배틀·대회·멀티플레이(mode=battle|tournament|multiplayer·mp 플래그·향후 배틀 모드 진입)에서는
  //    버튼 비노출 + 호출 차단(autoWalkAllowed).
  //  · 방향키·D패드·터치·음성 명령으로 직접 조작하면 즉시 자동 이동을 끄고 제어권을 돌려준다.
  //  · 자동 이동을 1회라도 쓴 판은 state.autoWalkUsed → [자동 안내 완주] 배지 + 기록 분리.
  // =========================================================================
  const BATTLE_MODES = new Set(['battle', 'tournament', 'multiplayer', 'mp', 'competition', 'ranked', 'duel', 'pvp']);
  function isBattleQuery(q) {
    if (!q) return false;
    const mode = String(q.mode || q.playmode || q.playMode || q.type || '').toLowerCase();
    if (BATTLE_MODES.has(mode)) return true;
    const on = (v) => v === '1' || v === 'true' || v === 'yes' || v === 'on';
    return on(q.battle) || on(q.tournament) || on(q.multiplayer) || on(q.mp) || on(q.ranked) || on(q.pvp) || !!(q.room || q.match || q.opponent);
  }
  let battleContext = isBattleQuery(query) || window.__hyBattleMode === true;
  // 배틀·대회·멀티플레이에서는 자동 이동 절대 금지 — 버튼 비노출 + 모든 호출을 여기서 차단
  function autoWalkAllowed() {
    if (window.__hyBattleMode === true) battleContext = true;
    return !battleContext;
  }
  // 향후 배틀 모드에 진입할 때 호출하는 가드 (자동 이동 즉시 정지 + 버튼 숨김)
  function setBattleMode(on) {
    battleContext = !!on;
    if (battleContext && (autoWalk.on || autoWalk.active)) stopAutoWalkByUser('user', { silent: true });
    syncAutoBtn();
    return battleContext;
  }
  const autoWalk = { on: false, active: false, targetKind: null, targetCode: null };
  let lastAutoMsg = '';

  function syncAutoBtn() {
    if (!autoBtn) return;
    const allowed = autoWalkAllowed();
    autoBtn.hidden = !allowed;
    autoBtn.classList.toggle('on', !!autoWalk.on);
    autoBtn.classList.toggle('running', !!(autoWalk.on && autoWalk.active));
    autoBtn.setAttribute('aria-pressed', autoWalk.on ? 'true' : 'false');
    autoBtn.setAttribute('aria-label', autoWalk.on ? t('auto.btnOn') : t('auto.btn'));
    const lb = autoWalk.on ? t('auto.btnOn') : t('auto.btn');
    if (autoBtnLb && autoBtnLb.textContent !== lb) autoBtnLb.textContent = lb;
    if (autoBtnTag) autoBtnTag.textContent = autoWalk.on ? 'ON' : 'OFF';
    if (autoBtnIc) autoBtnIc.textContent = autoWalk.on ? '⏹' : '🚶';
    autoBtn.dataset.state = autoWalk.on ? 'on' : 'off';
    root.classList.toggle('autowalk-used', !!state.autoWalkUsed);
  }

  function stopAutoWalkByUser(reason = 'toggle', { silent = false } = {}) {
    const was = autoWalk.on || autoWalk.active;
    autoWalk.on = false; autoWalk.active = false;
    autoWalk.targetKind = null; autoWalk.targetCode = null;
    if (was) {
      try { queue.cancel(); } catch (_) {}
      if (avatar.isMoving) { try { avatar.cancelWalk(); } catch (_) {} }
      move.auto.active = false;
      curNode = null;
    }
    syncAutoBtn();
    if (was && !silent) {
      const msg = reason === 'user' ? t('auto.stopUser') : t('auto.stopToast');
      lastAutoMsg = msg;
      stageToast(msg, 1500);
    }
    return was;
  }

  function autoWalkArrive(kind, code) {
    // 도착 → 자동 정지. 문제는 자동으로 풀지 않는다 (직접 풀어야 열쇠 획득!)
    autoWalk.on = false; autoWalk.active = false;
    autoWalk.targetKind = null; autoWalk.targetCode = null;
    syncAutoBtn();
    if (cleanedUp) return;
    let msg = '';
    if (kind === 'quiz') msg = t('auto.arrivedQuiz');
    else if (kind === 'stairs') msg = t('auto.arrivedStairs', { floor: code });
    else if (kind === 'enter') msg = t('auto.arrivedRoom', { name: code });
    if (msg) {
      lastAutoMsg = msg;
      stageToast(msg, 2600, 'arr');
      setBubble(msg);
    }
    updateHud();
  }

  function startAutoWalk() {
    if (cleanedUp) return false;
    if (!autoWalkAllowed()) { toast(t('auto.blocked'), 2400); syncAutoBtn(); return false; }
    if (isModalOpen()) return false;
    if (autoWalk.on || autoWalk.active) return true;
    const obj = currentObjective();
    const goal = goalForObjective(obj);
    if (!obj || !goal || obj.kind === 'done') { toast(t('auto.none'), 1600); return false; }
    const f = state.floor;
    if (obj.kind === 'stairs' && (f >= lastFloor || !state.stairsOpen[f])) { toast(t('voice.stairLocked')); return false; }
    if (obj.kind === 'exit' && !state.exitOpen) { toast(t('play.descExit')); return false; }
    const prevUsed = state.autoWalkUsed;
    state.autoWalkUsed = true; // 이번 판 자동 이동 1회 사용 → [자동 안내 완주] 배지
    autoWalk.on = true; autoWalk.active = true;
    autoWalk.targetKind = obj.kind;
    autoWalk.targetCode = obj.code || (obj.kind === 'stairs' ? (floorsWithRooms[floorsWithRooms.indexOf(f) + 1] || (f + 1)) : null);
    lastAutoMsg = '';
    try { queue.cancel(); } catch (_) {}
    camModeOverride = null;
    sfx.sfxTap();
    syncAutoBtn();
    saveProgress();
    const fail = (key) => {
      autoWalk.on = false; autoWalk.active = false; autoWalk.targetKind = null; autoWalk.targetCode = null;
      state.autoWalkUsed = prevUsed; saveProgress(); syncAutoBtn();
      toast(t(key || 'voice.noPath'));
      return false;
    };
    let res = null;
    if (obj.kind === 'quiz') {
      res = goTo(`door_${obj.code}`, { speed: 2.6, auto: true, onArrive: () => autoWalkArrive('quiz', obj.code) });
    } else if (obj.kind === 'enter') {
      stageToast(t('play.enterWait', { name: obj.code }), 1400);
      res = goTo(`room_${obj.code}`, { speed: 2.6, auto: true, onArrive: () => { finishEnter(obj.code); autoWalkArrive('enter', obj.code); } });
    } else if (obj.kind === 'stairs') {
      const nf = floorsWithRooms[floorsWithRooms.indexOf(f) + 1] || (f + 1);
      const first = roomsOnFloor(nf)[0];
      const target = first ? `door_${first.code}` : `cor_${nf}_R`;
      setBubble(`🪜 ${t('play.actStairs', { floor: nf })}`);
      res = goTo(target, { speed: 2.7, auto: true, onArrive: () => {
        state.floor = nf; saveProgress(); updateHud(); renderPanel(); syncSchool();
        sfx.sfxStep();
        const nc = nextClass();
        setBubble(nc && nc.floor === nf ? t('play.descQuiz', { name: nc.code }) : t('play.descStairs', { floor: nf }));
        autoWalkArrive('stairs', nf);
      } });
    } else if (obj.kind === 'exit') {
      school.setExitOpen(true);
      res = goTo('exit', { speed: 2.6, auto: true, onArrive: () => { avatar.faceTo(-16, 0, false); autoWalkArrive('exit', null); escapeRun(); } });
    }
    if (res === null || res === false) return fail('voice.noPath');
    updateNavTask(true);
    return true;
  }

  autoBtn?.addEventListener('click', () => {
    try { autoBtn.blur(); } catch (_) {}
    if (!autoWalkAllowed()) { toast(t('auto.blocked'), 2400); syncAutoBtn(); return; }
    if (autoWalk.on || autoWalk.active) { stopAutoWalkByUser('toggle'); return; }
    startAutoWalk();
  });
  syncAutoBtn();
  function leaveRoomNow() {
    const room = insideRoom();
    if (!room || cleanedUp) return;
    queue.cancel(); camModeOverride = null;
    sfx.sfxTap();
    const nodeId = `cor_${state.floor}_${room.code}`;
    const ok = goTo(nodeId, { speed: 2.8 });
    if (ok === null || ok === false) {
      const p = nodes.get(nodeId);
      if (p) { avatar.cancelWalk(); avatar.forceStand(floorY(state.floor)); avatar.root.position.copy(p); curNode = nodeId; }
    }
    updateNavTask(true);
  }
  roomOutBtn?.addEventListener('click', () => { try { roomOutBtn.blur(); } catch (_) {} leaveRoomNow(); });
  nearCta.addEventListener('click', () => {
    const obj = currentObjective();
    sfx.sfxTap();
    try { nearCta.blur(); } catch (_) {}
    if (obj.kind === 'quiz') openQuiz(obj.code);
    else if (obj.kind === 'enter') enterClass(obj.code);
    else if (obj.kind === 'stairs') goUp();
    else if (obj.kind === 'exit') doExit();
    else if (obj.kind === 'done') leave();
  });

  function renderPanel() {
    const nc = nextClass();
    const obj = currentObjective();
    const fr = roomsOnFloor(state.floor);
    const rows = fr.map((r) => {
      const st = state.done.has(r.code) ? 'done' : state.open.has(r.code) ? 'open' : (nc && nc.code === r.code ? 'now' : '');
      const icon = state.done.has(r.code) ? '✅' : state.open.has(r.code) ? '🚪' : (nc && nc.code === r.code ? '🔑' : '🔒');
      return `<button type="button" class="class-row ${st}" data-class="${esc(r.code)}">
        <span class="cr-code">${esc(r.code)}</span><span class="cr-name">${esc(roomDisplayName(r))}</span><span class="cr-st">${icon}</span>
      </button>`;
    }).join('');
    const fi = floorInfo(state.floor);
    panel.innerHTML = `
      <div class="pp-head">
        <span class="pp-step">${esc(t('home.floorLabel', { n: state.floor }))} · ${esc(t('home.gradeLabel', { n: fi.grade }))}</span>
        <span class="pp-emoji">${state.exitOpen ? '🏁' : (obj.kind === 'stairs' ? '🪜' : '🏫')}</span>
      </div>
      <div class="pp-title">${esc(obj.title)}</div>
      <div class="pp-sub">${esc(obj.sub)}</div>
      <button type="button" class="btn btn-amber btn-big main-action" id="pg-main">${esc(obj.label)}</button>
      <div class="class-list">${rows}</div>
      <div class="pp-progress"><i style="width:${roomsAll.length ? Math.round((state.done.size / roomsAll.length) * 100) : 0}%"></i></div>
      <div class="pp-hint">${esc(t('play.cleared', { d: state.done.size, t: roomsAll.length }))} · ${esc(t('play.keyHint'))}</div>
      <div class="voice-box">
        <div class="voice-head">
          <button type="button" class="voice-btn" id="pg-voice">${esc(t('voice.btn'))}</button>
          <span style="font-size:11.5px;color:var(--ink2);font-weight:800">${esc(t('voice.chips'))}</span>
        </div>
        <div class="voice-heard" id="pg-voice-heard"></div>
        <div class="voice-chips">${VOICE_CHIPS.map(([k, cmd]) => `<button type="button" class="voice-chip" data-cmd="${esc(cmd)}" data-label="${esc(t(k))}">${esc(t(k))}</button>`).join('')}</div>
      </div>`;
    panel.querySelector('#pg-main')?.addEventListener('click', () => { sfx.sfxTap(); queue.cancel(); obj.act(); });
    panel.querySelectorAll('.class-row').forEach((b) => b.addEventListener('click', () => {
      sfx.sfxTap();
      queue.cancel();
      const code = b.dataset.class;
      if (state.done.has(code)) { toast(t('play.alreadyDone')); return; }
      if (nc && nc.code === code) { if (state.open.has(code)) enterClass(code); else openQuiz(code); return; }
      toast(t('play.lockedNext', { name: nc ? nc.code : '—' }));
      const node = `door_${code}`;
      if (!avatar.isMoving && findPath(resolveStartNode(), node)) goTo(node);
    }));
    panel.querySelector('#pg-voice')?.addEventListener('click', toggleVoice);
    panel.querySelectorAll('.voice-chip').forEach((b) => b.addEventListener('click', () => {
      sfx.sfxTap();
      const heardEl = panel.querySelector('#pg-voice-heard');
      if (heardEl) heardEl.textContent = t('voice.heard', { text: b.dataset.label });
      handleCommand(b.dataset.cmd, b.dataset.label);
    }));
    updateHud();
  }

  function syncSchool() {
    recomputeUnlocks();
    roomsAll.forEach((r) => {
      const st = state.done.has(r.code) ? 'done' : state.open.has(r.code) ? 'open' : 'locked';
      school.setDoorState(r.code, st);
    });
    [1, 2].forEach((f) => { if (floorsWithRooms.includes(f)) school.setStairsOpen(f, !!state.stairsOpen[f]); });
    school.setStairsOpen(3, false);
    school.setExitOpen(state.exitOpen);
    const nc = nextClass();
    school.setTarget(nc ? nc.code : null);
  }

  // ---------- 성우 음성 낭독 (neural TTS · 실패 시 브라우저 음성 자동 폴백) ----------
  function quizSpeechText(q) {
    return `${q.q}. ${q.options.map((o, i) => `${i + 1}번, ${o}`).join('. ')}`;
  }
  function speakQuizQuestion(q) {
    speakNeural(quizSpeechText(q), { lang: 'auto' });
  }
  function speakQuizFeedback(q, ok) {
    if (sfx.isMuted()) return;
    const head = ok ? t('play.correct') : t('play.wrong', { ans: q.options[q.answer] });
    speakNeural(`${head}. ${q.explain}`, { lang: 'auto' });
  }

  // ---------- 문제 풀이 모달 ----------
  let quizOpen = false;
  function openQuiz(code) {
    if (quizOpen && isModalOpen()) return;
    quizOpen = false;
    const nc = nextClass();
    if (state.done.has(code)) { toast(t('play.alreadyDone')); return; }
    if (!nc || nc.code !== code) { toast(t('play.lockedNext', { name: nc ? nc.code : '—' })); return; }
    if (state.open.has(code)) { enterClass(code); return; }
    // 문 앞으로 걸어가며 문제 시작
    if (!avatar.isMoving && nodes.has(`door_${code}`)) {
      if (!curNode || !nodes.has(curNode)) curNode = resolveStartNode();
      if (findPath(curNode, `door_${code}`)) goTo(`door_${code}`);
    }
    const queue = (plans[code] && plans[code].length ? plans[code] : fallbackQueue(code)).slice(0, 5);
    if (!queue.length) { toast(t('admin.noData')); return; }
    quizOpen = true;
    let qi = 0; const results = [];
    const modal = openModal(`<button type="button" class="x" data-close aria-label="${esc(t('common.close'))}">${ICON_X}</button><div class="quiz-inner" id="quiz-inner"></div>`, { cls: 'quiz-modal', wide: false, onMount: () => paintQ() });
    // 닫기(✕/배경) 시 상태 정리
    document.querySelector('#modal-root .x')?.addEventListener('click', () => { quizOpen = false; stopNeuralSpeak(); });
    document.querySelector('#modal-root .modal-backdrop')?.addEventListener('click', () => { quizOpen = false; stopNeuralSpeak(); });

    function dotsHtml() {
      return `<div class="quiz-dots">${queue.map((_, i) => `<span class="qdot ${i < results.length ? (results[i] ? 'ok' : 'no') : (i === qi ? 'on' : '')}"></span>`).join('')}</div>`;
    }
    function paintQ() {
      stopNeuralSpeak();
      const q = queue[qi];
      const subj = subjectById(q.subject) || SUBJECTS[0];
      const inner = document.querySelector('#quiz-inner'); if (!inner) { quizOpen = false; return; }
      inner.innerHTML = `
        <div class="quiz-head">
          <h3>🔒 ${esc(t('play.quizTitle', { name: code }))}</h3>
          ${dotsHtml()}
        </div>
        <div style="margin-top:8px">
          <span class="quiz-subject" style="background:${esc(subj.color)}">${subj.emoji} ${esc(t(subj.key))}</span>
          <span class="quiz-grade">${esc(t('home.gradeLabel', { n: (roomsAll.find((r) => r.code === code) || {}).grade || q.grade }))} · ${qi + 1} / ${queue.length}</span>
        </div>
        <div class="quiz-q">${esc(q.q)}</div>
        <div class="tts-row"><button type="button" class="tts-btn" id="quiz-listen">${esc(t('play.listenQ'))}</button></div>
        <div class="quiz-opts" id="quiz-opts">
          ${q.options.map((o, i) => `<button type="button" class="quiz-opt" data-i="${i}"><span class="num">${i + 1}</span><span>${esc(o)}</span></button>`).join('')}
        </div>
        <div class="quiz-feedback" id="quiz-fb"></div>
        <div class="quiz-explain hidden" id="quiz-ex"></div>
        <div id="quiz-next-slot"></div>`;
      inner.querySelectorAll('.quiz-opt').forEach((b) => b.addEventListener('click', () => answer(q, Number(b.dataset.i))));
      inner.querySelector('#quiz-listen')?.addEventListener('click', () => speakQuizQuestion(q));
    }
    function answer(q, choice) {
      const opts = [...document.querySelectorAll('#quiz-opts .quiz-opt')];
      if (opts.some((b) => b.disabled)) return;
      const ok = choice === q.answer;
      results.push(ok);
      state.answers.push({ qid: q.id, subject: q.subject, classCode: code, correct: ok });
      if (ok) state.score += 10;
      state.total = (state.total || 0) + 1;
      if (ok) state.correct = (state.correct || 0) + 1;
      updateHud(); saveProgress();
      opts.forEach((b, i) => {
        b.disabled = true;
        if (i === q.answer) b.classList.add('correct');
        else if (i === choice) b.classList.add('wrong');
      });
      const fb = document.querySelector('#quiz-fb'); const ex = document.querySelector('#quiz-ex');
      if (ok) { fb.textContent = t('play.correct'); fb.className = 'quiz-feedback ok'; sfx.sfxCorrect(); }
      else { fb.textContent = t('play.wrong', { ans: q.options[q.answer] }); fb.className = 'quiz-feedback no'; sfx.sfxWrong(); }
      ex.innerHTML = `<b>💡 ${esc(t('play.explain'))}:</b> ${esc(q.explain)}`; ex.classList.remove('hidden');
      speakQuizFeedback(q, ok);
      const dots = document.querySelector('.quiz-dots'); if (dots) dots.outerHTML = dotsHtml();
      const slot = document.querySelector('#quiz-next-slot');
      slot.innerHTML = `<button type="button" class="btn btn-blue btn-big quiz-next" id="quiz-next">${qi + 1 < queue.length ? esc(t('play.next')) : esc(t('play.getKey'))}</button>`;
      slot.querySelector('#quiz-next').addEventListener('click', () => {
        if (qi + 1 < queue.length) { qi++; paintQ(); } else paintResult();
      });
    }
    function paintResult() {
      stopNeuralSpeak();
      const c = results.filter(Boolean).length;
      const inner = document.querySelector('#quiz-inner'); if (!inner) { quizOpen = false; return; }
      inner.innerHTML = `
        <div class="quiz-result">
          <div class="big">🔑</div>
          <h2>${esc(t('play.keyTitle'))}</h2>
          <p>${esc(t('play.keySub', { name: code }))}</p>
          ${state.autoWalkUsed ? `<div style="display:flex;justify-content:center"><span class="auto-clear-badge" id="quiz-auto-badge">${esc(t('auto.badge'))}</span></div>` : ''}
          <div class="complete-stats">
            <div class="cstat"><b>${c} / ${queue.length}</b><span>${esc(t('play.keyCorrect', { c, n: queue.length }))}</span></div>
            <div class="cstat"><b>+${c * 10}</b><span>${esc(t('play.score'))}</span></div>
            <div class="cstat"><b>${code}</b><span>${esc(t('admin.colClass'))}</span></div>
          </div>
          <button type="button" class="btn btn-green btn-big" id="quiz-open-door" style="width:100%">${esc(t('play.openDoorBtn'))}</button>
        </div>`;
      sfx.sfxStamp();
      inner.querySelector('#quiz-open-door').addEventListener('click', () => onQuizPass(code));
    }
    function onQuizPass(cd) {
      quizOpen = false; closeModal(); stopNeuralSpeak();
      state.open.add(cd);
      saveProgress(); syncSchool(); sfx.sfxDoor();
      toast(t('play.doorOpen', { name: cd }), 2600);
      setBubble(t('play.descEnter', { name: cd }));
      renderPanel();
    }
  }

  function fallbackQueue(code) {
    const room = roomsAll.find((r) => r.code === code);
    const grade = Number(room && room.grade) || 1;
    const out = [];
    SUBJECT_IDS.forEach((sid) => {
      const pool = QUESTIONS.filter((q) => q.grade === grade && q.subject === sid);
      if (pool.length) out.push(pool[Math.floor(Math.random() * pool.length)]);
    });
    return shuffle(out);
  }

  // ---------- 교실 들어가기(도장) ----------
  function enterClass(code) {
    if (!state.open.has(code)) return;
    if (cleanedUp) return;
    stageToast(t('play.enterWait', { name: code }), 1400);
    const ok = goTo(`room_${code}`, { onArrive: () => finishEnter(code) });
    if (ok === null || ok === false) finishEnter(code);
  }
  function finishEnter(code) {
    if (state.done.has(code)) return;
    state.open.delete(code); state.done.add(code); state.score += 50;
    saveProgress(); recomputeUnlocks(); syncSchool();
    sfx.sfxStamp(); burst('🎉'); burst('⭐');
    stageToast(t('play.stampToast', { name: code }), 2000);
    toast(t('play.stampToast', { name: code }));
    avatar.faceTo(school.layout[code].cx, -8.0, true);
    const roomFloor = Number((roomsAll.find((r) => r.code === code) || {}).floor) || state.floor;
    const fr = roomsOnFloor(roomFloor);
    const allDone = fr.length && fr.every((r) => state.done.has(r.code));
    if (state.exitOpen) {
      setBubble(t('play.descExit'));
      setTimeout(() => { if (!cleanedUp) { sfx.sfxDoor(); showFloorClearCard({ floor: roomFloor, next: null }); } }, 700);
    } else if (allDone && state.stairsOpen[roomFloor]) {
      const nf = floorsWithRooms[floorsWithRooms.indexOf(roomFloor) + 1] || (roomFloor + 1);
      setBubble(t('play.descStairs', { floor: roomFloor }));
      setTimeout(() => { if (!cleanedUp) { sfx.sfxDoor(); showFloorClearCard({ floor: roomFloor, next: nf }); } }, 700);
    }
    renderPanel(); updateHud();
  }

  // ---------- 🎉 층 클리어 축하 카드 (20261222-autowalk1) — 층을 다 끝내면 한 번 크게 축하 + [계단 안내 받기] ----------
  let floorClearEl = null;
  function dismissFloorClear() {
    if (floorClearEl) { try { floorClearEl.remove(); } catch (_) {} floorClearEl = null; }
    document.body.classList.remove('hy-fclear-on');
  }
  function showFloorClearCard({ floor, next = null }) {
    if (cleanedUp || isModalOpen()) return;
    dismissFloorClear();
    const isExit = next === null || next === undefined;
    const fi = floorInfo(floor);
    const title = t('clear.title', { floor: t('home.floorLabel', { n: floor }), grade: t('home.gradeLabel', { n: fi.grade }) });
    const sub = isExit ? t('clear.subExit') : t('clear.subStairs', { next });
    const goLb = isExit ? t('clear.goExit') : t('clear.goStairs', { next });
    const el = document.createElement('div');
    el.className = 'floor-clear-scrim';
    el.id = 'pg-fclear';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'pg-fclear-title');
    el.innerHTML = `
      <div class="floor-clear-card ${isExit ? 'is-exit' : ''}">
        <div class="fc-emoji" aria-hidden="true">🎉</div>
        <div class="fc-title" id="pg-fclear-title">${esc(title)}</div>
        <div class="fc-sub">${esc(sub)}</div>
        ${state.autoWalkUsed ? `<div style="display:flex;justify-content:center"><span class="fc-auto-badge" id="pg-fclear-auto">${esc(t('auto.badge'))}</span></div>` : ''}
        <div class="fc-track">${stageTrackHtml()}</div>
        <button type="button" class="fc-go" id="pg-fclear-go">${esc(goLb)}</button>
        <button type="button" class="fc-later" id="pg-fclear-later">${esc(t('clear.later'))}</button>
      </div>`;
    stage.appendChild(el);
    floorClearEl = el;
    document.body.classList.add('hy-fclear-on');
    // 종전 토스트·중앙 스탬프 토스트는 축하 카드에 가리지 않게 정리
    try { const tr = document.getElementById('toast-root'); if (tr) tr.querySelectorAll('.toast').forEach((x) => x.remove()); } catch (_) {}
    stageToastEl.classList.remove('on');
    const goBtn = el.querySelector('#pg-fclear-go');
    const laterBtn = el.querySelector('#pg-fclear-later');
    goBtn?.addEventListener('click', () => {
      if (cleanedUp) return;
      dismissFloorClear();
      try { goBtn.blur(); } catch (_) {}
      sfx.sfxTap();
      updateHud(); // '지금 할 일' 미션 큐·바닥 화살표를 계단(또는 EXIT)으로 즉시 활성화
      if (isExit) doExit(); else goUp();
    });
    laterBtn?.addEventListener('click', () => { try { laterBtn.blur(); } catch (_) {} sfx.sfxTap(); dismissFloorClear(); updateHud(); });
    el.addEventListener('click', (e) => { if (e.target === el) dismissFloorClear(); });
    updateNavTask(true);
    burst('🎉'); burst('✨'); burst('⭐');
    try { sfx.sfxFanfare(); } catch (_) {}
    setTimeout(() => { if (floorClearEl === el && !cleanedUp) { try { goBtn && goBtn.focus({ preventScroll: true }); } catch (_) {} } }, 80);
  }

  // ---------- 계단으로 층 이동 (진짜 계단 걷기) ----------
  function goUp() {
    const f = state.floor;
    if (f >= lastFloor) { toast(t('voice.stairLocked')); return; }
    if (!state.stairsOpen[f]) { toast(t('voice.stairLocked')); return; }
    const nf = floorsWithRooms[floorsWithRooms.indexOf(f) + 1] || (f + 1);
    const first = roomsOnFloor(nf)[0];
    const target = first ? `door_${first.code}` : `cor_${nf}_R`;
    setBubble(`🪜 ${t('play.actStairs', { floor: nf })}`);
    const res = goTo(target, { speed: 2.7, onArrive: () => {
      state.floor = nf; saveProgress(); updateHud(); renderPanel(); syncSchool();
      sfx.sfxStep(); toast(t('play.floorArrive', { floor: nf }));
      const nc = nextClass();
      setBubble(nc && nc.floor === nf ? t('play.descQuiz', { name: nc.code }) : t('play.descStairs', { floor: nf }));
    } });
    if (res === null) toast(t('voice.noPath'));
  }

  // ---------- EXIT 탈출 ----------
  function doExit() {
    if (!state.exitOpen) { toast(t('play.descExit')); return; }
    school.setExitOpen(true);
    const res = goTo('exit', { speed: 2.6, onArrive: () => { avatar.faceTo(-16, 0, false); escapeRun(); } });
    if (res === null) { // 혹시 경로가 없으면 바로 탈출 처리
      escapeRun();
    }
  }
  function escapeRun() {
    if (state.finished) return;
    state.finished = true;
    sfx.sfxFanfare(); avatar.play('celebrate');
    burst('🎉'); burst('🏁'); burst('✨'); burst('⭐');
    savePlayRecord(true);
    showComplete();
  }

  function savePlayRecord(completed) {
    if (state.saved) return;
    state.saved = true;
    const endAt = Date.now();
    const total = state.answers.length;
    const correct = state.answers.filter((a) => a.correct).length;
    const play = {
      id: 'p' + endAt.toString(36) + Math.floor(Math.random() * 99), learner: state.learner, mode: '3d',
      score: state.score, correct, total, durationMs: Math.max(0, endAt - state.startedAt), completed: !!completed,
      cleared: [...state.done], classesTotal: roomsAll.length,
      autoWalkUsed: !!state.autoWalkUsed, autoGuide: state.autoWalkUsed ? 'auto' : 'manual',
      startedAt: new Date(state.startedAt).toISOString(), endedAt: new Date(endAt).toISOString(), answers: state.answers,
    };
    store.savePlay(play);
    return play;
  }

  // ---------- 완주 모달 ----------
  function showComplete() {
    const total = state.answers.length;
    const correct = state.answers.filter((a) => a.correct).length;
    const acc = total ? Math.round((correct / total) * 100) : 0;
    const dur = Date.now() - state.startedAt;
    const bySub = SUBJECT_IDS.map((sid) => {
      const arr = state.answers.filter((a) => a.subject === sid);
      return { subject: sid, correct: arr.filter((a) => a.correct).length, total: arr.length, pct: arr.length ? Math.round((arr.filter((a) => a.correct).length / arr.length) * 100) : 0 };
    });
    const weak = bySub.filter((s) => s.total > 0 && s.pct < 70).sort((a, b) => a.pct - b.pct);
    const strong = bySub.filter((s) => s.total > 0 && s.pct >= 85).sort((a, b) => b.pct - a.pct);
    const barRow = (s, good) => `<div class="cbar-row"><span class="lb">${esc(t((subjectById(s.subject) || SUBJECTS[0]).key))}</span><span class="bar"><i style="width:${s.pct}%;background:${good ? 'linear-gradient(90deg,#52dfa1,#16a566)' : 'linear-gradient(90deg,#ffb07a,#e2564a)'}"></i></span><span>${s.pct}%</span></div>`;
    openModal(`
      <div class="quiz-result">
        <button class="x" data-close aria-label="${esc(t('common.close'))}">${ICON_X}</button>
        <div class="big">🎉</div>
        <h2>${esc(t('play.completeTitle'))}</h2>
        <p>${esc(t('play.completeSub'))}</p>
        ${state.autoWalkUsed ? `<div style="display:flex;justify-content:center"><span class="auto-clear-badge" id="pg-auto-badge">${esc(t('auto.badge'))}</span></div><div class="auto-clear-note">${esc(t('auto.badgeNote'))}</div>` : ''}
        <div class="complete-stats">
          <div class="cstat"><b>${fmtTime(dur)}</b><span>${esc(t('play.completeTime'))}</span></div>
          <div class="cstat"><b>${state.score}</b><span>${esc(t('play.completeScore'))}</span></div>
          <div class="cstat"><b>${acc}%</b><span>${esc(t('play.completeAcc'))}</span></div>
        </div>
        <div class="cbars">
          <div style="font-weight:900;color:var(--navy);margin-top:6px">${esc(t('play.weakTitle'))}</div>
          ${bySub.map((s) => barRow(s, s.pct >= 70)).join('')}
          ${weak.length ? `<div style="font-weight:900;color:#b02a1f;margin-top:8px">${esc(t('admin.weakTitle'))}: ${weak.map((s) => esc(t((subjectById(s.subject) || SUBJECTS[0]).key)) + ' ' + s.pct + '%').join(', ')}</div>` : `<div style="font-size:13px;color:#0c7a4c;font-weight:900;margin-top:8px">${esc(t('play.completeNone'))}</div>`}
          ${strong.length ? `<div style="font-weight:900;color:#0c7a4c;margin-top:6px">${esc(t('play.strongTitle'))}: ${strong.map((s) => esc(t((subjectById(s.subject) || SUBJECTS[0]).key)) + ' ' + s.pct + '%').join(', ')}</div>` : ''}
        </div>
        <div class="row" style="justify-content:center;margin-top:14px">
          <button type="button" class="btn btn-amber" id="pg-again">${esc(t('play.again'))}</button>
          <a class="btn btn-white" href="#/admin" id="pg-goadmin">${esc(t('play.goAdmin'))}</a>
          <button type="button" class="btn btn-ghost" id="pg-gohome">${esc(t('play.goHome'))}</button>
        </div>
      </div>`, {
      onMount: () => {
        document.querySelector('#pg-again')?.addEventListener('click', () => { closeModal(); store.clearProgress(); location.reload(); });
        document.querySelector('#pg-gohome')?.addEventListener('click', () => { closeModal(); leave(); });
      },
    });
  }

  // ---------- 클릭(레이캐스트) ----------
  // attachOrbit 이 "7px 미만 짧은 탭"일 때만 onTap → handleCanvasTap 을 부른다.
  // (드래그 회전과 탭이 서로 새지 않음 · 멀티터치에서도 시점 회전 손가락과 독립)
  const dom = engine.renderer.domElement;
  function handleCanvasTap(e) {
    if (cleanedUp || isModalOpen()) return;
    if (autoWalk.on || autoWalk.active) stopAutoWalkByUser('user'); // 3D 화면 터치·클릭 직접 조작 → 자동 이동 중지
    try { const ae = document.activeElement; if (ae && ae.blur && ae !== document.body) ae.blur(); } catch (_) {}
    engine.camera.userData.domRect = dom.getBoundingClientRect();
    const hit = school.pick(e.clientX, e.clientY, engine.camera);
    if (!hit) return;
    if (hit.kind === 'door') onDoorClick(hit.code);
    else if (hit.kind === 'stairs') onStairsClick();
    else if (hit.kind === 'exit') onExitClick();
    else if (hit.kind === 'corridor') onCorridorClick(hit);
  }

  function onDoorClick(code) {
    queue.cancel();
    if (state.done.has(code)) { toast(t('play.alreadyDone')); return; }
    const nc = nextClass();
    if (nc && nc.code === code) { if (state.open.has(code)) enterClass(code); else openQuiz(code); return; }
    toast(t('play.lockedNext', { name: nc ? nc.code : '—' }));
    if (!state.done.has(code) && !avatar.isMoving) { camModeOverride = null; goTo(`door_${code}`); }
  }
  function onStairsClick() {
    if (state.floor >= lastFloor || !state.stairsOpen[state.floor]) { toast(t('voice.stairLocked')); return; }
    goUp();
  }
  function onExitClick() {
    if (state.exitOpen) doExit(); else toast(t('play.descExit'));
  }
  function onCorridorClick(hit) {
    if (hit.floor !== state.floor && !(avatar.isMoving)) {
      // 다른 층 바닥 클릭은 무시(계단으로만 이동)
      return;
    }
    if (avatar.isMoving) return;
    queue.cancel();
    camModeOverride = null;
    const fr = roomsOnFloor(state.floor);
    if (!fr.length) return;
    // 가장 가까운 복도 노드로 이동
    let best = null, bd = 1e9;
    fr.forEach((r) => { const p = nodes.get(`cor_${state.floor}_${r.code}`); const d = Math.abs(p.x - hit.point.x); if (d < bd) { bd = d; best = `cor_${state.floor}_${r.code}`; } });
    if (hit.point.x < -11.5 && nodes.has(`cor_${state.floor}_L`)) best = `cor_${state.floor}_L`;
    if (hit.point.x > 11.5) best = `cor_${state.floor}_R`;
    if (best) goTo(best, { speed: 3.0 });
  }

  // ---------- 음성 명령 ----------
  let recog = null, listening = false;
  function setVoiceBtn() {
    const b = panel.querySelector('#pg-voice');
    if (b) { b.classList.toggle('listening', listening); b.textContent = listening ? t('voice.listening') : t('voice.btn'); }
    if (vcmdMic) { vcmdMic.classList.toggle('listening', listening); vcmdMic.textContent = listening ? '🎙️' : '🎤'; }
  }
  function toggleVoice() {
    if (listening) { try { recog && recog.stop(); } catch (_) {} stopListenUI(); return; }
    if (!speechSupported()) { toast(t('voice.unsupported'), 2600); return; }
    recog = createRecognizer({
      lang: 'ko-KR',
      onStart: () => { listening = true; setVoiceBtn(); avatar.play('listen'); },
      onResult: (text) => {
        const heardEl = panel.querySelector('#pg-voice-heard');
        if (heardEl) heardEl.textContent = t('voice.heard', { text: text || '—' });
        if (vcmdInput && text) vcmdInput.value = text;
        if (!text) { toast(t('voice.none')); return; }
        sfx.sfxTap();
        handleCommand(text, text);
      },
      onError: (err) => { stopListenUI(); if (err === 'not-allowed' || err === 'service-not-allowed') toast(t('voice.denied'), 3000); else if (err === 'no-speech') toast(t('voice.none')); },
      onEnd: () => stopListenUI(),
    });
    if (!recog) { toast(t('voice.unsupported')); return; }
    try { recog.start(); } catch (_) { toast(t('voice.denied')); }
  }
  function stopListenUI() { listening = false; setVoiceBtn(); if (avatar.animName === 'listen') avatar.stop(); }

  // =========================================================================
  // 사람처럼 정확한 목표물 좌표 이동 + 연속 행동 체인 (공통 action-queue.js)
  // =========================================================================
  let pendingArrive = null;
  function floorOfNodeY(y) { return y >= floorY(3) - 0.05 ? 3 : (y >= floorY(2) - 0.05 ? 2 : 1); }
  function insideRoom() {
    const ap = avatar.root.position;
    if (ap.z > -1.70) return null;
    return roomOfAvatar();
  }
  function standNow() {
    const n = nodes.get(curNode) || nodes.get(nearestNode(avatar.root.position));
    avatar.forceStand(n ? n.y : floorY(state.floor));
  }
  function cancelMotion() {
    try { avatar.cancelWalk(); } catch (_) {}
    if (pendingArrive) { const f = pendingArrive; pendingArrive = null; f(false); }
  }
  const queue = createActionQueue({ onCancel: cancelMotion });
  function stopChain() { try { queue.cancel(); } catch (_) {} }

  function goToAsync(nodeId, { speed = 2.45, camClear = true, onArrive = null } = {}) {
    return new Promise((resolve) => {
      if (!nodes.has(nodeId)) { resolve(false); return; }
      if (pendingArrive) { const f = pendingArrive; pendingArrive = null; f(false); }
      if (avatar.isSeated) standNow();
      if (avatar.isMoving) { avatar.cancelWalk(); curNode = null; }
      if (!curNode || !nodes.has(curNode)) curNode = resolveStartNode();
      const path = findPath(curNode, nodeId);
      if (!path) { resolve(false); return; }
      if (path.length === 1) { curNode = nodeId; try { onArrive && onArrive(); } catch (_) {} resolve(true); return; }
      const pts = path.slice(1).map((id) => nodes.get(id));
      if (camClear) camModeOverride = null;
      resetLook(); // 자동 이동 시작 → 시선을 부드럽게 정면으로
      pendingArrive = resolve;
      avatar.walkPath(pts, { speed, onArrive: () => {
        curNode = nodeId;
        const f = pendingArrive; pendingArrive = null;
        try { onArrive && onArrive(); } catch (_) {}
        if (f) f(true);
      } });
    });
  }

  function pickSeatForSit() {
    const room = insideRoom();
    if (room && school.seats[room.code]) return school.seats[room.code];
    const fr = roomsOnFloor(state.floor).filter((r) => state.open.has(r.code) || state.done.has(r.code));
    if (!fr.length) return null;
    let best = null, bd = 1e9;
    fr.forEach((r) => { const s = school.seats[r.code]; if (!s) return; const d = Math.hypot(s.x - avatar.root.position.x, s.z - avatar.root.position.z); if (d < bd) { bd = d; best = s; } });
    return best;
  }
  async function runSit(ctx) {
    const seat = pickSeatForSit();
    if (!seat) { toast(t('vmove.seatNoRoom'), 2800); await ctx.sleep(140); return; }
    const ok = await goToAsync(`seat_${seat.code}`, { speed: 2.5, camClear: false });
    if (ctx.cancelled() || !ok) return;
    camModeOverride = null;
    // 좌판 윗면 높이 y 에 정확히 착석 (lift 0.455 = 앉은 자세 엉덩이 보정 → 엉덩이가 좌판에 닿음)
    avatar.sitOn({ x: seat.x, y: seat.y, z: seat.z, rotY: seat.rotY, lift: 0.455 });
    stageToast(`🪑 ${t('voice.sat')}`, 1200);
    toast(t('voice.sat'));
    await ctx.sleep(560);
  }
  async function runStairs(ctx) {
    const f = state.floor;
    if (f >= lastFloor || !state.stairsOpen[f]) { toast(t('voice.stairLocked')); return; }
    const nf = floorsWithRooms[floorsWithRooms.indexOf(f) + 1] || (f + 1);
    const first = roomsOnFloor(nf)[0];
    const target = first ? `door_${first.code}` : `cor_${nf}_R`;
    setBubble(`🪜 ${t('play.actStairs', { floor: nf })}`);
    const ok = await goToAsync(target, { speed: 2.7 });
    if (!ok) { toast(t('voice.noPath')); return; }
    if (ctx.cancelled()) return;
    state.floor = nf; saveProgress(); updateHud(); renderPanel(); syncSchool();
    sfx.sfxStep(); toast(t('play.floorArrive', { floor: nf }));
    const nc = nextClass();
    setBubble(nc && nc.floor === nf ? t('play.descQuiz', { name: nc.code }) : t('play.descStairs', { floor: nf }));
  }
  async function runFloor(nf, ctx) {
    if (!floorsWithRooms.includes(nf) || nf === state.floor) { toast(t('play.floorArrive', { floor: state.floor })); return; }
    const first = roomsOnFloor(nf)[0];
    const target = first ? `door_${first.code}` : `cor_${nf}_R`;
    if (!curNode || !nodes.has(curNode)) curNode = resolveStartNode();
    if (!findPath(curNode, target)) { toast(t('voice.stairLocked')); return; }
    const ok = await goToAsync(target, { speed: 2.7 });
    if (!ok) { toast(t('voice.noPath')); return; }
    if (ctx.cancelled()) return;
    state.floor = nf; saveProgress(); updateHud(); renderPanel(); syncSchool();
    sfx.sfxStep(); toast(t('play.floorArrive', { floor: nf }));
    const nc = nextClass();
    if (nc && nc.floor === nf) setBubble(t('play.descQuiz', { name: nc.code }));
  }
  async function enterClassAsync(code, ctx) {
    if (!state.open.has(code)) { if (nextClass() && nextClass().code === code) openQuiz(code); await ctx.sleep(200); return; }
    stageToast(t('play.enterWait', { name: code }), 1400);
    const ok = await goToAsync(`room_${code}`, { speed: 2.6 });
    if (!ok) { if (!ctx.cancelled()) finishEnter(code); return; }
    if (!ctx.cancelled()) finishEnter(code);
  }
  async function runClass(cmd, ctx) {
    const { code, intent, missing } = cmd;
    if (missing || !roomsAll.some((r) => r.code === code)) { toast(t('voice.unknown')); return; }
    if (state.done.has(code)) { toast(t('play.alreadyDone')); return; }
    if (intent === 'go') {
      const room = roomsAll.find((r) => r.code === code);
      const ok = await goToAsync(`door_${code}`, { speed: 2.7 });
      if (!ok) { toast(t(room && Number(room.floor) !== state.floor ? 'voice.stairLocked' : 'voice.noPath')); return; }
      if (ctx.cancelled()) return;
      if (room && Number(room.floor) !== state.floor) { state.floor = Number(room.floor); saveProgress(); }
      updateHud(); renderPanel(); syncSchool();
      toast(t('voice.classHint', { name: code }));
      return;
    }
    const nc = nextClass();
    if (nc && nc.code === code) {
      if (state.open.has(code)) { await enterClassAsync(code, ctx); return; }
      openQuiz(code);
      await ctx.sleep(220);
      return;
    }
    toast(t('play.lockedNext', { name: nc ? nc.code : '—' }));
    await goToAsync(`door_${code}`, { speed: 2.6 });
  }
  async function runBoard(ctx) {
    const room = insideRoom();
    if (room && school.layout[room.code]) {
      const ok = await goToAsync(`board_${room.code}`, { speed: 3.0, camClear: false });
      if (ctx.cancelled() || !ok) return;
      camModeOverride = 'board'; camTargetOverride = room.code;
      toast(t('voice.boardLook', { name: room.code }));
      return;
    }
    const nc = nextClass();
    const fr = roomsOnFloor(state.floor);
    const L = (nc && nc.floor === state.floor && school.layout[nc.code]) || school.layout[(fr[0] || {}).code] || Object.values(school.layout)[0];
    if (!L) return;
    camModeOverride = 'board'; camTargetOverride = L.code;
    toast(t('voice.boardLook', { name: L.code }));
    await ctx.sleep(120);
  }
  async function runOpenQuiz(type, ctx) {
    const nc = nextClass();
    if (!nc) { toast(t('play.descDone')); return; }
    if (state.open.has(nc.code)) { await enterClassAsync(nc.code, ctx); return; }
    if (nc.floor === state.floor) { openQuiz(nc.code); await ctx.sleep(220); return; }
    toast(t('play.lockedNext', { name: nc.code }));
    await runStairs(ctx);
  }
  async function runOut(ctx) {
    camModeOverride = null;
    if (quizOpen) { closeModal(); stopNeuralSpeak(); }
    const room = insideRoom();
    if (room) {
      const ok = await goToAsync(`cor_${state.floor}_${room.code}`, { speed: 2.8 });
      if (ok && !ctx.cancelled()) { toast(t('voice.cameOut')); setBubble(t('play.descQuiz', { name: (nextClass() || { code: room.code }).code })); }
    } else toast(t('voice.cameOut'));
    await ctx.sleep(80);
  }
  function stopAllMotion() {
    move.auto.active = false; move.keys.clear(); releasePad(); stopFreeWalk();
    if (avatar.isMoving) avatar.cancelWalk();
    if (pendingArrive) { const f = pendingArrive; pendingArrive = null; f(false); }
  }
  // 자연스러운 방향 명령 — "왼쪽으로가", "앞으로가", "뒤로가" (띄어쓰기 없어도) · 카메라 기준으로 계속 걷기
  async function runDirCommand(dir, ctx) {
    const vec = { left: [-1, 0], right: [1, 0], forward: [0, 1], back: [0, -1] }[dir];
    if (!vec) return;
    if (isModalOpen()) return;
    move.keys.clear(); releasePad();
    const labelKey = { left: 'voice.dirLeft', right: 'voice.dirRight', forward: 'voice.dirForward', back: 'voice.dirBack' }[dir];
    if (labelKey) stageToast(t(labelKey), 900);
    move.auto = { active: true, x: vec[0], y: vec[1], until: performance.now() + 950 };
    await ctx.sleep(950);
    move.auto.active = false;
    if (!ctx.cancelled()) { await ctx.sleep(90); }
  }

  async function runOneCommand(cmd, ctx) {
    if (cmd.type === 'stop') { stopAllMotion(); queue.cancel(); toast(t('voice.stopped')); await ctx.sleep(100); return; }
    if (cmd.type === 'dir') { await runDirCommand(cmd.dir, ctx); return; }
    if (cmd.type === 'stand') {
      if (avatar.isSeated) { const room = insideRoom(); avatar.standUp(floorY(room ? room.floor : state.floor)); }
      else { avatar.play('stand'); }
      toast(t('voice.stood'));
      await ctx.sleep(440);
      return;
    }
    if (cmd.type === 'sit') { await runSit(ctx); return; }
    if (cmd.type === 'stairs') { await runStairs(ctx); return; }
    if (cmd.type === 'floor') { await runFloor(cmd.floor, ctx); return; }
    if (cmd.type === 'class') { await runClass(cmd, ctx); return; }
    if (cmd.type === 'board') { await runBoard(ctx); return; }
    if (cmd.type === 'open' || cmd.type === 'quiz') { await runOpenQuiz(cmd.type, ctx); return; }
    if (cmd.type === 'out') { await runOut(ctx); return; }
    if (cmd.type === 'greet') { avatar.play('bow'); toast(t('vmove.greet'), 1600); await ctx.sleep(760); return; }
    if (cmd.type === 'wave') { avatar.play('greet'); toast(t('vmove.wave'), 1600); await ctx.sleep(760); return; }
    if (cmd.type === 'cameraReset') { camModeOverride = null; resetLook(); toast(t('voice.backToAvatar')); await ctx.sleep(80); return; }
    if (cmd.type === 'home') { leave(); return; }
    toast(t('voice.unknown'), 2400);
  }

  // 명령 문장 → 연속 행동 체인으로 실행 ("일어나서 1-2반 들어가" → [일어서기, 1-2반 들어가기])
  function handleCommand(text, label) {
    if (autoWalk.on || autoWalk.active) stopAutoWalkByUser('user'); // 음성·명령 직접 조작 → 자동 이동 중지
    const cmds = parseCommandChain(text, roomsAll);
    if (!cmds.length) { toast(t('voice.unknown'), 2600); return []; }
    camModeOverride = null; // 기본 카메라 복귀 (필요 시 각 단계에서 다시 설정)
    const steps = cmds.map((cmd) => ({ label: cmd.text || label || text, run: (ctx) => runOneCommand(cmd, ctx) }));
    queue.run(steps);
    return cmds;
  }

  // =========================================================================
  // 공통 2모드 조작 — [🎤 말로 움직이기 | ⌨️ 자판으로 움직이기]
  // =========================================================================
  function renderVcmdChips() {
    vcmdChips.innerHTML = CHAIN_CHIPS.map(([k, cmd]) => `<button type="button" class="vcmd-chip" data-cmd="${esc(cmd)}">${esc(t(k))}</button>`).join('');
    vcmdChips.querySelectorAll('.vcmd-chip').forEach((b) => b.addEventListener('click', () => {
      sfx.sfxTap();
      vcmdInput.value = b.dataset.cmd;
      submitVcmd(b.dataset.cmd);
    }));
  }
  function submitVcmd(text) {
    const txt = String(text || '').trim();
    if (!txt) { try { vcmdInput.focus(); } catch (_) {} return; }
    const heardEl = panel.querySelector('#pg-voice-heard');
    if (heardEl) heardEl.textContent = t('voice.heard', { text: txt });
    sfx.sfxTap();
    try { vcmdInput && vcmdInput.blur(); } catch (_) {} // 입력 후 바로 자판 이동이 되도록 포커스 해제
    handleCommand(txt, txt);
  }
  renderVcmdChips();
  if (vcmdInput) vcmdInput.placeholder = t('vmode.inputPh');
  if (vcmdSend) vcmdSend.setAttribute('aria-label', t('vmode.run'));
  if (vcmdMic) { vcmdMic.setAttribute('aria-label', t('vmode.mic')); vcmdMic.title = t('vmode.mic'); }
  if (moveHintEl) moveHintEl.textContent = t('vmode.moveHint');
  vcmdSend?.addEventListener('click', () => { submitVcmd(vcmdInput.value); try { vcmdSend.blur(); } catch (_) {} });
  vcmdInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitVcmd(vcmdInput.value); } });
  vcmdMic?.addEventListener('click', toggleVoice);
  const vmode = mountModeToggle(vmodeHost, {
    voiceLabel: `🎤 ${esc(t('vmode.voice'))}`, keyLabel: `⌨️ ${esc(t('vmode.key'))}`,
    onChange: (m) => { if (m === 'key') { try { vcmdInput && vcmdInput.blur(); } catch (_) {} } syncBottomUi(); },
  });

  // =========================================================================
  // 자유 연속 이동 (자판 WASD·방향키 꾹 누르기 + 터치 패드 꾹 누르기)
  // — 다른 5개 3D 사이트와 동일: keys.add(e.code) / e.code 라 한글 IME 상태에서도 작동
  // =========================================================================
  const KDIR_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
  const PAD_DIRS = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };
  const move = { keys: new Set(), pad: { active: false, x: 0, y: 0, timer: 0 }, auto: { active: false, x: 0, y: 0, until: 0 }, speed: 3.2, moving: false, lastTs: 0 };
  function camBasis() {
    const cam = engine.camera; const tgt = orbit.state.target;
    let fx = tgt.x - cam.position.x, fz = tgt.z - cam.position.z;
    const len = Math.hypot(fx, fz) || 1; fx /= len; fz /= len;
    return { fx, fz, rx: -fz, rz: fx };
  }
  function roomAtXZ(x, z, fl = state.floor) {
    if (z >= -1.96) return null;
    return roomsOnFloor(fl).find((r) => { const L = school.layout[r.code]; return Math.abs(x - L.cx) <= L.roomW / 2 + 0.04; }) || null;
  }
  // 복도·교실 벽/문 통과 규칙 — 열린 문(open/done)으로만 교실 안팎을 자유롭게 걸을 수 있음
  const DOOR_HALF = 0.9; // 문 통과 판정 반폭(1.8m) — 조금 비켜도 막히지 않음 + 문 쪽으로 부드럽게 미끄러짐
  function clampFreePos(nx, nz) {
    const cur = avatar.root.position;
    const fl = state.floor;
    const step = Math.hypot(nx - cur.x, nz - cur.z);
    const wasRoom = cur.z < -1.96 ? roomAtXZ(cur.x, cur.z, fl) : null;
    const passable = (r) => state.open.has(r.code) || state.done.has(r.code);
    if (wasRoom) {
      const L = school.layout[wasRoom.code];
      const minX = L.cx - L.roomW / 2 + 0.42, maxX = L.cx + L.roomW / 2 - 0.42;
      const canExit = passable(wasRoom);
      let x = nx;
      // 문 앞에 가까워지면 문 중앙으로 부드럽게 유도 (문틀을 자연스럽게 통과)
      if (canExit && nz >= -2.35) {
        const off = Math.abs(x - L.doorX);
        if (off > 0.32) x += Math.sign(L.doorX - x) * Math.min(off - 0.32, Math.max(step, 0.01) * 1.1);
      }
      if (nz >= -1.72) {
        if (canExit && Math.abs(x - L.doorX) <= DOOR_HALF) return { x: clamp(x, L.doorX - DOOR_HALF, L.doorX + DOOR_HALF), z: Math.min(nz, 1.62) };
        // 앞벽에 막혀도 계속 밖(복도)으로 밀면 문 쪽으로 부드럽게 미끄러져 나옴
        if (canExit && nz > cur.z) {
          const dir = Math.sign(L.doorX - cur.x) || 1;
          const slide = Math.min(Math.abs(L.doorX - cur.x), Math.max(step, 0.02) * 1.25);
          return { x: clamp(cur.x + dir * slide, minX, maxX), z: -1.72 };
        }
        return { x: clamp(x, minX, maxX), z: -1.72 };
      }
      return { x: clamp(x, minX, maxX), z: Math.max(-6.5, nz) };
    }
    const x = clamp(nx, -13.4, 13.25);
    if (nz < -1.62) {
      const doorRoom = roomsOnFloor(fl).find((r) => passable(r) && Math.abs(x - school.layout[r.code].doorX) <= DOOR_HALF);
      if (doorRoom) {
        const L = school.layout[doorRoom.code];
        let px = x;
        const off = Math.abs(px - L.doorX);
        if (off > 0.32) px += Math.sign(L.doorX - px) * Math.min(off - 0.32, Math.max(step, 0.01) * 1.1);
        return { x: clamp(px, L.doorX - DOOR_HALF, L.doorX + DOOR_HALF), z: Math.max(nz, -8.02) };
      }
      // 복도에서 문 옆 벽에 막히면 가장 가까운 열린 문 쪽으로 미끄러짐 (교실 들어가기)
      if (nz < cur.z) {
        let nearest = null, nd = 1.8;
        roomsOnFloor(fl).forEach((r) => { if (!passable(r)) return; const d = Math.abs(x - school.layout[r.code].doorX); if (d < nd) { nd = d; nearest = r; } });
        if (nearest) {
          const L = school.layout[nearest.code];
          const dir = Math.sign(L.doorX - cur.x) || 1;
          const slide = Math.min(Math.abs(L.doorX - cur.x), Math.max(step, 0.02) * 1.25);
          return { x: clamp(cur.x + dir * slide, -13.4, 13.25), z: -1.62 };
        }
      }
      return { x, z: -1.62 };
    }
    return { x, z: Math.min(nz, 1.62) };
  }
  function stopFreeWalk() {
    if (!move.moving) return;
    move.moving = false;
    if (!avatar.isMoving && avatar.animName === 'walk') avatar.stop();
  }
  function updateKeyMove() {
    if (cleanedUp) return;
    // 방향키·D패드(조이스틱)를 건드리면 자동 이동 즉시 중지 → 직접 조작으로 전환
    if ((autoWalk.on || autoWalk.active) && (move.keys.size > 0 || move.pad.active)) stopAutoWalkByUser('user');
    const nowTs = performance.now();
    const rdt = move.lastTs ? Math.min(0.75, (nowTs - move.lastTs) / 1000) : 0.016;
    move.lastTs = nowTs;
    const k = move.keys;
    let ix = 0, iz = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) iz += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) iz -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) ix += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1;
    if (move.pad.active) { ix += move.pad.x; iz += move.pad.y; }
    if (move.auto.active) {
      if (performance.now() > move.auto.until) move.auto.active = false;
      else { ix += move.auto.x; iz += move.auto.y; }
    }
    if (ix === 0 && iz === 0) { stopFreeWalk(); return; }
    if (isModalOpen()) { move.keys.clear(); move.pad.active = false; move.auto.active = false; stopFreeWalk(); return; }
    if (queue.busy && !move.auto.active) queue.cancel();
    if (pendingArrive) { const f = pendingArrive; pendingArrive = null; f(false); }
    if (avatar.isMoving) avatar.cancelWalk();
    if (avatar.isSeated) standNow();
    curNode = null;
    camModeOverride = null;
    const b = camBasis();
    let wx = b.rx * ix + b.fx * iz, wz = b.rz * ix + b.fz * iz;
    const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l;
    const step = move.speed * rdt;
    const cur = avatar.root.position;
    const c = clampFreePos(cur.x + wx * step, cur.z + wz * step);
    const moved = Math.hypot(c.x - cur.x, c.z - cur.z);
    if (moved > 0.0004) {
      avatar.root.position.x = c.x; avatar.root.position.z = c.z;
      avatar.faceTo(c.x + wx, c.z + wz, true);
      if (avatar.animName !== 'walk') avatar.play('walk');
      move.moving = true;
    } else if (move.moving) stopFreeWalk();
    const ny = avatar.root.position.y;
    const nf = ny >= floorY(3) - 0.05 ? 3 : (ny >= floorY(2) - 0.05 ? 2 : 1);
    if (nf !== state.floor) { state.floor = nf; updateHud(); renderPanel(); syncSchool(); }
  }
  function releasePad() {
    move.pad.active = false; move.pad.x = 0; move.pad.y = 0;
    padHold = null;
    clearTimeout(move.pad.timer);
    kbdPad.querySelectorAll('.kp-btn.active').forEach((b) => b.classList.remove('active'));
  }
  function onFreeKeyDown(e) {
    if (cleanedUp || e.ctrlKey || e.metaKey || e.altKey) return;
    const tg = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tg === 'input' || tg === 'textarea' || tg === 'select' || (e.target && e.target.isContentEditable)) return;
    if (!KDIR_KEYS[e.code]) return;
    if (autoWalk.on || autoWalk.active) stopAutoWalkByUser('user'); // 방향키·WASD 직접 조작 → 자동 이동 즉시 중지
    move.keys.add(e.code);
    if (e.code.startsWith('Arrow')) e.preventDefault();
  }
  function onFreeKeyUp(e) { move.keys.delete(e.code); }
  function onFreeBlur() { move.keys.clear(); releasePad(); if (rotHold) endRotHold(); }
  window.addEventListener('keydown', onFreeKeyDown);
  window.addEventListener('keyup', onFreeKeyUp);
  window.addEventListener('blur', onFreeBlur);

  let padHold = null; // { id, dir, btn, startT }
  let lastPadEvent = 0;
  function clearPadMove() { move.pad.active = false; move.pad.x = 0; move.pad.y = 0; }
  function endPadPointer(e) {
    if (!padHold) return;
    if (e && e.pointerId != null && padHold.id != null && e.pointerId !== padHold.id) return;
    const { btn, startT } = padHold;
    padHold = null; lastPadEvent = performance.now();
    btn.classList.remove('active');
    const held = performance.now() - startT;
    clearTimeout(move.pad.timer);
    const minHold = 300; // 톡 눌러도 최소 300ms(약 1m)는 걷도록 — 눈으로 확실히 보임
    if (held < minHold) move.pad.timer = setTimeout(() => { if (!padHold) clearPadMove(); }, minHold - held);
    else clearPadMove();
  }
  kbdPad.querySelectorAll('.kp-btn').forEach((btn) => {
    const dir = btn.dataset.kdir; const v = PAD_DIRS[dir]; if (!v) return;
    btn.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button > 0) return;
      e.preventDefault(); sfx.sfxTap();
      if (isModalOpen()) return;
      if (autoWalk.on || autoWalk.active) stopAutoWalkByUser('user'); // D패드·조이스틱 직접 조작 → 자동 이동 즉시 중지
      if (padHold && padHold.btn) padHold.btn.classList.remove('active');
      clearTimeout(move.pad.timer);
      move.pad.active = true; move.pad.x = v[0]; move.pad.y = v[1];
      lastPadEvent = performance.now();
      padHold = { id: e.pointerId, dir, btn, startT: performance.now() };
      btn.classList.add('active');
      try { btn.setPointerCapture && btn.setPointerCapture(e.pointerId); } catch (_) {}
    });
    btn.addEventListener('pointerup', endPadPointer);
    btn.addEventListener('pointercancel', endPadPointer);
    btn.addEventListener('lostpointercapture', endPadPointer);
    // pointerleave 로는 멈추지 않음 — 손가락이 버튼 가장자리를 스쳐도 pointerup 까지 계속 걷기
    btn.addEventListener('click', () => {
      try { btn.blur(); } catch (_) {}
      // 포인터 이벤트가 없는 환경(구형 WebView·키보드 접근)은 click 한 번으로도 한 걸음
      // (모바일 터치 click 지연까지 고려해 최근 포인터 처리 뒤 0.9초 안의 click 은 무시 — 이중 이동 방지)
      if (!padHold && performance.now() - lastPadEvent > 900) kbdStep(dir);
    });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  window.addEventListener('pointerup', endPadPointer);
  window.addEventListener('pointercancel', endPadPointer);
  // 이전 버전 호환: kbdStep(dir) 한 번 호출 = 반짝 계속 걷기(300ms)
  function kbdStep(dir) {
    const v = PAD_DIRS[dir]; if (!v) return;
    clearTimeout(move.pad.timer);
    move.pad.active = true; move.pad.x = v[0]; move.pad.y = v[1];
    move.pad.timer = setTimeout(() => { if (!padHold) clearPadMove(); }, 300);
  }
  // 자판 입력 후에도 바로 걷도록: 버튼 클릭·3D 화면 클릭 시 포커스를 해제
  vmodeHost.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { try { b.blur(); } catch (_) {} }));

  // ---------- 나가기 ----------
  function leave() {
    if (!state.saved && state.answers.length > 0 && !state.finished) savePlayRecord(false);
    cleanup();
    if (onExit) onExit(); else location.hash = '#/';
  }
  root.querySelector('#pg-back')?.addEventListener('click', leave);
  root.querySelector('#pg-sound')?.addEventListener('click', (e) => { sfx.setMuted(!sfx.isMuted()); e.currentTarget.textContent = sfx.isMuted() ? '🔇' : '🔊'; });
  root.querySelector('#pg-install')?.addEventListener('click', () => triggerInstall());

  // ---------- 타이머 (이름 모달이 떠 있는 동안에는 멈춤) ----------
  let timerPaused = false;
  let timerPausedAt = 0;
  function pauseTimer() { if (!timerPaused) { timerPaused = true; timerPausedAt = Date.now(); } }
  const timerId = setInterval(() => {
    if (cleanedUp) return;
    const el = root.querySelector('#pg-time');
    if (el) el.textContent = fmtTime(timerPaused ? Math.max(0, timerPausedAt - state.startedAt) : Date.now() - state.startedAt);
  }, 500);

  // ---------- 엔진 루프 ----------
  let visFloor = state.floor;
  let navAcc = 0;
  engine.onUpdate((dt, t, realDt) => {
    updateKeyMove();
    avatar.update(dt, t, realDt);
    school.update(dt, t);
    updateCamera(dt, realDt);
    guide.update(navGoalCur, avatar.root.position, state.floor, navArrivedCur);
    navAcc += dt;
    if (navAcc > 0.1) { navAcc = 0; updateNavTask(); }
    const y = avatar.root.position.y;
    const vf = y >= floorY(3) - 0.02 ? 3 : (y >= floorY(2) - 0.02 ? 2 : 1);
    if (vf !== visFloor) { visFloor = vf; }
  });

  // 느린 기기 자동 품질 조정
  setTimeout(() => { if (!cleanedUp && engine.fps < 24) engine.setLowQuality(true); }, 3500);
  setTimeout(() => { if (!cleanedUp && engine.fps < 12) engine.setLowQuality(true); }, 7500);

  // ---------- 시작 ----------
  function startGame() {
    const restored = restoredPlanIds ? plansFromIds(restoredPlanIds) : null;
    restoredPlanIds = null;
    plans = restored || buildRoundPlan(roomsAll, { custom, seed: null });
    saveProgress();
    syncSchool();
    const startFloor = state.floor;
    const first = roomsOnFloor(startFloor)[0];
    setAvatarAtNode(first ? `cor_${startFloor}_${first.code}` : `cor_${startFloor}_R`);
    curCamMode = 'corridor';
    look.yaw = 0; look.pitch = 0; lookHoming = false; rotHold = null;
    baseThetaCur = -1.55; curBaseTheta = -1.55; basePhi = 1.32; baseDist = isSmall ? 7.8 : 6.4;
    orbit.state.theta = -1.55; orbit.state.phi = 1.32; orbit.state.dist = baseDist;
    orbit.state.target.set(avatar.position.x, avatar.position.y + 1.2, avatar.position.z + 0.16);
    orbit.apply();
    renderPanel();
    const nc = nextClass();
    if (nc && nc.floor === startFloor) setBubble(t('play.descQuiz', { name: nc.code }));
    else if (nc) setBubble(t('play.descStairs', { floor: startFloor }));
    else setBubble(t('play.descDone'));
    updateHud();
  }

  if (savedName) { restoreOrInit(); startGame(); }
  else { restoreOrInit(); startGame(); showNameModal(); }
  // 이름 모달에서 입력 완료 시 restoreOrInit + startGame 재호출됨
  window.__hyPlay = {
    state, school, avatar, engine, orbit, plans, roomsAll, queue, vmode, seats: school.seats, move, guide,
    get nextClass() { return nextClass(); }, get curNode() { return curNode; }, get quizOpen() { return quizOpen; },
    get navText() { return navTextEl ? navTextEl.textContent : ''; },
    get navInfo() { return { text: navTextEl ? navTextEl.textContent : '', meta: navMetaEl ? navMetaEl.textContent : '', kind: navEl.dataset.kind || '', arrived: navEl.classList.contains('arrived'), dist: navEl.dataset.dist || '', disabled: navGoEl ? navGoEl.disabled : null, hidden: navGoEl ? navGoEl.hidden : null, mainClipped: navTextEl ? navTextEl.scrollWidth > navTextEl.clientWidth + 1 : null, metaClipped: navMetaEl ? navMetaEl.scrollWidth > navMetaEl.clientWidth + 1 : null }; },
    get stageInfo() {
      const sb = root.querySelector('#pg-stagebar');
      const fcl = root.querySelector('#pg-fclear');
      const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
      return {
        floor: state.floor, done: [...state.done], open: [...state.open], exitOpen: state.exitOpen, stairsOpen: { ...state.stairsOpen },
        active: activeFloorStage(), barText: txt(sb), barRect: sb ? (() => { const b = sb.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; })() : null,
        barNodes: sb ? [...sb.querySelectorAll('.sb-node')].map((n) => ({ cls: n.className, text: txt(n) })) : [],
        card: !!fcl, cardTitle: txt(root.querySelector('#pg-fclear-title')), cardSub: txt(root.querySelector('.floor-clear-card .fc-sub')), cardGo: txt(root.querySelector('#pg-fclear-go')), cardGoVisible: !!(fcl && root.querySelector('#pg-fclear-go')),
        guideGoal: guide.goal ? { kind: guide.goal.kind, x: +guide.goal.x.toFixed(2), z: +guide.goal.z.toFixed(2) } : null, guideVisible: guide.visible, guideArrow: guide.arrowVisible,
      };
    },
    get nearCta() { return { hidden: nearCta.hidden, kind: nearCta.dataset.kind || '', sub: nearCtaSub.textContent }; },
    get panelCollapsed() { return panel.classList.contains('m-collapsed'); },
    get camMode() { return curCamMode; },
    get look() { return { yaw: look.yaw, pitch: look.pitch, homing: lookHoming, baseTheta: curBaseTheta, phi: orbit.state.phi, dragging: orbit.isDragging(), rotHold: rotHold ? rotHold.dir : 0 }; },
    get autoWalkInfo() {
      const b = root.querySelector('#pg-autowalk');
      const br = b ? b.getBoundingClientRect() : null;
      const ap = avatar.root.position;
      const fc = root.querySelector('.fc-auto-badge');
      const cb = root.querySelector('.auto-clear-badge');
      return {
        allowed: autoWalkAllowed(), on: !!autoWalk.on, active: !!autoWalk.active, used: !!state.autoWalkUsed,
        btnHidden: b ? !!b.hidden : true, btnDisabled: b ? !!b.disabled : true,
        btnText: b ? b.textContent.replace(/\s+/g, ' ').trim() : '', btnState: b ? (b.dataset.state || '') : '',
        btnRect: br ? [Math.round(br.x), Math.round(br.y), Math.round(br.width), Math.round(br.height)] : null,
        target: { kind: autoWalk.targetKind, code: autoWalk.targetCode },
        lastMsg: lastAutoMsg, floor: state.floor, quizOpen,
        avatar: [+ap.x.toFixed(2), +ap.y.toFixed(2), +ap.z.toFixed(2)],
        done: [...state.done], open: [...state.open],
        badgeVisible: !!(fc || cb), badgeText: (fc || cb) ? (fc || cb).textContent.trim() : '',
      };
    },
    autoWalk: {
      start: () => startAutoWalk(),
      stop: (reason) => stopAutoWalkByUser(reason || 'toggle'),
      allowed: () => autoWalkAllowed(),
      setBattleMode: (on) => setBattleMode(on),
      get state() { return { on: autoWalk.on, active: autoWalk.active, used: !!state.autoWalkUsed, target: { kind: autoWalk.targetKind, code: autoWalk.targetCode }, lastMsg: lastAutoMsg }; },
    },
    actions: { openQuiz, enterClass, goUp, doExit, handleCommand, goTo, leave, findPath, syncSchool, kbdStep, standNow, updateNavTask, guideToGoal, showFloorClearCard, dismissFloorClear, renderStageBar, clearNode: () => { curNode = null; }, parseChain: (text) => parseCommandChain(text, roomsAll), resetLook, setLook: (y, p) => { look.yaw = y || 0; look.pitch = clamp(p || 0, -LOOK_PITCH_MAX, LOOK_PITCH_MAX); lookHoming = false; } },
  };

  function cleanup() {
    if (cleanedUp) return;
    cleanedUp = true;
    clearInterval(timerId);
    dismissFloorClear();
    try { stopNeuralSpeak(); } catch (_) {}
    try { queue.cancel(); } catch (_) {}
    window.removeEventListener('keydown', onFreeKeyDown);
    window.removeEventListener('keyup', onFreeKeyUp);
    window.removeEventListener('blur', onFreeBlur);
    window.removeEventListener('resize', onWinResize);
    window.removeEventListener('pointerup', endPadPointer);
    window.removeEventListener('pointercancel', endPadPointer);
    clearTimeout(move.pad.timer);
    try { recog && recog.stop(); } catch (_) {}
    orbit.dispose();
    engine.dispose();
  }
  return { cleanup, debug: window.__hyPlay };
}

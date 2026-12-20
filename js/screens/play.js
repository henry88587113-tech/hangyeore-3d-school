// 한겨레중학교 3D 반탈출 — 3D 플레이 화면 (교실·복도·진짜 계단 이동 + 문제 풀이 + 음성 명령 + 폴백 칩)
import { createEngine, attachOrbit, THREE } from '../three/engine.js?v=20261220-desk3';
import { createSchool, floorY, H_FLOOR, COR_H, ROOM_H } from '../three/school3d.js?v=20261220-desk3';
import { createAvatar } from '../three/avatar.js?v=20261220-desk3';
import { t, getLang, esc } from '../core/i18n.js?v=20261220-desk3';
import { openModal, closeModal, isModalOpen, toast, fmtTime, shuffle } from '../core/ui.js?v=20261220-desk3';
import { buildRoundPlan, QUESTIONS } from '../data/questions.js?v=20261220-desk3';
import { SUBJECTS, subjectById, floorInfo, SUBJECT_IDS } from '../data/school.js?v=20261220-desk3';
import * as sfx from '../core/sfx.js?v=20261220-desk3';
import * as store from '../core/store.js?v=20261220-desk3';
import { speechSupported, createRecognizer, parseCommand } from '../core/voice.js?v=20261220-desk3';
import { triggerInstall } from '../core/pwa.js?v=20261220-desk3';
import { reportWebGLError, showWebGLFallback } from '../core/webgl-fallback.js?v=20261220-desk3';

const VOICE_CHIPS = [
  ['voice.cmdStairs', '계단 올라가'], ['voice.cmdFloor2', '2층 가'], ['voice.cmdFloor3', '3층 가'],
  ['voice.cmdClass12', '1-2반 들어가'], ['voice.cmdQuiz', '문제 풀어'], ['voice.cmdOpen', '문 열어'],
  ['voice.cmdBoard', '칠판 봐'], ['voice.cmdSit', '앉아'], ['voice.cmdStand', '일어나'], ['voice.cmdOut', '나와'],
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
    });
  }

  function nextClass() { return roomsAll.find((r) => !state.done.has(r.code)) || null; }

  // ---------- 이름 입력 모달 ----------
  function showNameModal() {
    openModal(`
      <div class="name-modal">
        <button class="x" data-close>✕</button>
        <h3>🏫 ${esc(t('play.nameTitle'))}</h3>
        <p>${esc(t('play.nameSub'))}</p>
        <div class="field"><input id="nm-input" maxlength="20" placeholder="${esc(t('play.namePh'))}" autocomplete="off"></div>
        <div class="mode-pills">
          <button type="button" class="mode-pill on" data-mode="3d">${esc(t('mode.3d'))}</button>
          <button type="button" class="mode-pill" data-mode="quiz">${esc(t('mode.quiz'))}</button>
        </div>
        <button type="button" class="btn btn-blue btn-big" id="nm-go" style="width:100%;margin-top:12px">${esc(t('play.nameGo'))}</button>
      </div>`, {
      onMount: () => {
        const inp = document.querySelector('#nm-input');
        const go = async () => {
          const v = inp.value.trim();
          if (!v) { toast(t('play.nameErr')); inp.focus(); return; }
          store.saveName(v); state.learner = v;
          closeModal();
          restoreOrInit();
          startGame();
        };
        document.querySelector('#nm-go')?.addEventListener('click', go);
        inp?.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
        document.querySelectorAll('.name-modal .mode-pill').forEach((b) => b.addEventListener('click', () => {
          if (b.dataset.mode === 'quiz') { closeModal(); location.hash = '#/play?mode=quiz'; return; }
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
      <div class="floor-badge" id="pg-floor-badge">🏫 1층</div>
      <div class="progress-chips" id="pg-chips"></div>
      <div class="exit-hint" id="pg-exit-hint">🔒 EXIT</div>
      <div class="assistant-bubble hide" id="pg-bubble"></div>
      <div class="fade-cover" id="pg-fade"></div>
      <div class="stage-toast" id="pg-stagetoast"></div>
    </div>
    <div class="play-panel" id="pg-panel"></div>
  </div>`;

  const stage = root.querySelector('.play-stage');
  const canvasWrap = root.querySelector('#pg-canvas');
  const panel = root.querySelector('#pg-panel');
  const bubble = root.querySelector('#pg-bubble');
  const chipsEl = root.querySelector('#pg-chips');
  const exitHint = root.querySelector('#pg-exit-hint');
  const fadeEl = root.querySelector('#pg-fade');
  const stageToastEl = root.querySelector('#pg-stagetoast');

  if (window.innerWidth >= 981) panel.classList.add('desktop');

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
  const orbit = attachOrbit(engine.camera, engine.renderer.domElement, {
    target: new THREE.Vector3(0, 1.2, 0), startTheta: -1.55, startPolar: 1.32, startDist: isSmall ? 7.8 : 6.4,
    minDist: 2.4, maxDist: 12, minPolar: 0.65, maxPolar: 1.48,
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
        link(prev, `cor_${f}_${r.code}`);
        link(`cor_${f}_${r.code}`, `door_${r.code}`);
        link(`door_${r.code}`, `room_${r.code}`);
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
  function goTo(nodeId, { onArrive = null, speed = 2.45, force = true } = {}) {
    if (avatar.isMoving) {
      if (!force) return false;
      avatar.cancelWalk();
      curNode = nearestNode(avatar.root.position);
    }
    if (!nodes.has(nodeId)) return false;
    if (!curNode || !nodes.has(curNode)) curNode = nearestNode(avatar.root.position);
    const path = findPath(curNode, nodeId);
    if (!path) return null;
    if (path.length === 1) { curNode = nodeId; onArrive && onArrive(); return true; }
    const pts = path.slice(1).map((id) => nodes.get(id));
    camModeOverride = null;
    avatar.walkPath(pts, { speed, onArrive: () => { curNode = nodeId; onArrive && onArrive(); } });
    return true;
  }
  function nearestNode(pos) {
    let best = null, bd = 1e9;
    nodes.forEach((p, id) => { const d = p.distanceToSquared(pos); if (d < bd) { bd = d; best = id; } });
    return best;
  }

  // ---------- 카메라 모드 ----------
  let curCamMode = 'corridor';
  let camTrans = 0;
  let camModeOverride = null;      // 'board'
  let camTargetOverride = null;
  const _tv = new THREE.Vector3();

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

  function updateCamera(dt, realDt = dt) {
    const ap = avatar.root.position;
    const rdt = Math.max(dt, realDt || dt);
    let mode = 'corridor';
    if (camModeOverride === 'board') mode = 'board';
    else if (ap.z < -2.25) mode = 'room';
    else if (state.floor === 3 && ap.x < -11.2 && Math.abs(ap.y - floorY(3)) < 1.2) mode = 'exit';
    if (mode !== curCamMode) { curCamMode = mode; camTrans = 0; }
    camTrans = Math.min(1, camTrans + rdt * 2.4);
    const k = Math.min(1, rdt * (mode === 'corridor' ? 3.4 : 3.2));

    let phi = 1.32, dist = isSmall ? 7.8 : 6.4, wantTheta = orbit.state.theta;
    if (mode === 'room') {
      // 교실 앞쪽 오른쪽 코너에서 칠판·교탁·책상·창문이 한눈에 보이는 구도
      const L = roomOfAvatar() || boardRoom();
      _tv.set(L.cx - 0.4, floorY(L.floor) + 1.2, -6.2);
      phi = 1.3; dist = isSmall ? 5.0 : 4.45; wantTheta = 0.58;
    } else if (mode === 'exit') {
      _tv.set(-13.25, floorY(3) + 1.45, 0);
      phi = 1.36; dist = isSmall ? 6.2 : 5.3; wantTheta = Math.PI / 2;
    } else if (mode === 'board') {
      const L = (camTargetOverride && school.layout[camTargetOverride]) || boardRoom();
      _tv.set(L.cx, floorY(L.floor) + 1.6, -7.95);
      phi = 1.5; dist = isSmall ? 4.6 : 4.05; wantTheta = 0;
    } else {
      // 왼쪽 끝(1-1 문 앞 등)에서도 카메라가 벽에 막히지 않도록 시선 중심을 살짝 오른쪽으로
      const dDist = isSmall ? 7.8 : 6.4;
      let tx = ap.x;
      if (tx - dDist * 0.92 < -13.5) tx = -13.5 + dDist * 0.92;
      _tv.set(tx, ap.y + 1.2, ap.z + 0.16);
      wantTheta = -1.55;
    }
    orbit.state.target.lerp(_tv, k);
    orbit.state.phi += (phi - orbit.state.phi) * Math.min(1, rdt * 3);
    orbit.state.dist += (dist - orbit.state.dist) * Math.min(1, rdt * 3);
    if (!orbit.isDragging()) {
      // corridor: 사용자가 돌린 각도는 살짝 유지하되, 너무 벗어나면 기본 각도로
      if (mode === 'corridor' && Math.abs(angDiff(orbit.state.theta, wantTheta)) > 2.2) orbit.state.theta += angDiff(orbit.state.theta, wantTheta) * Math.min(1, rdt * 1.6);
      if (mode !== 'corridor') orbit.state.theta += angDiff(orbit.state.theta, wantTheta) * Math.min(1, rdt * 3);
    }
    orbit.apply();
    const cam = engine.camera;
    if (mode === 'room') {
      const L = roomOfAvatar() || boardRoom(); const y0 = floorY(L.floor);
      cam.position.x = clamp(cam.position.x, L.cx - L.roomW / 2 + 0.3, L.cx + L.roomW / 2 - 0.3);
      cam.position.z = clamp(cam.position.z, -8.1, -2.3);
      cam.position.y = clamp(cam.position.y, y0 + 0.7, y0 + ROOM_H - 0.15);
    } else if (mode === 'board') {
      const L = (camTargetOverride && school.layout[camTargetOverride]) || boardRoom(); const y0 = floorY(L.floor);
      cam.position.x = clamp(cam.position.x, L.cx - L.roomW / 2 + 0.3, L.cx + L.roomW / 2 - 0.3);
      cam.position.z = clamp(cam.position.z, -8.1, -2.3);
      cam.position.y = clamp(cam.position.y, y0 + 0.7, y0 + ROOM_H - 0.15);
    } else if (mode === 'exit') {
      cam.position.x = clamp(cam.position.x, -13.8, -5.5);
      cam.position.z = clamp(cam.position.z, -1.8, 1.85);
      cam.position.y = clamp(cam.position.y, floorY(3) + 0.8, floorY(3) + COR_H - 0.15);
    } else {
      cam.position.x = clamp(cam.position.x, -13.6, 18.55);
      cam.position.z = clamp(cam.position.z, -1.82, 1.86);
      cam.position.y = clamp(cam.position.y, 0.75, floorY(3) + H_FLOOR + COR_H - 0.3);
    }
    cam.lookAt(orbit.state.target);
  }
  function angDiff(a, b) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return d; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // ---------- HUD ----------
  function updateHud() {
    const sc = root.querySelector('#pg-score'); if (sc) sc.textContent = String(state.score);
    const fl = root.querySelector('#pg-floor'); if (fl) fl.textContent = t('play.floorBadge', { n: state.floor, g: floorInfo(state.floor).grade });
    const fb = root.querySelector('#pg-floor-badge');
    if (fb) fb.innerHTML = `🏫 <b>${esc(t('home.floorLabel', { n: state.floor }))}</b> · ${esc(t('home.gradeLabel', { n: floorInfo(state.floor).grade }))}`;
    const fr = roomsOnFloor(state.floor);
    const nc = nextClass();
    chipsEl.innerHTML = roomsAll.map((r) => {
      const cls = state.done.has(r.code) ? 'done' : state.open.has(r.code) ? 'open' : (nc && nc.code === r.code ? 'now' : '');
      const icon = state.done.has(r.code) ? '✅' : state.open.has(r.code) ? '🔑' : (nc && nc.code === r.code ? '🔒' : '·');
      return `<span class="pchip ${cls}">${icon} ${esc(r.code)}</span>`;
    }).join('');
    if (state.exitOpen) { exitHint.textContent = `🚪 ${t('play.exitToast').replace('🚪 ', '')}`; exitHint.classList.add('open'); }
    else { exitHint.textContent = `🔒 EXIT`; exitHint.classList.remove('open'); }
  }

  function setBubble(txt) { bubble.textContent = txt; bubble.classList.remove('hide'); }
  function hideBubble() { bubble.classList.add('hide'); }
  function stageToast(txt, ms = 1600) {
    stageToastEl.textContent = txt; stageToastEl.classList.add('on');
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

  function renderPanel() {
    const nc = nextClass();
    const obj = currentObjective();
    const fr = roomsOnFloor(state.floor);
    const rows = fr.map((r) => {
      const st = state.done.has(r.code) ? 'done' : state.open.has(r.code) ? 'open' : (nc && nc.code === r.code ? 'now' : '');
      const icon = state.done.has(r.code) ? '✅' : state.open.has(r.code) ? '🚪' : (nc && nc.code === r.code ? '🔑' : '🔒');
      return `<button type="button" class="class-row ${st}" data-class="${esc(r.code)}">
        <span class="cr-code">${esc(r.code)}</span><span class="cr-name">${esc(r.name)}</span><span class="cr-st">${icon}</span>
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
    panel.querySelector('#pg-main')?.addEventListener('click', () => { sfx.sfxTap(); obj.act(); });
    panel.querySelectorAll('.class-row').forEach((b) => b.addEventListener('click', () => {
      sfx.sfxTap();
      const code = b.dataset.class;
      if (state.done.has(code)) { toast(t('play.alreadyDone')); return; }
      if (nc && nc.code === code) { if (state.open.has(code)) enterClass(code); else openQuiz(code); return; }
      toast(t('play.lockedNext', { name: nc ? nc.code : '—' }));
      const node = `door_${code}`;
      if (!avatar.isMoving && findPath(curNode || nearestNode(avatar.root.position), node)) goTo(node);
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
      if (!curNode || !nodes.has(curNode)) curNode = nearestNode(avatar.root.position);
      if (findPath(curNode, `door_${code}`)) goTo(`door_${code}`);
    }
    const queue = (plans[code] && plans[code].length ? plans[code] : fallbackQueue(code)).slice(0, 5);
    if (!queue.length) { toast(t('admin.noData')); return; }
    quizOpen = true;
    let qi = 0; const results = [];
    const modal = openModal(`<button type="button" class="x" data-close aria-label="닫기">✕</button><div class="quiz-inner" id="quiz-inner"></div>`, { cls: 'quiz-modal', wide: false, onMount: () => paintQ() });
    // 닫기(✕/배경) 시 상태 정리
    document.querySelector('#modal-root .x')?.addEventListener('click', () => { quizOpen = false; });
    document.querySelector('#modal-root .modal-backdrop')?.addEventListener('click', () => { quizOpen = false; });

    function dotsHtml() {
      return `<div class="quiz-dots">${queue.map((_, i) => `<span class="qdot ${i < results.length ? (results[i] ? 'ok' : 'no') : (i === qi ? 'on' : '')}"></span>`).join('')}</div>`;
    }
    function paintQ() {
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
        <div class="quiz-opts" id="quiz-opts">
          ${q.options.map((o, i) => `<button type="button" class="quiz-opt" data-i="${i}"><span class="num">${i + 1}</span><span>${esc(o)}</span></button>`).join('')}
        </div>
        <div class="quiz-feedback" id="quiz-fb"></div>
        <div class="quiz-explain hidden" id="quiz-ex"></div>
        <div id="quiz-next-slot"></div>`;
      inner.querySelectorAll('.quiz-opt').forEach((b) => b.addEventListener('click', () => answer(q, Number(b.dataset.i))));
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
      const dots = document.querySelector('.quiz-dots'); if (dots) dots.outerHTML = dotsHtml();
      const slot = document.querySelector('#quiz-next-slot');
      slot.innerHTML = `<button type="button" class="btn btn-blue btn-big quiz-next" id="quiz-next">${qi + 1 < queue.length ? esc(t('play.next')) : esc(t('play.getKey'))}</button>`;
      slot.querySelector('#quiz-next').addEventListener('click', () => {
        if (qi + 1 < queue.length) { qi++; paintQ(); } else paintResult();
      });
    }
    function paintResult() {
      const c = results.filter(Boolean).length;
      const inner = document.querySelector('#quiz-inner'); if (!inner) { quizOpen = false; return; }
      inner.innerHTML = `
        <div class="quiz-result">
          <div class="big">🔑</div>
          <h2>${esc(t('play.keyTitle'))}</h2>
          <p>${esc(t('play.keySub', { name: code }))}</p>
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
      quizOpen = false; closeModal();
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
    const fr = roomsOnFloor(state.floor);
    const allDone = fr.length && fr.every((r) => state.done.has(r.code));
    if (state.exitOpen) { setTimeout(() => { if (!cleanedUp) { sfx.sfxDoor(); toast(t('play.exitToast')); setBubble(t('play.descExit')); } }, 500); }
    else if (allDone && state.stairsOpen[state.floor]) {
      const nf = floorsWithRooms[floorsWithRooms.indexOf(state.floor) + 1] || (state.floor + 1);
      setTimeout(() => { if (!cleanedUp) { sfx.sfxDoor(); toast(t('play.stairsToast', { floor: nf })); setBubble(t('play.descStairs', { floor: state.floor })); } }, 500);
    }
    renderPanel(); updateHud();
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
        <button class="x" data-close>✕</button>
        <div class="big">🎉</div>
        <h2>${esc(t('play.completeTitle'))}</h2>
        <p>${esc(t('play.completeSub'))}</p>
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
  let downPt = null;
  const dom = engine.renderer.domElement;
  dom.addEventListener('pointerdown', (e) => { downPt = { x: e.clientX, y: e.clientY, t: Date.now() }; });
  dom.addEventListener('pointerup', (e) => {
    if (!downPt) return;
    const moved = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
    const dt = Date.now() - downPt.t; downPt = null;
    if (moved > 9 || dt > 600) return;
    if (orbit.isDragging()) return;
    engine.camera.userData.domRect = dom.getBoundingClientRect();
    const hit = school.pick(e.clientX, e.clientY, engine.camera);
    if (!hit) return;
    if (hit.kind === 'door') onDoorClick(hit.code);
    else if (hit.kind === 'stairs') onStairsClick();
    else if (hit.kind === 'exit') onExitClick();
    else if (hit.kind === 'corridor') onCorridorClick(hit);
  });

  function onDoorClick(code) {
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
    const b = panel.querySelector('#pg-voice'); if (!b) return;
    b.classList.toggle('listening', listening);
    b.textContent = listening ? t('voice.listening') : t('voice.btn');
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

  function handleCommand(text, label) {
    const roomsInfo = roomsAll;
    const cmd = parseCommand(text, roomsInfo);
    if (!cmd) { toast(t('voice.unknown'), 2600); return; }
    camModeOverride = null; // 기본 카메라 복귀 (필요 시 아래에서 다시 설정)
    if (cmd.type === 'stairs') {
      if (state.floor >= lastFloor || !state.stairsOpen[state.floor]) { toast(t('voice.stairLocked')); return; }
      goUp(); return;
    }
    if (cmd.type === 'floor') {
      const nf = cmd.floor;
      if (!floorsWithRooms.includes(nf) || nf === state.floor) { toast(t('play.floorArrive', { floor: state.floor })); return; }
      const first = roomsOnFloor(nf)[0];
      const target = first ? `door_${first.code}` : `cor_${nf}_R`;
      if (!curNode || !nodes.has(curNode)) curNode = nearestNode(avatar.root.position);
      if (!findPath(curNode, target)) { toast(t('voice.stairLocked')); return; }
      const ok = goTo(target, { speed: 2.7, onArrive: () => { state.floor = nf; saveProgress(); updateHud(); renderPanel(); syncSchool(); toast(t('play.floorArrive', { floor: nf })); const nc = nextClass(); if (nc && nc.floor === nf) setBubble(t('play.descQuiz', { name: nc.code })); } });
      if (ok === null) toast(t('voice.noPath'));
      return;
    }
    if (cmd.type === 'class') {
      const { code, intent } = cmd;
      if (cmd.missing || !roomsAll.some((r) => r.code === code)) { toast(t('voice.unknown')); return; }
      if (state.done.has(code)) { toast(t('play.alreadyDone')); return; }
      const nc = nextClass();
      if (nc && nc.code === code) {
        if (state.open.has(code)) enterClass(code); else openQuiz(code);
        return;
      }
      toast(t('play.lockedNext', { name: nc ? nc.code : '—' }));
      if (!avatar.isMoving) goTo(`door_${code}`);
      return;
    }
    if (cmd.type === 'board') {
      const nc = nextClass();
      const fr = roomsOnFloor(state.floor);
      const L = (nc && nc.floor === state.floor && school.layout[nc.code]) || school.layout[(fr[0] || {}).code] || Object.values(school.layout)[0];
      if (!L) return;
      camModeOverride = 'board'; camTargetOverride = L.code;
      toast(t('voice.boardLook', { name: L.code }));
      return;
    }
    if (cmd.type === 'open' || cmd.type === 'quiz') {
      const nc = nextClass();
      if (!nc) { toast(t('play.descDone')); return; }
      if (state.open.has(nc.code)) { enterClass(nc.code); return; }
      if (nc.floor === state.floor) { openQuiz(nc.code); return; }
      toast(t('play.lockedNext', { name: nc.code })); goUp(); return;
    }
    if (cmd.type === 'sit') { avatar.play('sit'); toast(t('voice.sat')); return; }
    if (cmd.type === 'stand') { avatar.play('stand'); setTimeout(() => { if (!cleanedUp && avatar.animName === 'stand') avatar.play('idle'); }, 520); toast(t('voice.stood')); return; }
    if (cmd.type === 'out') {
      if (quizOpen) closeModal();
      camModeOverride = null;
      const ap = avatar.root.position;
      if (ap.z < -2.25) {
        const room = roomOfAvatar();
        const code = room && room.code;
        if (code && !avatar.isMoving) {
          goTo(`cor_${state.floor}_${code}`, { onArrive: () => { toast(t('voice.cameOut')); setBubble(t('play.descQuiz', { name: (nextClass() || { code }).code })); } });
        }
      } else { toast(t('voice.cameOut')); }
      return;
    }
    if (cmd.type === 'cameraReset') { camModeOverride = null; toast(t('voice.backToAvatar')); return; }
    if (cmd.type === 'home') { leave(); return; }
    toast(t('voice.unknown'), 2400);
  }

  // ---------- 나가기 ----------
  function leave() {
    if (!state.saved && state.answers.length > 0 && !state.finished) savePlayRecord(false);
    cleanup();
    if (onExit) onExit(); else location.hash = '#/';
  }
  root.querySelector('#pg-back')?.addEventListener('click', leave);
  root.querySelector('#pg-sound')?.addEventListener('click', (e) => { sfx.setMuted(!sfx.isMuted()); e.currentTarget.textContent = sfx.isMuted() ? '🔇' : '🔊'; });
  root.querySelector('#pg-install')?.addEventListener('click', () => triggerInstall());

  // ---------- 타이머 ----------
  const timerId = setInterval(() => {
    if (cleanedUp) return;
    const el = root.querySelector('#pg-time'); if (el) el.textContent = fmtTime(Date.now() - state.startedAt);
  }, 500);

  // ---------- 엔진 루프 ----------
  let visFloor = state.floor;
  engine.onUpdate((dt, t, realDt) => {
    avatar.update(dt, t, realDt);
    school.update(dt, t);
    updateCamera(dt, realDt);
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
    orbit.state.theta = -1.55; orbit.state.phi = 1.32; orbit.state.dist = isSmall ? 7.8 : 6.4;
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
    state, school, avatar, engine, orbit, plans, roomsAll,
    get nextClass() { return nextClass(); }, get curNode() { return curNode; }, get quizOpen() { return quizOpen; },
    actions: { openQuiz, enterClass, goUp, doExit, handleCommand, goTo, leave, findPath },
  };

  function cleanup() {
    if (cleanedUp) return;
    cleanedUp = true;
    clearInterval(timerId);
    try { recog && recog.stop(); } catch (_) {}
    orbit.dispose();
    engine.dispose();
  }
  return { cleanup, debug: window.__hyPlay };
}

// 한겨레중학교 3D 반탈출 — localStorage 저장소 (반(방) · 업로드 문제 · 학습 기록 · 진행 상황)
import { DEFAULT_ROOMS, SUBJECT_IDS, SUBJECTS } from '../data/school.js?v=20261222-autowalk1';

const K_ROOMS = 'hy3d_rooms_v1';
const K_PLAYS = 'hy3d_plays_v1';
const K_CUSTOM = 'hy3d_customq_v1';
const K_NAME = 'hy3d_name_v1';
const K_PROGRESS = 'hy3d_progress_v1';

function read(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; }
}
function write(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { console.warn('[store]', e); return false; }
}

// ---------- 이름 ----------
export function getSavedName() { try { return localStorage.getItem(K_NAME) || ''; } catch (_) { return ''; } }
export function saveName(name) { try { localStorage.setItem(K_NAME, String(name || '').slice(0, 20)); } catch (_) {} }

// ---------- 반(방) ----------
export function listRooms() {
  let rooms = read(K_ROOMS, null);
  if (!Array.isArray(rooms) || !rooms.length) {
    rooms = DEFAULT_ROOMS.map((r) => ({ ...r }));
    write(K_ROOMS, rooms);
  }
  return [...rooms].sort((a, b) => (a.floor - b.floor) || ((a.order ?? 0) - (b.order ?? 0)) || a.code.localeCompare(b.code));
}
export function activeRooms() { return listRooms().filter((r) => r.active !== false); }
export function roomsByFloor(floor, { activeOnly = true } = {}) {
  return listRooms().filter((r) => Number(r.floor) === Number(floor) && (!activeOnly || r.active !== false));
}
export function getRoom(code) { return listRooms().find((r) => r.code === code) || null; }
function writeRooms(rooms) { write(K_ROOMS, rooms); }
export function addRoom({ floor, code, name, teacher }) {
  const fc = String(code || '').trim();
  if (!/^[A-Za-z0-9가-힣-]{1,6}$/.test(fc)) return { ok: false, reason: 'bad-code' };
  const rooms = listRooms();
  if (rooms.some((r) => r.code.toLowerCase() === fc.toLowerCase())) return { ok: false, reason: 'exists' };
  const f = Number(floor) || 1;
  const maxOrder = Math.max(0, ...rooms.filter((r) => Number(r.floor) === f).map((r) => r.order ?? 0));
  const room = {
    code: fc, floor: f, grade: f, name: String(name || '').trim() || `${f}학년 ${maxOrder + 1}반`,
    teacher: String(teacher || '').trim(), active: true, order: maxOrder + 1,
    createdAt: new Date().toISOString(), builtin: false,
  };
  rooms.push(room);
  writeRooms(rooms);
  return { ok: true, room };
}
export function updateRoom(code, patch) {
  const rooms = listRooms();
  const i = rooms.findIndex((r) => r.code === code);
  if (i < 0) return null;
  rooms[i] = { ...rooms[i], ...patch, code: rooms[i].code };
  writeRooms(rooms);
  return rooms[i];
}
export function deleteRoom(code) {
  writeRooms(listRooms().filter((r) => r.code !== code));
  write(K_CUSTOM, listCustom().filter((q) => q.classCode !== code));
}
export function resetRooms() { write(K_ROOMS, DEFAULT_ROOMS.map((r) => ({ ...r }))); }

// ---------- 반별 업로드 문제 ----------
export function listCustom(classCode = null) {
  const all = read(K_CUSTOM, []);
  return classCode ? all.filter((q) => q.classCode === classCode) : all;
}
export function addCustom(q) {
  const all = listCustom();
  const item = {
    id: q.id || ('cq' + Date.now().toString(36) + Math.floor(Math.random() * 999)),
    classCode: q.classCode, subject: q.subject, q: q.q, options: q.options, answer: q.answer,
    explain: q.explain, createdAt: new Date().toISOString(), custom: true,
  };
  all.unshift(item);
  write(K_CUSTOM, all);
  return item;
}
export function deleteCustom(id) { write(K_CUSTOM, listCustom().filter((q) => q.id !== id)); }
export function importCustom(items, { mode = 'replace' } = {}) {
  let all = listCustom();
  if (mode === 'replace') {
    const classes = new Set(items.map((q) => q.classCode));
    all = all.filter((q) => !classes.has(q.classCode));
  }
  items.forEach((q, i) => {
    all.push({
      id: 'cq' + Date.now().toString(36) + '_' + i,
      classCode: q.classCode, subject: q.subject, q: q.q, options: q.options, answer: q.answer,
      explain: q.explain, createdAt: new Date().toISOString(), custom: true,
    });
  });
  write(K_CUSTOM, all);
  return all.filter((q) => items.some((it) => it.classCode === q.classCode)).length;
}

// ---------- 진행 상황 (3D 반탈출) ----------
export function getProgress() {
  const p = read(K_PROGRESS, null);
  if (!p || typeof p !== 'object') return null;
  return p;
}
export function saveProgress(p) { write(K_PROGRESS, p); }
export function clearProgress() { write(K_PROGRESS, null); }

// ---------- 학습 기록 ----------
function rawPlays() {
  try { return localStorage.getItem(K_PLAYS); } catch (_) { return null; }
}
export function listPlays() {
  if (rawPlays() === null) {
    // 관리자 시연용 샘플 데모 데이터(가짜 학생 30명)를 기본으로 채워 둡니다.
    const demo = buildDemoPlays();
    write(K_PLAYS, demo);
    return demo;
  }
  return read(K_PLAYS, []);
}
export function savePlay(play) {
  const all = listPlays();
  all.unshift(play);
  write(K_PLAYS, all.slice(0, 3000));
  return play;
}
export function hasDemo() { return listPlays().some((p) => p && p.demo); }
export function clearDemoPlays() { write(K_PLAYS, listPlays().filter((p) => !p || !p.demo)); }
export function seedDemoPlays() {
  const real = listPlays().filter((p) => p && !p.demo);
  const demo = buildDemoPlays();
  write(K_PLAYS, [...real, ...demo].slice(0, 3000));
  return demo.length;
}
export function clearAll() {
  write(K_PLAYS, []);
  write(K_CUSTOM, []);
  write(K_PROGRESS, null);
}

// ---------- 샘플 데모 데이터 (시연용 예시 학생 30명) ----------
const DEMO_NAMES = {
  1: ['강민준', '김서연', '박지호', '이수아', '최예준', '정하윤', '강도윤', '조시우', '윤하은', '장주원'],
  2: ['김민서', '이준서', '박서윤', '최지우', '정예은', '한지민', '오세현', '서준혁', '신아린', '권나윤'],
  3: ['김채원', '이도현', '박하준', '최은우', '정서진', '강예린', '조민재', '윤태윤', '장수빈', '임가은'],
};
const DEMO_SEQ = ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2', '3-3'];
function seedRnd(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function clamp01(v) { return Math.max(0.3, Math.min(0.99, v)); }
export function buildDemoPlays(now = Date.now()) {
  const rnd = seedRnd(20261220);
  const r = () => rnd();
  const plays = [];
  [1, 2, 3].forEach((grade) => {
    DEMO_NAMES[grade].forEach((name, i) => {
      const cls = `${grade}-${(i % 3) + 1}`;
      const base = 0.62 + r() * 0.33; // 학생 기본 성취도
      const weakIdx = Math.floor(r() * 5);
      const strongIdx = (weakIdx + 1 + Math.floor(r() * 4)) % 5;
      const abil = SUBJECT_IDS.map((_, k) => clamp01(base + (k === weakIdx ? -(0.16 + r() * 0.2) : k === strongIdx ? 0.11 : (r() - 0.5) * 0.14)));
      const playCount = 1 + Math.floor(r() * 3); // 1~3회
      let dayOffset = 0.4 + r() * 4.5;
      for (let p = 0; p < playCount; p++) {
        const mode = p === 0 ? '3d' : (r() < 0.45 ? 'quiz' : '3d');
        const startedAt = now - dayOffset * 86400000;
        dayOffset += 0.7 + r() * 1.8;
        const answers = [];
        const cleared = [];
        let score = 0;
        if (mode === '3d') {
          const allClear = r() < 0.66;
          const nClear = allClear ? 9 : Math.max(2, Math.floor(r() * 8));
          for (let c = 0; c < nClear; c++) {
            const code = DEMO_SEQ[c];
            cleared.push(code);
            SUBJECT_IDS.forEach((sid, k) => {
              const ok = r() < abil[k];
              answers.push({ qid: `demo-${code}-${sid}`, subject: sid, classCode: code, correct: ok });
              if (ok) score += 10;
            });
            score += 50;
          }
        } else {
          const g = grade;
          for (let q = 0; q < 15; q++) {
            const k = q % 5;
            const sid = SUBJECT_IDS[k];
            const ok = r() < abil[k];
            answers.push({ qid: `demo-quiz-${g}-${q}`, subject: sid, correct: ok });
            if (ok) score += 10;
          }
        }
        const total = answers.length;
        const correct = answers.filter((a) => a.correct).length;
        const durationMs = mode === '3d'
          ? Math.round((cleared.length * 42 + total * 7.5 + 24 + r() * 70) * 1000)
          : Math.round((total * 9.5 + 22 + r() * 45) * 1000);
        const completed = mode === 'quiz' ? true : cleared.length === 9;
        const endedAt = startedAt + durationMs;
        plays.push({
          id: `demo-${grade}-${i}-${p}`, learner: name, studentClass: cls, mode, grade: mode === 'quiz' ? grade : undefined,
          score, correct, total, durationMs, completed, cleared, classesTotal: 9,
          startedAt: new Date(startedAt).toISOString(), endedAt: new Date(endedAt).toISOString(), answers, demo: true,
        });
      }
    });
  });
  plays.sort((a, b) => new Date(b.endedAt) - new Date(a.endedAt));
  return plays;
}

// ---------- 집계 ----------
const pct = (c, t) => (t ? Math.round((c / t) * 100) : 0);

export function computeStats(plays = listPlays()) {
  const subjMap = new Map(SUBJECT_IDS.map((id) => [id, { subject: id, correct: 0, total: 0 }]));
  const classMap = new Map();
  const learners = new Map();
  let correct = 0, total = 0, ms = 0, completed = 0, scoreSum = 0, clearsSum = 0, clearsTotal = 0;

  plays.forEach((p) => {
    const dur = p.durationMs || 0;
    correct += p.correct || 0; total += p.total || 0; ms += dur; scoreSum += p.score || 0;
    if (p.completed) completed++;
    if (p.mode !== 'quiz') { clearsSum += (p.cleared || []).length; clearsTotal += p.classesTotal || 9; }
    const name = p.learner || '—';
    if (!learners.has(name)) learners.set(name, {
      name, cls: p.studentClass || '', demo: !!p.demo, plays: 0, ms: 0, scoreSum: 0, correct: 0, total: 0, completed: 0, last: null, bestCleared: 0,
      subjects: new Map(SUBJECT_IDS.map((id) => [id, { subject: id, correct: 0, total: 0 }])),
    });
    const L = learners.get(name);
    if (p.studentClass) L.cls = p.studentClass;
    if (p.demo) L.demo = true;
    L.plays++; L.ms += dur; L.scoreSum += p.score || 0; L.correct += p.correct || 0; L.total += p.total || 0;
    if (p.completed) L.completed++;
    if (!L.last || new Date(p.endedAt || p.startedAt) > new Date(L.last)) L.last = p.endedAt || p.startedAt;
    if (p.mode !== 'quiz') L.bestCleared = Math.max(L.bestCleared, (p.cleared || []).length);
    (p.answers || []).forEach((a) => {
      if (subjMap.has(a.subject)) { const c = subjMap.get(a.subject); c.total++; if (a.correct) c.correct++; }
      if (L.subjects.has(a.subject)) { const c = L.subjects.get(a.subject); c.total++; if (a.correct) c.correct++; }
      if (a.classCode) {
        if (!classMap.has(a.classCode)) classMap.set(a.classCode, { code: a.classCode, correct: 0, total: 0, cleared: 0 });
        const cc = classMap.get(a.classCode); cc.total++; if (a.correct) cc.correct++;
      }
    });
    (p.cleared || []).forEach((code) => {
      if (!classMap.has(code)) classMap.set(code, { code, correct: 0, total: 0, cleared: 0 });
      classMap.get(code).cleared++;
    });
  });

  const finish = (c, extra = {}) => ({ ...c, pct: pct(c.correct, c.total), ...extra });
  const subjects = [...subjMap.values()].map((c) => finish(c));
  const classes = [...classMap.values()].map((c) => finish(c)).sort((a, b) => a.code.localeCompare(b.code));

  const students = [...learners.values()].map((L) => {
    const subs = [...L.subjects.values()].map((c) => finish(c));
    const weak = subs.filter((s) => s.total > 0 && s.pct < 70).sort((a, b) => a.pct - b.pct);
    const strong = subs.filter((s) => s.total > 0 && s.pct >= 85).sort((a, b) => b.pct - a.pct);
    return {
      name: L.name, cls: L.cls, demo: L.demo, plays: L.plays, ms: L.ms, avgScore: L.plays ? Math.round(L.scoreSum / L.plays) : 0,
      acc: pct(L.correct, L.total), completed: L.completed, last: L.last, bestCleared: L.bestCleared,
      subjects: subs, weak, strong,
    };
  }).sort((a, b) => new Date(b.last) - new Date(a.last));

  return {
    students, subjects, classes, plays: plays.length, playsCount: plays.length, learners: students.length, ms,
    completed, acc: pct(correct, total), completionRate: plays.length ? Math.round((completed / plays.length) * 100) : 0,
    avgScore: plays.length ? Math.round(scoreSum / plays.length) : 0,
    clearRate: clearsTotal ? Math.round((clearsSum / clearsTotal) * 100) : 0,
    totalCorrect: correct, totalQuestions: total,
  };
}

export function subjectLabel(id) {
  const s = SUBJECTS.find((x) => x.id === id);
  return s ? s.ko : id;
}

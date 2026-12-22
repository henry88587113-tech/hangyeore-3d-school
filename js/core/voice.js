// 한겨레중학교 3D 반탈출 — 음성 명령 (SpeechRecognition ko-KR) 파서·헬퍼
import { splitChain } from './action-queue.js?v=20261222-autowalk1';
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export function speechSupported() { return !!SR; }

export function createRecognizer({ lang = 'ko-KR', onResult, onError, onStart, onEnd } = {}) {
  if (!SR) return null;
  let recog = null;
  try { recog = new SR(); } catch (_) { return null; }
  recog.lang = lang;
  recog.interimResults = false;
  recog.maxAlternatives = 3;
  recog.continuous = false;
  recog.onstart = () => onStart && onStart();
  recog.onresult = (ev) => {
    const alts = [];
    for (let i = 0; i < ev.results.length; i++) for (let j = 0; j < ev.results[i].length; j++) alts.push(ev.results[i][j].transcript);
    onResult && onResult(alts.join(' ').trim(), alts);
  };
  recog.onerror = (e) => onError && onError(e && e.error ? e.error : 'error');
  recog.onend = () => onEnd && onEnd();
  return recog;
}

const CLASS_PATTERNS = [
  /(\d)\s*(?:학년)?\s*(?:[-_.\s]|반)?\s*(\d)\s*반/,
  /(\d)\s*[-_.]\s*(\d)/,
];

// 자연스러운 방향 명령 — 띄어쓰기 없어도 작동("왼쪽으로가", "앞으로가") · 한글/영어
const DIR_PATTERNS = [
  { dir: 'left', re: /왼쪽|왼편|좌회전|좌측|\bgo\s*left\b|\bturn\s*left\b|\bwalk\s*left\b|\bleft\b/ },
  { dir: 'right', re: /오른쪽|오른편|우회전|우측|\bgo\s*right\b|\bturn\s*right\b|\bwalk\s*right\b|\bright\b/ },
  { dir: 'forward', re: /앞으로|앞쪽|직진|전진|\bgo\s*forward\b|\bgo\s*straight\b|\bforward\b|\bstraight\b/ },
  { dir: 'back', re: /뒤로|뒤쪽|뒷쪽|후진|돌아가|\bgo\s*back\b|\bgo\s*backward\b|\bbackward\b|\bback\b/ },
];
export function detectDir(raw) {
  const t = String(raw || '').toLowerCase();
  for (const d of DIR_PATTERNS) if (d.re.test(t)) return d.dir;
  return null;
}
const STOP_RE = /멈춰|멈춰줘|멈춰요|정지|스톱|그만|\bstop\b|freeze|halt/;

// 음성 명령 문장 → 동작 객체
// 반환: { type: 'stairs' } | { type: 'floor', floor } | { type: 'class', code, intent: 'enter'|'quiz'|'go' }
//      | { type: 'board' } | { type: 'open' } | { type: 'quiz' } | { type: 'sit' } | { type: 'stand' }
//      | { type: 'out' } | { type: 'home' } | null
export function parseCommand(raw, rooms = []) {
  const text = String(raw || '').replace(/[\s.,!?~]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const t = text.toLowerCase();

  // 1) 반 지정: "1-2반 들어가", "1학년 2반", "1-2반 문제 풀어"
  for (const re of CLASS_PATTERNS) {
    const m = text.match(re);
    if (m) {
      const code = `${m[1]}-${m[2]}`;
      let intent = 'go';
      if (/들어|입장|들어가|\benter\b|go in/i.test(text) && !/문제|풀|열쇠|quiz|solve/i.test(text)) intent = 'enter';
      if (/문제|풀|퀴즈|열쇠|시험|quiz|solve/i.test(text)) intent = 'quiz';
      if (rooms.length && !rooms.some((r) => r.code === code)) return { type: 'class', code, intent, missing: true };
      return { type: 'class', code, intent };
    }
  }

  // 2) 특정 층 이동: "2층 가", "3층으로 올라가", "1층 가", "Go to floor 2"
  const fm = text.match(/([1-3])\s*층/) || text.match(/floor\s*([1-3])/i);
  if (fm && /(가|가줘|올라|이동|가자|와|돌아|출발|go|to)/.test(t)) {
    return { type: 'floor', floor: Number(fm[1]) };
  }
  if (fm && /(가|올라|이동)/.test(text)) return { type: 'floor', floor: Number(fm[1]) };

  // 2.5) 방향 이동 · 멈춰 — 띄어쓰기 없이도("왼쪽으로가") · 한글/영어
  if (STOP_RE.test(t)) return { type: 'stop' };
  const dirHit = detectDir(t);
  if (dirHit) return { type: 'dir', dir: dirHit };

  // 3) 계단
  if (/계단|위층|위로\s*가|올라가|올라|upstairs|stairs/.test(t)) return { type: 'stairs' };

  // 4) 칠판
  if (/칠판|블랙보드|보드|board|pizarra|papan/.test(t)) return { type: 'board' };

  // 5) 문 열어 / 문제 풀어 / 퀴즈
  if (/문\s*열|열어|오픈|open/.test(t)) return { type: 'open' };
  if (/문제|퀴즈|풀어|시험|quiz|solve/.test(t)) return { type: 'quiz' };

  // 6) 앉아 / 일어나
  if (/앉아|앉아줘|sit/.test(t)) return { type: 'sit' };
  if (/일어나|일어서|stand/.test(t)) return { type: 'stand' };

  // 7) 나와 / 돌아와 / 홈
  if (/나와|나가|밖으로|come out|exit|sal/.test(t)) return { type: 'out' };
  if (/시점|시선|카메라|돌아와|원래|camera|reset/.test(t)) return { type: 'cameraReset' };
  if (/홈|처음|메인|home/.test(t)) return { type: 'home' };

  // 8) 인사 · 손 흔들기
  if (/손\s*흔들|흔들어|wave|안녕/.test(t)) return { type: 'wave' };
  if (/인사|경례|절해|고개\s*숙|bow/.test(text)) return { type: 'greet' };

  return null;
}

// 연속 명령 문장 파서 — "일어나서 1-2반 들어가" → [stand, class(1-2, enter)]
// · 한 문장을 연결 어미(…서 · …가서 · …하고 · 그리고 · 쉼표)로 순서대로 나눠 각각 parseCommand 로 해석합니다.
export function parseCommandChain(raw, rooms = []) {
  const clauses = splitChain(raw);
  const out = [];
  for (const cl of clauses) {
    const c = parseCommand(cl, rooms);
    if (c) out.push({ ...c, text: cl });
  }
  return out;
}

export function commandChipList() {
  return ['voice.cmdStairs', 'voice.cmdFloor2', 'voice.cmdFloor3', 'voice.cmdClass12', 'voice.cmdQuiz', 'voice.cmdOpen', 'voice.cmdBoard', 'voice.cmdSit', 'voice.cmdStand', 'voice.cmdOut'];
}

// 3D 월드 공용 성우 음성 (neural TTS) — 0원 · 무료 성우 서버(younggo-voice-api) + 브라우저 음성 자동 폴백
//
//   GET https://younggo-voice-api.vercel.app/api/tts?text=...&voice=ko-KR-SunHiNeural&rate=-8%
//   → audio/mpeg (MP3) 를 받아 하나의 공용 <audio> 엘리먼트로 재생한다.
//
// 설계 메모
//  · 한국어 ko-KR-SunHiNeural(선희) · 영어 en-US-JennyNeural(Jenny).
//    ko-KR-JiMinNeural 은 서버에서 502(합성 실패) 이력이 있어 절대 쓰지 않는다.
//  · 같은 문장은 메모리(Map) 캐시(LRU 32개)로 재요청 0회 — 다시 듣기 즉시 재생 + 트래픽 절약.
//  · 요청 하나당 타임아웃 3초(AbortController). 오프라인·HTTP 오류·재생 오류·시간 초과는
//    즉시 window.speechSynthesis 로 자동 폴백한다(기계음이어도 소리는 나게).
//  · rate: 0.75배속(천천히 모드) → 서버 파라미터 '-25%' 로 전달.
//    (서버 rate 는 '+0%', '-10%' 처럼 부호가 꼭 있어야 한다 — '0%' 는 400 오류)
//  · 공용 <audio> 는 사용자 제스처 안에서 무음 WAV 로 한 번 깨워 둔다(모바일·Safari 자동재생 잠금 해제).
//  · 새 문장을 읽거나 stopSpeak() 를 부르면 이전 소리를 즉시 끊는다(겹침 방지).
//  · 긴 글은 120자(첫 덩어리 60자) 단위로 나눠 순차 재생하고, 뒤 문장은 미리 받아 둔다.

export const VOICE_API_BASE = 'https://younggo-voice-api.vercel.app/api/tts';
export const VOICES = {
  ko: 'ko-KR-SunHiNeural', // 선희 · 한국어 여성 (부드러운 낭독체)
  en: 'en-US-JennyNeural', // Jenny · 영어 미국 여성 (친근한 대화체)
};

export const DEFAULT_RATE = { ko: 0.92, en: 0.92 };

const TIMEOUT_MS = 3000;
const CACHE_LIMIT = 32;
const MAX_CHARS = 120;
const FIRST_MAX_CHARS = 60;
const PREFETCH_MAX = 3;

const HANGUL = /[\uac00-\ud7a3]/;
const LATIN = /[A-Za-z]/;
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu;

const blobCache = new Map(); // key → Blob (LRU)
const inflight = new Map(); // key → Promise<Blob>

let audioEl = null;
let silentUrl = null;
let audioHooked = false;
let seq = 0;
let current = null; // 진행 중인 재생 상태 { token, el, url, playing, cancelled, resolve, fallback }

/* ────────────────────────── 공용 오디오 엘리먼트 ────────────────────────── */

function getAudioEl() {
  if (audioEl) return audioEl;
  const el = new Audio();
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  audioEl = el;
  return el;
}

/** 무음 WAV(0.25초) — 사용자 제스처 안에서 재생해 오디오 자동재생 잠금을 푸는 용도 */
function silentWavUrl() {
  if (silentUrl) return silentUrl;
  const sr = 8000;
  const n = Math.floor(sr * 0.25);
  const buf = new ArrayBuffer(44 + n);
  const view = new DataView(buf);
  const put = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  put(0, 'RIFF');
  view.setUint32(4, 36 + n, true);
  put(8, 'WAVE');
  put(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sr, true);
  view.setUint32(28, sr, true);
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // 8bit
  put(36, 'data');
  view.setUint32(40, n, true);
  const bytes = new Uint8Array(buf);
  bytes.fill(128, 44); // 8bit 무음
  silentUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
  return silentUrl;
}

/** 사용자 제스처(클릭·터치) 안에서 부른다 — 공용 <audio> 의 자동재생 잠금을 미리 풀어 둔다 */
export function unlockAudio() {
  try {
    if (current && current.playing) return;
    const el = getAudioEl();
    if (el.dataset.unlocked === '1') return;
    el.loop = true;
    el.src = silentWavUrl();
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        el.dataset.unlocked = '1';
        // 잠금 해제가 됐으니 1.2초 뒤에는 조용히 멈춘다(재생 중이면 건드리지 않음)
        setTimeout(() => {
          if (current && current.playing) return;
          try { el.pause(); } catch (_) {}
        }, 1200);
      }).catch(() => {});
    }
  } catch (_) {}
}

/** 페이지의 첫 터치/클릭에서 한 번만 자동으로 오디오 잠금을 풀어 둔다(이후 자동 낭독도 소리가 나게) */
function hookFirstGesture() {
  if (audioHooked || typeof window === 'undefined' || typeof document === 'undefined') return;
  audioHooked = true;
  try {
    window.addEventListener('pointerdown', () => { unlockAudio(); }, { capture: true, passive: true });
  } catch (_) {}
}
hookFirstGesture();

/* ────────────────────────── 텍스트 정리 · 나누기 ────────────────────────── */

export function cleanText(text) {
  return String(text ?? '')
    .replace(EMOJI, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function splitLong(s, max) {
  const out = [];
  let rest = s.trim();
  while (rest.length > max) {
    const win = rest.slice(0, max);
    let cut = -1;
    for (const mark of ['. ', '! ', '? ', '。', '！', '？', ', ', '; ', ' — ', ' - ', ': ']) {
      const at = win.lastIndexOf(mark);
      if (at > cut) cut = at + mark.length;
    }
    if (cut < max * 0.4) {
      const sp = win.lastIndexOf(' ');
      cut = sp > max * 0.4 ? sp + 1 : max;
    }
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

/** 긴 글을 문장 → 절 → 단어 순으로 나누고, 첫 덩어리는 firstMax 이하로 잘라 첫소리를 빠르게 낸다 */
export function splitText(text, firstMax = FIRST_MAX_CHARS, max = MAX_CHARS) {
  const clean = cleanText(text);
  if (!clean) return [];
  if (clean.length <= firstMax) return [clean];

  const sentences = (clean.match(/[^.!?。！？\n]+[.!?。！？]*\s*|\n+/g) || [clean])
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks = [];
  let buf = '';
  for (const s of sentences) {
    if (s.length > max) {
      if (buf) { chunks.push(buf); buf = ''; }
      splitLong(s, max).forEach((p) => chunks.push(p));
      continue;
    }
    if (buf && (buf + ' ' + s).length > max) { chunks.push(buf); buf = s; }
    else buf = buf ? buf + ' ' + s : s;
  }
  if (buf) chunks.push(buf);

  if (chunks.length && chunks[0].length > firstMax) {
    const head = splitLong(chunks[0], firstMax);
    chunks.splice(0, 1, ...head);
  }
  return chunks.filter(Boolean);
}

/* ────────────────────────── 성우 · 속도 ────────────────────────── */

function normLang(lang) {
  const l = String(lang || 'auto').toLowerCase();
  if (l.startsWith('ko')) return 'ko';
  if (l.startsWith('en')) return 'en';
  return 'auto';
}

/** 문장 조각에 맞는 성우를 고른다 — 한국어가 있으면 선희, 영어뿐이면 Jenny */
export function pickVoice(text, lang = 'auto', override) {
  if (override) return override;
  const l = normLang(lang);
  const hangul = (String(text).match(/[\uac00-\ud7a3]/g) || []).length;
  const latin = (String(text).match(/[A-Za-z]/g) || []).length;
  if (l === 'ko') return hangul === 0 && latin > 0 ? VOICES.en : VOICES.ko;
  if (l === 'en') return hangul > 0 && hangul * 2 >= latin + hangul ? VOICES.ko : VOICES.en;
  if (hangul > 0) return VOICES.ko;
  return latin > 0 ? VOICES.en : VOICES.ko;
}

/** 배속 숫자(0.75 = 천천히) 또는 '-25%' 문자열 → 서버 rate 파라미터('+0%', '-25%') */
export function rateToParam(rate) {
  if (typeof rate === 'string' && rate.trim()) {
    const s = rate.trim();
    if (/^[+-]\d+%$/.test(s)) return s;
    const n = parseFloat(s);
    if (Number.isFinite(n) && n > 0) rate = n;
    else return '+0%';
  }
  const n = Number(rate);
  const mult = Number.isFinite(n) && n > 0 ? n : 1;
  const pct = Math.round((mult - 1) * 100);
  return `${pct < 0 ? '' : '+'}${pct}%`;
}

/** 배속 숫자·문자열 → speechSynthesis 폴백용 rate(0.5~1.5) */
function rateMultiplier(rate) {
  if (typeof rate === 'string') {
    const m = rate.trim().match(/^([+-]?\d+(?:\.\d+)?)%$/);
    if (m) return Math.max(0.5, Math.min(1.5, 1 + Number(m[1]) / 100));
    const n = parseFloat(rate);
    if (Number.isFinite(n) && n > 0) return Math.max(0.5, Math.min(1.5, n));
    return 1;
  }
  const n = Number(rate);
  return Number.isFinite(n) && n > 0 ? Math.max(0.5, Math.min(1.5, n)) : 1;
}

/* ────────────────────────── 요청 · 메모리 캐시 ────────────────────────── */

function cacheKey(text, voice, rateParam) { return `${voice}|${rateParam}|${text}`; }

function remember(key, blob) {
  if (blobCache.has(key)) blobCache.delete(key);
  else if (blobCache.size >= CACHE_LIMIT) blobCache.delete(blobCache.keys().next().value);
  blobCache.set(key, blob);
}

function buildUrl(text, voice, rateParam) {
  const params = new URLSearchParams();
  params.set('text', text);
  params.set('voice', voice);
  params.set('rate', rateParam);
  return `${VOICE_API_BASE}?${params.toString()}`;
}

/** 문장 하나를 MP3 Blob 으로 받는다 (3초 타임아웃 · 같은 문장은 캐시 · 동시 요청 합치기) */
function fetchClip(text, voice, rateParam) {
  const key = cacheKey(text, voice, rateParam);
  const cached = blobCache.get(key);
  if (cached) {
    blobCache.delete(key);
    blobCache.set(key, cached);
    return Promise.resolve(cached);
  }
  const running = inflight.get(key);
  if (running) return running;

  const task = (async () => {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => { try { ctrl && ctrl.abort(); } catch (_) {} }, TIMEOUT_MS);
    try {
      const res = await fetch(buildUrl(text, voice, rateParam), {
        mode: 'cors',
        signal: ctrl ? ctrl.signal : undefined,
        headers: { Accept: 'audio/mpeg' },
      });
      if (!res.ok) {
        const err = new Error(`tts_http_${res.status}`);
        err.status = res.status;
        throw err;
      }
      const blob = await res.blob();
      if (!blob || blob.size < 256) throw new Error('tts_empty');
      remember(key, blob);
      return blob;
    } finally {
      clearTimeout(timer);
      inflight.delete(key);
    }
  })();
  inflight.set(key, task);
  task.catch(() => {}); // 미리 받기 실패는 조용히 무시
  return task;
}

/* ────────────────────────── 재생 ────────────────────────── */

function playBlob(blob, state) {
  return new Promise((resolve, reject) => {
    const el = state.el;
    let url = '';
    let settled = false;

    const cleanup = () => {
      try { URL.revokeObjectURL(url); } catch (_) {}
      if (state.url === url) state.url = '';
      el.onended = null;
      el.onerror = null;
      el.onplaying = null;
    };

    const finish = (ok, err) => {
      if (settled) return;
      settled = true;
      cleanup();
      state.playing = false;
      state.resolve = null;
      if (ok) resolve(true);
      else reject(err || new Error('audio_play_error'));
    };

    state.resolve = () => finish(true);
    state.playing = true;

    el.loop = false;
    el.onended = () => finish(true);
    el.onerror = () => finish(false, new Error('audio_play_error'));
    el.onplaying = () => { try { el.dataset.unlocked = '1'; } catch (_) {} };

    try {
      url = URL.createObjectURL(blob);
      state.url = url;
      el.src = url;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => { state.playing = true; }).catch((err) => finish(false, err));
      }
    } catch (err) {
      finish(false, err);
    }
  });
}

/** 실패 시 폴백 — 브라우저 내장 음성(speechSynthesis)으로 남은 문장을 읽는다 */
function fallbackSpeak(text, voice, rate, state, opts) {
  try {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      if (current === state) current = null;
      try { opts.onError && opts.onError(new Error('tts_unavailable')); } catch (_) {}
      return false;
    }
    synth.cancel();
    const isKo = voice === VOICES.ko || HANGUL.test(text);
    const u = new SpeechSynthesisUtterance(String(text));
    u.lang = isKo ? 'ko-KR' : 'en-US';
    u.rate = rateMultiplier(rate);
    u.pitch = isKo ? 1.05 : 1.02;
    try {
      const voices = synth.getVoices() || [];
      const list = voices.filter((v) => (isKo ? /^ko([-_]|$)/i : /^en[-_]US/i).test(v.lang));
      const picked = isKo
        ? (list.find((v) => /female|yuna|heami|sora|sunhi|여/i.test(v.name)) || list[0])
        : (list.find((v) => /Samantha|Google US English|Aria|Jenny|Zira|natural|female/i.test(v.name)) || list[0]);
      if (picked) u.voice = picked;
    } catch (_) {}
    state.fallback = u;
    state.playing = true;
    const end = () => {
      if (state.fallback === u) state.fallback = null;
      if (state.cancelled || current !== state) return;
      state.playing = false;
      current = null;
      try { opts.onEnd && opts.onEnd(); } catch (_) {}
    };
    u.onend = end;
    u.onerror = (e) => {
      if (state.fallback === u) state.fallback = null;
      if (state.cancelled || current !== state) return;
      state.playing = false;
      current = null;
      try { opts.onError && opts.onError(new Error((e && e.error) || 'speech_error')); } catch (_) {}
    };
    synth.speak(u);
    return true;
  } catch (err) {
    if (current === state) current = null;
    try { opts.onError && opts.onError(err); } catch (_) {}
    return false;
  }
}

/**
 * 성우 음성으로 읽는다.
 * @param {string} text
 * @param {object} [opts]
 * @param {'auto'|'ko'|'en'|'ko-KR'|'en-US'} [opts.lang='auto'] 언어(기본: 글을 보고 자동)
 * @param {string} [opts.voice] 성우 강제 지정 (VOICES.ko / VOICES.en)
 * @param {number|string} [opts.rate=0.92] 배속(0.75 = 천천히) 또는 '-25%' 문자열
 * @param {()=>void} [opts.onEnd] 끝까지 재생됨
 * @param {(err:Error)=>void} [opts.onError] 서버·재생·폴백 모두 실패
 * @returns {boolean} 재생을 시작했는지
 */
export function speak(text, opts = {}) {
  const value = cleanText(text);
  if (!value) return false;

  stopSpeak();
  const token = ++seq;
  const state = { token, el: getAudioEl(), url: '', playing: false, cancelled: false, resolve: null, fallback: null };
  current = state;

  // 사용자 제스처 안에서 부른 경우 동기적으로 오디오 잠금을 풀어 둔다
  try { unlockAudio(); } catch (_) {}

  const chunks = splitText(value);
  if (!chunks.length) { current = null; return false; }

  const lang = opts.lang || 'auto';
  const rate = opts.rate != null ? opts.rate : (pickVoice(value, lang, opts.voice) === VOICES.ko ? DEFAULT_RATE.ko : DEFAULT_RATE.en);

  const cancelled = () => state.cancelled || current !== state || seq !== token;

  // 뒤 문장은 미리 받아 둔다 — 첫소리가 나는 동안 다음 소리가 준비된다
  for (let k = 1; k < chunks.length && k <= PREFETCH_MAX; k += 1) {
    const v = pickVoice(chunks[k], lang, opts.voice);
    fetchClip(chunks[k], v, rateToParam(rate)).catch(() => {});
  }

  (async () => {
    for (let i = 0; i < chunks.length; i += 1) {
      if (cancelled()) return;
      const chunk = chunks[i];
      const voice = pickVoice(chunk, lang, opts.voice);
      let blob;
      try {
        blob = await fetchClip(chunk, voice, rateToParam(rate));
      } catch (err) {
        if (cancelled()) return;
        fallbackSpeak(chunks.slice(i).join(' '), voice, rate, state, opts);
        return;
      }
      if (cancelled()) return;
      try {
        await playBlob(blob, state);
      } catch (err) {
        if (cancelled()) return;
        fallbackSpeak(chunks.slice(i).join(' '), voice, rate, state, opts);
        return;
      }
    }
    if (cancelled()) return;
    current = null;
    try { opts.onEnd && opts.onEnd(); } catch (_) {}
  })();

  return true;
}

/** 재생 중인 성우 음성(및 브라우저 폴백 음성)을 즉시 멈춘다 */
export function stopSpeak() {
  seq += 1;
  const state = current;
  current = null;
  if (state) {
    state.cancelled = true;
    state.fallback = null;
    const el = state.el;
    const resume = state.resolve;
    state.resolve = null;
    try { el.pause(); } catch (_) {}
    try { if (state.url) URL.revokeObjectURL(state.url); } catch (_) {}
    state.url = '';
    try {
      el.onended = null;
      el.onerror = null;
      el.onplaying = null;
      el.removeAttribute('src');
      el.load();
    } catch (_) {}
    state.playing = false;
    try { resume && resume(); } catch (_) {}
  }
  try { if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) {}
}

/** 지금 말하고 있는지 */
export function isSpeaking() {
  return !!(current && (current.playing || current.fallback));
}

/** 음성 출력이 가능한 환경인지(성우 서버 또는 브라우저 음성) */
export function ttsAvailable() {
  const hasFetch = typeof fetch === 'function';
  const hasSynth = typeof window !== 'undefined' && 'speechSynthesis' in window;
  return hasFetch || hasSynth;
}


/** QA·디버그용 현재 상태 */
export function debugState() {
  const el = audioEl;
  return {
    speaking: isSpeaking(),
    hasAudio: !!el,
    unlocked: !!(el && el.dataset.unlocked === '1'),
    paused: el ? el.paused : null,
    ended: el ? el.ended : null,
    srcKind: el && el.src ? (el.src.startsWith('blob:') ? 'blob' : el.src.startsWith('data:') ? 'data' : 'other') : '',
    fallback: !!(current && current.fallback),
    cached: blobCache.size,
  };
}

// QA·개발용 훅 (다른 화면의 window.__hyPlay · __uyfPlay · __ygPlay 와 같은 용도)
if (typeof window !== 'undefined') {
  try { window.__neuralTts = { speak, stopSpeak, isSpeaking, unlockAudio, debugState, VOICES, VOICE_API_BASE }; } catch (_) {}
}

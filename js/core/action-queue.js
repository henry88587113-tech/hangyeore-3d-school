// 공통 정밀 이동 시스템 — 연속 행동 체인 큐 · 명령 문장 분리기 (한겨레 3D 반탈출 · 의왕 3D 체험관 · 독도 3D 전시관 공통)
// · "일어나서 1-2반 들어가" 처럼 여러 동작을 한 문장으로 말하면 순서대로 하나씩 정확히 실행합니다.
// · 실행 중 새 명령이 들어오면 이전 체인은 즉시 취소하고 새 체인만 실행합니다.
// · 외부 의존성 0개 — 각 사이트의 play/exhibit 화면이 step 객체들을 만들어 넘깁니다.

// 연결 어미(…해서 · …가서 · …하고 · …보고 · 그리고 · 쉼표 …) — 매치된 연결어는 앞 구절 끝에 남습니다.
const CONNECT = /(\s*(?:,\s*|;\s*|→|->|그리고|그\s*다음|다음으로|이후|해서|하여|하고|가서|와서|일어나서|일어서서|앉아서|올라가서|내려가서|들어가서|나와서|걸어가서|뛰어가서|보고|한\s*후|한\s*다음|다음에|후에)\s*)/g;
const CONNECT_ONLY = /^(?:그리고|그\s*다음|다음으로|이후|후에|다음에|한\s*후|한\s*다음|,|;|→|->|\s)+$/;

/** 명령 문장을 연결 어미 기준으로 순서대로 분리한다. 예) "일어나서 1-2반 들어가" → ["일어나서", "1-2반 들어가"] */
export function splitChain(raw) {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!text) return [];
  const out = [];
  let last = 0;
  let m;
  CONNECT.lastIndex = 0;
  while ((m = CONNECT.exec(text)) !== null) {
    const end = m.index + m[0].length;
    if (end <= last) continue;
    const piece = text.slice(last, end).trim();
    if (piece && !CONNECT_ONLY.test(piece)) out.push(piece);
    last = end;
  }
  const tail = text.slice(last).trim();
  if (tail && !CONNECT_ONLY.test(tail)) out.push(tail);
  return out.length ? out : [text];
}

/**
 * 순차 실행 큐.
 * step = { label, run: async (ctx) => {}, after?: ms }
 * ctx = { cancelled(), sleep(ms), gen }
 */
export function createActionQueue({ onCancel = null, onChange = null } = {}) {
  let queue = [];
  let busy = false;
  let gen = 0;
  let label = '';
  const cancelFns = new Set();

  function emit() {
    try { onChange && onChange({ busy, size: queue.length, label }); } catch (_) {}
  }
  function cancel() {
    gen++;
    queue = [];
    label = '';
    const fns = [...cancelFns];
    cancelFns.clear();
    fns.forEach((fn) => { try { fn(); } catch (_) {} });
    try { onCancel && onCancel(); } catch (_) {}
    emit();
  }
  function sleep(ms, myGen) {
    return new Promise((resolve) => {
      if (myGen !== gen) { resolve(); return; }
      let done = false;
      const finish = () => { if (done) return; done = true; clearTimeout(timer); cancelFns.delete(cancelFn); resolve(); };
      const cancelFn = () => finish();
      const timer = setTimeout(() => { if (done) return; done = true; cancelFns.delete(cancelFn); resolve(); }, Math.max(0, ms || 0));
      cancelFns.add(cancelFn);
    });
  }
  async function pump(myGen) {
    busy = true;
    emit();
    while (myGen === gen && queue.length) {
      const step = queue.shift();
      label = step.label || '';
      emit();
      const ctx = { cancelled: () => myGen !== gen, sleep: (ms) => sleep(ms, myGen), gen: myGen };
      try { await step.run(ctx); } catch (err) { console.warn('[action-queue]', err); }
      if (myGen !== gen) break;
      if (step.after) await sleep(step.after, myGen);
    }
    if (myGen === gen) { busy = false; label = ''; emit(); }
  }
  function run(steps) {
    cancel();
    const list = (steps || []).filter(Boolean);
    if (!list.length) return;
    queue.push(...list);
    pump(gen);
  }
  function push(steps) {
    const list = (steps || []).filter(Boolean);
    if (!list.length) return;
    const wasBusy = busy;
    queue.push(...list);
    if (!wasBusy) pump(gen); else emit();
  }
  return {
    run, push, cancel,
    get busy() { return busy; },
    get size() { return queue.length; },
    get label() { return label; },
  };
}

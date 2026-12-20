// 공통 2모드 조작 선택 — [🎤 말로 움직이기 | ⌨️ 자판으로 움직이기] (3사이트 공통 · localStorage 저장)
// · document.body 에 .vmode-voice / .vmode-key 클래스를 붙여 각 사이트 CSS 가 입력창·터치패드를 강조합니다.
// · localStorage 키 'vmode.mode' — 세 사이트가 같은 선택을 공유합니다.
const LS_KEY = 'vmode.mode';
export const VMODES = ['voice', 'key'];

export function getControlMode() {
  try { const v = localStorage.getItem(LS_KEY); return VMODES.includes(v) ? v : 'voice'; } catch (_) { return 'voice'; }
}
export function setControlMode(mode) {
  if (!VMODES.includes(mode)) return getControlMode();
  try { localStorage.setItem(LS_KEY, mode); } catch (_) {}
  return mode;
}
export function applyControlMode(mode) {
  const m = VMODES.includes(mode) ? mode : 'voice';
  if (typeof document !== 'undefined' && document.body) {
    document.body.dataset.vmode = m;
    document.body.classList.toggle('vmode-voice', m === 'voice');
    document.body.classList.toggle('vmode-key', m === 'key');
  }
  document.querySelectorAll('.vmode-bar .vm-btn').forEach((b) => {
    const on = b.dataset.vmode === m;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  return m;
}

/** host(빈 div) 안에 2버튼 토글을 그리고 현재 모드를 적용한다. */
export function mountModeToggle(host, { voiceLabel = '🎤 말로 움직이기', keyLabel = '⌨️ 자판으로 움직이기', onChange } = {}) {
  if (!host) return null;
  host.classList.add('vmode-bar');
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', 'Movement mode');
  host.innerHTML = `<button type="button" class="vm-btn" data-vmode="voice">${voiceLabel}</button><button type="button" class="vm-btn" data-vmode="key">${keyLabel}</button>`;
  host.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('.vm-btn') : null;
    if (!b || !host.contains(b)) return;
    const next = b.dataset.vmode;
    if (!VMODES.includes(next)) return;
    setControlMode(next);
    applyControlMode(next);
    try { onChange && onChange(next); } catch (err) { console.warn('[vmode]', err); }
  });
  applyControlMode(getControlMode());
  return {
    get mode() { return getControlMode(); },
    set(next) {
      if (!VMODES.includes(next)) return;
      setControlMode(next);
      applyControlMode(next);
      try { onChange && onChange(next); } catch (_) {}
    },
    apply() { return applyControlMode(getControlMode()); },
  };
}

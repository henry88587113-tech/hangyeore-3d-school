// 한겨레중학교 3D 반탈출 — WebGL을 열 수 없을 때 안전 화면
// · 딱딱한 영문 오류 대신 7개국어 친절 안내 + [다시 시도] + [📝 2D 문제 풀이만 바로 열기]
// · 3D 없이도 #/play?mode=quiz (2D 문제 풀이만) 로 그대로 학습할 수 있습니다.
// · 오류는 error-reporter.js 로 runtime_errors 에 자동 보고합니다.
import { t, esc } from './i18n.js?v=20261222-autowalk1';

export function isWebGLError(err) {
  if (!err) return false;
  if (err.isWebGLError) return true;
  const msg = String(err.message || err || '');
  return /error creating webgl|webgl|webglrenderer|context[_ ]lost|contextlost|3d context|offscreen|gpu/i.test(msg);
}

export function reportWebGLError(err) {
  const msg = String((err && err.message) || err || 'Error creating WebGL context.').slice(0, 300);
  const stack = (err && err.stack) || '';
  try {
    if (window.BMNErrorReporter && typeof window.BMNErrorReporter.report === 'function') {
      window.BMNErrorReporter.report(msg, stack, 'webgl');
    } else if (typeof window.bmnReportError === 'function') {
      window.bmnReportError(msg);
    }
  } catch (_) { /* 보고 실패가 화면을 막지 않음 */ }
}

export function showWebGLFallback(root, opts = {}) {
  if (!root) return;
  const quizHref = opts.quizHref || '#/play?mode=quiz';
  root.innerHTML = `
  <div class="webgl-fallback notranslate" translate="no" data-webgl-fallback="1">
    <div class="webgl-fallback-card" role="alert">
      <div class="webgl-fallback-emoji" aria-hidden="true">3D</div>
      <h2>${esc(t('webgl.title'))}</h2>
      <p>${esc(t('webgl.desc'))}</p>
      <div class="webgl-fallback-btns">
        <button type="button" class="btn btn-blue" id="webgl-retry-btn">🔄 ${esc(t('webgl.retry'))}</button>
        <a class="btn btn-amber" id="webgl-quiz-btn" href="${esc(quizHref)}">${esc(t('webgl.quiz'))}</a>
      </div>
      <p class="webgl-fallback-note">💡 ${esc(t('webgl.note'))}</p>
      <p class="webgl-fallback-note"><a href="#/">🏠 ${esc(t('webgl.home'))}</a></p>
    </div>
  </div>`;
  const retry = root.querySelector('#webgl-retry-btn');
  if (retry) retry.addEventListener('click', () => { try { location.reload(); } catch (_) {} });
  window.__webglFallbackShown = true;
}

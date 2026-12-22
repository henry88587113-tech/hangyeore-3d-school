// 한겨레중학교 3D 반탈출 — 📝 문제 풀이만 모드 (이동·계단 없이 1~3학년 5과목 문제에 집중)
import { t, getLang, esc } from '../core/i18n.js?v=20261222-autowalk1';
import { toast, fmtTime, shuffle, openModal, closeModal } from '../core/ui.js?v=20261222-autowalk1';
import { QUESTIONS } from '../data/questions.js?v=20261222-autowalk1';
import { SUBJECTS, SUBJECT_IDS, floorInfo } from '../data/school.js?v=20261222-autowalk1';
import * as sfx from '../core/sfx.js?v=20261222-autowalk1';
import * as store from '../core/store.js?v=20261222-autowalk1';
import { speak as speakNeural, stopSpeak as stopNeuralSpeak } from '../core/neural-tts.js?v=20261222-autowalk1';

const PER_SUBJECT = 3; // 학년당 15문항 = 5과목 × 3문항

export function buildQuizOnlySet(grade) {
  // grade: 1 | 2 | 3 | 0(전 학년)
  const out = [];
  const used = new Set();
  if (grade === 0) {
    // 전 학년: 학년별·과목별 1문항씩 = 15문항
    [1, 2, 3].forEach((g) => {
      SUBJECT_IDS.forEach((sid) => {
        const pool = shuffle(QUESTIONS.filter((q) => q.grade === g && q.subject === sid && !used.has(q.id)));
        if (pool[0]) { used.add(pool[0].id); out.push(pool[0]); }
      });
    });
    return shuffle(out);
  }
  const g = Number(grade) || 1;
  SUBJECT_IDS.forEach((sid) => {
    const pool = shuffle(QUESTIONS.filter((q) => q.grade === g && q.subject === sid && !used.has(q.id)));
    pool.slice(0, PER_SUBJECT).forEach((q) => { used.add(q.id); out.push(q); });
  });
  return shuffle(out);
}

export function mountQuizOnly(root, { query = {} } = {}) {
  let learner = String(query.name || store.getSavedName() || '').trim().slice(0, 20) || '학생';
  store.saveName(learner);
  const state = {
    grade: [1, 2, 3, 0].includes(Number(query.grade)) ? Number(query.grade) : 1,
    queue: [], qi: 0, score: 0, answers: [], phase: 'setup', startedAt: 0, finished: false, saved: false,
  };
  let timerId = 0;

  root.innerHTML = `
  <div class="qo-page notranslate" translate="no">
    <div class="qo-top">
      <a class="pt-btn" href="#/" id="qo-home">← ${esc(t('nav.home'))}</a>
      <span class="pt-title">${esc(t('mode.quizTitle'))}</span>
      <span class="pt-pill hide-sm">👤 <b id="qo-name">${esc(learner)}</b></span>
      <span class="pt-pill">⭐ <b id="qo-score">0</b></span>
      <span class="pt-pill">⏱ <b id="qo-time">00:00</b></span>
      <span class="spacer"></span>
      <a class="pt-btn on" href="#/play" id="qo-to3d">🏫 ${esc(t('nav.play'))}</a>
      <button type="button" class="pt-btn" id="qo-sound">${sfx.isMuted() ? '🔇' : '🔊'}</button>
    </div>
    <div class="qo-wrap" id="qo-wrap"></div>
  </div>`;
  const wrap = root.querySelector('#qo-wrap');
  root.querySelector('#qo-sound').addEventListener('click', (e) => { sfx.setMuted(!sfx.isMuted()); e.currentTarget.textContent = sfx.isMuted() ? '🔇' : '🔊'; });

  function paintSetup() {
    state.phase = 'setup';
    const grades = [[1, t('mode.grade1')], [2, t('mode.grade2')], [3, t('mode.grade3')], [0, t('mode.all')]];
    wrap.innerHTML = `
      <div class="qo-card">
        <h1>${esc(t('mode.quizTitle'))}</h1>
        <p class="lead">${esc(t('mode.quizLead'))}</p>
        <div class="field" style="max-width:320px"><label>${esc(t('play.nameTitle'))}</label><input id="qo-name-in" maxlength="20" value="${esc(learner)}" placeholder="${esc(t('play.namePh'))}"></div>
        <div style="font-size:13px;font-weight:900;color:var(--navy);margin-top:12px">${esc(t('mode.qCount'))}</div>
        <div class="qo-grades">
          ${grades.map(([g, lab]) => `<button type="button" class="qo-grade ${state.grade === g ? 'on' : ''}" data-grade="${g}">${esc(lab)}</button>`).join('')}
        </div>
        <div class="pp-hint" style="margin-top:4px">${esc(t('mode.tip'))}</div>
        <button type="button" class="btn btn-blue btn-big" id="qo-start" style="width:100%;margin-top:14px">${esc(t('mode.start'))}</button>
        <div class="row" style="justify-content:center;margin-top:10px">
          <a class="btn btn-white btn-sm" href="#/admin">${esc(t('play.goAdmin'))}</a>
          <button type="button" class="btn btn-ghost btn-sm" id="qo-how">❓ ${esc(t('nav.guide'))}</button>
        </div>
      </div>`;
    wrap.querySelectorAll('.qo-grade').forEach((b) => b.addEventListener('click', () => { sfx.sfxTap(); state.grade = Number(b.dataset.grade); paintSetup(); }));
    wrap.querySelector('#qo-start').addEventListener('click', () => {
      const nm = wrap.querySelector('#qo-name-in').value.trim();
      if (!nm) { toast(t('play.nameErr')); return; }
      learner = nm; store.saveName(nm);
      const nmEl = root.querySelector('#qo-name'); if (nmEl) nmEl.textContent = nm;
      startQuiz();
    });
    wrap.querySelector('#qo-how').addEventListener('click', async () => {
      const { openHowTo } = await import('./common.js?v=20261222-autowalk1'); openHowTo();
    });
  }

  function startQuiz() {
    state.queue = buildQuizOnlySet(state.grade);
    state.qi = 0; state.score = 0; state.answers = []; state.phase = 'quiz'; state.finished = false; state.saved = false;
    state.startedAt = Date.now();
    clearInterval(timerId);
    timerId = setInterval(() => { const el = root.querySelector('#qo-time'); if (el) el.textContent = fmtTime(Date.now() - state.startedAt); }, 500);
    const sc = root.querySelector('#qo-score'); if (sc) sc.textContent = '0';
    paintQuestion();
  }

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

  function paintQuestion() {
    stopNeuralSpeak();
    const q = state.queue[state.qi];
    const subj = SUBJECTS.find((s) => s.id === q.subject) || SUBJECTS[0];
    const total = state.queue.length;
    wrap.innerHTML = `
      <div class="qo-card">
        <div class="quiz-head">
          <span class="pp-step">${state.qi + 1} / ${total}</span>
          <div class="quiz-dots">${state.queue.map((_, i) => `<span class="qdot ${i < state.answers.length ? (state.answers[i].correct ? 'ok' : 'no') : (i === state.qi ? 'on' : '')}"></span>`).join('')}</div>
        </div>
        <div class="qo-progress"><i style="width:${(state.qi / total) * 100}%"></i></div>
        <div style="margin-top:10px">
          <span class="quiz-subject" style="background:${esc(subj.color)}">${subj.emoji} ${esc(t(subj.key))}</span>
          <span class="quiz-grade">${esc(q.grade === 3 ? t('mode.grade3') : q.grade === 2 ? t('mode.grade2') : t('mode.grade1'))}</span>
        </div>
        <div class="quiz-q">${esc(q.q)}</div>
        <div class="tts-row"><button type="button" class="tts-btn" id="qo-listen">${esc(t('play.listenQ'))}</button></div>
        <div class="quiz-opts" id="qo-opts">
          ${q.options.map((o, i) => `<button type="button" class="quiz-opt" data-i="${i}"><span class="num">${i + 1}</span><span>${esc(o)}</span></button>`).join('')}
        </div>
        <div class="quiz-feedback" id="qo-fb"></div>
        <div class="quiz-explain hidden" id="qo-ex"></div>
        <div id="qo-next-slot"></div>
      </div>`;
    wrap.querySelectorAll('.quiz-opt').forEach((b) => b.addEventListener('click', () => answer(q, Number(b.dataset.i))));
    wrap.querySelector('#qo-listen')?.addEventListener('click', () => speakQuizQuestion(q));
  }

  function answer(q, choice) {
    const opts = [...wrap.querySelectorAll('.quiz-opt')];
    if (opts.some((b) => b.disabled)) return;
    const ok = choice === q.answer;
    state.answers.push({ qid: q.id, subject: q.subject, correct: ok });
    if (ok) state.score += 10;
    const sc = root.querySelector('#qo-score'); if (sc) sc.textContent = String(state.score);
    opts.forEach((b, i) => { b.disabled = true; if (i === q.answer) b.classList.add('correct'); else if (i === choice) b.classList.add('wrong'); });
    const fb = wrap.querySelector('#qo-fb'); const ex = wrap.querySelector('#qo-ex');
    if (ok) { fb.textContent = t('play.correct'); fb.className = 'quiz-feedback ok'; sfx.sfxCorrect(); }
    else { fb.textContent = t('play.wrong', { ans: q.options[q.answer] }); fb.className = 'quiz-feedback no'; sfx.sfxWrong(); }
    ex.innerHTML = `<b>💡 ${esc(t('play.explain'))}:</b> ${esc(q.explain)}`; ex.classList.remove('hidden');
    speakQuizFeedback(q, ok);
    const dots = wrap.querySelector('.quiz-dots'); if (dots) dots.innerHTML = state.queue.map((_, i) => `<span class="qdot ${i < state.answers.length ? (state.answers[i].correct ? 'ok' : 'no') : (i === state.qi ? 'on' : '')}"></span>`).join('');
    const slot = wrap.querySelector('#qo-next-slot');
    slot.innerHTML = `<button type="button" class="btn btn-blue btn-big quiz-next" id="qo-next">${state.qi + 1 < state.queue.length ? esc(t('play.next')) : esc(t('mode.start').replace('🚀 ', '🏁 '))}</button>`;
    slot.querySelector('#qo-next').addEventListener('click', () => {
      if (state.qi + 1 < state.queue.length) { state.qi++; paintQuestion(); }
      else finish();
    });
  }

  function finish() {
    clearInterval(timerId);
    stopNeuralSpeak();
    state.phase = 'done'; state.finished = true;
    sfx.sfxFanfare();
    const total = state.answers.length;
    const correct = state.answers.filter((a) => a.correct).length;
    const acc = total ? Math.round((correct / total) * 100) : 0;
    const dur = Date.now() - state.startedAt;
    if (!state.saved) {
      state.saved = true;
      store.savePlay({
        id: 'q' + Date.now().toString(36) + Math.floor(Math.random() * 99), learner, mode: 'quiz',
        grade: state.grade, score: state.score, correct, total, durationMs: dur, completed: true,
        startedAt: new Date(state.startedAt).toISOString(), endedAt: new Date().toISOString(), answers: state.answers,
      });
    }
    const bySub = SUBJECT_IDS.map((sid) => {
      const arr = state.answers.filter((a) => a.subject === sid);
      const c = arr.filter((a) => a.correct).length;
      return { subject: sid, correct: c, total: arr.length, pct: arr.length ? Math.round((c / arr.length) * 100) : 0 };
    }).filter((s) => s.total > 0);
    const weak = bySub.filter((s) => s.pct < 70).sort((a, b) => a.pct - b.pct);
    const barRow = (s) => `<div class="cbar-row"><span class="lb">${esc(t((SUBJECTS.find((x) => x.id === s.subject) || SUBJECTS[0]).key))}</span><span class="bar"><i style="width:${s.pct}%;background:${s.pct >= 70 ? 'linear-gradient(90deg,#52dfa1,#16a566)' : 'linear-gradient(90deg,#ffb07a,#e2564a)'}"></i></span><span>${s.pct}%</span></div>`;
    wrap.innerHTML = `
      <div class="qo-card quiz-result">
        <div class="big">🎉</div>
        <h2>${esc(t('play.completeTitle'))}</h2>
        <p>${esc(t('mode.quizTitle'))} · ${esc(t('mode.qCount'))}</p>
        <div class="complete-stats">
          <div class="cstat"><b>${fmtTime(dur)}</b><span>${esc(t('play.completeTime'))}</span></div>
          <div class="cstat"><b>${state.score}</b><span>${esc(t('play.completeScore'))}</span></div>
          <div class="cstat"><b>${acc}%</b><span>${esc(t('play.completeAcc'))}</span></div>
        </div>
        <div class="cbars" style="max-width:420px;margin:0 auto">
          <div style="font-weight:900;color:var(--navy);margin-top:6px">${esc(t('play.weakTitle'))}</div>
          ${bySub.map(barRow).join('')}
          ${weak.length ? `<div style="font-weight:900;color:#b02a1f;margin-top:8px">${esc(t('admin.weakTitle'))}: ${weak.map((s) => esc(t((SUBJECTS.find((x) => x.id === s.subject) || SUBJECTS[0]).key)) + ' ' + s.pct + '%').join(', ')}</div>` : `<div style="font-size:13px;color:#0c7a4c;font-weight:900;margin-top:8px">${esc(t('play.completeNone'))}</div>`}
        </div>
        <div class="row" style="justify-content:center;margin-top:14px">
          <button type="button" class="btn btn-amber" id="qo-again">${esc(t('play.again'))}</button>
          <a class="btn btn-white" href="#/admin">${esc(t('play.goAdmin'))}</a>
          <a class="btn btn-ghost" href="#/">${esc(t('play.goHome'))}</a>
        </div>
      </div>`;
    wrap.querySelector('#qo-again').addEventListener('click', () => paintSetup());
  }

  paintSetup();
  const setGrade = (g) => { if ([1, 2, 3, 0].includes(Number(g))) { state.grade = Number(g); paintSetup(); } };
  const inst = { state, startQuiz, setGrade, get queue() { return state.queue; }, get answers() { return state.answers; } };
  window.__hyQuiz = inst;
  return { cleanup() { clearInterval(timerId); stopNeuralSpeak(); }, debug: inst };
}

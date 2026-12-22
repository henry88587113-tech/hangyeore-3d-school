// 한겨레중학교 3D 반탈출 — 전용 관리자 (불빛 순서 가이드 · 학습 분석 · 반별 문제 업로드 · 반 관리 · 연구/허브)
import { t, esc } from '../core/i18n.js?v=20261222-autowalk1';
import { header, bindHeader, sourceButton, bindSource, footer, HUB_URL } from './common.js?v=20261222-autowalk1';
import * as store from '../core/store.js?v=20261222-autowalk1';
import { openModal, closeModal, toast, fmtDate, fmtDur, fmtTime, ICON_X } from '../core/ui.js?v=20261222-autowalk1';
import { exportExcel, downloadTemplate, parseQuestionFile } from '../core/excel.js?v=20261222-autowalk1';
import { QUESTIONS, auditBank, buildRoundPlan, bankCount, validateQuestion } from '../data/questions.js?v=20261222-autowalk1';
import { SUBJECTS, SUBJECT_IDS, subjectById, subjectByKo, floorInfo, FLOORS } from '../data/school.js?v=20261222-autowalk1';
import { RESEARCH } from '../data/sources.js?v=20261222-autowalk1';

const TABS = ['dash', 'students', 'log', 'bank', 'rooms', 'hub'];
const TAB_KEY = { dash: 'admin.tabDash', students: 'admin.tabStudents', log: 'admin.tabLog', bank: 'admin.tabBank', rooms: 'admin.tabRooms', hub: 'admin.tabHub' };
const subjKo = (id) => { const s = subjectById(id); return s ? s.ko : id; };
const subjName = (id) => { const s = subjectById(id); return s ? t(s.key) : id; };

export function mountAdmin(root, { rerender, query = {} } = {}) {
  let tab = query.tab && TABS.includes(query.tab) ? query.tab : (localStorage.getItem('hy3d_admin_tab') || 'dash');
  if (!TABS.includes(tab)) tab = 'dash';
  let uploadState = null;
  let checkState = null;

  root.innerHTML = `
  ${header('admin')}
  <div class="wrap admin-wrap">
    <div class="pagehead admin-hero">
      <div class="ah-text">
        <span class="ah-kicker">한겨레중학교 3D 반탈출 · 관리자 화면</span>
        <h1>🛠️ ${esc(t('admin.title'))}</h1>
        <p>${esc(t('admin.sub'))}</p>
      </div>
      <div class="demo-panel" id="demo-panel"></div>
    </div>
    <div class="guide-bar" id="admin-guide">
      <span class="gb-title">💡 ${esc(t('admin.guide'))}</span>
      ${TABS.map((id, i) => `<button type="button" class="gstep" data-t="${id}"><span class="dot">${i + 1}</span>${esc(t(TAB_KEY[id]))}</button>`).join('')}
    </div>
    <div id="admin-body"></div>
  </div>
  ${sourceButton()}
  ${footer()}`;

  bindHeader(root, { rerender });
  bindSource(root);

  root.querySelectorAll('#admin-guide .gstep').forEach((b) => b.addEventListener('click', () => { setTab(b.dataset.t); }));

  function paintDemoPanel() {
    const el = root.querySelector('#demo-panel'); if (!el) return;
    const has = store.hasDemo();
    el.innerHTML = `
      ${has ? `<span class="demo-badge"><i></i>샘플 데모 데이터</span>` : `<span class="demo-badge off">실제 기록만</span>`}
      <span class="demo-note">${has ? '시연용 예시 학생 30명(1~3학년 반별)의 기록이 기본으로 함께 보여요.' : '샘플 데이터가 꺼져 있어요. 필요하면 다시 채워 주세요.'}</span>
      <div class="row">
        <button type="button" class="btn btn-sm btn-white" id="demo-reseed">🧪 샘플 데이터 채우기</button>
        <button type="button" class="btn btn-sm btn-ghost" id="demo-clear">🧹 샘플 데이터 삭제</button>
      </div>`;
    el.querySelector('#demo-reseed')?.addEventListener('click', () => { const n = store.seedDemoPlays(); toast(`샘플 학생 30명 데이터를 채웠어요! (${n}건)`); paintDemoPanel(); paint(); });
    el.querySelector('#demo-clear')?.addEventListener('click', () => { store.clearDemoPlays(); toast('샘플 데이터를 삭제했어요. 실제 기록만 남았습니다.'); paintDemoPanel(); paint(); });
  }

  function setTab(next) {
    tab = next;
    try { localStorage.setItem('hy3d_admin_tab', tab); } catch (_) {}
    paint();
  }

  function paint() {
    paintDemoPanel();
    root.querySelectorAll('#admin-guide .gstep').forEach((el) => {
      const a = TABS.indexOf(tab), b = TABS.indexOf(el.dataset.t);
      el.classList.toggle('on', el.dataset.t === tab);
      el.classList.toggle('done', b < a);
    });
    const body = root.querySelector('#admin-body');
    if (tab === 'dash') body.innerHTML = dashHtml();
    else if (tab === 'students') body.innerHTML = studentsHtml();
    else if (tab === 'log') body.innerHTML = logHtml();
    else if (tab === 'bank') body.innerHTML = bankHtml();
    else if (tab === 'rooms') body.innerHTML = roomsHtml();
    else body.innerHTML = hubHtml();
    bindBody(body);
  }

  // ======================= ① 현황 =======================
  function kpiHtml(s) {
    return `<div class="kpis">
      <div class="kpi"><div class="kl">${esc(t('admin.kpiStudents'))}</div><div class="kv">${s.learners}</div><div class="ks">${esc(t('common.people'))}</div></div>
      <div class="kpi"><div class="kl">${esc(t('admin.kpiPlays'))}</div><div class="kv">${s.playsCount}</div><div class="ks">${esc(t('admin.colPlays'))}</div></div>
      <div class="kpi"><div class="kl">${esc(t('admin.kpiTime'))}</div><div class="kv">${Math.round(s.ms / 60000)}<span style="font-size:13px">${esc(t('common.min'))}</span></div><div class="ks">${esc(fmtTime(s.ms))}</div></div>
      <div class="kpi"><div class="kl">${esc(t('admin.kpiScore'))}</div><div class="kv">${s.avgScore}</div><div class="ks">${esc(t('admin.kpiScoreSub'))}</div></div>
      <div class="kpi"><div class="kl">${esc(t('admin.kpiAcc'))}</div><div class="kv">${s.acc}%</div><div class="ks">${s.totalCorrect}/${s.totalQuestions}</div></div>
      <div class="kpi"><div class="kl">${esc(t('admin.kpiRate'))}</div><div class="kv">${s.completionRate}%</div><div class="ks">${s.completed}/${s.playsCount}</div></div>
    </div>`;
  }

  function subjectBarsHtml(s) {
    return s.subjects.map((c) => {
      const col = c.pct >= 85 ? 'linear-gradient(90deg,#52dfa1,#16a566)' : c.pct >= 70 ? 'linear-gradient(90deg,#ffd76a,#f5a524)' : 'linear-gradient(90deg,#ffb07a,#e2564a)';
      return `<div class="cat-row"><span class="nm">${esc(t((subjectById(c.subject) || SUBJECTS[0]).key))}</span><span class="bar"><i style="width:${c.total ? c.pct : 0}%;background:${c.total ? col : '#cbd5e1'}"></i></span><span class="pc">${c.total ? c.pct + '%' : '—'}</span></div>`;
    }).join('');
  }
  function classBarsHtml(s) {
    const rooms = store.listRooms();
    const rows = rooms.map((r) => {
      const c = s.classes.find((x) => x.code === r.code) || { code: r.code, correct: 0, total: 0, pct: 0, cleared: 0 };
      const col = c.pct >= 85 ? 'linear-gradient(90deg,#52dfa1,#16a566)' : c.pct >= 70 ? 'linear-gradient(90deg,#ffd76a,#f5a524)' : 'linear-gradient(90deg,#ffb07a,#e2564a)';
      return `<div class="cat-row"><span class="nm">${esc(r.code)} ${esc(t('home.floorLabel', { n: r.floor }))}</span><span class="bar"><i style="width:${c.total ? c.pct : 0}%;background:${c.total ? col : '#cbd5e1'}"></i></span><span class="pc">${c.total ? c.pct + '%' : '—'}</span></div>`;
    }).join('');
    return rows;
  }

  function rankHtml(s) {
    const rooms = store.listRooms();
    const rank = s.classes.filter((c) => c.total > 0).sort((a, b) => b.pct - a.pct || b.total - a.total).map((c, i) => ({ ...c, rank: i + 1, room: rooms.find((r) => r.code === c.code) }));
    if (!rank.length) return '';
    const medal = ['🥇', '🥈', '🥉'];
    const top = rank.slice(0, 3);
    const order = [top[1], top[0], top[2]].filter(Boolean);
    const podium = order.map((c) => `<div class="podium p${c.rank}">
        <div class="pd-medal">${medal[c.rank - 1]}</div>
        <div class="pd-code">${esc(c.code)}</div>
        <div class="pd-name">${esc(c.room ? c.room.name : '')}</div>
        <div class="pd-pct">${c.pct}%</div>
        <div class="pd-sub">${esc(t('admin.kpiAcc'))} · ${c.correct}/${c.total}</div>
      </div>`).join('');
    return `<div class="card rank-card">
      <h3>🏆 반별 랭킹 <span class="sub">평균 정답률 순 · 1~3학년 전체 반</span></h3>
      <div class="podiums">${podium}</div>
      <div class="tbl-scroll" style="margin-top:10px"><table class="data">
        <thead><tr><th>순위</th><th>반</th><th>반 이름</th><th>${esc(t('admin.kpiAcc'))}</th><th>탈출 완료</th></tr></thead>
        <tbody>${rank.map((c) => `<tr>
          <td><b>${c.rank <= 3 ? medal[c.rank - 1] : c.rank + '위'}</b></td>
          <td><b>${esc(c.code)}</b></td>
          <td>${esc(c.room ? c.room.name : '')}</td>
          <td><span class="bar-mini ${c.pct >= 70 ? 'green' : 'red'}" style="display:inline-block;vertical-align:middle;width:64px"><i style="width:${c.pct}%"></i></span> ${c.pct}%</td>
          <td>${c.cleared}회</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  }

  function dashHtml() {
    const s = store.computeStats();
    if (!s.playsCount) {
      return `${kpiHtml(s)}<div class="card" style="margin-top:14px;text-align:center;padding:34px 16px">
        <div style="font-size:44px">🏫</div>
        <h3 style="justify-content:center;margin-top:8px">${esc(t('admin.noData'))}</h3>
        <div class="row" style="justify-content:center">
          <a class="btn btn-blue" href="#/play">${esc(t('home.ctaStart'))}</a>
          <a class="btn btn-amber" href="#/play?mode=quiz">${esc(t('home.ctaQuiz'))}</a>
        </div></div>`;
    }
    const weak = s.subjects.filter((c) => c.total > 0 && c.pct < 70);
    const strong = s.subjects.filter((c) => c.total > 0 && c.pct >= 85);
    return `
      ${kpiHtml(s)}
      <div class="card" style="margin-top:14px">
        <h3>${esc(t('admin.catTitle'))} <span class="sub">${esc(t('admin.kpiAcc'))}</span>
          <span style="margin-left:auto"><button type="button" class="btn btn-sm btn-green" id="dl-excel">${esc(t('admin.excel'))}</button></span>
        </h3>
        <div class="cat-bars">${subjectBarsHtml(s)}</div>
        <div class="legend"><span><i style="background:#16a566"></i>85%+</span><span><i style="background:#f5a524"></i>70~84%</span><span><i style="background:#e2564a"></i>&lt;70% ${esc(t('admin.weakTitle'))}</span></div>
        <div style="font-size:11.5px;color:var(--ink2);margin-top:8px">${esc(t('admin.excelHint'))}</div>
      </div>
      <div class="card">
        <h3>🏫 ${esc(t('admin.classTitle'))}</h3>
        <div class="cat-bars">${classBarsHtml(s)}</div>
      </div>
      ${rankHtml(s)}
      <div class="card">
        <h3>${esc(t('admin.weakTitle'))}</h3>
        <div>${weak.length ? weak.map((c) => `<span class="weak-chip">${esc(subjName(c.subject))} ${c.pct}% (${c.correct}/${c.total})</span>`).join('') : `<span style="color:#0c7a4c;font-weight:800">${esc(t('play.completeNone'))}</span>`}</div>
        <h3 style="margin-top:14px">${esc(t('admin.strongTitle'))}</h3>
        <div>${strong.length ? strong.map((c) => `<span class="strong-chip">${esc(subjName(c.subject))} ${c.pct}%</span>`).join('') : '—'}</div>
      </div>
      <div class="card">
        <h3>👩‍🎓 ${esc(t('admin.studentsTitle'))} <span class="sub">${s.learners}${esc(t('common.people'))}</span></h3>
        <div class="tbl-scroll"><table class="data">
          <thead><tr>
            <th>${esc(t('admin.colName'))}</th><th>${esc(t('admin.colPlays'))}</th><th>${esc(t('admin.colTime'))}</th>
            <th>${esc(t('admin.colScore'))}</th><th>${esc(t('admin.colAcc'))}</th><th>${esc(t('admin.colProgress'))}</th>
            <th>${esc(t('admin.weakOfStudent'))}</th><th>${esc(t('admin.colLast'))}</th>
          </tr></thead>
          <tbody>
            ${s.students.map((st) => `<tr>
              <td><b>${esc(st.name)}</b>${st.cls ? ` <span class="class-pill">${esc(st.cls)}</span>` : ''}${st.demo ? ' <span class="badge-demo">샘플</span>' : ''}</td>
              <td>${st.plays}</td>
              <td>${esc(fmtDur(st.ms))}</td>
              <td>${st.avgScore}</td>
              <td><span class="bar-mini ${st.acc >= 70 ? 'green' : 'red'}" style="display:inline-block;vertical-align:middle;width:54px"><i style="width:${st.acc}%"></i></span> ${st.acc}%</td>
              <td>${st.bestCleared}/${store.activeRooms().length}</td>
              <td>${st.weak.length ? st.weak.map((c) => `<span class="weak-chip">${esc(subjName(c.subject))} ${c.pct}%</span>`).join('') : '<span style="color:#0c7a4c;font-weight:800">—</span>'}</td>
              <td>${esc(fmtDate(st.last))}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>`;
  }

  // ======================= ② 학생 =======================
  function studentsHtml() {
    const s = store.computeStats();
    if (!s.students.length) return `<div class="card" style="text-align:center;padding:30px 16px">${esc(t('admin.noData'))}</div>`;
    return `<div class="card">
      <h3>👩‍🎓 ${esc(t('admin.studentsTitle'))} <span class="sub">${s.students.length}${esc(t('common.people'))}</span>
        <span style="margin-left:auto"><button type="button" class="btn btn-sm btn-green" id="dl-excel">${esc(t('admin.excel'))}</button></span></h3>
      <div class="stu-cards">
        ${s.students.map((st) => `
          <div class="stu-card">
            <div class="sh">
              <div>
                <div class="nm">${esc(st.name)} ${st.cls ? `<span class="class-pill">${esc(st.cls)}</span>` : ''}${st.demo ? '<span class="badge-demo">샘플</span>' : ''}</div>
                <div class="meta">${esc(t('admin.colLast'))}: ${esc(fmtDate(st.last))} · ${esc(t('admin.colPlays'))} ${st.plays}</div>
              </div>
              <span class="chip">${st.acc}%</span>
            </div>
            <div class="stu-mini">
              <div><b>${esc(fmtDur(st.ms))}</b><span>${esc(t('admin.colTime'))}</span></div>
              <div><b>${st.avgScore}</b><span>${esc(t('admin.colScore'))}</span></div>
              <div><b>${st.completed}</b><span>${esc(t('admin.colResult'))}</span></div>
              <div><b>${st.bestCleared}/${store.activeRooms().length}</b><span>${esc(t('admin.colProgress'))}</span></div>
            </div>
            <div style="margin-top:8px;font-size:12px;font-weight:900;color:var(--ink2)">${esc(t('admin.weakOfStudent'))}</div>
            <div>${st.weak.length ? st.weak.map((c) => `<span class="weak-chip">${esc(subjName(c.subject))} ${c.pct}%</span>`).join('') : `<span style="font-size:12px;color:#0c7a4c;font-weight:800">${esc(t('play.completeNone'))}</span>`}</div>
            <div style="margin-top:8px">${st.subjects.map((c) => `<div class="cat-row" style="margin-top:3px"><span class="nm" style="width:60px;font-size:11.5px">${esc(subjName(c.subject))}</span><span class="bar" style="height:10px"><i style="width:${c.total ? c.pct : 0}%;background:${c.pct >= 70 ? 'linear-gradient(90deg,#52dfa1,#16a566)' : 'linear-gradient(90deg,#ffb07a,#e2564a)'}"></i></span><span class="pc" style="width:42px;font-size:11.5px">${c.total ? c.pct + '%' : '—'}</span></div>`).join('')}</div>
          </div>`).join('')}
      </div>
    </div>`;
  }

  // ======================= ③ 기록 =======================
  function logHtml() {
    const plays = store.listPlays();
    if (!plays.length) return `<div class="card" style="text-align:center;padding:30px 16px">${esc(t('admin.noData'))}</div>`;
    return `<div class="card">
      <h3>${esc(t('admin.logTitle'))} <span class="sub">${plays.length}</span>
        <span style="margin-left:auto"><button type="button" class="btn btn-sm btn-green" id="dl-excel2">${esc(t('admin.excel'))}</button></span></h3>
      <div class="tbl-scroll"><table class="data">
        <thead><tr>
          <th>${esc(t('admin.colWhen'))}</th><th>${esc(t('admin.colWho'))}</th><th>${esc(t('admin.colMode'))}</th>
          <th>${esc(t('admin.colProgress'))}</th><th>${esc(t('admin.colScore'))}</th><th>${esc(t('admin.colAcc'))}</th>
          <th>${esc(t('admin.colDur'))}</th><th>${esc(t('admin.colResult'))}</th><th>${esc(t('admin.colDetail'))}</th>
        </tr></thead>
        <tbody>
          ${plays.map((p) => `<tr>
            <td>${esc(fmtDate(p.endedAt || p.startedAt))}</td>
            <td><b>${esc(p.learner || '—')}</b>${p.studentClass ? ` <span class="class-pill">${esc(p.studentClass)}</span>` : ''}${p.demo ? ' <span class="badge-demo">샘플</span>' : ''}</td>
            <td>${p.mode === 'quiz' ? `${esc(t('mode.quiz'))}` : '🏫 3D'}</td>
            <td>${p.mode === 'quiz' ? '—' : `${(p.cleared || []).length}/${p.classesTotal || store.activeRooms().length}`}</td>
            <td>⭐ ${p.score || 0}</td>
            <td>${p.total ? Math.round((p.correct / p.total) * 100) : 0}%</td>
            <td>${esc(fmtTime(p.durationMs))}</td>
            <td>${p.completed ? '✅' : '—'}${p.autoWalkUsed ? ` <span class="badge-auto">${esc(t('auto.badge'))}</span>` : ''}</td>
            <td><button type="button" class="btn btn-sm btn-white" data-detail="${esc(p.id)}">${esc(t('admin.colDetail'))}</button></td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </div>`;
  }

  function showDetail(playId) {
    const p = store.listPlays().find((x) => x.id === playId);
    if (!p) return;
    const bySub = SUBJECT_IDS.map((sid) => {
      const arr = (p.answers || []).filter((a) => a.subject === sid);
      const c = arr.filter((a) => a.correct).length;
      return arr.length ? `<div class="q-item"><span>${esc(subjName(sid))}</span><small>${c}/${arr.length} (${Math.round((c / arr.length) * 100)}%)</small></div>` : '';
    }).join('');
    const rows = (p.answers || []).map((a, i) => `<div class="q-item"><span>${i + 1}. ${esc(a.qid)} <small>[${esc(subjName(a.subject))}${a.classCode ? ' · ' + esc(a.classCode) + '반' : ''}]</small></span><small style="color:${a.correct ? '#0c7a4c' : '#b02a1f'};font-weight:900">${a.correct ? 'O' : 'X'}</small></div>`).join('');
    openModal(`
      <button class="x" data-close aria-label="닫기">${ICON_X}</button>
      <h3>${esc(t('admin.detailTitle'))}</h3>
      <p>${esc(p.learner || '—')} · ${p.mode === 'quiz' ? esc(t('mode.quiz')) : '3D'} · ⭐ ${p.score || 0} · ${esc(fmtTime(p.durationMs))} · ${p.completed ? '✅' : '—'}${p.autoWalkUsed ? ` · <span class="badge-auto">${esc(t('auto.badge'))}</span>` : ''}</p>
      <div style="margin-top:10px">${bySub}</div>
      <div style="margin-top:10px;max-height:44vh;overflow:auto">${rows || '—'}</div>`, { wide: true });
  }

  // ======================= ④ 반별 문제 =======================
  function bankHtml() {
    const custom = store.listCustom();
    const rooms = store.listRooms();
    const active = store.activeRooms();
    const counts = SUBJECT_IDS.map((sid) => ({ sid, n: QUESTIONS.filter((q) => q.subject === sid).length }));
    const byClass = rooms.map((r) => ({ room: r, list: custom.filter((q) => q.classCode === r.code) })).filter((x) => x.list.length);
    return `
      <div class="card">
        <h3>${esc(t('admin.bankTitle'))} <span class="sub">${bankCount()} + ${custom.length}</span></h3>
        <div class="bank-cats">
          ${counts.map((c) => `<div class="bank-cat"><span>${esc(subjName(c.sid))}</span><b>${c.n}</b></div>`).join('')}
        </div>
        <div class="row" style="margin-top:10px">
          <button type="button" class="btn btn-sm btn-blue" id="bank-check">${esc(t('admin.bankCheck'))}</button>
          <button type="button" class="btn btn-sm btn-white" id="bank-view">${esc(t('admin.bankAll'))}</button>
        </div>
        ${checkState ? `<div class="check-result ${checkState.ok ? 'ok' : 'bad'}">${checkState.ok ? '✅ ' + esc(t('admin.bankCheckOk')) : '⚠️ ' + esc(t('admin.bankCheckFail')) + ' ' + esc(checkState.problems.slice(0, 4).join(' / '))}<div style="font-weight:700;font-size:12.5px;margin-top:4px">${checkState.total} ✓</div></div>` : ''}
      </div>

      <div class="card">
        <h3>${esc(t('admin.upTitle'))}</h3>
        <p style="font-size:13px;color:var(--ink2)">${esc(t('admin.upHint'))}</p>
        <div class="up-zone">
          <div class="row">
            <button type="button" class="btn btn-sm btn-white" id="up-template">${esc(t('admin.upTemplate'))}</button>
            <label class="btn btn-sm btn-green" style="cursor:pointer">${esc(t('admin.upBtn'))}<input type="file" id="up-file" accept=".xlsx,.xls,.csv" style="display:none"></label>
          </div>
          <div class="radio-row" style="margin-top:8px">
            <label><input type="radio" name="up-mode" value="replace" checked> ${esc(t('admin.upModeReplace'))}</label>
            <label><input type="radio" name="up-mode" value="append"> ${esc(t('admin.upModeAppend'))}</label>
          </div>
          ${uploadState ? `<div class="up-msg ${uploadState.ok ? 'ok' : 'bad'}">${uploadState.ok ? '✅ ' : '⚠️ '}${esc(uploadState.msg)}${uploadState.errors && uploadState.errors.length ? `<div style="font-weight:700;font-size:12px;margin-top:6px;max-height:110px;overflow:auto">${uploadState.errors.slice(0, 12).map((e) => `<div>• ${esc(e)}</div>`).join('')}</div>` : ''}</div>` : ''}
        </div>
      </div>

      <div class="card">
        <h3>${esc(t('admin.customTitle'))} <span class="sub">${custom.length}</span></h3>
        ${byClass.length ? byClass.map(({ room, list }) => `
          <div style="margin-top:10px">
            <div style="font-weight:900;color:var(--navy);font-size:14px">${esc(room.code)} ${esc(room.name)} <span class="chip">${esc(t('admin.qCount', { n: list.length }))}</span></div>
            ${list.map((q) => `<div class="q-item"><span>${esc(q.q)} <small>[${esc(subjName(q.subject))}] → ${esc(q.options[q.answer])}</small></span><button type="button" class="btn btn-sm btn-ghost" data-delq="${esc(q.id)}" aria-label="삭제" title="삭제">${ICON_X}</button></div>`).join('')}
          </div>`).join('') : `<p style="font-size:13px;color:var(--ink2)">${esc(t('admin.noCustom'))}</p>`}
      </div>

      <div class="card">
        <h3>${esc(t('admin.addQ'))}</h3>
        <div class="addq-form">
          <div class="field"><label>${esc(t('admin.qClass'))}</label><select id="q-class">${active.map((r) => `<option value="${esc(r.code)}">${esc(r.code)} · ${esc(r.name)}</option>`).join('')}</select></div>
          <div class="field"><label>${esc(t('admin.qSubject'))}</label><select id="q-subject">${SUBJECTS.map((s) => `<option value="${s.id}">${s.emoji} ${esc(t(s.key))}</option>`).join('')}</select></div>
          <div class="field full"><label>${esc(t('admin.qText'))}</label><input id="q-text" maxlength="140" placeholder="예: 다음 중 명사는?"></div>
          <div class="field full"><label>${esc(t('admin.qOptions'))}</label><input id="q-options" maxlength="140" placeholder="학교, 먹다, 빠르다, 매우"></div>
          <div class="field"><label>${esc(t('admin.qAnswer'))}</label><input id="q-answer" type="number" min="1" max="4" value="1"></div>
          <div class="field"><label>${esc(t('admin.qExplain'))}</label><input id="q-explain" maxlength="160" placeholder="${esc(t('admin.qExplain'))}"></div>
          <div class="field full"><button type="button" class="btn btn-amber" id="q-add">${esc(t('admin.qAddBtn'))}</button></div>
        </div>
      </div>`;
  }

  function showAllQuestions() {
    const rooms = store.listRooms();
    const custom = store.listCustom();
    const list = QUESTIONS.map((q) => ({ ...q, tag: `${t('admin.tabBank')}` })).concat(custom.map((q) => ({ ...q, tag: `${q.classCode}` })));
    openModal(`
      <button class="x" data-close aria-label="닫기">${ICON_X}</button>
      <h3>${esc(t('admin.bankAll'))} <span class="sub" style="font-size:13px;color:var(--ink2)">${list.length}</span></h3>
      <div style="max-height:60vh;overflow:auto;margin-top:10px">
        ${list.map((q) => `<div class="q-item"><span>${esc(q.q)} <small>[${esc(subjName(q.subject))}${q.classCode ? ' · ' + esc(q.classCode) + '반' : ''}${q.grade ? ' · ' + q.grade + '학년' : ''}]</small></span><small style="white-space:normal;text-align:right">→ ${esc(q.options[q.answer])}</small></div>`).join('')}
      </div>`, { wide: true });
  }

  async function handleUpload(file) {
    if (!file) return;
    const mode = root.querySelector('input[name="up-mode"]:checked')?.value || 'replace';
    try {
      const buf = await file.arrayBuffer();
      const res = parseQuestionFile(buf, store.listRooms());
      if (!res.items.length) {
        uploadState = { ok: false, msg: t('admin.upFail', { msg: res.errors.slice(0, 2).join(' / ') || t('admin.upNoFile') }), errors: res.errors };
        paint(); return;
      }
      store.importCustom(res.items, { mode });
      uploadState = { ok: true, msg: t('admin.upDone', { n: res.items.length }) + (res.skipped ? ` · ${t('admin.upSkipped', { n: res.skipped })}` : ''), errors: res.errors };
      toast(t('admin.upDone', { n: res.items.length }));
      paint();
    } catch (e) {
      uploadState = { ok: false, msg: t('admin.upNoFile'), errors: [String(e && e.message ? e.message : e)] };
      paint();
    }
  }

  function doExcel() {
    const res = exportExcel();
    if (!res.ok) { toast('XLSX 라이브러리를 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.', 3000); return; }
    toast(t('admin.excelDone'));
  }

  // ======================= ⑤ 반 관리 =======================
  function roomsHtml() {
    const rooms = store.listRooms();
    const custom = store.listCustom();
    const byFloor = FLOORS.map((f) => ({ f, list: rooms.filter((r) => Number(r.floor) === f.floor) }));
    return `
      <div class="card">
        <h3>🏫 ${esc(t('admin.roomsTitle'))} <span class="sub">${rooms.length}</span></h3>
        ${byFloor.map(({ f, list }) => `
          <div style="margin-top:10px">
            <div style="font-weight:900;color:var(--navy)">${esc(t('home.floorLabel', { n: f.floor }))} · ${esc(t('home.gradeLabel', { n: f.grade }))}</div>
            ${list.map((r) => {
              const cq = custom.filter((q) => q.classCode === r.code).length;
              return `<div class="room-card ${r.active === false ? 'off' : ''}">
                <span class="code">${esc(r.code)}</span>
                <span class="rmeta"><b>${esc(r.name)}</b>${r.teacher ? ' · ' + esc(t('admin.roomTeacher')) + ': ' + esc(r.teacher) : ''} · ${esc(t('admin.qCount', { n: cq }))}${r.active === false ? ` · <span class="weak-chip">${esc(t('admin.roomHidden'))}</span>` : ''}</span>
                <a class="btn btn-sm btn-blue" href="#/play?floor=${f.floor}" data-room-play="${esc(r.code)}">▶ ${esc(t('nav.play'))}</a>
                <button type="button" class="btn btn-sm btn-white" data-edit-room="${esc(r.code)}">${esc(t('admin.roomEdit'))}</button>
                <button type="button" class="btn btn-sm btn-white" data-toggle-room="${esc(r.code)}">${r.active === false ? esc(t('admin.roomActive')) : esc(t('admin.roomHidden'))}</button>
                <button type="button" class="btn btn-sm btn-danger" data-del-room="${esc(r.code)}">${esc(t('admin.roomDelete'))}</button>
              </div>`;
            }).join('') || `<p style="font-size:13px;color:var(--ink2)">—</p>`}
          </div>`).join('')}
      </div>
      <div class="card">
        <h3>${esc(t('admin.newRoom'))}</h3>
        <div class="addq-form">
          <div class="field"><label>${esc(t('admin.roomFloor'))}</label><select id="rm-floor">${FLOORS.map((f) => `<option value="${f.floor}">${esc(t('home.floorLabel', { n: f.floor }))} · ${esc(t('home.gradeLabel', { n: f.grade }))}</option>`).join('')}</select></div>
          <div class="field"><label>${esc(t('admin.roomCode'))}</label><input id="rm-code" maxlength="6" placeholder="1-4"></div>
          <div class="field"><label>${esc(t('admin.roomName'))}</label><input id="rm-name" maxlength="20" placeholder="1학년 4반"></div>
          <div class="field"><label>${esc(t('admin.roomTeacher'))}</label><input id="rm-teacher" maxlength="20" placeholder="홍길동"></div>
          <div class="field full"><button type="button" class="btn btn-green" id="rm-add">${esc(t('admin.roomAdd'))}</button></div>
        </div>
      </div>
      <div class="card">
        <h3>⚙️ ${esc(t('admin.reset').replace('🗑️ ', ''))}</h3>
        <div class="row">
          <button type="button" class="btn btn-green" id="dl-excel3">${esc(t('admin.excel'))}</button>
          <button type="button" class="btn btn-sm btn-danger" id="reset-all">${esc(t('admin.reset'))}</button>
        </div>
      </div>`;
  }

  function editRoomModal(code) {
    const r = store.getRoom(code); if (!r) return;
    openModal(`
      <button class="x" data-close aria-label="닫기">${ICON_X}</button>
      <h3>${esc(t('admin.roomEdit'))} · ${esc(r.code)}</h3>
      <div class="field"><label>${esc(t('admin.roomName'))}</label><input id="er-name" maxlength="20" value="${esc(r.name)}"></div>
      <div class="field"><label>${esc(t('admin.roomTeacher'))}</label><input id="er-teacher" maxlength="20" value="${esc(r.teacher || '')}"></div>
      <button type="button" class="btn btn-blue" id="er-save" style="width:100%;margin-top:12px">${esc(t('common.save'))}</button>`, {
      onMount: () => {
        document.querySelector('#er-save').addEventListener('click', () => {
          const name = document.querySelector('#er-name').value.trim();
          store.updateRoom(code, { name: name || r.name, teacher: document.querySelector('#er-teacher').value.trim() });
          closeModal(); toast(t('admin.roomSaved')); paint();
        });
      },
    });
  }

  // ======================= ⑥ 연구·허브 =======================
  function researchSvg() {
    const sailer = RESEARCH.find((r) => r.id === 'sailer');
    const bars = sailer.bars;
    const W = 640, H = 250, padL = 230, padR = 70, top = 22, rowH = 52;
    const maxG = 0.6;
    const barW = W - padL - padR;
    const rows = bars.map((b, i) => {
      const y = top + i * rowH;
      const w = Math.round((b.g / maxG) * barW);
      return `
        <text x="${padL - 12}" y="${y + 22}" text-anchor="end" font-size="13.5" font-weight="800" fill="#33415c">${esc(t(b.key))}</text>
        <rect x="${padL}" y="${y + 6}" width="${barW}" height="22" rx="11" fill="#e3ecf9"/>
        <rect x="${padL}" y="${y + 6}" width="${w}" height="22" rx="11" fill="${b.color}"/>
        <text x="${padL + w + 8}" y="${y + 22}" font-size="14" font-weight="900" fill="#1e3a8a">g = ${b.g.toFixed(2)}</text>`;
    }).join('');
    const axis = [0, 0.2, 0.4, 0.6].map((v) => {
      const x = padL + (v / maxG) * barW;
      return `<line x1="${x}" y1="${top + 2}" x2="${x}" y2="${top + bars.length * rowH + 4}" stroke="#c7d7ee" stroke-width="1"/><text x="${x}" y="${top + bars.length * rowH + 20}" text-anchor="middle" font-size="11" fill="#556482">${v.toFixed(1)}</text>`;
    }).join('');
    return `<svg class="research-graph" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sailer &amp; Homner 2020 effect sizes">
      ${axis}${rows}
      <text x="${W / 2}" y="${H - 6}" text-anchor="middle" font-size="11.5" fill="#556482">Hedges’ g ${esc(t('admin.researchSub').includes('효과') ? '(효과 크기)' : '(effect size)')}</text>
    </svg>`;
  }

  function hubHtml() {
    return `
      <div class="card">
        <h3>${esc(t('admin.hubTitle'))}</h3>
        <p style="font-size:13.5px;color:var(--ink2);line-height:1.55">${esc(t('admin.hubDesc'))}</p>
        <div class="row" style="margin-top:10px">
          <a class="btn btn-blue" href="${HUB_URL}" target="_blank" rel="noopener" id="hub-open-btn">${esc(t('admin.hubBtn'))}</a>
          <a class="btn btn-white" href="${HUB_URL}" target="_blank" rel="noopener">PLAY ON 3D ↗</a>
        </div>
      </div>
      <div class="card">
        <h3>${esc(t('admin.researchTitle'))}</h3>
        <p style="font-size:12.5px;color:var(--ink2)">${esc(t('admin.researchSub'))}</p>
        ${researchSvg()}
        ${RESEARCH.map((r) => `<div class="cite"><b>${esc(r.cite.split('.')[0])}</b> — ${esc(r.cite.split('.').slice(1).join('.').trim())} <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url)}</a></div>`).join('')}
        <div class="card" style="background:#f4f8ff;margin-top:10px;box-shadow:none">
          <div style="font-size:13px;font-weight:800;color:var(--navy)">📌 Wang & Tahir (2020)</div>
          <p style="font-size:12.5px;color:var(--ink2);margin-top:4px;line-height:1.5">${esc(t('admin.researchWang'))}</p>
        </div>
        <div class="legal-box">${esc(t('admin.researchLegal'))}</div>
      </div>`;
  }

  // ======================= 이벤트 바인딩 =======================
  function bindBody(body) {
    body.querySelector('#dl-excel')?.addEventListener('click', doExcel);
    body.querySelector('#dl-excel2')?.addEventListener('click', doExcel);
    body.querySelector('#dl-excel3')?.addEventListener('click', doExcel);
    body.querySelectorAll('[data-detail]').forEach((b) => b.addEventListener('click', () => showDetail(b.dataset.detail)));

    // 문제은행
    body.querySelector('#bank-check')?.addEventListener('click', () => {
      checkState = auditBank(store.listCustom());
      paint();
    });
    body.querySelector('#bank-view')?.addEventListener('click', showAllQuestions);
    body.querySelector('#up-template')?.addEventListener('click', () => { sfxTapSafe(); const r = downloadTemplate(); if (r.ok) toast(t('admin.upTemplate')); });
    body.querySelector('#up-file')?.addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) handleUpload(f); });
    body.querySelectorAll('[data-delq]').forEach((b) => b.addEventListener('click', () => { store.deleteCustom(b.dataset.delq); toast(t('common.delete')); paint(); }));
    body.querySelector('#q-add')?.addEventListener('click', () => {
      const classCode = body.querySelector('#q-class')?.value;
      const subject = body.querySelector('#q-subject')?.value;
      const q = body.querySelector('#q-text')?.value.trim();
      const options = (body.querySelector('#q-options')?.value || '').split(',').map((s) => s.trim()).filter(Boolean);
      const answer = Number(body.querySelector('#q-answer')?.value) - 1;
      const explain = body.querySelector('#q-explain')?.value.trim();
      if (!classCode || !subject || !q || !explain || options.length !== 4 || new Set(options).size !== 4 || !(answer >= 0 && answer <= 3)) {
        toast(t('admin.qMissing'), 2800); return;
      }
      store.addCustom({ classCode, subject, q, options, answer, explain });
      toast(t('admin.qAdded'));
      paint();
    });

    // 반 관리
    body.querySelector('#rm-add')?.addEventListener('click', () => {
      const floor = Number(body.querySelector('#rm-floor')?.value) || 1;
      const code = (body.querySelector('#rm-code')?.value || '').trim();
      const name = (body.querySelector('#rm-name')?.value || '').trim();
      const teacher = (body.querySelector('#rm-teacher')?.value || '').trim();
      if (!/^[A-Za-z0-9가-힣-]{1,6}$/.test(code)) { toast(t('admin.roomBadCode')); return; }
      const res = store.addRoom({ floor, code, name, teacher });
      if (!res.ok) { toast(res.reason === 'exists' ? t('admin.roomExists') : t('admin.roomBadCode')); return; }
      toast(t('admin.roomAdded'));
      paint();
    });
    body.querySelectorAll('[data-edit-room]').forEach((b) => b.addEventListener('click', () => editRoomModal(b.dataset.editRoom)));
    body.querySelectorAll('[data-toggle-room]').forEach((b) => b.addEventListener('click', () => {
      const r = store.getRoom(b.dataset.toggleRoom); if (!r) return;
      store.updateRoom(r.code, { active: r.active === false });
      toast(t('admin.roomSaved')); paint();
    }));
    body.querySelectorAll('[data-del-room]').forEach((b) => b.addEventListener('click', () => {
      const code = b.dataset.delRoom;
      if (!confirm(t('admin.roomDelConfirm', { code }))) return;
      store.deleteRoom(code); toast(t('admin.roomDeleted')); paint();
    }));
    body.querySelector('#reset-all')?.addEventListener('click', () => {
      if (!confirm(t('admin.resetConfirm'))) return;
      store.clearAll(); store.resetRooms(); toast(t('admin.resetDone')); paint();
    });
  }

  function sfxTapSafe() { /* no-op */ }
  paint();
}

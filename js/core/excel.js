// 한겨레중학교 3D 반탈출 — 엑셀(.xlsx) 내보내기 · 양식 다운로드 · 반별 문제 업로드 파싱
import { computeStats, listPlays, listRooms, listCustom } from './store.js?v=20261222-autowalk1';
import { QUESTIONS } from '../data/questions.js?v=20261222-autowalk1';
import { SUBJECTS, subjectById, subjectByKo } from '../data/school.js?v=20261222-autowalk1';
import { t } from './i18n.js?v=20261222-autowalk1';

const subjKo = (id) => { const s = subjectById(id); return s ? s.ko : id; };
function fmt(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function stampNow() {
  const now = new Date(); const p = (n) => String(n).padStart(2, '0');
  return { now, stamp: `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}_${p(now.getHours())}${p(now.getMinutes())}`, pretty: `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}:${p(now.getMinutes())}` };
}

// ---------- 1) 학습 분석 엑셀(.xlsx) 다운로드 ----------
export function exportExcel() {
  if (typeof window.XLSX === 'undefined') return { ok: false, reason: 'xlsx-missing' };
  const XLSX = window.XLSX;
  const plays = listPlays();
  const stats = computeStats(plays);
  const rooms = listRooms();
  const custom = listCustom();
  const { stamp, pretty } = stampNow();

  // 1) 요약
  const summary = [
    ['한겨레중학교 3D 반탈출 — 학습 효과 분석 리포트', ''],
    ['내려받은 시각', pretty],
    ['', ''],
    ['학생 수', stats.learners],
    ['총 플레이 수', stats.playsCount],
    ['총 학습 시간(분)', Math.round(stats.ms / 60000)],
    ['평균 점수', stats.avgScore],
    ['평균 정답률(%)', stats.acc],
    ['완주율(%)', stats.completionRate],
    ['3D 반탈출 평균 탈출률(%)', stats.clearRate],
    ['전체 정답 수', stats.totalCorrect],
    ['전체 문제 수', stats.totalQuestions],
    ['', ''],
    ['과목별 정답률', ''],
    ...stats.subjects.map((s) => [subjKo(s.subject), `${s.pct}%  (${s.correct}/${s.total})`]),
    ['', ''],
    ['반별 정답률', ''],
    ...stats.classes.map((c) => [`${c.code}반`, `${c.pct}%  (${c.correct}/${c.total}) · 탈출 ${c.cleared}회`]),
  ];
  const ws1 = XLSX.utils.aoa_to_sheet(summary);
  ws1['!cols'] = [{ wch: 30 }, { wch: 36 }];

  // 2) 학생별
  const s2 = [['학생', '반', '플레이 수', '총 시간(분)', '평균 점수', '정답률(%)', '완주 수', '최고 탈출 반 수', '최근 활동', '국어(%)', '영어(%)', '수학(%)', '사회(%)', '과학(%)', '취약 과목', '강한 과목', '구분']];
  stats.students.forEach((st) => {
    const bySub = (id) => { const x = st.subjects.find((s) => s.subject === id); return x && x.total ? x.pct : '—'; };
    s2.push([
      st.name, st.cls || '—', st.plays, Math.round(st.ms / 60000), st.avgScore, st.acc, st.completed, st.bestCleared, fmt(st.last),
      bySub('korean'), bySub('english'), bySub('math'), bySub('social'), bySub('science'),
      st.weak.map((c) => `${subjKo(c.subject)} ${c.pct}%`).join(' / ') || '—',
      st.strong.map((c) => `${subjKo(c.subject)} ${c.pct}%`).join(' / ') || '—', st.demo ? '샘플 데모' : '실제',
    ]);
  });
  const ws2 = XLSX.utils.aoa_to_sheet(s2);
  ws2['!cols'] = [{ wch: 14 }, { wch: 7 }, { wch: 9 }, { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 14 }, { wch: 18 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 28 }, { wch: 28 }, { wch: 10 }];

  // 3) 과목별
  const s3 = [['과목', '정답 수', '전체 문항 수', '정답률(%)']];
  stats.subjects.forEach((s) => s3.push([subjKo(s.subject), s.correct, s.total, s.pct]));
  const ws3 = XLSX.utils.aoa_to_sheet(s3);
  ws3['!cols'] = [{ wch: 12 }, { wch: 10 }, { wch: 14 }, { wch: 12 }];

  // 4) 반별 (정답률 순 랭킹)
  const s4 = [['순위', '반', '층', '반 이름', '정답 수', '전체 문항 수', '정답률(%)', '탈출 완료 횟수']];
  [...stats.classes].sort((a, b) => b.pct - a.pct || b.total - a.total).forEach((c, i) => {
    const r = rooms.find((x) => x.code === c.code);
    s4.push([i + 1, c.code, r ? r.floor : '', r ? r.name : '', c.correct, c.total, c.pct, c.cleared]);
  });
  const ws4 = XLSX.utils.aoa_to_sheet(s4);
  ws4['!cols'] = [{ wch: 6 }, { wch: 10 }, { wch: 7 }, { wch: 16 }, { wch: 9 }, { wch: 13 }, { wch: 11 }, { wch: 15 }];

  // 5) 전체 이력
  const s5 = [['시간', '학생', '구분', '모드', '탈출 진행(반)', '점수', '정답', '문제 수', '정답률(%)', '시간(초)', '완주', '자동 안내', '탈출한 반 목록', '메모']];
  plays.forEach((p) => {
    const cleared = p.cleared || [];
    s5.push([
      fmt(p.endedAt || p.startedAt), p.learner || '—', p.demo ? '샘플 데모' : '실제', p.mode === 'quiz' ? `문제 풀이만(${p.grade === 0 ? '전학년' : (p.grade || '') + '학년'})` : '3D 반탈출',
      p.mode === 'quiz' ? '-' : `${cleared.length}/${p.classesTotal || 9}`,
      p.score || 0, p.correct || 0, p.total || 0, p.total ? Math.round((p.correct / p.total) * 100) : 0,
      Math.round((p.durationMs || 0) / 1000), p.completed ? 'O' : 'X', p.autoWalkUsed ? '자동 안내 완주' : '', cleared.join(' '), p.note || '',
    ]);
  });
  const ws5 = XLSX.utils.aoa_to_sheet(s5);
  ws5['!cols'] = [{ wch: 18 }, { wch: 14 }, { wch: 10 }, { wch: 18 }, { wch: 13 }, { wch: 7 }, { wch: 7 }, { wch: 8 }, { wch: 10 }, { wch: 9 }, { wch: 6 }, { wch: 14 }, { wch: 30 }, { wch: 18 }];

  // 6) 문제별 상세
  const s6 = [['학생', '시간', '모드', '반', '과목', '문항 ID', '결과']];
  plays.forEach((p) => (p.answers || []).forEach((a) => {
    s6.push([p.learner || '—', fmt(p.endedAt || p.startedAt), p.mode === 'quiz' ? '문제 풀이만' : '3D 반탈출', a.classCode || '—', subjKo(a.subject), a.qid || '—', a.correct ? '정답' : '오답']);
  }));
  const ws6 = XLSX.utils.aoa_to_sheet(s6);
  ws6['!cols'] = [{ wch: 14 }, { wch: 18 }, { wch: 12 }, { wch: 8 }, { wch: 8 }, { wch: 16 }, { wch: 7 }];

  // 7) 문제은행
  const s7 = [['구분', '학년', '반(업로드)', '과목', '문제', '보기1', '보기2', '보기3', '보기4', '정답', '해설']];
  QUESTIONS.forEach((q) => s7.push(['기본', `${q.grade}학년`, '', subjKo(q.subject), q.q, q.options[0], q.options[1], q.options[2], q.options[3], `${q.answer + 1}. ${q.options[q.answer]}`, q.explain]));
  custom.forEach((q) => s7.push(['업로드', `${(rooms.find((r) => r.code === q.classCode) || {}).grade || ''}학년`, q.classCode, subjKo(q.subject), q.q, q.options[0], q.options[1], q.options[2], q.options[3], `${q.answer + 1}. ${q.options[q.answer]}`, q.explain]));
  const ws7 = XLSX.utils.aoa_to_sheet(s7);
  ws7['!cols'] = [{ wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 8 }, { wch: 46 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 22 }, { wch: 46 }];

  // 8) 반 목록
  const s8 = [['반 코드', '층', '학년', '반 이름', '담임/메모', '체험에 보이기', '업로드 문제 수', '개설일']];
  rooms.forEach((r) => s8.push([r.code, r.floor, r.grade, r.name, r.teacher || '', r.active !== false ? 'O' : 'X', custom.filter((q) => q.classCode === r.code).length, fmt(r.createdAt)]));
  const ws8 = XLSX.utils.aoa_to_sheet(s8);
  ws8['!cols'] = [{ wch: 10 }, { wch: 6 }, { wch: 7 }, { wch: 16 }, { wch: 16 }, { wch: 13 }, { wch: 14 }, { wch: 18 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws1, '요약');
  XLSX.utils.book_append_sheet(wb, ws2, '학생별');
  XLSX.utils.book_append_sheet(wb, ws3, '과목별');
  XLSX.utils.book_append_sheet(wb, ws4, '반별');
  XLSX.utils.book_append_sheet(wb, ws5, '전체이력');
  XLSX.utils.book_append_sheet(wb, ws6, '문제별상세');
  XLSX.utils.book_append_sheet(wb, ws7, '문제은행');
  XLSX.utils.book_append_sheet(wb, ws8, '반목록');
  const name = `한겨레중학교3D반탈출_학습분석_${stamp}.xlsx`;
  XLSX.writeFile(wb, name, { compression: true });
  return { ok: true, name, stats };
}

// ---------- 2) 반별 문제 업로드 양식(.xlsx) ----------
export function downloadTemplate() {
  if (typeof window.XLSX === 'undefined') return { ok: false, reason: 'xlsx-missing' };
  const XLSX = window.XLSX;
  const rows = [
    ['반', '과목', '문제', '보기1', '보기2', '보기3', '보기4', '정답', '해설'],
    ['1-1', '국어', '예시 문제: 다음 중 명사는?', '학교', '먹다', '빠르다', '매우', 1, '학교는 사람·사물·장소의 이름을 나타내는 명사예요.'],
    ['1-1', '수학', '예시 문제: 3 + 4의 값은?', '6', '7', '8', '9', '7', '3 + 4 = 7이에요. (정답은 번호 또는 보기 글자 모두 가능)'],
    ['2-3', '영어', '예시 문제: She ___ a student.', 'is', 'are', 'am', 'be', 1, '주어 She(3인칭 단수)에는 is를 써요.'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 8 }, { wch: 8 }, { wch: 40 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 8 }, { wch: 44 }];
  const guide = XLSX.utils.aoa_to_sheet([
    ['작성 안내'],
    ['1. 첫 줄(머리글)은 그대로 두고 2줄부터 문제를 적어 주세요.'],
    ['2. 반: 개설된 반 코드 (예: 1-1, 2-3). admin의 ⑤ 반 관리에서 확인할 수 있어요.'],
    ['3. 과목: 국어 / 영어 / 수학 / 사회 / 과학 중 하나 (korean, english, math, social, science 도 가능).'],
    ['4. 보기1~4: 서로 다른 보기를 4개 적어 주세요. (중복 불가)'],
    ['5. 정답: 1~4 숫자(정답 보기의 번호) 또는 정답 보기의 글자를 그대로 적어도 돼요.'],
    ['6. 해설: 왜 그 답인지 학생이 읽을 수 있게 쉽게 적어 주세요.'],
    ['7. 한 반에 여러 문제를 올리면, 그 반 체험 시 과목별로 골고루 출제돼요. (한 문제집에 같은 반 문제가 5개를 넘으면 차례대로 랜덤 출제)'],
    ['※ 출판사 교과서 지문·문제를 그대로 옮기지 말고, 직접 만든 문제만 올려 주세요.'],
  ]);
  guide['!cols'] = [{ wch: 90 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '문제');
  XLSX.utils.book_append_sheet(wb, guide, '작성안내');
  const name = '한겨레중학교_반별문제_업로드양식.xlsx';
  XLSX.writeFile(wb, name, { compression: true });
  return { ok: true, name };
}

// ---------- 3) 업로드 파일 파싱/검증 ----------
const norm = (s) => String(s ?? '').replace(/\s+/g, '').toLowerCase();

export function parseQuestionRows(rows, rooms) {
  const validClasses = new Set(rooms.map((r) => r.code.toLowerCase()));
  const items = []; const errors = []; let skipped = 0;
  rows.forEach((row, idx) => {
    const line = idx + 1;
    if (!row || row.every((c) => String(c ?? '').trim() === '')) return;
    const r = row.map((c) => String(c ?? '').trim());
    // 머리글 행 건너뛰기
    if (/^(반|class)$/i.test(r[0]) && /(과목|subject)/i.test(r[1] || '')) return;
    if (items.length === 0 && errors.length === 0 && /문제|question/i.test(r[2] || '') && /보기|option/i.test(r[3] || '')) return;
    const [cls, subjRaw, q, o1, o2, o3, o4, ansRaw, explain] = r;
    const clsCode = String(cls || '').trim();
    const room = rooms.find((x) => x.code.toLowerCase() === clsCode.toLowerCase());
    if (!room) { errors.push(`행 ${line}: 없는 반 코드 “${clsCode}”`); skipped++; return; }
    const subj = subjectByKo(subjRaw);
    if (!subj) { errors.push(`행 ${line}: 알 수 없는 과목 “${subjRaw}” (국어/영어/수학/사회/과학)`); skipped++; return; }
    const qText = String(q || '').trim();
    if (!qText) { errors.push(`행 ${line}: 문제가 비어 있어요`); skipped++; return; }
    const opts = [o1, o2, o3, o4].map((x) => String(x || '').trim());
    if (opts.some((x) => !x)) { errors.push(`행 ${line}: 보기 4개를 모두 채워 주세요`); skipped++; return; }
    if (new Set(opts).size !== 4) { errors.push(`행 ${line}: 보기가 서로 중복돼요`); skipped++; return; }
    let answer = -1;
    const ansStr = String(ansRaw ?? '').trim();
    if (/^[1-4]$/.test(ansStr)) answer = Number(ansStr) - 1;
    else if (/^[1-4]\s*[.．)]/.test(ansStr)) answer = Number(ansStr[0]) - 1;
    else { const byText = opts.findIndex((o) => o === ansStr); if (byText >= 0) answer = byText; }
    if (answer < 0 || answer > 3) { errors.push(`행 ${line}: 정답 “${ansRaw}”을 알 수 없어요 (1~4 또는 보기 글자)`); skipped++; return; }
    const ex = String(explain || '').trim();
    if (!ex) { errors.push(`행 ${line}: 해설이 비어 있어요`); skipped++; return; }
    items.push({ classCode: room.code, subject: subj.id, q: qText, options: opts, answer, explain: ex });
  });
  return { items, errors, skipped };
}

export function parseQuestionFile(arrayBuffer, rooms) {
  if (typeof window.XLSX === 'undefined') return { items: [], errors: ['XLSX 라이브러리 없음'], skipped: 0 };
  const XLSX = window.XLSX;
  try {
    const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    return parseQuestionRows(rows, rooms);
  } catch (e) {
    return { items: [], errors: ['파일을 읽지 못했어요: ' + (e && e.message ? e.message : e)], skipped: 0 };
  }
}

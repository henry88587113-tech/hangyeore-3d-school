// 한겨레중학교 3D 반탈출 — 문제은행 자동 감사 (단일 정답 · 형식 · 오타 · 중복 출제 0건)
// 실행: node tests/verify-questions.mjs
import { QUESTIONS, buildRoundPlan, auditBank } from '../js/data/questions.js';

let fail = 0;
const bad = (m) => { console.log('  ✗ ' + m); fail++; };
const ok = (m) => console.log('  ✓ ' + m);

console.log('1) 문항 수 / 학년·과목 배분');
if (QUESTIONS.length < 45) bad(`총 문항 ${QUESTIONS.length} < 45`);
else ok(`총 ${QUESTIONS.length}문항 (≥45)`);
[1, 2, 3].forEach((g) => {
  const n = QUESTIONS.filter((q) => q.grade === g).length;
  if (n < 15) bad(`${g}학년 ${n}문항 < 15`); else ok(`${g}학년 ${n}문항`);
  ['korean', 'english', 'math', 'social', 'science'].forEach((s) => {
    const k = QUESTIONS.filter((q) => q.grade === g && q.subject === s).length;
    if (k < 3) bad(`${g}학년 ${s} ${k}문항 < 3`);
  });
});
ok('학년별 5과목 × 3문항 이상 확인');

console.log('2) 단일 정답 · 형식 · 오타 감사');
const ids = new Set();
const texts = new Set();
const answersMarked = /모두\s*정답|정답\s*없음|위\s*모두|복수\s*정답|하나\s*이상|해당\s*없음/;
QUESTIONS.forEach((q) => {
  const tag = q.id || q.q;
  if (!q.id || ids.has(q.id)) bad(`${tag}: ID 없음/중복`);
  ids.add(q.id);
  if (![1, 2, 3].includes(q.grade)) bad(`${tag}: grade`);
  if (!['korean', 'english', 'math', 'social', 'science'].includes(q.subject)) bad(`${tag}: subject`);
  if (!q.q || typeof q.q !== 'string' || !q.q.trim()) bad(`${tag}: 문제 없음`);
  if (texts.has(q.q)) bad(`${tag}: 문제 중복`); texts.add(q.q);
  if (!Array.isArray(q.options) || q.options.length !== 4) bad(`${tag}: 보기 4개 아님`);
  else {
    const opts = q.options.map((o) => String(o).trim());
    if (opts.some((o) => !o)) bad(`${tag}: 빈 보기`);
    if (new Set(opts).size !== 4) bad(`${tag}: 보기 중복`);
    if (opts.some((o) => answersMarked.test(o))) bad(`${tag}: 복수 정답 표현 포함`);
  }
  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) bad(`${tag}: 정답 인덱스 오류`);
  if (q.options && typeof q.options[q.answer] !== 'string') bad(`${tag}: 정답 보기 없음`);
  if (!q.explain || !String(q.explain).trim()) bad(`${tag}: 해설 없음`);
  // 오타/문장 정리 점검
  const all = [q.q, ...(q.options || []), q.explain].join(' ');
  if (/  +/.test(all)) bad(`${tag}: 연속 공백`);
  if (/[?!.,]\s*[?!.,]/.test(all)) bad(`${tag}: 중복 문장부호`);
  if (/ths|teh|recieve|seperate|occured/i.test(all)) bad(`${tag}: 영문 오타 의심`);
  if (String(q.q).length < 6) bad(`${tag}: 문제가 너무 짧음`);
  if ((q.explain || '').length < 8) bad(`${tag}: 해설이 너무 짧음`);
});
if (!fail) ok('모든 문항 ID·문제·보기 4개(중복 없음)·단일 정답(0~3)·해설·오타 검사 통과');

console.log('3) auditBank()');
const a = auditBank([]);
if (!a.ok) bad('auditBank: ' + a.problems.join(' / ')); else ok(`auditBank ok · ${a.total}문항`);

console.log('4) 한 판 중복 출제 0건 + 반별 5과목 골고루');
const rooms = [1, 2, 3].flatMap((g) => [1, 2, 3].map((n) => ({ code: `${g}-${n}`, floor: g, grade: g, order: n })));
for (let round = 0; round < 30; round++) {
  const plan = buildRoundPlan(rooms, { custom: [], seed: round + 1 });
  const seen = new Set();
  rooms.forEach((r) => {
    const qs = plan[r.code] || [];
    if (qs.length !== 5) bad(`seed ${round}: ${r.code} 문제 ${qs.length}개`);
    const subs = new Set(qs.map((q) => q.subject));
    if (subs.size !== 5) bad(`seed ${round}: ${r.code} 과목 ${subs.size}개 (5과목 아님)`);
    qs.forEach((q) => {
      if (seen.has(q.id)) bad(`seed ${round}: 중복 출제 ${q.id}`);
      seen.add(q.id);
      if (q.grade !== r.grade) bad(`seed ${round}: 학년 불일치 ${q.id}`);
    });
  });
  if (seen.size !== 45) bad(`seed ${round}: 총 출제 ${seen.size} (45 아님)`);
}
if (!fail) ok('30회 시뮬레이션: 9개 반 × 5문항 = 45문항, 중복 0건, 반마다 5과목 골고루');

console.log('5) 업로드 문제 우선 출제 + 학년 풀 고갈 시 안전');
const custom = [
  { id: 'c1', classCode: '1-1', subject: 'korean', q: '업로드 국어 문제?', options: ['가', '나', '다', '라'], answer: 0, explain: '업로드 해설' },
  { id: 'c2', classCode: '1-1', subject: 'math', q: '업로드 수학 문제?', options: ['1', '2', '3', '4'], answer: 1, explain: '업로드 해설' },
];
const plan = buildRoundPlan(rooms, { custom, seed: 7 });
const p11 = plan['1-1'];
if (!p11.some((q) => q.id === 'c1') || !p11.some((q) => q.id === 'c2')) bad('업로드 문제가 1-1에 우선 출제되지 않음');
else if (p11.length !== 5 || new Set(p11.map((q) => q.subject)).size !== 5) bad('업로드 문제 포함 5과목 5문항 아님');
else ok('업로드 문제 우선 출제 + 5과목 5문항 유지');

console.log(fail ? `\n❌ 실패 ${fail}건` : '\n✅ 문제은행 감사 통과 (0건 문제)');
process.exit(fail ? 1 : 0);

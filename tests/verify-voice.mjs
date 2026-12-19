// 한겨레중학교 3D 반탈출 — 음성 명령 파서 단위 테스트
// 실행: node tests/verify-voice.mjs
import { parseCommand, commandChipList } from '../js/core/voice.js';

const rooms = [1, 2, 3].flatMap((g) => [1, 2, 3].map((n) => ({ code: `${g}-${n}`, floor: g, grade: g })));
const cases = [
  ['계단 올라가', { type: 'stairs' }],
  ['계단 올라가줘', { type: 'stairs' }],
  ['2층 가', { type: 'floor', floor: 2 }],
  ['3층으로 가', { type: 'floor', floor: 3 }],
  ['1층 가', { type: 'floor', floor: 1 }],
  ['1-2반 들어가', { type: 'class', code: '1-2', intent: 'enter' }],
  ['1학년 2반 들어가', { type: 'class', code: '1-2', intent: 'enter' }],
  ['3-1반 문제 풀어', { type: 'class', code: '3-1', intent: 'quiz' }],
  ['2-3반', { type: 'class', code: '2-3', intent: 'go' }],
  ['칠판 봐', { type: 'board' }],
  ['문 열어', { type: 'open' }],
  ['문제 풀어', { type: 'quiz' }],
  ['앉아', { type: 'sit' }],
  ['일어나', { type: 'stand' }],
  ['나와', { type: 'out' }],
  ['없는반 9-9반 들어가', { type: 'class', code: '9-9', intent: 'enter', missing: true }],
  ['Go up stairs', { type: 'stairs' }],
  ['Enter 1-2', { type: 'class', code: '1-2', intent: 'enter' }],
  ['Go to floor 2', { type: 'floor', floor: 2 }],
  ['Look at the board', { type: 'board' }],
  ['Sit down', { type: 'sit' }],
  ['Stand up', { type: 'stand' }],
  ['분수 계산 어떻게 해', null],
  ['', null],
];

let fail = 0;
for (const [text, exp] of cases) {
  const got = parseCommand(text, rooms);
  const match = exp === null ? got === null : (got && got.type === exp.type
    && (exp.floor === undefined || got.floor === exp.floor)
    && (exp.code === undefined || got.code === exp.code)
    && (exp.intent === undefined || got.intent === exp.intent)
    && (exp.missing === undefined || !!got.missing === exp.missing));
  if (!match) { fail++; console.log('  ✗', JSON.stringify(text), '->', JSON.stringify(got), 'expected', JSON.stringify(exp)); }
  else console.log('  ✓', text, '->', got ? got.type + (got.code ? ' ' + got.code : '') + (got.floor ? ' ' + got.floor : '') + (got.intent ? ' ' + got.intent : '') : 'null');
}
console.log('chips:', commandChipList().length);
if (commandChipList().length !== 10) { fail++; console.log('  ✗ chips should be 10'); }
console.log(fail ? `\n❌ 실패 ${fail}건` : '\n✅ 음성 명령 파서 테스트 통과');
process.exit(fail ? 1 : 0);

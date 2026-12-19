// 한겨레중학교 3D 반탈출 — 7개국어 사전 정합성 검사
// 실행: node tests/verify-i18n.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DICT, LANGS } from '../js/data/i18n-dict.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0;
const bad = (m) => { console.log('  ✗ ' + m); fail++; };

console.log('1) 언어 7개:', LANGS.map((l) => l.code).join(' · '));
if (LANGS.length !== 7) bad('언어가 7개가 아님');
for (const [k, row] of Object.entries(DICT)) {
  if (!Array.isArray(row) || row.length !== 7) bad(`${k}: 7개 언어 배열 아님 (${row && row.length})`);
  row.forEach((v, i) => { if (typeof v !== 'string' || !v.trim()) bad(`${k}[${i}]: 빈 번역`); });
}
console.log('  사전 키', Object.keys(DICT).length, '개 검사');

console.log('2) 코드에서 쓰는 모든 t(\'key\') 가 사전에 있는지');
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) { if (f !== 'vendor') walk(p); }
    else if (f.endsWith('.js') && f !== 'i18n-dict.js') files.push(p);
  }
})(path.join(root, 'js'));
const used = new Set();
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/\bt\('([a-zA-Z0-9._]+)'/g)) used.add(m[1]);
  for (const m of s.matchAll(/key:\s*'([a-z]+\.[a-z]+)'/g)) used.add(m[1]);
}
const missing = [...used].filter((k) => !(k in DICT));
if (missing.length) bad('사전에 없는 키: ' + missing.join(', '));
else console.log('  사용 키', used.size, '개 모두 사전에 있음 ✓');

console.log('3) 핵심 키 존재 확인');
['nav.hub', 'nav.hubHome', 'nav.lobby', 'brand.name', 'home.title', 'play.title', 'voice.btn', 'voice.cmdStairs', 'mode.quiz', 'admin.title', 'admin.tabDash', 'admin.excel', 'admin.researchTitle', 'admin.researchLegal', 'pwa.title', 'src.title', 'how.title'].forEach((k) => {
  if (!(k in DICT)) bad('핵심 키 없음: ' + k);
});
if (!fail) console.log('  ✓ 핵심 키 모두 존재');

console.log(fail ? `\n❌ 실패 ${fail}건` : '\n✅ i18n 정합성 테스트 통과');
process.exit(fail ? 1 : 0);

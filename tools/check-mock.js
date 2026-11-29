// 모의고사 문제 검사: node tools/check-mock.js N3
// data/mock_n3.js 의 MOCK.N3 = { grammar, order, paraphrase, reading } 를 검사합니다.
const fs = require('fs');
const path = require('path');

const level = (process.argv[2] || '').toUpperCase();
const MOCK = {};
eval(fs.readFileSync(path.join(__dirname, '..', `data/mock_${level.toLowerCase()}.js`), 'utf8'));
const data = MOCK[level];
const errors = [];
const seen = new Set();

function choices(at, x) {
  if (!Array.isArray(x.c) || x.c.length !== 4 || x.c.some((c) => typeof c !== 'string' || !c.trim())) errors.push(`${at} → 보기는 문자열 4개`);
  else if (new Set(x.c).size !== 4) errors.push(`${at} → 보기가 중복됨`);
  if (![0, 1, 2, 3].includes(x.a)) errors.push(`${at} → 정답 a는 0~3`);
}
function korean(at, s, name) {
  if (typeof s !== 'string' || !/[가-힣]/.test(s)) errors.push(`${at} → ${name}은 한국어로`);
}
function dup(at, key) {
  if (seen.has(key)) errors.push(`${at} → 같은 문제가 또 있음`);
  seen.add(key);
}

(data.grammar || []).forEach((x, i) => {
  const at = `grammar[${i}] ${x.q}`;
  if ((x.q.match(/（　　）/g) || []).length !== 1) errors.push(`${at} → 문장에 （　　）가 정확히 한 번`);
  choices(at, x);
  korean(at, x.exp, '해설');
  dup(at, x.q);
});

(data.order || []).forEach((x, i) => {
  const at = `order[${i}] ${x.q}`;
  if ((x.q.match(/\{\}/g) || []).length !== 1) errors.push(`${at} → 문장에 {} 가 정확히 한 번`);
  if (!Array.isArray(x.p) || x.p.length !== 4 || new Set(x.p).size !== 4) errors.push(`${at} → p는 서로 다른 조각 4개`);
  if (![0, 1, 2, 3].includes(x.s)) errors.push(`${at} → s(★ 위치)는 0~3`);
  korean(at, x.exp, '해설');
  dup(at, x.q + x.p);
});

(data.paraphrase || []).forEach((x, i) => {
  const at = `paraphrase[${i}] ${x.q}`;
  if (!/^[^\[\]]*\[[^\[\]]+\][^\[\]]*$/.test(x.q)) errors.push(`${at} → [ ] 표시가 정확히 한 번`);
  choices(at, x);
  korean(at, x.exp, '해설');
  dup(at, x.q);
});

(data.reading || []).forEach((r, i) => {
  const at = `reading[${i}]`;
  if (typeof r.text !== 'string' || r.text.length < 40) errors.push(`${at} → 본문이 너무 짧음`);
  if (!Array.isArray(r.qs) || !r.qs.length) errors.push(`${at} → 문제가 없음`);
  (r.qs || []).forEach((x, j) => {
    const a2 = `${at}.qs[${j}] ${x.q}`;
    if (!x.q) errors.push(`${a2} → 질문이 없음`);
    choices(a2, x);
    korean(a2, x.exp, '해설');
  });
  korean(at, r.ko, '본문 해석(ko)');
  dup(at, r.text);
});

const n = (k) => (data[k] || []).length;
console.log(`${level}: 문법 ${n('grammar')}, 문장배열 ${n('order')}, 유의표현 ${n('paraphrase')}, 독해 ${n('reading')}지문 ${(data.reading || []).reduce((s, r) => s + (r.qs || []).length, 0)}문제`);
const ans = [0, 0, 0, 0];
for (const k of ['grammar', 'paraphrase']) (data[k] || []).forEach((x) => ans[x.a]++);
console.log(`정답 위치 분포(문법+유의표현): ${ans.join(' / ')}`);
if (errors.length) console.log(`오류 ${errors.length}개:\n${errors.join('\n')}`);
else console.log('오류 없음');
process.exit(errors.length ? 1 : 0);

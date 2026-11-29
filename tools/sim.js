// 앱 전체 시뮬레이션: node tools/sim.js
// 가짜 DOM 위에서 모든 과목·레벨·문제 유형의 퀴즈와 모의고사를 만들어 보기가 4개이고 정답이 들어 있는지 검사합니다.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const mk = () => new Proxy(function () {}, {
  get: (t, k) => (k === 'innerHTML' || k === 'textContent' ? '' : k === Symbol.toPrimitive ? () => '' : k === 'offsetHeight' ? 100 : mk()),
  set: () => true,
  apply: () => mk(),
});
const storage = {};
global.document = new Proxy({}, {
  get: (t, k) => (k === 'querySelectorAll' ? () => [] : k === 'body' ? mk() : k === 'title' || k === 'hidden' ? '' : () => mk()),
  set: () => true,
});
global.window = { scrollTo() {} };
global.localStorage = { getItem: (k) => storage[k] ?? null, setItem: (k, v) => (storage[k] = v) };
global.navigator = {};
global.location = { protocol: 'file:' };
global.ResizeObserver = class { observe() {} };
global.confirm = () => true;
global.alert = () => {};
global.setInterval = () => 0;
global.clearInterval = () => {};
global.setTimeout = () => 0;

let src = 'var RAW = {}, EX = {}, MOCK = {};\n';
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const [, f] of html.matchAll(/<script src="([^"]+)"/g)) {
  if (fs.existsSync(path.join(root, f))) src += fs.readFileSync(path.join(root, f), 'utf8') + '\n';
  else console.log(`(없음: ${f})`);
}
src += `
const bad = (q, answerOk) => q.choices.length !== 4 || new Set(q.choices).size !== 4 || !answerOk || q.choices.some((c) => !c);
let errors = 0, total = 0;
for (const subj of Object.keys(SUBJECTS)) {
  state.subject = subj; loadSubject();
  for (const lv of SUBJECTS[subj].levels) {
    if (!WORDS[lv]) { console.log(lv, '단어 없음'); continue; }
    state.level = lv;
    for (const mode of Object.keys(SUBJECTS[subj].modes)) {
      state.mode = mode; state.count = 0; state.scope = 'all';
      const pool = quizPool();
      for (let rep = 0; rep < 2; rep++) {
        startQuiz(pool);
        for (const q of state.quiz.questions) {
          total++;
          if (bad(q, q.choices.includes(q.answer))) { errors++; if (errors < 15) console.log(lv, mode, q.word.word, q.choices); }
        }
        renderQuestion(); state.quiz = null;
      }
    }
    renderList(); renderWrong(); renderQuizSetup(); renderSettings();
  }
}
console.log('퀴즈', total, '문제, 오류', errors);

state.subject = 'jlpt'; loadSubject();
let ee = 0, et = 0;
for (const lv of SUBJECTS.jlpt.levels) {
  if (!MOCK[lv] && process.env.STUB) MOCK[lv] = { grammar: [], order: [], paraphrase: [], reading: [{ text: 'x', qs: [] }] };
  if (!MOCK[lv]) { console.log(lv, '모의고사 문제 없음'); continue; }
  state.level = lv; renderMockSetup();
  const secs = {};
  for (let r = 0; r < 30; r++) {
    const ex = buildExam(lv, r % 2 === 1);
    for (const q of ex.qs) {
      et++;
      if (r === 0) secs[q.sec] = (secs[q.sec] || 0) + 1;
      if (bad(q, q.answer >= 0)) { ee++; if (ee < 15) console.log(lv, q.sec, q.prompt, q.choices); }
    }
    state.exam = ex; renderExam(); ex.idx = ex.qs.length - 1; renderExam();
    ex.picks = ex.qs.map((q, i) => (i % 3 ? q.answer : null));
    finishExam(); ex.onlyWrong = true; renderExamResult(); state.exam = null;
  }
  console.log(lv, '실전 구성', JSON.stringify(secs));
}
console.log('모의고사', et, '문제, 오류', ee);
process.exitCode = errors || ee ? 1 : 0;
`;
eval(src);

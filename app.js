// 배포할 때마다 올림 (앱 상단 오른쪽에 표시돼서 폰이 최신인지 확인 가능)
const APP_VERSION = '2026.12.05-1';
// 과목: 설정 탭에서 JLPT / TOEIC 전환
const SUBJECTS = {
  jlpt: {
    name: 'JLPT',
    levels: ['N5', 'N4', 'N3', 'N2', 'N1'],
    modes: {
      meaning: { title: '뜻 맞추기', desc: '단어를 보고 뜻 고르기', badge: '意', label: '이 단어의 뜻은?' },
      reading: { title: '読み方 맞추기', desc: '한자를 보고 읽는 법 고르기', badge: 'あ', label: '읽는 법은?' },
      word: { title: '단어 맞추기', desc: '뜻을 보고 단어 고르기', badge: '字', label: '이 뜻의 단어는?' },
      sentence: { title: '문장 読み方', desc: '문장 속 밑줄 단어 읽기 (JLPT 문제1 형식)', badge: '文', label: '밑줄 친 단어의 읽는 법은?' },
      grammar: { title: '문법', desc: '（　　）에 맞는 문법 고르기와 ★ 문장 배열 (모의고사 문제)', badge: '法', label: '（　　）에 들어갈 말은?' },
      mix: { title: '전부 섞기', desc: '세 가지 유형이 랜덤으로 출제', badge: '混' },
    },
  },
  toeic: {
    name: 'TOEIC',
    levels: ['T600', 'T700', 'T800', 'T900'],
    modes: {
      meaning: { title: '뜻 맞추기', desc: '영단어를 보고 뜻 고르기', badge: '意', label: '이 단어의 뜻은?' },
      word: { title: '단어 맞추기', desc: '뜻을 보고 영단어 고르기', badge: 'A', label: '이 뜻의 단어는?' },
      blank: { title: '빈칸 채우기', desc: '문장 빈칸에 맞는 단어 고르기 (토익 Part 5 형식)', badge: '文', label: '빈칸에 알맞은 단어는?' },
      mix: { title: '전부 섞기', desc: '세 가지 유형이 랜덤으로 출제', badge: '混' },
    },
  },
};
const POS = { n: '명사', v: '동사', adj: '형용사', adv: '부사' };
const levelName = (lv) => (lv[0] === 'T' ? `${lv.slice(1)}점` : lv);

const $main = document.getElementById('main');
const $levels = document.getElementById('levels');
const $tabs = document.querySelectorAll('.tabbar button');

// ---------- 저장소 ----------
const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  },
};

const state = {
  subject: store.get('subject', 'jlpt'),
  level: null,
  tab: 'list',
  query: '',
  hideReading: false,
  hideMeaning: false,
  revealed: new Set(),
  order: 'sorted', // 'sorted' | 'shuffled'
  shuffled: null,
  mode: store.get('mode', 'meaning'),
  count: store.get('count', 10),
  scope: 'all',
  wrong: store.get('wrong', {}), // { wordId: 틀린 횟수 }
  quiz: null,
  exam: null, // 모의고사 (mock.js)
};
if (!SUBJECTS[state.subject]) state.subject = 'jlpt';

const subject = () => SUBJECTS[state.subject];
const isToeic = () => state.subject === 'toeic';
const MODES = Object.assign({}, SUBJECTS.jlpt.modes, SUBJECTS.toeic.modes);

// 과목을 바꿀 때마다 그 과목에서 마지막으로 보던 레벨과 문제 유형으로 돌아감
function loadSubject() {
  const { levels, modes } = subject();
  state.level = store.get(`level-${state.subject}`, state.subject === 'jlpt' ? store.get('level', 'N5') : levels[0]);
  if (!levels.includes(state.level)) state.level = levels[0];
  if (!modes[state.mode]) state.mode = 'meaning';
  state.query = '';
  state.revealed.clear();
  state.scope = 'all';
  // 모의고사는 JLPT만
  document.querySelector('[data-tab="mock"]').hidden = isToeic();
  if (isToeic() && state.tab === 'mock') state.tab = 'list';
  document.getElementById('title').textContent = `${subject().name} 단어장`;
  document.title = `${subject().name} 단어장`;
}

function saveWrong() { store.set('wrong', state.wrong); }

// ---------- 유틸 ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const words = () => WORDS[state.level];
const wrongWords = () => words().filter((w) => state.wrong[w.id]);

// 読み方 기준 あいうえお순 (TOEIC은 reading이 단어 그대로라 알파벳순)
const collator = new Intl.Collator('ja');
const sortedCache = {};
const sortedWords = () =>
  (sortedCache[state.level] ??= [...words()].sort((a, b) => collator.compare(a.reading, b.reading)));
const hasKanji = (w) => w.word !== w.reading;

// 모드별로 정답으로 쓰는 필드
const answerOf = (mode, w) => (mode === 'meaning' ? w.meaning : mode === 'reading' ? w.reading : w.word);

// ---------- 레벨 / 탭 ----------
function renderLevels() {
  $levels.innerHTML = subject().levels.map(
    (lv) => `<button data-level="${lv}" class="${lv === state.level ? 'active' : ''}">${levelName(lv)}</button>`
  ).join('');
}

$levels.addEventListener('click', (e) => {
  const lv = e.target.dataset.level;
  if (!lv || lv === state.level) return;
  state.level = lv;
  state.revealed.clear();
  state.scope = 'all';
  store.set(`level-${state.subject}`, lv);
  renderLevels();
  render();
  window.scrollTo(0, 0);
});

$tabs.forEach((btn) =>
  btn.addEventListener('click', () => {
    if (state.quiz && !confirm('퀴즈를 그만둘까요?')) return;
    if (state.exam && !state.exam.done && !confirm('모의고사를 그만둘까요? 기록은 남지 않아요.')) return;
    state.quiz = null;
    stopExam();
    state.tab = btn.dataset.tab;
    render();
    window.scrollTo(0, 0);
  })
);

function render() {
  document.body.classList.toggle('in-quiz', !!state.quiz || !!state.exam);
  document.body.classList.toggle('in-settings', state.tab === 'settings' && !state.quiz);
  $tabs.forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
  if (state.quiz) return state.quiz.done ? renderResult() : renderQuestion();
  if (state.exam) return state.exam.done ? renderExamResult() : renderExam();
  if (state.tab === 'list') renderList();
  else if (state.tab === 'quiz') renderQuizSetup();
  else if (state.tab === 'settings') renderSettings();
  else if (state.tab === 'mock') renderMockSetup();
  else renderWrong();
}

// ---------- 단어장 ----------
function renderList() {
  $main.innerHTML = `
    <div class="toolbar">
      <input class="search" type="search" placeholder="${isToeic() ? '단어, 뜻 검색' : '단어, 読み方, 뜻 검색'}" value="${esc(state.query)}" />
      <div class="toggles">
        ${isToeic() ? '' : `<button class="chip ${state.hideReading ? 'on' : ''}" data-toggle="hideReading">読み方 가리기</button>`}
        <button class="chip ${state.hideMeaning ? 'on' : ''}" data-toggle="hideMeaning">뜻 가리기</button>
      </div>
      <div class="toggles">
        <button class="chip" data-order="sorted">${isToeic() ? 'ABC순' : 'あいうえお순'}</button>
        <button class="chip" data-order="shuffled">🔀 섞기</button>
        <span class="count"></span>
      </div>
    </div>
    <ul class="word-list"></ul>`;

  const $search = $main.querySelector('.search');
  $search.addEventListener('input', () => {
    state.query = $search.value;
    renderRows();
  });
  $main.querySelectorAll('[data-toggle]').forEach((b) =>
    b.addEventListener('click', () => {
      state[b.dataset.toggle] = !state[b.dataset.toggle];
      state.revealed.clear();
      b.classList.toggle('on');
      renderRows();
    })
  );
  $main.querySelectorAll('[data-order]').forEach((b) =>
    b.addEventListener('click', () => {
      // 섞기는 누를 때마다 새로 섞음
      state.order = b.dataset.order;
      state.shuffled = state.order === 'shuffled' ? shuffle(words()) : null;
      renderRows();
      window.scrollTo(0, 0);
    })
  );
  $main.querySelector('.word-list').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const id = li.dataset.id;
    state.revealed.has(id) ? state.revealed.delete(id) : state.revealed.add(id);
    renderRows();
  });
  renderRows();
}

function renderRows() {
  const q = state.query.trim().toLowerCase();
  if (state.order === 'shuffled' && state.shuffled?.[0]?.id.split('-')[0] !== state.level) {
    state.shuffled = shuffle(words());
  }
  $main.querySelectorAll('[data-order]').forEach((b) => b.classList.toggle('on', b.dataset.order === state.order));
  const base = state.order === 'shuffled' ? state.shuffled : sortedWords();
  const list = base.filter(
    (w) => !q || w.word.includes(q) || w.reading.includes(q) || w.meaning.toLowerCase().includes(q)
  );
  $main.querySelector('.count').textContent = `${list.length}개`;
  $main.querySelector('.word-list').innerHTML = list.length
    ? list.map(rowHtml).join('')
    : `<li class="empty" style="display:block">검색 결과가 없어요</li>`;
}

// 단어 아래 작은 줄: JLPT는 読み方, TOEIC은 품사
const subLine = (w) => (w.pos ? POS[w.pos] : hasKanji(w) ? esc(w.reading) : '&nbsp;');

function rowHtml(w) {
  const open = state.revealed.has(w.id);
  const hr = state.hideReading && !open ? ' hid' : '';
  const hm = state.hideMeaning && !open ? ' hid' : '';
  const dot = state.wrong[w.id] ? `<span class="wrong-dot">●</span>` : '';
  return `<li data-id="${w.id}">
    <span class="w">${esc(w.word)}${dot}</span>
    <span class="m${hm}">${esc(w.meaning)}</span>
    <span class="r${hr}">${subLine(w)}</span>
    ${open && w.examples ? w.examples.map((e) => `<span class="ex jp">${esc(e.before)}<u>${esc(e.marked)}</u>${esc(e.after)}<small>${esc(e.ko)}</small></span>`).join('') : ''}
  </li>`;
}

// ---------- 오답노트 ----------
function renderWrong() {
  const list = wrongWords().sort((a, b) => state.wrong[b.id] - state.wrong[a.id]);
  if (!list.length) {
    $main.innerHTML = `<div class="empty">${levelName(state.level)} 오답이 없어요 🎉<br/>퀴즈에서 틀린 단어가 여기에 모여요.</div>`;
    return;
  }
  $main.innerHTML = `
    <div class="toggles" style="margin-bottom:12px">
      <span class="count" style="margin-left:0">틀린 단어 ${list.length}개 · 퀴즈에서 맞히면 빠져요</span>
    </div>
    <ul class="word-list">${list
      .map(
        (w) => `<li>
          <span class="w">${esc(w.word)}</span>
          <span class="m">${esc(w.meaning)}</span>
          <span class="r">${subLine(w)} · ${state.wrong[w.id]}회 틀림</span>
        </li>`
      )
      .join('')}</ul>
    <button class="primary" id="wrong-quiz">오답만 퀴즈 풀기</button>
    <button class="ghost" id="wrong-clear">오답노트 비우기</button>`;

  document.getElementById('wrong-quiz').onclick = () => {
    state.scope = 'wrong';
    state.tab = 'quiz';
    render();
  };
  document.getElementById('wrong-clear').onclick = () => {
    if (!confirm(`${levelName(state.level)} 오답노트를 비울까요?`)) return;
    list.forEach((w) => delete state.wrong[w.id]);
    saveWrong();
    render();
  };
}

// ---------- 퀴즈 설정 ----------
// 문법 문제(data/mock_n*.js 의 grammar·order)를 단어처럼 다룰 수 있게 바꿈.
// word 는 정답을 넣은 완성 문장, meaning 은 해설
const grammarCache = {};
function grammarItems() {
  return (grammarCache[state.level] ??= (() => {
    const bank = MOCK[state.level];
    if (!bank) return [];
    const make = (kind, x, i, full) => ({ id: `${state.level}-${kind}${i}`, word: full, reading: full, meaning: x.exp, gq: { kind, ...x } });
    return [
      ...bank.grammar.map((x, i) => make('g', x, i, x.q.replace('（　　）', x.c[x.a]))),
      ...bank.order.map((x, i) => make('o', x, i, x.q.replace('{}', x.p.join('')))),
    ];
  })());
}

function quizPool() {
  if (state.mode === 'grammar') return grammarItems();
  let pool = state.scope === 'wrong' ? wrongWords() : words();
  if (state.mode === 'reading') pool = pool.filter(hasKanji);
  if (state.mode === 'sentence' || state.mode === 'blank') pool = pool.filter((w) => w.examples);
  return pool;
}

function renderQuizSetup() {
  const wrongCount = wrongWords().length;
  if (state.scope === 'wrong' && !wrongCount) state.scope = 'all';
  const pool = quizPool();
  const counts = [10, 20, 0]; // 0 = 전체

  $main.innerHTML = `
    <div class="section-title">문제 유형</div>
    <div class="modes">
      ${Object.entries(subject().modes)
        .map(
          ([key, m]) => `<button class="mode ${state.mode === key ? 'active' : ''}" data-mode="${key}">
            <span class="badge">${m.badge}</span>
            <span><b>${m.title}</b><small>${m.desc}</small></span>
          </button>`
        )
        .join('')}
    </div>

    ${state.mode === 'grammar' ? '' : `<div class="section-title">범위</div>
    <div class="seg" id="scope">
      <button data-scope="all" class="${state.scope === 'all' ? 'active' : ''}">전체 단어</button>
      <button data-scope="wrong" class="${state.scope === 'wrong' ? 'active' : ''}" ${wrongCount ? '' : 'disabled style="opacity:.4"'}>오답만 (${wrongCount})</button>
    </div>`}

    <div class="section-title">문제 수</div>
    <div class="seg" id="count">
      ${counts
        .map((c) => `<button data-count="${c}" class="${state.count === c ? 'active' : ''}">${c ? c + '문제' : '전체'}</button>`)
        .join('')}
    </div>

    <button class="primary" id="start" ${pool.length ? '' : 'disabled'}>
      ${levelName(state.level)} 퀴즈 시작 · ${Math.min(state.count || pool.length, pool.length)}문제
    </button>`;

  $main.querySelectorAll('[data-mode]').forEach((b) =>
    b.addEventListener('click', () => {
      state.mode = b.dataset.mode;
      store.set('mode', state.mode);
      renderQuizSetup();
    })
  );
  $main.querySelectorAll('[data-scope]').forEach((b) =>
    b.addEventListener('click', () => {
      state.scope = b.dataset.scope;
      renderQuizSetup();
    })
  );
  $main.querySelectorAll('[data-count]').forEach((b) =>
    b.addEventListener('click', () => {
      state.count = Number(b.dataset.count);
      store.set('count', state.count);
      renderQuizSetup();
    })
  );
  document.getElementById('start').onclick = () => startQuiz(pool);
}

// ---------- 퀴즈 진행 ----------
function makeChoices(mode, target) {
  const answer = answerOf(mode, target);
  // 뜻이 같은 단어가 오답 보기로 나오면 정답이 두 개가 되므로 제외
  const others = words().filter((w) => w.id !== target.id && w.meaning !== target.meaning);
  const options =
    mode === 'reading' ? readingDecoys(target, others) : sameTypeFirst(target, others).map((w) => answerOf(mode, w));
  const wrongs = [];
  for (const v of options) {
    if (v !== answer && !wrongs.includes(v)) wrongs.push(v);
    if (wrongs.length === 3) break;
  }
  return shuffle([answer, ...wrongs]);
}

// 단어를 한자 부분과 가나 부분으로 나누고 각 부분의 읽기를 붙임
// 例) 間に合う → [間:ま][に][合:あ][う]
const isHiragana = (s) => /^[ぁ-ゟ]/.test(s);
function readingParts(w) {
  const segs = w.word.match(/[ぁ-ゟ]+|[^ぁ-ゟ]+/g);
  const m = w.reading.match(new RegExp('^' + segs.map((s) => (isHiragana(s) ? s : '(.+?)')).join('') + '$'));
  if (!m) return [{ kanji: true, text: w.reading }];
  let g = 1;
  return segs.map((s) => (isHiragana(s) ? { kanji: false, text: s } : { kanji: true, text: m[g++] }));
}

// ---- 読み方 비틀기 (JLPT식 헷갈리는 오답) ----
const VOWEL = {};
['あかさたなはまやらわがざだばぱ', 'いきしちにひみりぎじぢびぴ', 'うくすつぬふむゆるぐずづぶぷ', 'えけせてねへめれげぜでべぺ', 'おこそとのほもよろをごぞどぼぽ']
  .forEach((row, i) => [...row].forEach((c) => (VOWEL[c] = 'aiueo'[i])));
const VOICE = {};
['かが', 'きぎ', 'くぐ', 'けげ', 'こご', 'さざ', 'しじ', 'すず', 'せぜ', 'そぞ', 'ただ', 'てで', 'とど', 'はば', 'ひび', 'ふぶ', 'へべ', 'ほぼ']
  .forEach(([a, b]) => ((VOICE[a] = b), (VOICE[b] = a)));
Object.assign(VOICE, { ぱ: 'ば', ぴ: 'び', ぷ: 'ぶ', ぺ: 'べ', ぽ: 'ぼ' });
const SMALL = { ゃ: 'a', ゅ: 'u', ょ: 'o' };

// 'きょう' → ['きょ', 'う'] 처럼 박(모라) 단위로 나눔
const toMorae = (s) => s.match(/.[ゃゅょぁぃぅぇぉ]?/g) || [];
const vowelOf = (m) => SMALL[m[1]] || VOWEL[m[0]];

// 정답 읽기를 한 군데만 살짝 바꿈. 바꿀 수 없으면 null
function mutateReading(s) {
  const m = toMorae(s);
  const i = Math.floor(Math.random() * m.length);
  const prev = m[i - 1], cur = m[i], next = m[i + 1];
  // あいうえお・ん・っ 자체는 장음/요음 규칙의 기준으로 쓰지 않음 (とううごう 같은 것 방지)
  const v = 'あいうえおんっ'.includes(cur) ? null : vowelOf(cur);
  const rules = [
    // 탁음 ↔ 청음: こう → ごう
    () => VOICE[cur[0]] && ((m[i] = VOICE[cur[0]] + cur.slice(1)), true),
    // 장음 넣기: と → とう, せ → せい
    // (う段은 くう・すう・ゅう처럼 실제로 자주 나오는 것만, ん 앞에는 넣지 않음: ほうもうん 방지)
    () => (v === 'o' || cur[1] === 'ゅ' || 'くすつふぐ'.includes(cur)) && next !== 'う' && next !== 'ん' && (m.splice(i + 1, 0, 'う'), true),
    () => v === 'e' && next !== 'い' && next !== 'ん' && (m.splice(i + 1, 0, 'い'), true),
    // 장음 빼기: とう → と
    () => ((next === 'う' && (v === 'o' || v === 'u')) || (next === 'い' && v === 'e')) && (m.splice(i + 1, 1), true),
    // っ 넣기/빼기: がく+こう ↔ がっこう
    () => cur === 'っ' && ((m[i] = 'く'), true),
    () => i > 0 && prev !== 'っ' && 'くきちつ'.includes(cur) && /^[かきくけこさしすせそたちつてとぱぴぷぺぽ]/.test(next || '') && ((m[i] = 'っ'), true),
    // 요음 바꾸기: きょう ↔ きゅう, きょ → き, き → きょ
    () => SMALL[cur[1]] && ((m[i] = cur[0] + (cur[1] === 'ょ' ? 'ゅ' : 'ょ')), true),
    () => SMALL[cur[1]] && next !== 'う' && ((m[i] = cur[0]), true), // きょう → きう 같은 건 만들지 않음
    () => cur.length === 1 && v === 'i' && ((m[i] = cur + 'ょ'), true),
    // ん 빼기
    () => cur === 'ん' && m.length > 2 && (m.splice(i, 1), true),
  ];
  for (const rule of shuffle(rules)) {
    if (rule()) return m.join('');
  }
  return null;
}

// 読み方 오답: 정답 읽기의 한자 부분을 살짝 비튼 것 위주로 만들고(とうごう → とうこう / どうごう),
// 모자라면 다른 단어의 한자 읽기로 채움. 가나(送り仮名 등)는 그대로 둬서 가나로는 구별 못 하게 함
function readingDecoys(target, others) {
  const parts = readingParts(target);
  const slots = parts.flatMap((p, i) => (p.kanji ? [i] : []));
  const mutated = [];
  for (let k = 0; k < 40 && mutated.length < 6; k++) {
    const i = slots[Math.floor(Math.random() * slots.length)];
    let text = mutateReading(parts[i].text);
    // 가끔 두 군데를 바꿔서 너무 뻔하지 않게
    if (text && Math.random() < 0.3) text = mutateReading(text) || text;
    if (!text) continue;
    const full = parts.map((p, j) => (j === i ? text : p.text)).join('');
    if (full !== target.reading && !mutated.includes(full) && plausible(full)) mutated.push(full);
  }
  return [...shuffle(mutated), ...otherReadingDecoys(parts, slots, others).filter(plausible)];
}

// 일본어 읽기로 말이 안 되는 형태는 보기에서 제외
const plausible = (r) => !/^[ゃゅょっんー]|っ$|っっ|[ゃゅょ][ゃゅょ]|[あいうえおんっ][ゃゅょ]|([おこそとのほもよろごぞどぼぽうくすつぬふむゆるぐずぶぷょゅ]う)う/.test(r);

// 레벨별 한자 부분 읽기 모음 (매 문제마다 만들면 느려서 한 번만 만듦).
// 정답 단어 자신의 읽기가 섞여 있어도 정답과 같은 보기는 makeChoices 에서 걸러짐
const readingPool = {};
function otherReadingDecoys(parts, slots, others) {
  const pool = (readingPool[state.level] ??= others.filter(hasKanji).flatMap((w) => readingParts(w).filter((p) => p.kanji).map((p) => p.text)));
  const decoys = [];
  for (let k = 0; k < 12; k++) {
    const i = slots[Math.floor(Math.random() * slots.length)];
    const len = parts[i].text.length;
    // 길이가 비슷한 읽기 중에서 고름
    let near = [];
    for (let d = 0; near.length < 20 && d < 10; d++) near = pool.filter((r) => Math.abs(r.length - len) <= d);
    const pick = near[Math.floor(Math.random() * near.length)];
    decoys.push(parts.map((p, j) => (j === i ? pick : p.text)).join(''));
  }
  return decoys;
}

// 품사를 대략 구분해서 같은 품사의 보기를 우선 사용 (동사 문제에 명사 뜻이 섞이지 않게)
function wordType(w) {
  if (w.pos) return w.pos;
  const m = w.meaning.split(',')[0].trim();
  if (m.endsWith('다')) return w.word.endsWith('い') ? 'adj' : 'verb';
  if (m.endsWith('함')) return 'na';
  return 'noun';
}

function sameTypeFirst(target, others) {
  const t = wordType(target);
  return shuffle(others).sort((a, b) => (wordType(a) !== t) - (wordType(b) !== t));
}

function startQuiz(pool) {
  const picked = shuffle(pool).slice(0, state.count || pool.length);
  const modeFor = (w) => {
    if (state.mode !== 'mix') return state.mode;
    const options = isToeic()
      ? w.examples ? ['meaning', 'word', 'blank'] : ['meaning', 'word']
      : hasKanji(w) ? ['meaning', 'reading', 'word'] : ['meaning', 'word'];
    return options[Math.floor(Math.random() * options.length)];
  };
  state.quiz = {
    mode: state.mode,
    questions: picked.map((w) => {
      const mode = modeFor(w);
      if (mode === 'sentence') {
        // 예문 속 활용형(費やして 등)의 읽기를 묻고, 오답도 그 활용형을 비틀어 만듦
        const ex = w.examples[Math.floor(Math.random() * w.examples.length)];
        const target = { ...w, word: ex.marked, reading: ex.reading };
        return { word: w, mode, example: ex, answer: ex.reading, choices: makeChoices('reading', target) };
      }
      if (mode === 'grammar') {
        const g = w.gq;
        return g.kind === 'g'
          ? { word: w, mode, answer: g.c[g.a], choices: shuffle(g.c) }
          : { word: w, mode, answer: g.p[g.s], choices: shuffle(g.p) };
      }
      if (mode === 'blank') {
        // 예문의 빈칸에 들어갈 단어 고르기. 오답은 같은 품사 단어
        const ex = w.examples[Math.floor(Math.random() * w.examples.length)];
        return { word: w, mode, example: ex, answer: w.word, choices: makeChoices('word', w) };
      }
      return { word: w, mode, answer: answerOf(mode, w), choices: makeChoices(mode, w) };
    }),
    idx: 0,
    picked: null,
    score: 0,
    missed: [],
    done: false,
  };
  render();
  window.scrollTo(0, 0);
}

function renderQuestion() {
  const qz = state.quiz;
  const q = qz.questions[qz.idx];
  const w = q.word;
  const m = MODES[q.mode];
  const answer = q.answer;
  const ex = q.example;
  const answered = qz.picked !== null;
  const isOk = qz.picked === answer;
  const g = w.gq;
  const prompt =
    q.mode === 'grammar'
      ? `<div class="sentence jp">${
          g.kind === 'g'
            ? esc(g.q).replace('（　　）', '（<span class="blank"></span>）')
            : esc(g.q).replace('{}', g.p.map((_, i) => `<span class="slot">${i === g.s ? '★' : ''}</span>`).join(''))
        }</div>`
      : q.mode === 'sentence'
      ? `<div class="sentence jp">${esc(ex.before)}<u>${esc(ex.marked)}</u>${esc(ex.after)}</div>`
      : q.mode === 'blank'
        ? `<div class="sentence en">${esc(ex.before)}<span class="blank"></span>${esc(ex.after)}</div>`
        : q.mode === 'word'
        ? `<div class="big ko">${esc(w.meaning)}</div>`
        : `<div class="big jp">${esc(w.word)}</div>`;
  const choiceJp = q.mode !== 'meaning';

  $main.innerHTML = `
    <div class="q-head">
      <button class="quit" aria-label="그만두기">✕</button>
      <div class="bar"><i style="width:${(qz.idx / qz.questions.length) * 100}%"></i></div>
      <span class="num">${qz.idx + 1}/${qz.questions.length}</span>
    </div>

    <div class="card-wrap">
      <div class="card ${answered ? 'flipped' : ''} ${ex ? 'tall' : ''} ${g ? 'gram' : ''}">
        <div class="face front">
          <span class="label">${g?.kind === 'o' ? '★에 들어갈 말은?' : m.label}</span>
          ${prompt}
        </div>
        <div class="face back ${answered ? (isOk ? 'ok' : 'bad') : ''}">
          <span class="result">${answered ? (isOk ? '정답 ⭕' : '오답 ❌') : ''}</span>
          ${g ? `<div class="gram-ans jp">${esc(w.word)}</div><div class="ex-ko">${esc(w.meaning)}</div>` : `
          ${w.pos ? `<div class="reading">${POS[w.pos]}</div>` : hasKanji(w) ? `<div class="reading">${esc(w.reading)}</div>` : ''}
          <div class="word">${esc(w.word)}</div>
          <div class="meaning">${esc(w.meaning)}</div>
          ${ex ? `<div class="ex-ko">${esc(ex.before + ex.marked + ex.after)}<br />${esc(ex.ko)}</div>` : ''}`}
        </div>
      </div>
    </div>

    <div class="choices">
      ${q.choices
        .map((c, i) => {
          let cls = '';
          if (answered && c === answer) cls = 'correct';
          else if (answered && c === qz.picked) cls = 'wrong';
          return `<button class="choice ${cls} ${choiceJp ? 'jp' : ''}" data-i="${i}" ${answered ? 'disabled' : ''}>
            <span class="n">${i + 1}</span><span>${esc(c)}</span>
          </button>`;
        })
        .join('')}
    </div>
    ${answered ? `<button class="primary" id="next">${qz.idx + 1 < qz.questions.length ? '다음 →' : '결과 보기'}</button>` : ''}`;

  $main.querySelector('.quit').onclick = () => {
    if (confirm('퀴즈를 그만둘까요?')) {
      state.quiz = null;
      render();
    }
  };
  $main.querySelectorAll('.choice').forEach((b) => (b.onclick = () => pick(q.choices[b.dataset.i])));
  const next = document.getElementById('next');
  if (next) next.onclick = nextQuestion;
}

function pick(choice) {
  const qz = state.quiz;
  if (qz.picked !== null) return;
  const { word: w, answer } = qz.questions[qz.idx];
  const ok = choice === answer;
  qz.picked = choice;
  // 문법 문제는 단어가 아니라서 오답노트에는 넣지 않음
  if (ok) {
    qz.score++;
    if (!w.gq) delete state.wrong[w.id];
  } else {
    qz.missed.push(w);
    if (!w.gq) state.wrong[w.id] = (state.wrong[w.id] || 0) + 1;
  }
  saveWrong();
  if (navigator.vibrate) navigator.vibrate(ok ? 15 : [30, 40, 30]);
  renderQuestion();
}

function nextQuestion() {
  const qz = state.quiz;
  qz.idx++;
  qz.picked = null;
  if (qz.idx >= qz.questions.length) qz.done = true;
  render();
  window.scrollTo(0, 0);
}

// ---------- 결과 ----------
function renderResult() {
  const qz = state.quiz;
  const total = qz.questions.length;
  const pct = Math.round((qz.score / total) * 100);
  const msg = pct === 100 ? '완벽해요! 🎉' : pct >= 80 ? '아주 잘했어요 👏' : pct >= 50 ? '조금만 더 힘내요 💪' : '오답노트로 복습해봐요 📝';

  $main.innerHTML = `
    <div class="result-card">
      <div class="score">${pct}점</div>
      <div class="sub">${total}문제 중 ${qz.score}개 정답 · ${MODES[qz.mode].title}</div>
      <div class="msg">${msg}</div>
    </div>
    ${
      qz.missed.length
        ? `<div class="section-title">틀린 단어</div>
           <ul class="word-list">${qz.missed
             .map(
               (w) => `<li><span class="w">${esc(w.word)}</span><span class="m">${esc(w.meaning)}</span>
                 <span class="r">${subLine(w)}</span></li>`
             )
             .join('')}</ul>
           <button class="primary" id="retry-missed">틀린 것만 다시 풀기</button>`
        : ''
    }
    <button class="${qz.missed.length ? 'ghost' : 'primary'}" id="again">새 퀴즈</button>
    <button class="ghost" id="home">단어장으로</button>`;

  const retry = document.getElementById('retry-missed');
  if (retry) retry.onclick = () => { state.mode = qz.mode; startQuiz(qz.missed); };
  document.getElementById('again').onclick = () => { state.quiz = null; state.tab = 'quiz'; render(); };
  document.getElementById('home').onclick = () => { state.quiz = null; state.tab = 'list'; render(); };
}

// ---------- 설정 ----------
function renderSettings() {
  const total = (s) => s.levels.reduce((n, lv) => n + (WORDS[lv]?.length || 0), 0);
  $main.innerHTML = `
    <div class="section-title">공부할 시험</div>
    <div class="modes">
      ${Object.entries(SUBJECTS)
        .map(
          ([key, s]) => `<button class="mode ${state.subject === key ? 'active' : ''}" data-subject="${key}">
            <span class="badge">${key === 'jlpt' ? '日' : 'EN'}</span>
            <span><b>${s.name} 단어장</b><small>${s.levels.map(levelName).join(' · ')} · 단어 ${total(s).toLocaleString()}개</small></span>
          </button>`
        )
        .join('')}
    </div>
    <div class="section-title">앱 정보</div>
    <div class="info">버전 v${APP_VERSION}<br />오답노트는 시험·레벨별로 따로 저장돼요.</div>`;

  $main.querySelectorAll('[data-subject]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.subject === state.subject) return;
      state.subject = b.dataset.subject;
      store.set('subject', state.subject);
      loadSubject();
      renderLevels();
      render();
    })
  );
}

// ---------- 키보드 (PC에서 테스트할 때) ----------
document.addEventListener('keydown', (e) => {
  if (!state.quiz || state.quiz.done) return;
  const q = state.quiz.questions[state.quiz.idx];
  if (state.quiz.picked === null && /^[1-4]$/.test(e.key) && q.choices[e.key - 1]) pick(q.choices[e.key - 1]);
  else if (state.quiz.picked !== null && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    nextQuestion();
  }
});

// ---------- 시작 ----------
// 상단 헤더 높이를 CSS 변수로 넘겨서 검색/필터 바가 그 아래에 고정되게 함
const $top = document.querySelector('.top');
new ResizeObserver(() => document.documentElement.style.setProperty('--top-h', `${$top.offsetHeight}px`)).observe($top);

// 시험 중에 앱을 다시 열면 남은 시간으로 계속 (setInterval 은 백그라운드에서 멈출 수 있음)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.exam && !state.exam.done) startExamTimer();
});

document.getElementById('version').textContent = `v${APP_VERSION}`;
loadSubject();
renderLevels();
render();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js');
}

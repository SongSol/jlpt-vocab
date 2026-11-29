// ---------- 모의고사 (JLPT, 청해 제외) ----------
// 문자·어휘(漢字読み・表記・文脈規定)는 단어장 예문으로 만들고,
// 言い換え・文法・文の組み立て・読解는 data/mock_n5.js ~ data/mock_n1.js 의 문제를 씀.
// app.js 보다 먼저 불러오지만, 함수는 app.js 가 준비된 뒤에만 호출됨.

// 실제 시험 구성을 참고한 문제 수 (reading 은 지문 수), min 은 언어지식+독해 시험 시간(분)
const EXAM = {
  N5: { min: 60, kanji: 7, hyoki: 5, context: 6, para: 3, grammar: 9, order: 4, reading: 3 },
  N4: { min: 80, kanji: 7, hyoki: 5, context: 8, para: 4, grammar: 13, order: 4, reading: 4 },
  N3: { min: 100, kanji: 8, hyoki: 6, context: 11, para: 5, grammar: 13, order: 5, reading: 4 },
  N2: { min: 105, kanji: 5, hyoki: 5, context: 7, para: 5, grammar: 12, order: 5, reading: 5 },
  N1: { min: 110, kanji: 6, hyoki: 0, context: 7, para: 6, grammar: 10, order: 5, reading: 5 },
};

const SECTIONS = {
  kanji: { part: 'vocab', title: '漢字読み', guide: '＿＿のことばの読み方として最もよいものを選びなさい。' },
  hyoki: { part: 'vocab', title: '表記', guide: '＿＿のことばを漢字で書くとき、最もよいものを選びなさい。' },
  context: { part: 'vocab', title: '文脈規定', guide: '（　　）に入れるのに最もよいものを選びなさい。' },
  para: { part: 'vocab', title: '言い換え類義', guide: '＿＿に意味が最も近いものを選びなさい。' },
  grammar: { part: 'grammar', title: '文法形式の判断', guide: '次の文の（　　）に入れるのに最もよいものを選びなさい。' },
  order: { part: 'grammar', title: '文の組み立て', guide: '次の文の ★ に入る最もよいものを選びなさい。' },
  reading: { part: 'reading', title: '読解', guide: '次の文章を読んで、質問に答えなさい。' },
};
const PARTS = { vocab: '문자·어휘', grammar: '문법', reading: '독해' };

// [ ] 로 표시한 밑줄 부분을 <u> 로
const underline = (s) => esc(s).replace(/\[([^\]]+)\]/, '<u>$1</u>');

// 보기를 섞고 정답 위치를 다시 찾음
function examQ(sec, prompt, choices, answer, exp, extra = {}) {
  const c = shuffle(choices);
  return { sec, prompt, choices: c, answer: c.indexOf(answer), exp, ...extra };
}

// 表記 오답: 한자 하나를 읽기가 비슷한 다른 한자로 바꿈 (調査 → 長査・朝査 처럼 같은 음으로 시작하는 한자)
let kanjiIndex = null;
function hyokiDecoys(marked, reading) {
  kanjiIndex ??= Object.values(WORDS)
    .flat()
    .filter((w) => w.reading !== w.word && !w.pos)
    .map((w) => readingParts(w).find((p) => p.kanji) && { seg: w.word.match(/[^ぁ-ゟ]+/)?.[0], r: readingParts(w).find((p) => p.kanji).text })
    .filter((x) => x && x.seg && /^[一-龯々]+$/.test(x.seg));
  const parts = readingParts({ word: marked, reading });
  const seg = marked.match(/[^ぁ-ゟ]+/)?.[0];
  const segR = parts.find((p) => p.kanji)?.text;
  if (!seg || !segR || !/^[一-龯々]+$/.test(seg)) return [];
  const out = new Set();
  const swap = (pos, ch) => {
    if (ch && ch !== seg[pos] && /[一-龯]/.test(ch)) out.add(marked.replace(seg, seg.slice(0, pos) + ch + seg.slice(pos + 1)));
  };
  for (const n of [2, 1]) {
    // 첫 글자: 읽기 앞부분이 같은 단어의 첫 한자
    shuffle(kanjiIndex.filter((x) => x.r.startsWith(segR.slice(0, n)))).slice(0, 6).forEach((x) => swap(0, x.seg[0]));
    // 끝 글자: 읽기 끝부분이 같은 단어의 끝 한자
    if (seg.length > 1) shuffle(kanjiIndex.filter((x) => x.r.endsWith(segR.slice(-n)))).slice(0, 6).forEach((x) => swap(seg.length - 1, x.seg.at(-1)));
    if (out.size >= 3) break;
  }
  while (out.size < 3) {
    const x = kanjiIndex[Math.floor(Math.random() * kanjiIndex.length)];
    swap(Math.floor(Math.random() * seg.length), x.seg[Math.floor(Math.random() * x.seg.length)]);
  }
  return shuffle([...out]).slice(0, 3);
}

function buildExam(level, mini) {
  const cfg = EXAM[level];
  const bank = MOCK[level];
  const n = (k) => (mini ? Math.ceil(cfg[k] / 2) : cfg[k]);
  const used = new Set();
  const take = (list, k) => {
    const out = shuffle(list.filter((w) => !used.has(w.id))).slice(0, k);
    out.forEach((w) => used.add(w.id));
    return out;
  };
  const withEx = WORDS[level].filter((w) => w.examples);
  const kanjiEx = (w) => w.examples.find((e) => /[一-龯]/.test(e.marked));
  const qs = [];

  for (const w of take(withEx.filter(kanjiEx), n('kanji'))) {
    const ex = kanjiEx(w);
    const target = { ...w, word: ex.marked, reading: ex.reading };
    qs.push(examQ('kanji', `${esc(ex.before)}<u>${esc(ex.marked)}</u>${esc(ex.after)}`, makeChoices('reading', target), ex.reading,
      `${esc(ex.marked)}（${esc(ex.reading)}）: ${esc(w.meaning)}<br />${esc(ex.ko)}`, { word: w }));
  }
  for (const w of take(withEx.filter(kanjiEx), n('hyoki'))) {
    const ex = kanjiEx(w);
    const decoys = hyokiDecoys(ex.marked, ex.reading);
    if (decoys.length < 3) continue;
    qs.push(examQ('hyoki', `${esc(ex.before)}<u>${esc(ex.reading)}</u>${esc(ex.after)}`, [ex.marked, ...decoys], ex.marked,
      `${esc(ex.reading)} → ${esc(ex.marked)}: ${esc(w.meaning)}<br />${esc(ex.ko)}`, { word: w }));
  }
  // 문맥규정은 사전형 그대로 쓰인 예문만 (보기도 사전형이라 활용형이면 바로 티가 남)
  for (const w of take(withEx.filter((w) => w.examples.some((e) => e.marked === w.word)), n('context'))) {
    const ex = w.examples.find((e) => e.marked === w.word);
    qs.push(examQ('context', `${esc(ex.before)}（　　）${esc(ex.after)}`, makeChoices('word', w), w.word,
      `${esc(w.word)}（${esc(w.reading)}）: ${esc(w.meaning)}<br />${esc(ex.ko)}`, { word: w }));
  }
  for (const x of shuffle(bank.paraphrase).slice(0, n('para'))) {
    qs.push(examQ('para', underline(x.q), x.c, x.c[x.a], esc(x.exp)));
  }
  for (const x of shuffle(bank.grammar).slice(0, n('grammar'))) {
    qs.push(examQ('grammar', esc(x.q), x.c, x.c[x.a], esc(x.exp)));
  }
  for (const x of shuffle(bank.order).slice(0, n('order'))) {
    const slots = x.p.map((_, i) => `<span class="slot">${i === x.s ? '★' : ''}</span>`).join('');
    const [before, after] = x.q.split('{}').map(esc);
    qs.push(examQ('order', `${before}${slots}${after}`, x.p, x.p[x.s], esc(x.exp)));
  }
  shuffle(bank.reading).slice(0, n('reading')).forEach((r) => {
    for (const x of r.qs) qs.push(examQ('reading', esc(x.q), x.c, x.c[x.a], esc(x.exp), { passage: r }));
  });

  return {
    level, mini, qs,
    picks: qs.map(() => null),
    idx: 0,
    endAt: Date.now() + (mini ? cfg.min / 2 : cfg.min) * 60000,
    startedAt: Date.now(),
    done: false,
  };
}

// ---- 시작 화면 ----
function renderMockSetup() {
  const level = state.level;
  const cfg = EXAM[level];
  if (!cfg || !MOCK[level]) {
    $main.innerHTML = `<div class="empty">${level} 모의고사는 준비 중이에요.</div>`;
    return;
  }
  const total = (mini) => {
    const n = (k) => (mini ? Math.ceil(cfg[k] / 2) : cfg[k]);
    const readingQs = Math.round((MOCK[level].reading.reduce((s, r) => s + r.qs.length, 0) / MOCK[level].reading.length) * n('reading'));
    return n('kanji') + n('hyoki') + n('context') + n('para') + n('grammar') + n('order') + readingQs;
  };
  const history = store.get('examHistory', []).filter((h) => h.level === level).slice(0, 5);
  const secRows = Object.entries(SECTIONS)
    .filter(([k]) => cfg[k])
    .map(([k, s]) => `<li><span>${PARTS[s.part]} · <span class="jp">${s.title}</span></span><b>${k === 'reading' ? `지문 ${cfg[k]}개` : `${cfg[k]}문제`}</b></li>`)
    .join('');

  $main.innerHTML = `
    <div class="section-title">${level} 모의고사 · 청해 제외</div>
    <div class="modes">
      <button class="mode" data-exam="full">
        <span class="badge">試</span>
        <span><b>실전 모의고사</b><small>약 ${total(false)}문제 · ${cfg.min}분</small></span>
      </button>
      <button class="mode" data-exam="mini">
        <span class="badge">小</span>
        <span><b>미니 모의고사</b><small>약 ${total(true)}문제 · ${cfg.min / 2}분 · 실전의 절반</small></span>
      </button>
    </div>
    <div class="section-title">실전 구성</div>
    <ul class="exam-plan">${secRows}</ul>
    ${
      history.length
        ? `<div class="section-title">최근 기록</div>
           <ul class="exam-plan">${history
             .map((h) => `<li><span>${new Date(h.at).toLocaleDateString('ko-KR')} · ${h.mini ? '미니' : '실전'}</span><b>${h.score}/${h.total} (${Math.round((h.score / h.total) * 100)}점)</b></li>`)
             .join('')}</ul>`
        : ''
    }`;

  $main.querySelectorAll('[data-exam]').forEach((b) =>
    b.addEventListener('click', () => {
      state.exam = buildExam(level, b.dataset.exam === 'mini');
      startExamTimer();
      render();
      window.scrollTo(0, 0);
    })
  );
}

// ---- 시험 진행 ----
let examTimer = null;
const mmss = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
function startExamTimer() {
  clearInterval(examTimer);
  examTimer = setInterval(() => {
    const ex = state.exam;
    if (!ex || ex.done) return clearInterval(examTimer);
    const left = ex.endAt - Date.now();
    const $t = document.getElementById('exam-time');
    if ($t) {
      $t.textContent = mmss(left);
      $t.classList.toggle('low', left < 5 * 60000);
    }
    if (left <= 0) {
      alert('시험 시간이 끝났어요. 지금까지 푼 것으로 채점할게요.');
      finishExam();
    }
  }, 1000);
}

function stopExam() {
  clearInterval(examTimer);
  state.exam = null;
}

function renderExam() {
  const ex = state.exam;
  const q = ex.qs[ex.idx];
  const sec = SECTIONS[q.sec];
  const prev = ex.qs[ex.idx - 1];
  // 같은 유형이 이어지면 안내문은 처음 한 번만 크게 보여줌
  const newSec = !prev || prev.sec !== q.sec || prev.passage !== q.passage;
  const answered = ex.picks.filter((p) => p !== null).length;

  $main.innerHTML = `
    <div class="q-head">
      <button class="quit" aria-label="그만두기">✕</button>
      <div class="bar"><i style="width:${(answered / ex.qs.length) * 100}%"></i></div>
      <span class="num" id="exam-time">${mmss(ex.endAt - Date.now())}</span>
    </div>
    <div class="exam-sec ${newSec ? '' : 'quiet'}">
      <b>${ex.idx + 1}/${ex.qs.length} · ${PARTS[sec.part]} <span class="jp">${sec.title}</span></b>
      <span class="jp">${sec.guide}</span>
    </div>
    ${q.passage ? `<div class="passage jp">${esc(q.passage.text)}</div>` : ''}
    <div class="exam-q jp">${q.prompt}</div>
    <div class="choices">
      ${q.choices
        .map((c, i) => `<button class="choice jp ${ex.picks[ex.idx] === i ? 'picked' : ''}" data-i="${i}"><span class="n">${i + 1}</span><span>${esc(c)}</span></button>`)
        .join('')}
    </div>
    <div class="exam-nav">
      <button class="ghost" id="exam-prev" ${ex.idx ? '' : 'disabled'}>← 이전</button>
      ${
        ex.idx + 1 < ex.qs.length
          ? `<button class="ghost" id="exam-next">다음 →</button>`
          : `<button class="primary" id="exam-submit">제출하기</button>`
      }
    </div>
    <div class="exam-grid">
      ${ex.qs
        .map((_, i) => `<button data-go="${i}" class="${i === ex.idx ? 'cur' : ''} ${ex.picks[i] !== null ? 'done' : ''}">${i + 1}</button>`)
        .join('')}
    </div>
    ${ex.idx + 1 < ex.qs.length ? `<button class="ghost" id="exam-submit">제출하기 (${answered}/${ex.qs.length} 풀음)</button>` : ''}`;

  const go = (i) => {
    ex.idx = i;
    renderExam();
    // 지문 문제끼리 넘어갈 때는 스크롤 유지, 아니면 맨 위로
    if (!q.passage || ex.qs[i].passage !== q.passage) window.scrollTo(0, 0);
  };
  $main.querySelector('.quit').onclick = () => {
    if (confirm('모의고사를 그만둘까요? 기록은 남지 않아요.')) {
      stopExam();
      render();
    }
  };
  $main.querySelectorAll('.choice').forEach((b) =>
    (b.onclick = () => {
      ex.picks[ex.idx] = Number(b.dataset.i);
      // 고르면 잠깐 표시하고 다음 문제로
      renderExam();
      if (ex.idx + 1 < ex.qs.length) setTimeout(() => state.exam === ex && !ex.done && go(ex.idx + 1), 250);
    })
  );
  $main.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => go(Number(b.dataset.go))));
  const $prev = document.getElementById('exam-prev');
  if ($prev) $prev.onclick = () => go(ex.idx - 1);
  const $next = document.getElementById('exam-next');
  if ($next) $next.onclick = () => go(ex.idx + 1);
  document.getElementById('exam-submit').onclick = () => {
    const left = ex.picks.filter((p) => p === null).length;
    if (confirm(left ? `안 푼 문제가 ${left}개 있어요. 제출할까요?` : '제출할까요?')) finishExam();
  };
}

function finishExam() {
  const ex = state.exam;
  clearInterval(examTimer);
  ex.done = true;
  ex.usedMs = Math.min(Date.now(), ex.endAt) - ex.startedAt;
  ex.score = ex.qs.filter((q, i) => ex.picks[i] === q.answer).length;
  // 단어 문제에서 틀린 건 오답노트에도 넣음
  ex.qs.forEach((q, i) => {
    if (!q.word) return;
    if (ex.picks[i] === q.answer) delete state.wrong[q.word.id];
    else state.wrong[q.word.id] = (state.wrong[q.word.id] || 0) + 1;
  });
  saveWrong();
  const history = store.get('examHistory', []);
  history.unshift({ level: ex.level, mini: ex.mini, score: ex.score, total: ex.qs.length, at: Date.now() });
  store.set('examHistory', history.slice(0, 30));
  ex.onlyWrong = false;
  render();
  window.scrollTo(0, 0);
}

// ---- 결과 ----
function renderExamResult() {
  const ex = state.exam;
  const pct = Math.round((ex.score / ex.qs.length) * 100);
  const byPart = Object.keys(PARTS).map((part) => {
    const list = ex.qs.map((q, i) => [q, i]).filter(([q]) => SECTIONS[q.sec].part === part);
    return { part, total: list.length, ok: list.filter(([q, i]) => ex.picks[i] === q.answer).length };
  });
  // JLPT 합격 기준을 단순화: 전체 60% 이상, 각 파트 30% 이상
  const pass = pct >= 60 && byPart.every((p) => !p.total || p.ok / p.total >= 0.3);
  const review = ex.qs
    .map((q, i) => [q, i])
    .filter(([q, i]) => !ex.onlyWrong || ex.picks[i] !== q.answer);

  $main.innerHTML = `
    <div class="result-card">
      <div class="score">${pct}점</div>
      <div class="sub">${ex.level} ${ex.mini ? '미니' : '실전'} 모의고사 · ${ex.qs.length}문제 중 ${ex.score}개 정답 · ${mmss(ex.usedMs)} 걸림</div>
      <div class="msg">${pass ? '합격권이에요 🎉' : '조금 더 힘내요 💪'}</div>
    </div>
    <ul class="exam-plan">${byPart
      .filter((p) => p.total)
      .map((p) => `<li><span>${PARTS[p.part]}</span><b>${p.ok}/${p.total} (${Math.round((p.ok / p.total) * 100)}%)</b></li>`)
      .join('')}</ul>
    <div class="seg" style="margin-top:16px">
      <button data-filter="all" class="${ex.onlyWrong ? '' : 'active'}">전체 문제</button>
      <button data-filter="wrong" class="${ex.onlyWrong ? 'active' : ''}">틀린 문제만 (${ex.qs.length - ex.score})</button>
    </div>
    <div class="exam-review">${review
      .map(([q, i]) => {
        const ok = ex.picks[i] === q.answer;
        const prevQ = ex.qs[i - 1];
        const showPassage = q.passage && (!prevQ || prevQ.passage !== q.passage || ex.onlyWrong);
        return `<div class="rv ${ok ? 'ok' : 'bad'}">
          <div class="rv-head">${i + 1}. ${PARTS[SECTIONS[q.sec].part]} <span class="jp">${SECTIONS[q.sec].title}</span> ${ok ? '⭕' : '❌'}</div>
          ${showPassage ? `<details class="passage jp"><summary>지문 보기</summary>${esc(q.passage.text)}<p class="ko">${esc(q.passage.ko || '')}</p></details>` : ''}
          <div class="exam-q jp">${q.prompt}</div>
          <ol class="rv-choices jp">${q.choices
            .map((c, j) => `<li class="${j === q.answer ? 'correct' : j === ex.picks[i] ? 'wrong' : ''}">${esc(c)}</li>`)
            .join('')}</ol>
          ${ex.picks[i] === null ? '<div class="rv-none">안 푼 문제</div>' : ''}
          <div class="rv-exp">${q.exp}</div>
        </div>`;
      })
      .join('')}</div>
    <button class="primary" id="exam-again">다시 보기 (새 문제)</button>
    <button class="ghost" id="exam-home">모의고사 처음으로</button>`;

  $main.querySelectorAll('[data-filter]').forEach((b) =>
    (b.onclick = () => {
      ex.onlyWrong = b.dataset.filter === 'wrong';
      renderExamResult();
    })
  );
  document.getElementById('exam-again').onclick = () => {
    state.exam = buildExam(ex.level, ex.mini);
    startExamTimer();
    render();
    window.scrollTo(0, 0);
  };
  document.getElementById('exam-home').onclick = () => {
    stopExam();
    render();
    window.scrollTo(0, 0);
  };
}

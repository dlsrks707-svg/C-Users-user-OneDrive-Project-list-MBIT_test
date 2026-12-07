/*
 * MBTI 정밀 테스트 - 화면 제어
 *  - 56개 핵심 문항 → (경계선 축이 있으면) 상황 판별 문항 → 결과
 *  - 응답은 매번 localStorage 에 저장되어 앱을 닫아도 이어서 할 수 있다.
 *  - 안드로이드 뒤로가기는 window.__mbtiHandleBack() 으로 문항을 되돌린다.
 */
(function () {
  'use strict';

  var DATA = window.MbtiData;
  var ENGINE = window.MbtiEngine;

  var STORE_SESSION = 'mbti_session_v1';
  var STORE_RESULT = 'mbti_result_v1';
  var ADVANCE_DELAY = 170;

  var RANK_NAMES = ['주기능', '보조기능', '3차기능', '열등기능'];

  var state = {
    screen: 'start',
    phase: 'core',      // 'core' | 'tie'
    idx: 0,
    core: {},
    tie: {},
    tiePlan: [],
    startedAt: null
  };

  var lock = false;
  var toastTimer = null;
  var els = {};

  /* ---------------- 저장소 ---------------- */
  function storeGet(key) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function storeSet(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  function storeRemove(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  }

  /* ---------------- 화면 전환 ---------------- */
  function show(name) {
    state.screen = name;
    ['start', 'quiz', 'tie', 'result'].forEach(function (key) {
      var el = document.getElementById('screen-' + key);
      if (el) el.classList.toggle('is-active', key === name);
    });
    try { window.scrollTo(0, 0); } catch (e) { /* 무시 */ }
  }

  function toast(message) {
    var el = els.toast;
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 1900);
  }

  /* ---------------- 시작 화면 ---------------- */
  function renderStart() {
    var session = loadSession();
    var last = storeGet(STORE_RESULT);

    var resumeBtn = els.btnResume;
    var lastBtn = els.btnLast;

    if (session && sessionHasProgress(session)) {
      resumeBtn.classList.remove('is-hidden');
      var total = session.phase === 'tie' ? (session.tiePlanLen || 3) : DATA.CORE_ITEMS.length;
      var done = session.idx;
      els.resumeMeta.textContent = '(' + done + ' / ' + total + ')';
    } else {
      resumeBtn.classList.add('is-hidden');
    }

    if (last && last.type) {
      lastBtn.classList.remove('is-hidden');
      els.lastMeta.textContent = last.type + ' · ' + (last.typeName || '');
    } else {
      lastBtn.classList.add('is-hidden');
    }
    show('start');
  }

  function sessionHasProgress(s) {
    if (!s || !s.core) return false;
    var count = Object.keys(s.core).length;
    return count > 0 || (s.phase === 'tie' && Object.keys(s.tie || {}).length > 0);
  }

  function loadSession() {
    var s = storeGet(STORE_SESSION);
    if (!s || s.v !== 1 || !s.core) return null;
    return s;
  }

  function saveSession() {
    storeSet(STORE_SESSION, {
      v: 1,
      phase: state.phase,
      idx: state.idx,
      core: state.core,
      tie: state.tie,
      tiePlanLen: state.tiePlan.length,
      startedAt: state.startedAt
    });
  }

  /* ---------------- 핵심 문항 ---------------- */
  function startNew() {
    state.phase = 'core';
    state.idx = 0;
    state.core = {};
    state.tie = {};
    state.tiePlan = [];
    state.startedAt = new Date().toISOString();
    saveSession();
    renderQuiz();
  }

  function resumeSession() {
    var s = loadSession();
    if (!s) { startNew(); return; }
    state.core = s.core || {};
    state.tie = s.tie || {};
    state.startedAt = s.startedAt || new Date().toISOString();
    var core = ENGINE.scoreCore(state.core);
    state.tiePlan = ENGINE.planTiebreakers(core.borderline);
    if (s.phase === 'tie' && state.tiePlan.length > 0) {
      state.phase = 'tie';
      state.idx = Math.min(s.idx || 0, state.tiePlan.length - 1);
      renderTie();
    } else {
      state.phase = 'core';
      var answered = Object.keys(state.core).length;
      state.idx = Math.min(answered, DATA.CORE_ITEMS.length - 1);
      renderQuiz();
    }
  }

  function renderQuiz() {
    var item = DATA.CORE_ITEMS[state.idx];
    if (!item) { finishCore(); return; }

    var total = DATA.CORE_ITEMS.length;
    var current = state.idx + 1;
    var pct = Math.round((state.idx / total) * 100);

    els.progressPhase.textContent = '핵심 문항';
    els.progressPhase.classList.remove('phase-chip-tie');
    els.progressCount.textContent = current + ' / ' + total;
    els.progressBar.style.width = pct + '%';
    els.progressBar.parentNode.setAttribute('aria-valuenow', String(pct));
    els.tieBanner.classList.add('is-hidden');

    var axis = axisByCode(item.axis);
    // 축의 양쪽 이름을 화면에 노출하면 응답이 편향될 수 있어 축 이름만 보여줍니다.
    els.questionAxis.textContent = axis ? axis.label : '';

    els.questionText.textContent = item.text;
    els.questionText.style.animation = 'none';
    // 애니메이션을 다시 재생합니다.
    void els.questionText.offsetWidth;
    els.questionText.style.animation = '';

    var value = state.core[item.id];
    markScale(value);
    els.btnPrev.classList.toggle('is-hidden', state.idx === 0);
    els.savedHint.textContent = current === 1 ? '응답은 자동으로 저장돼요' : '자동 저장됨';

    show('quiz');
  }

  function markScale(value) {
    var buttons = els.scale.querySelectorAll('.scale-btn');
    for (var i = 0; i < buttons.length; i += 1) {
      var b = buttons[i];
      var v = parseInt(b.getAttribute('data-value'), 10);
      b.classList.toggle('is-selected', v === value);
      b.setAttribute('aria-checked', v === value ? 'true' : 'false');
    }
  }

  function answerCore(value, immediate) {
    if (state.screen !== 'quiz' || lock) return;
    var item = DATA.CORE_ITEMS[state.idx];
    if (!item) return;
    state.core[item.id] = value;
    markScale(value);
    saveSession();

    if (immediate) { nextCore(); return; }
    lock = true;
    setTimeout(function () { lock = false; nextCore(); }, ADVANCE_DELAY);
  }

  function nextCore() {
    if (state.idx < DATA.CORE_ITEMS.length - 1) {
      state.idx += 1;
      saveSession();
      renderQuiz();
    } else {
      finishCore();
    }
  }

  function prevCore() {
    if (state.idx > 0) {
      state.idx -= 1;
      saveSession();
      renderQuiz();
    } else {
      saveSession();
      renderStart();
    }
  }

  /** 56문항이 끝났을 때: 경계선 축이 있으면 판별 문항으로 넘어간다. */
  function finishCore() {
    var core = ENGINE.scoreCore(state.core);
    state.tiePlan = ENGINE.planTiebreakers(core.borderline);
    state.tie = {};
    if (state.tiePlan.length > 0) {
      state.phase = 'tie';
      state.idx = 0;
      saveSession();
      renderTie();
    } else {
      state.phase = 'core';
      state.idx = DATA.CORE_ITEMS.length - 1;
      storeRemove(STORE_SESSION);
      showResult(ENGINE.buildResult(state.core, {}));
    }
  }

  /* ---------------- 판별 문항 ---------------- */
  function renderTie() {
    var item = state.tiePlan[state.idx];
    if (!item) { completeTie(); return; }

    var total = state.tiePlan.length;
    var current = state.idx + 1;
    var pct = Math.round((state.idx / total) * 100);

    els.tieCount.textContent = current + ' / ' + total;
    els.tieProgressBar.style.width = pct + '%';
    els.tieProgressBar.parentNode.setAttribute('aria-valuenow', String(pct));

    var axis = axisByCode(item.axis);
    els.tieAxis.textContent = '경계선 정밀 판별 · ' + (axis ? axis.label : item.axis) + ' 축';
    els.tieSituation.textContent = item.situation;

    els.tieOptions.innerHTML = '';
    [['A', item.a], ['B', item.b]].forEach(function (pair) {
      var key = pair[0];
      var opt = pair[1];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tie-btn';
      btn.setAttribute('data-key', key);
      var badge = document.createElement('span');
      badge.className = 'tie-key';
      badge.textContent = key;
      var label = document.createElement('span');
      label.textContent = opt.text;
      btn.appendChild(badge);
      btn.appendChild(label);
      btn.addEventListener('click', function () { answerTie(key, false); });
      if (state.tie[item.id] === key) btn.classList.add('is-selected');
      els.tieOptions.appendChild(btn);
    });

    els.btnTiePrev.classList.toggle('is-hidden', state.idx === 0);
    els.tieHint.textContent = state.idx === 0
      ? '핵심 문항에서 45~55%에 걸린 축을 더 정확히 보기 위한 상황 문항입니다'
      : '둘 중 더 가까운 쪽을 골라 주세요';
    show('tie');
  }

  function answerTie(key, immediate) {
    if (state.screen !== 'tie' || lock) return;
    var item = state.tiePlan[state.idx];
    if (!item) return;
    state.tie[item.id] = key;
    var buttons = els.tieOptions.querySelectorAll('.tie-btn');
    for (var i = 0; i < buttons.length; i += 1) {
      buttons[i].classList.toggle('is-selected', buttons[i].getAttribute('data-key') === key);
    }
    saveSession();

    var done = function () {
      if (state.idx < state.tiePlan.length - 1) {
        state.idx += 1;
        saveSession();
        renderTie();
      } else {
        completeTie();
      }
    };

    if (immediate) { done(); return; }
    lock = true;
    setTimeout(function () { lock = false; done(); }, ADVANCE_DELAY);
  }

  function prevTie() {
    if (state.idx > 0) {
      state.idx -= 1;
      saveSession();
      renderTie();
    } else {
      // 판별 문항 첫 문항에서 뒤로: 마지막 핵심 문항으로 돌아간다.
      state.phase = 'core';
      state.idx = DATA.CORE_ITEMS.length - 1;
      saveSession();
      renderQuiz();
    }
  }

  function completeTie() {
    var result = ENGINE.buildResult(state.core, state.tie);
    storeRemove(STORE_SESSION);
    state.phase = 'core';
    showResult(result);
  }

  /* ---------------- 결과 ---------------- */
  function buildSavedPayload(result) {
    return {
      v: 1,
      type: result.type,
      typeName: result.typeName,
      savedAt: new Date().toISOString(),
      result: result
    };
  }

  function showResult(result) {
    state.lastResult = result;
    if (result) storeSet(STORE_RESULT, buildSavedPayload(result));
    renderResult(result);
    show('result');
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function renderResult(result) {
    var body = els.resultBody;
    body.innerHTML = '';
    if (!result) {
      body.appendChild(el('p', 'summary-text', '저장된 결과가 없습니다.'));
      return;
    }

    /* 상단 히어로 */
    var hero = el('div', 'hero');
    var typeRow = el('div', 'hero-type');
    typeRow.appendChild(el('span', null, result.type));
    hero.appendChild(typeRow);
    hero.appendChild(el('p', 'hero-name', result.typeName));
    if (result.profile) hero.appendChild(el('p', 'hero-tag', result.profile.tagline));

    var meta = el('div', 'hero-meta');
    meta.appendChild(el('span', 'pill pill-accent', '정밀 진단'));
    if (result.tiebrokenAxes && result.tiebrokenAxes.length > 0) {
      meta.appendChild(el('span', 'pill pill-warn', '경계선 ' + result.tiebrokenAxes.length + '축 판별 완료'));
    }
    if (result.borderlineAxes && result.borderlineAxes.length > 0) {
      meta.appendChild(el('span', 'pill pill-warn', '경계선 유지 ' + result.borderlineAxes.length + '축'));
    }
    hero.appendChild(meta);
    body.appendChild(hero);

    /* 4축 비율 */
    var axisCard = el('div', 'card');
    var axisTitle = el('h3', 'card-title', '선호 비율');
    axisTitle.appendChild(el('span', 'card-sub', '45~55%는 경계선'));
    axisCard.appendChild(axisTitle);

    result.axes.forEach(function (a) {
      var row = el('div', 'axis-row');
      var head = el('div', 'axis-head');
      var label = el('span', 'axis-label');
      var strongLetter = a.letter;
      var strongPct = a.letter === a.pos ? a.posPercent : a.negPercent;
      var weakLetter = a.letter === a.pos ? a.neg : a.pos;
      var weakPct = a.letter === a.pos ? a.negPercent : a.posPercent;
      label.appendChild(el('span', 'axis-letter', strongLetter));
      label.appendChild(document.createTextNode(' ' + (a.letter === a.pos ? a.leftName : a.rightName)));
      head.appendChild(label);
      head.appendChild(el('span', 'axis-pct', strongLetter + ' ' + fmt(strongPct) + '% · ' + weakLetter + ' ' + fmt(weakPct) + '%'));
      row.appendChild(head);

      var bar = el('div', 'axis-bar');
      var fill = el('div', 'axis-fill');
      fill.style.width = clamp01(strongPct) + '%';
      bar.appendChild(fill);
      row.appendChild(bar);

      var foot = el('div', 'axis-foot');
      foot.appendChild(el('span', null, a.clarity.label + ' (' + a.label + ')'));
      if (a.tiebroken) foot.appendChild(el('span', 'tie-note', '· 판별 문항 반영'));
      if (a.borderline) foot.appendChild(el('span', 'borderline-note', '· 경계선'));
      row.appendChild(foot);

      axisCard.appendChild(row);
    });
    body.appendChild(axisCard);

    /* 인지기능 스택 */
    if (result.stack && result.stack.length) {
      var stackCard = el('div', 'card');
      var stackTitle = el('h3', 'card-title', '인지기능 스택');
      stackTitle.appendChild(el('span', 'card-sub', result.stack.join(' - ')));
      stackCard.appendChild(stackTitle);
      var list = el('div', 'stack-list');
      result.stack.forEach(function (code, i) {
        var f = DATA.FUNCTIONS[code];
        var row = el('div', 'stack-row');
        row.appendChild(el('span', 'stack-rank', i + 1));
        row.appendChild(el('span', 'stack-code', code));
        var desc = el('span', 'stack-desc', f.name + ' · ' + f.short);
        row.appendChild(desc);
        row.appendChild(el('span', 'stack-badge', RANK_NAMES[i] || ''));
        list.appendChild(row);
      });
      stackCard.appendChild(list);
      if (result.profile && result.profile.stackNote) {
        stackCard.appendChild(el('p', 'stack-note', result.profile.stackNote));
      }
      body.appendChild(stackCard);
    }

    /* 8개 기능 점수 */
    var funcCard = el('div', 'card');
    funcCard.appendChild(el('h3', 'card-title', '8개 인지기능 점수'));
    var funcList = el('div', 'func-list');
    var dom = result.stack && result.stack.length ? result.stack[0] : null;
    result.functions.forEach(function (f) {
      var row = el('div', 'func-row');
      row.appendChild(el('span', 'func-name', f.code));
      var track = el('div', 'func-track');
      var bar = el('div', 'func-bar' + (f.code === dom ? ' is-dom' : ''));
      bar.style.width = clamp01(f.percent) + '%';
      track.appendChild(bar);
      row.appendChild(track);
      row.appendChild(el('span', 'func-pct', fmt(f.percent) + '%'));
      funcList.appendChild(row);
    });
    funcCard.appendChild(funcList);
    funcCard.appendChild(el('p', 'stack-note',
      '점수는 각 기능을 묻는 7문항에 얼마나 동의했는지의 강도입니다. 위 스택은 유형 이론의 기능 위계를 따른 순서입니다.'));
    body.appendChild(funcCard);

    /* 성향 요약 */
    if (result.profile) {
      var p = result.profile;
      var sumCard = el('div', 'card');
      sumCard.appendChild(el('h3', 'card-title', '핵심 성향'));
      sumCard.appendChild(el('p', 'summary-text', p.summary));
      body.appendChild(sumCard);

      var goodCard = el('div', 'card');
      goodCard.appendChild(el('h3', 'card-title', '강점'));
      var ul = el('ul', 'bullet-list');
      p.strengths.forEach(function (s) { ul.appendChild(el('li', null, s)); });
      goodCard.appendChild(ul);
      body.appendChild(goodCard);

      var careCard = el('div', 'card');
      careCard.appendChild(el('h3', 'card-title', '주의할 점'));
      var ul2 = el('ul', 'bullet-list is-caution');
      p.cautions.forEach(function (s) { ul2.appendChild(el('li', null, s)); });
      careCard.appendChild(ul2);
      body.appendChild(careCard);

      var matchCard = el('div', 'card');
      matchCard.appendChild(el('h3', 'card-title', '잘 맞는 유형'));
      var matchRow = el('div', 'match-row');
      p.match.forEach(function (code) {
        var prof = DATA.PROFILES[code];
        matchRow.appendChild(el('span', 'match-chip', code + ' · ' + (prof ? prof.name : '')));
      });
      matchCard.appendChild(matchRow);
      matchCard.appendChild(el('p', 'match-note', p.matchNote));
      body.appendChild(matchCard);
    }

    var footNote = el('div', 'card');
    footNote.appendChild(el('p', 'match-note',
      '응답 ' + result.answered + '문항' + (result.tieAnswered ? ' + 판별 ' + result.tieAnswered + '문항' : '') +
      ' · MBTI 정밀 테스트 v' + ENGINE.VERSION +
      ' · 이 결과는 자기 이해를 돕기 위한 것이며 의학적 진단이 아닙니다.'));
    body.appendChild(footNote);
  }

  function clamp01(n) { return Math.max(0, Math.min(100, Number(n) || 0)); }
  function fmt(n) {
    var v = Math.round(Number(n) * 10) / 10;
    return (Math.abs(v - Math.round(v)) < 0.05) ? String(Math.round(v)) : v.toFixed(1);
  }

  function axisByCode(code) {
    for (var i = 0; i < DATA.AXES.length; i += 1) if (DATA.AXES[i].code === code) return DATA.AXES[i];
    return null;
  }

  /* ---------------- 공유 ---------------- */
  function shareResult() {
    var result = state.lastResult;
    if (!result) { toast('공유할 결과가 없습니다'); return; }
    var text = ENGINE.toShareText(result);
    if (window.navigator && typeof window.navigator.share === 'function') {
      try {
        window.navigator.share({ title: 'MBTI 정밀 테스트 결과', text: text }).catch(function () {
          copyText(text);
        });
        return;
      } catch (e) { /* 공유 실패 시 복사로 */ }
    }
    copyText(text);
  }

  function copyText(text) {
    var done = function () { toast('결과를 복사했어요'); };
    try {
      if (window.navigator && window.navigator.clipboard && typeof window.navigator.clipboard.writeText === 'function') {
        window.navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
        return;
      }
    } catch (e) { /* 아래 폴백 */ }
    fallbackCopy(text, done);
  }

  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    } catch (e) {
      toast('복사할 수 없어요. 길게 눌러 복사해 주세요');
    }
  }

  /* ---------------- 다시 하기 / 이전 결과 ---------------- */
  function restart() {
    state.core = {};
    state.tie = {};
    state.tiePlan = [];
    state.idx = 0;
    state.phase = 'core';
    state.startedAt = new Date().toISOString();
    saveSession();
    renderQuiz();
  }

  function showSavedResult() {
    var saved = storeGet(STORE_RESULT);
    if (saved && saved.result) { showResult(saved.result); }
    else if (saved && saved.type) {
      renderSavedShallow(saved);
      show('result');
    } else {
      toast('저장된 결과가 없습니다');
    }
  }

  function renderSavedShallow(saved) {
    els.resultBody.innerHTML = '';
    var hero = el('div', 'hero');
    hero.appendChild(el('div', 'hero-type', saved.type));
    hero.appendChild(el('p', 'hero-name', saved.typeName || ''));
    hero.appendChild(el('p', 'hero-tag', '이전에 저장된 결과입니다.'));
    els.resultBody.appendChild(hero);
  }

  /* ---------------- 뒤로 가기 ---------------- */
  function handleBack() {
    if (state.screen === 'result') { renderStart(); return true; }
    if (state.screen === 'tie') { prevTie(); return true; }
    if (state.screen === 'quiz') {
      if (state.idx > 0) { prevCore(); return true; }
      saveSession();
      renderStart();
      return true;
    }
    return false; // 시작 화면에서는 앱을 닫아도 된다
  }

  /* ---------------- 초기화 ---------------- */
  function init() {
    els = {
      btnStart: document.getElementById('btn-start'),
      btnResume: document.getElementById('btn-resume'),
      resumeMeta: document.getElementById('resume-meta'),
      btnLast: document.getElementById('btn-last'),
      lastMeta: document.getElementById('last-meta'),
      versionBadge: document.getElementById('version-badge'),

      progressPhase: document.getElementById('progress-phase'),
      progressCount: document.getElementById('progress-count'),
      progressBar: document.getElementById('progress-bar'),
      tieBanner: document.getElementById('tie-banner'),
      tieBannerText: document.getElementById('tie-banner-text'),
      questionAxis: document.getElementById('question-axis'),
      questionText: document.getElementById('question-text'),
      scale: document.getElementById('scale'),
      btnPrev: document.getElementById('btn-prev'),
      btnQuit: document.getElementById('btn-quit'),
      savedHint: document.getElementById('saved-hint'),

      tieCount: document.getElementById('tie-count'),
      tieProgressBar: document.getElementById('tie-progress-bar'),
      tieAxis: document.getElementById('tie-axis'),
      tieHint: document.getElementById('tie-hint'),
      tieSituation: document.getElementById('tie-situation'),
      tieOptions: document.getElementById('tie-options'),
      btnTiePrev: document.getElementById('btn-tie-prev'),
      btnTieQuit: document.getElementById('btn-tie-quit'),

      resultBody: document.getElementById('result-body'),
      btnShare: document.getElementById('btn-share'),
      btnShareTop: document.getElementById('btn-share-top'),
      btnRestart: document.getElementById('btn-restart'),
      btnResultHome: document.getElementById('btn-result-home'),
      toast: document.getElementById('toast')
    };

    if (els.versionBadge) els.versionBadge.textContent = 'v' + DATA.VERSION;

    // 5점 척도 버튼
    if (els.scale && els.scale.children.length === 0) {
      DATA.SCALE.forEach(function (s) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'scale-btn';
        btn.setAttribute('data-value', String(s.value));
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        var key = document.createElement('span');
        key.className = 'scale-key';
        key.textContent = String(s.value);
        var label = document.createElement('span');
        label.className = 'scale-label';
        label.textContent = s.label;
        btn.appendChild(key);
        btn.appendChild(label);
        btn.addEventListener('click', function () { answerCore(s.value, false); });
        els.scale.appendChild(btn);
      });
    }

    els.btnStart.addEventListener('click', startNew);
    els.btnResume.addEventListener('click', resumeSession);
    els.btnLast.addEventListener('click', showSavedResult);
    els.btnPrev.addEventListener('click', prevCore);
    els.btnQuit.addEventListener('click', function () { saveSession(); renderStart(); });
    els.btnTiePrev.addEventListener('click', prevTie);
    els.btnTieQuit.addEventListener('click', function () { saveSession(); renderStart(); });
    els.btnShare.addEventListener('click', shareResult);
    els.btnShareTop.addEventListener('click', shareResult);
    els.btnRestart.addEventListener('click', restart);
    els.btnResultHome.addEventListener('click', renderStart);

    renderStart();
  }

  /* 안드로이드 뒤로가기에서 호출 */
  window.__mbtiHandleBack = function () {
    try { return handleBack(); } catch (e) { return false; }
  };

  /* 테스트용 노출 (자동 진행 지연 없이 조작) */
  window.__mbtiTest = {
    state: state,
    answerCore: function (v) { answerCore(v, true); },
    answerTie: function (k) { answerTie(k, true); },
    back: handleBack,
    start: startNew,
    restart: restart,
    resume: resumeSession,
    showSaved: showSavedResult,
    result: function () { return state.lastResult; },
    reset: function () { storeRemove(STORE_SESSION); storeRemove(STORE_RESULT); }
  };

  if (document.getElementById('app')) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();

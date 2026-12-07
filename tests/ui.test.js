/*
 * MBTI 정밀 테스트 - 화면(UI) 동작 테스트 (jsdom)
 * 실행: node tests/ui.test.js
 */
'use strict';

var path = require('path');
var fs = require('fs');
var assert = require('assert');

var modulePaths = [
  path.join(__dirname, '..', 'node_modules'),
  '/workspace/.build/uitest/node_modules'
];
var JSDOM = null;
var jsdomModule = null;
for (var i = 0; i < modulePaths.length; i += 1) {
  try { jsdomModule = require(path.join(modulePaths[i], 'jsdom')); JSDOM = jsdomModule.JSDOM; break; } catch (e) { /* 다음 경로 */ }
}
if (!JSDOM) {
  console.error('jsdom 을 찾을 수 없습니다. npm i jsdom 후 다시 실행하세요.');
  process.exit(2);
}

// 기본은 안드로이드 앱 에셋. MBTI_ASSETS=docs 처럼 다른 사본을 지정해 같은 테스트를 돌릴 수 있다.
var ASSETS = process.env.MBTI_ASSETS
  ? path.resolve(__dirname, '..', process.env.MBTI_ASSETS)
  : path.join(__dirname, '..', 'app', 'src', 'main', 'assets');
console.log('asset dir: ' + ASSETS);
var HTML = fs.readFileSync(path.join(ASSETS, 'index.html'), 'utf8');
var DATA_SRC = fs.readFileSync(path.join(ASSETS, 'mbti-data.js'), 'utf8');
var ENGINE_SRC = fs.readFileSync(path.join(ASSETS, 'mbti-engine.js'), 'utf8');
var APP_SRC = fs.readFileSync(path.join(ASSETS, 'app.js'), 'utf8');
var DATA = require(path.join(ASSETS, 'mbti-data.js'));

var passed = 0;
var failed = 0;
var failures = [];
var queue = [];

function test(name, fn) { queue.push({ name: name, fn: fn }); }
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/** 새 앱 인스턴스를 띄운다. storage: 시작 시 넣어 둘 localStorage 값 */
function boot(storage) {
  var virtualConsole = new jsdomModule.VirtualConsole();
  virtualConsole.on('jsdomError', function () { /* scrollTo 미구현 등 무시 */ });
  var dom = new JSDOM(HTML, {
    url: 'https://appassets.androidplatform.net/assets/index.html?v=1.0.0',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole: virtualConsole
  });
  var win = dom.window;
  if (storage) {
    Object.keys(storage).forEach(function (k) { win.localStorage.setItem(k, storage[k]); });
  }
  win.eval(DATA_SRC);
  win.eval(ENGINE_SRC);
  win.eval(APP_SRC);
  return { dom: dom, win: win, doc: win.document, api: win.__mbtiTest };
}

function activeScreen(doc) {
  var names = ['start', 'quiz', 'tie', 'result'];
  for (var i = 0; i < names.length; i += 1) {
    var el = doc.getElementById('screen-' + names[i]);
    if (el && el.classList.contains('is-active')) return names[i];
  }
  return null;
}

function click(win, node) {
  var ev = new win.MouseEvent('click', { bubbles: true, cancelable: true });
  node.dispatchEvent(ev);
}

function allAnswered(win, value) {
  var api = win.__mbtiTest;
  api.start();
  for (var i = 0; i < DATA.CORE_ITEMS.length; i += 1) api.answerCore(value);
}

console.log('\n1. 시작 화면');
test('앱이 시작 화면으로 뜨고 버전 배지가 보인다', function () {
  var app = boot();
  assert.strictEqual(activeScreen(app.doc), 'start');
  assert.strictEqual(app.doc.getElementById('version-badge').textContent, 'v1.0.0');
});
test('처음 실행에는 이어하기/이전 결과 버튼이 숨겨져 있다', function () {
  var app = boot();
  assert.ok(app.doc.getElementById('btn-resume').classList.contains('is-hidden'));
  assert.ok(app.doc.getElementById('btn-last').classList.contains('is-hidden'));
});
test('5점 척도 버튼은 5개이고 라벨이 한국어다', function () {
  var app = boot();
  var buttons = app.doc.querySelectorAll('#scale .scale-btn');
  assert.strictEqual(buttons.length, 5);
  var labels = Array.prototype.map.call(buttons, function (b) { return b.textContent; });
  assert.deepStrictEqual(labels.map(function (t) { return t.slice(1); }),
    ['전혀 아니다', '아니다', '보통이다', '그렇다', '매우 그렇다']);
});

console.log('\n2. 문항 진행');
test('시작 버튼을 누르면 첫 문항이 뜬다', function () {
  var app = boot();
  click(app.win, app.doc.getElementById('btn-start'));
  assert.strictEqual(activeScreen(app.doc), 'quiz');
  assert.strictEqual(app.doc.getElementById('progress-count').textContent, '1 / 56');
  assert.strictEqual(app.doc.getElementById('question-text').textContent, DATA.CORE_ITEMS[0].text);
});
test('응답하면 다음 문항으로 넘어가고 진행 표시가 갱신된다', async function () {
  var app = boot();
  click(app.win, app.doc.getElementById('btn-start'));
  click(app.win, app.doc.querySelector('#scale .scale-btn[data-value="3"]'));
  await wait(300);
  assert.strictEqual(app.api.state.idx, 1);
  assert.strictEqual(app.doc.getElementById('progress-count').textContent, '2 / 56');
});
test('이전 문항 버튼으로 되돌아가면 이전 응답이 표시된다', function () {
  var app = boot();
  app.api.start();
  app.api.answerCore(5);
  app.api.answerCore(2);
  click(app.win, app.doc.getElementById('btn-prev'));
  assert.strictEqual(app.api.state.idx, 1);
  var selected = app.doc.querySelector('#scale .scale-btn.is-selected');
  assert.ok(selected, '선택 표시가 있어야 한다');
  assert.strictEqual(selected.getAttribute('data-value'), '2');
});
test('첫 문항에서는 이전 버튼이 숨겨진다', function () {
  var app = boot();
  app.api.start();
  assert.ok(app.doc.getElementById('btn-prev').classList.contains('is-hidden'));
});
test('56문항을 모두 답하면 결과 화면이 나온다(경계선 없음)', function () {
  var app = boot();
  app.api.start();
  // E/N/T/J 쪽으로 확실히 답한다
  DATA.CORE_ITEMS.forEach(function (item) {
    var agreeIsPos = item.dir === 1;
    app.api.answerCore(agreeIsPos ? 5 : 1);
  });
  assert.strictEqual(activeScreen(app.doc), 'result');
  assert.strictEqual(app.api.result().type, 'ENTJ');
  assert.ok(app.doc.querySelector('.hero-type'), '유형 표시');
});
test('중간에 답한 내용이 localStorage 세션으로 저장된다', function () {
  var app = boot();
  app.api.start();
  app.api.answerCore(4);
  app.api.answerCore(2);
  var saved = JSON.parse(app.win.localStorage.getItem('mbti_session_v1'));
  assert.strictEqual(saved.v, 1);
  assert.strictEqual(Object.keys(saved.core).length, 2);
  assert.strictEqual(saved.idx, 2);
});

console.log('\n3. 경계선 판별 흐름');
test('모두 "보통이다"면 판별 문항 화면으로 넘어간다', function () {
  var app = boot();
  allAnswered(app.win, 3);
  assert.strictEqual(activeScreen(app.doc), 'tie');
  assert.strictEqual(app.api.state.tiePlan.length, 12);
  assert.strictEqual(app.doc.getElementById('tie-count').textContent, '1 / 12');
});
test('판별 화면에 A/B 선택지 두 개가 보인다', function () {
  var app = boot();
  allAnswered(app.win, 3);
  var buttons = app.doc.querySelectorAll('#tie-options .tie-btn');
  assert.strictEqual(buttons.length, 2);
  assert.strictEqual(buttons[0].getAttribute('data-key'), 'A');
  assert.strictEqual(buttons[1].getAttribute('data-key'), 'B');
});
test('판별 문항을 모두 답하면 결과 화면이 나온다', function () {
  var app = boot();
  allAnswered(app.win, 3);
  for (var i = 0; i < 12; i += 1) app.api.answerTie('A');
  assert.strictEqual(activeScreen(app.doc), 'result');
  var r = app.api.result();
  assert.strictEqual(r.tieAnswered, 12);
  assert.ok(r.type.length === 4);
});
test('판별 문항 화면의 뒤로가기는 이전 판별 문항으로 간다', function () {
  var app = boot();
  allAnswered(app.win, 3);
  app.api.answerTie('A');
  app.api.back();
  assert.strictEqual(activeScreen(app.doc), 'tie');
  assert.strictEqual(app.api.state.idx, 0);
});
test('판별 첫 문항에서 뒤로 가면 마지막 핵심 문항으로 돌아간다', function () {
  var app = boot();
  allAnswered(app.win, 3);
  app.api.back();
  assert.strictEqual(activeScreen(app.doc), 'quiz');
  assert.strictEqual(app.api.state.idx, 55);
});
test('판별 단계에서 중단하면 경계선 축은 기존 점수대로 남는다', function () {
  var app = boot();
  allAnswered(app.win, 3);
  app.api.answerTie('A');
  // 앱을 다시 열어 이어하기
  var storage = { 'mbti_session_v1': app.win.localStorage.getItem('mbti_session_v1') };
  var app2 = boot(storage);
  click(app2.win, app2.doc.getElementById('btn-resume'));
  assert.strictEqual(activeScreen(app2.doc), 'tie');
  assert.strictEqual(app2.api.state.idx, 1);
});

console.log('\n4. 결과 화면');
test('결과에 4축 비율, 인지기능 스택, 강점 3, 주의 2, 궁합이 모두 표시된다', function () {
  var app = boot();
  app.api.start();
  DATA.CORE_ITEMS.forEach(function (item) { app.api.answerCore(item.dir === 1 ? 5 : 1); });
  var doc = app.doc;
  assert.strictEqual(doc.querySelectorAll('.axis-row').length, 4);
  assert.strictEqual(doc.querySelectorAll('.stack-row').length, 4);
  assert.strictEqual(doc.querySelectorAll('.func-row').length, 8);
  var bullets = doc.querySelectorAll('.bullet-list');
  assert.strictEqual(bullets.length, 2);
  assert.strictEqual(bullets[0].querySelectorAll('li').length, 3);
  assert.strictEqual(bullets[1].querySelectorAll('li').length, 2);
  assert.strictEqual(doc.querySelectorAll('.match-chip').length, 2);
  assert.ok(doc.querySelector('.hero-type').textContent.indexOf('ENTJ') >= 0);
});
test('경계선 축에는 배지가 붙고, 판별을 마치면 안내가 표시된다', function () {
  var app = boot();
  allAnswered(app.win, 3);
  for (var i = 0; i < 12; i += 1) app.api.answerTie('A');
  var doc = app.doc;
  assert.ok(doc.querySelectorAll('.tie-note').length >= 1);
  var pills = Array.prototype.map.call(doc.querySelectorAll('.pill'), function (p) { return p.textContent; });
  assert.ok(pills.some(function (t) { return t.indexOf('판별 완료') >= 0; }), pills.join(','));
});
test('결과를 저장해 두고 이전 결과 보기로 다시 열 수 있다', function () {
  var app = boot();
  app.api.start();
  DATA.CORE_ITEMS.forEach(function (item) { app.api.answerCore(item.dir === 1 ? 5 : 1); });
  var saved = JSON.parse(app.win.localStorage.getItem('mbti_result_v1'));
  assert.strictEqual(saved.type, 'ENTJ');
  assert.ok(saved.savedAt);
  assert.strictEqual(app.win.localStorage.getItem('mbti_session_v1'), null, '완료 후 세션은 지운다');

  var app2 = boot({ 'mbti_result_v1': JSON.stringify(saved) });
  assert.ok(!app2.doc.getElementById('btn-last').classList.contains('is-hidden'));
  click(app2.win, app2.doc.getElementById('btn-last'));
  assert.strictEqual(activeScreen(app2.doc), 'result');
  assert.ok(app2.doc.querySelector('.hero-type').textContent.indexOf('ENTJ') >= 0);
});
test('다시 테스트하기를 누르면 1번 문항부터 새로 시작한다', function () {
  var app = boot();
  app.api.start();
  DATA.CORE_ITEMS.forEach(function (item) { app.api.answerCore(item.dir === 1 ? 5 : 1); });
  click(app.win, app.doc.getElementById('btn-restart'));
  assert.strictEqual(activeScreen(app.doc), 'quiz');
  assert.strictEqual(app.api.state.idx, 0);
  assert.strictEqual(Object.keys(app.api.state.core).length, 0);
});

console.log('\n5. 이어하기와 뒤로가기');
test('중간에 닫아도 이어하기로 같은 문항에서 이어진다', function () {
  var app = boot();
  app.api.start();
  for (var i = 0; i < 5; i += 1) app.api.answerCore(4);
  var storage = { 'mbti_session_v1': app.win.localStorage.getItem('mbti_session_v1') };
  var app2 = boot(storage);
  assert.ok(!app2.doc.getElementById('btn-resume').classList.contains('is-hidden'));
  click(app2.win, app2.doc.getElementById('btn-resume'));
  assert.strictEqual(activeScreen(app2.doc), 'quiz');
  assert.strictEqual(app2.api.state.idx, 5);
  assert.strictEqual(app2.doc.getElementById('progress-count').textContent, '6 / 56');
});
test('뒤로가기: 문항 → 이전 문항, 첫 문항 → 시작 화면', function () {
  var app = boot();
  app.api.start();
  app.api.answerCore(3);
  assert.strictEqual(app.api.back(), true);
  assert.strictEqual(app.api.state.idx, 0);
  assert.strictEqual(app.api.back(), true);
  assert.strictEqual(activeScreen(app.doc), 'start');
  assert.strictEqual(app.api.back(), false, '시작 화면에서는 앱이 닫히도록 false');
});
test('뒤로가기: 결과 화면 → 시작 화면', function () {
  var app = boot();
  app.api.start();
  DATA.CORE_ITEMS.forEach(function (item) { app.api.answerCore(item.dir === 1 ? 5 : 1); });
  assert.strictEqual(app.api.back(), true);
  assert.strictEqual(activeScreen(app.doc), 'start');
});
test('뒤로가기 처리 함수가 전역으로 노출돼 있다', function () {
  var app = boot();
  assert.strictEqual(typeof app.win.__mbtiHandleBack, 'function');
  assert.strictEqual(app.win.__mbtiHandleBack(), false);
});

console.log('\n----------------------------------------');
(async function run() {
  for (var i = 0; i < queue.length; i += 1) {
    var t = queue[i];
    try {
      await t.fn();
      passed += 1;
      console.log('  ok   ' + t.name);
    } catch (err) {
      failed += 1;
      failures.push({ name: t.name, err: err });
      console.log('  FAIL ' + t.name + '\n       ' + (err && err.message));
    }
  }
  console.log('\n----------------------------------------');
  console.log('통과 ' + passed + ' / 실패 ' + failed + ' (총 ' + (passed + failed) + ')');
  if (failed > 0) {
    failures.forEach(function (f) { console.log('\n[' + f.name + ']'); console.log(f.err && f.err.stack); });
    process.exit(1);
  }
})();

/*
 * MBTI 정밀 테스트 - PWA 설치 안내 동작 테스트 (jsdom)
 * 실행: node tests/pwa-ui.test.js
 *
 * docs/index.html + pwa.js 를 띄워 beforeinstallprompt / standalone / 닫기 동작을 확인한다.
 */
'use strict';

var path = require('path');
var fs = require('fs');
var assert = require('assert');

var modulePaths = [
  path.join(__dirname, '..', 'node_modules'),
  '/workspace/.build/uitest/node_modules'
];
var jsdomModule = null;
for (var m = 0; m < modulePaths.length; m += 1) {
  try { jsdomModule = require(path.join(modulePaths[m], 'jsdom')); break; } catch (e) { /* 다음 경로 */ }
}
if (!jsdomModule) {
  console.error('jsdom 을 찾을 수 없습니다. npm i jsdom 후 다시 실행하세요.');
  process.exit(2);
}
var JSDOM = jsdomModule.JSDOM;

var DOCS = path.join(__dirname, '..', 'docs');
var HTML = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
var DATA_SRC = fs.readFileSync(path.join(DOCS, 'mbti-data.js'), 'utf8');
var ENGINE_SRC = fs.readFileSync(path.join(DOCS, 'mbti-engine.js'), 'utf8');
var APP_SRC = fs.readFileSync(path.join(DOCS, 'app.js'), 'utf8');
var PWA_SRC = fs.readFileSync(path.join(DOCS, 'pwa.js'), 'utf8');
var DATA = require(path.join(DOCS, 'mbti-data.js'));

var passed = 0;
var failed = 0;
var failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  ok   ' + name);
  } catch (err) {
    failed += 1;
    failures.push({ name: name, err: err });
    console.log('  FAIL ' + name + '\n       ' + (err && err.message));
  }
}

/**
 * docs 앱을 띄운다.
 * opts.standalone: display-mode standalone 으로 보이게 한다
 * opts.dismissed: 이전에 설치 안내를 닫은 상태
 */
function boot(opts) {
  opts = opts || {};
  var vc = new jsdomModule.VirtualConsole();
  vc.on('jsdomError', function () { /* jsdom 미구현 API 무시 */ });
  var dom = new JSDOM(HTML, {
    url: 'https://dlsrks707-svg.github.io/C-Users-user-OneDrive-Project-list-MBIT_test/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole: vc
  });
  var win = dom.window;

  // standalone 감지 스텁
  var origMatchMedia = win.matchMedia;
  win.matchMedia = function (query) {
    if (/display-mode/.test(query)) {
      return {
        matches: !!opts.standalone && /standalone/.test(query),
        media: query,
        addEventListener: function () {},
        removeEventListener: function () {},
        addListener: function () {},
        removeListener: function () {}
      };
    }
    return origMatchMedia.call(win, query);
  };

  if (opts.dismissed) win.localStorage.setItem('mbti_install_dismissed_v1', String(Date.now()));

  win.eval(DATA_SRC);
  win.eval(ENGINE_SRC);
  win.eval(APP_SRC);
  win.eval(PWA_SRC);
  // jsdom 은 readyState 가 'loading' 인 채로 남으므로 실제 브라우저처럼 DOMContentLoaded 를 보낸다
  if (win.document.readyState === 'loading') {
    win.document.dispatchEvent(new win.Event('DOMContentLoaded', { bubbles: true }));
  }
  return { dom: dom, win: win, doc: win.document };
}

function bannerHidden(app) {
  return app.doc.getElementById('install-banner').classList.contains('is-hidden');
}

function fireInstallPrompt(app) {
  var ev = new app.win.Event('beforeinstallprompt', { cancelable: true });
  var called = 0;
  ev.prompt = function () { called += 1; };
  ev.userChoice = Promise.resolve({ outcome: 'accepted' });
  app.doc.defaultView.dispatchEvent(ev);
  return function () { return called; };
}

console.log('\n1. 버전 표시');
test('버전 배지가 "v1.0.0 PWA" 로 표시된다', function () {
  var app = boot();
  assert.strictEqual(app.doc.getElementById('version-badge').textContent, 'v' + DATA.VERSION + ' PWA');
});

console.log('\n2. 설치 안내 배너');
test('처음에는 배너가 숨겨져 있다', function () {
  var app = boot();
  assert.ok(bannerHidden(app));
});

test('beforeinstallprompt 가 오면 배너가 뜬다', function () {
  var app = boot();
  fireInstallPrompt(app);
  assert.ok(!bannerHidden(app), '배너가 보이지 않음');
  assert.strictEqual(app.doc.getElementById('install-title').textContent, '홈 화면에 앱으로 설치');
});

test('설치 버튼을 누르면 저장된 프롬프트를 호출한다', function () {
  var app = boot();
  var calls = fireInstallPrompt(app);
  var btn = app.doc.getElementById('btn-install');
  btn.dispatchEvent(new app.win.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.strictEqual(calls(), 1, 'prompt() 호출 횟수');
});

test('이미 standalone 으로 실행 중이면 배너를 띄우지 않는다', function () {
  var app = boot({ standalone: true });
  fireInstallPrompt(app);
  assert.ok(bannerHidden(app), 'standalone 인데 배너가 보임');
});

test('닫기를 누르면 배너가 숨고 다시 띄우지 않는다', function () {
  var app = boot();
  fireInstallPrompt(app);
  var close = app.doc.getElementById('btn-install-close');
  close.dispatchEvent(new app.win.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.ok(bannerHidden(app), '닫은 뒤에도 배너가 보임');
  assert.ok(app.win.localStorage.getItem('mbti_install_dismissed_v1'), '닫힘 상태가 저장되지 않음');
});

test('최근에 닫았으면 새로 열어도 배너가 뜨지 않는다', function () {
  var app = boot({ dismissed: true });
  fireInstallPrompt(app);
  assert.ok(bannerHidden(app), '닫힘 상태를 무시함');
});

console.log('\n3. 앱 동작 회귀');
test('pwa.js 가 붙어도 시작 버튼으로 첫 문항이 뜬다', function () {
  var app = boot();
  app.doc.getElementById('btn-start')
    .dispatchEvent(new app.win.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.ok(app.doc.getElementById('screen-quiz').classList.contains('is-active'));
  assert.strictEqual(app.doc.getElementById('progress-count').textContent, '1 / 56');
});

console.log('\n----------------------------------------');
console.log('통과 ' + passed + ' / 실패 ' + failed + ' (총 ' + (passed + failed) + ')');
if (failed) {
  failures.forEach(function (f) { console.log('\n[' + f.name + ']\n' + (f.err && f.err.stack)); });
  process.exit(1);
}

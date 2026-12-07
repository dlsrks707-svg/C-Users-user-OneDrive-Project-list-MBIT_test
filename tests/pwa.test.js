/*
 * MBTI 정밀 테스트 - PWA(docs/) 정적 검증 테스트
 * 실행: node tests/pwa.test.js
 *
 * manifest / Service Worker / 아이콘 / index.html 연결이 실제로 맞는지,
 * 앱 셸 목록의 파일이 전부 존재하는지 외부 라이브러리 없이 확인한다.
 */
'use strict';

var path = require('path');
var fs = require('fs');
var assert = require('assert');

var ROOT = path.join(__dirname, '..');
var DOCS = path.join(ROOT, 'docs');
var ASSETS = path.join(ROOT, 'app', 'src', 'main', 'assets');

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
function group(name) { console.log('\n' + name); }
function read(rel) { return fs.readFileSync(path.join(DOCS, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(DOCS, rel)); }

/** PNG IHDR 에서 (width, height) 를 읽는다 (라이브러리 없이) */
function pngSize(file) {
  var buf = fs.readFileSync(file);
  var sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (var i = 0; i < sig.length; i += 1) {
    assert.strictEqual(buf[i], sig[i], 'PNG 시그니처가 아님: ' + file);
  }
  assert.strictEqual(buf.toString('ascii', 12, 16), 'IHDR', 'IHDR 청크가 없음');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

var MANIFEST = null;
try { MANIFEST = JSON.parse(read('manifest.webmanifest')); } catch (e) { MANIFEST = null; }

/* ---------------- manifest ---------------- */
group('manifest.webmanifest');

test('manifest.webmanifest 가 유효한 JSON 이다', function () {
  assert.ok(MANIFEST, 'JSON 파싱 실패');
});

test('name / short_name 이 지정돼 있다', function () {
  assert.strictEqual(MANIFEST.name, 'MBTI 정밀 테스트');
  assert.strictEqual(MANIFEST.short_name, 'MBTI 테스트');
  assert.ok(MANIFEST.short_name.length <= 12, 'short_name 이 너무 길다');
});

test('start_url 과 scope 가 ./ 이다', function () {
  assert.strictEqual(MANIFEST.start_url, './');
  assert.strictEqual(MANIFEST.scope, './');
});

test('display 가 standalone 이다', function () {
  assert.strictEqual(MANIFEST.display, 'standalone');
});

test('theme_color / background_color 가 앱 테마색이다', function () {
  assert.ok(/^#10132b$/i.test(MANIFEST.theme_color), 'theme_color: ' + MANIFEST.theme_color);
  assert.ok(/^#0d1026$/i.test(MANIFEST.background_color), 'background_color: ' + MANIFEST.background_color);
});

test('192 / 512 아이콘이 등록돼 있다', function () {
  var sizes = MANIFEST.icons.map(function (i) { return i.sizes; });
  assert.ok(sizes.indexOf('192x192') >= 0, '192x192 없음');
  assert.ok(sizes.indexOf('512x512') >= 0, '512x512 없음');
});

test('512 아이콘에 purpose any maskable 이 있다', function () {
  var big = MANIFEST.icons.filter(function (i) { return i.sizes === '512x512'; })[0];
  assert.ok(big, '512 아이콘 없음');
  assert.ok(String(big.purpose).split(/\s+/).indexOf('maskable') >= 0, 'maskable 아님: ' + big.purpose);
});

test('manifest 아이콘 경로가 실제 파일로 존재하고 크기가 맞다', function () {
  MANIFEST.icons.forEach(function (icon) {
    var file = path.join(DOCS, icon.src);
    assert.ok(fs.existsSync(file), '아이콘 파일 없음: ' + icon.src);
    var size = pngSize(file);
    var want = icon.sizes.split('x').map(Number);
    assert.strictEqual(size.width, want[0], icon.src + ' 너비');
    assert.strictEqual(size.height, want[1], icon.src + ' 높이');
    assert.strictEqual(icon.type, 'image/png', icon.src + ' type');
  });
});

/* ---------------- 아이콘 ---------------- */
group('아이콘');

test('icons/icon-192.png 가 192x192 PNG 다', function () {
  var s = pngSize(path.join(DOCS, 'icons', 'icon-192.png'));
  assert.deepStrictEqual(s, { width: 192, height: 192 });
});

test('icons/icon-512.png 가 512x512 PNG 다', function () {
  var s = pngSize(path.join(DOCS, 'icons', 'icon-512.png'));
  assert.deepStrictEqual(s, { width: 512, height: 512 });
});

test('apple-touch-icon 이 180x180 PNG 다', function () {
  var s = pngSize(path.join(DOCS, 'icons', 'apple-touch-icon.png'));
  assert.deepStrictEqual(s, { width: 180, height: 180 });
});

test('아이콘 파일 크기가 비어 있지 않다(깨진 파일 아님)', function () {
  ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].forEach(function (name) {
    var st = fs.statSync(path.join(DOCS, 'icons', name));
    assert.ok(st.size > 2000, name + ' 파일이 너무 작다: ' + st.size + ' bytes');
  });
});

/* ---------------- Service Worker ---------------- */
group('sw.js');

test('sw.js 가 존재한다', function () {
  assert.ok(exists('sw.js'), 'docs/sw.js 없음');
});

test('install / activate / fetch 를 처리한다', function () {
  var src = read('sw.js');
  assert.ok(/addEventListener\(\s*'install'/.test(src), 'install 핸들러 없음');
  assert.ok(/addEventListener\(\s*'activate'/.test(src), 'activate 핸들러 없음');
  assert.ok(/addEventListener\(\s*'fetch'/.test(src), 'fetch 핸들러 없음');
  assert.ok(/caches\.keys\(\)/.test(src), '이전 캐시 정리 코드 없음');
  assert.ok(/caches\.delete/.test(src), 'caches.delete 없음');
});

test('앱 셸 프리캐시 목록이 빠짐없이 들어 있다', function () {
  var src = read('sw.js');
  var required = [
    './index.html', './style.css', './mbti-data.js',
    './mbti-engine.js', './app.js', './pwa.js',
    './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'
  ];
  required.forEach(function (url) {
    assert.ok(src.indexOf("'" + url + "'") >= 0, '프리캐시 목록에 없음: ' + url);
  });
});

test('프리캐시 목록의 모든 파일이 docs/ 안에 있다', function () {
  var src = read('sw.js');
  var m = src.match(/var APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(m, 'APP_SHELL 배열을 찾지 못함');
  var urls = m[1].match(/'([^']+)'/g).map(function (s) { return s.slice(1, -1); });
  assert.ok(urls.length >= 9, '항목이 너무 적다: ' + urls.length);
  urls.forEach(function (url) {
    if (url === './') return;
    assert.ok(exists(url.replace(/^\.\//, '')), '파일 없음: ' + url);
  });
});

/* ---------------- index.html 연결 ---------------- */
group('index.html 연결');

test('manifest / theme-color / apple-touch-icon 이 연결돼 있다', function () {
  var html = read('index.html');
  assert.ok(/<link rel="manifest" href="manifest\.webmanifest"\s*\/?>/.test(html), 'manifest 링크 없음');
  assert.ok(/<meta name="theme-color" content="#[0-9a-fA-F]{6}"\s*\/?>/.test(html), 'theme-color 없음');
  assert.ok(/<link rel="apple-touch-icon" href="[^"]+"/.test(html), 'apple-touch-icon 없음');
});

test('app.js 와 pwa.js 를 순서대로 불러온다', function () {
  var html = read('index.html');
  var a = html.indexOf('src="app.js"');
  var p = html.indexOf('src="pwa.js"');
  assert.ok(a >= 0, 'app.js 없음');
  assert.ok(p > a, 'pwa.js 가 app.js 뒤에 있지 않음');
});

test('설치 안내 배너 요소가 시작 화면에 있다', function () {
  var html = read('index.html');
  var start = html.slice(html.indexOf('id="screen-start"'), html.indexOf('id="screen-quiz"'));
  assert.ok(/id="install-banner"/.test(start), 'install-banner 가 시작 화면에 없음');
  assert.ok(/id="install-banner"[^>]*class="[^"]*is-hidden/.test(start) ||
    /class="[^"]*is-hidden[^"]*"[^>]*id="install-banner"/.test(start), '기본 숨김 상태가 아님');
  assert.ok(/id="btn-install"/.test(start), '설치 버튼 없음');
});

test('외부(다른 도메인) 리소스를 불러오지 않는다 (오프라인 실행)', function () {
  var html = read('index.html');
  var refs = [];
  html.replace(/(?:src|href)="([^"#]+)"/g, function (_, url) { refs.push(url); return _; });
  refs.forEach(function (url) {
    assert.ok(!/^https?:\/\//.test(url) && !/^\/\//.test(url), '외부 리소스: ' + url);
  });
});

/* ---------------- pwa.js ---------------- */
group('pwa.js');

test('beforeinstallprompt 와 standalone 감지를 다룬다', function () {
  var src = read('pwa.js');
  assert.ok(/beforeinstallprompt/.test(src), 'beforeinstallprompt 없음');
  assert.ok(/display-mode: standalone/.test(src), 'standalone 감지 없음');
  assert.ok(/serviceWorker\.register\(\s*'\.\/sw\.js'/.test(src), 'sw.js 등록 없음');
  assert.ok(/userChoice|\.prompt\(\)/.test(src), '설치 프롬프트 호출 없음');
});

test('file:// 등 http(s) 가 아닌 곳에서는 SW 를 등록하지 않는다', function () {
  var src = read('pwa.js');
  assert.ok(/protocol/.test(src) && /'https:'/.test(src), '프로토콜 가드 없음');
});

/* ---------------- 앱 셸 동기화 ---------------- */
group('앱 셸 동기화');

test('docs/ 의 앱 파일이 app/src/main/assets/ 와 같다', function () {
  ['app.js', 'mbti-data.js', 'mbti-engine.js', 'style.css'].forEach(function (name) {
    var a = fs.readFileSync(path.join(ASSETS, name));
    var d = fs.readFileSync(path.join(DOCS, name));
    assert.ok(a.equals(d), '내용이 다름: ' + name + ' (동기화 필요)');
  });
});

test('docs/ 에 앱 셸 파일이 빠짐없이 있다', function () {
  ['index.html', 'style.css', 'mbti-data.js', 'mbti-engine.js', 'app.js',
    'pwa.js', 'sw.js', 'manifest.webmanifest'].forEach(function (name) {
    assert.ok(exists(name), '없음: ' + name);
  });
});

test('버전 표기가 앱 데이터 버전과 맞는다', function () {
  var DATA = require(path.join(DOCS, 'mbti-data.js'));
  assert.ok(/^\d+\.\d+\.\d+$/.test(DATA.VERSION), 'VERSION 형식: ' + DATA.VERSION);
  var sw = read('sw.js');
  assert.ok(sw.indexOf("var VERSION = '" + DATA.VERSION + "'") >= 0,
    'sw.js 캐시 버전이 앱 버전과 다름');
  var html = read('index.html');
  assert.ok(html.indexOf('v' + DATA.VERSION) >= 0, 'index.html 버전 배지 없음');
});

/* ---------------- 결과 ---------------- */
console.log('\n----------------------------------------');
console.log('통과 ' + passed + ' / 실패 ' + failed + ' (총 ' + (passed + failed) + ')');
if (failed) {
  failures.forEach(function (f) {
    console.log('\n[' + f.name + ']\n' + (f.err && f.err.stack));
  });
  process.exit(1);
}

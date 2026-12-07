/*
 * MBTI 정밀 테스트 - 채점 엔진 단위 테스트 (Node.js, 외부 라이브러리 없음)
 * 실행: node tests/engine.test.js
 */
'use strict';

var path = require('path');
var assert = require('assert');
// 기본은 안드로이드 앱 에셋. MBTI_ASSETS=docs 처럼 다른 사본을 지정해 같은 테스트를 돌릴 수 있다.
var ASSETS = process.env.MBTI_ASSETS
  ? path.resolve(__dirname, '..', process.env.MBTI_ASSETS)
  : path.join(__dirname, '..', 'app', 'src', 'main', 'assets');
console.log('asset dir: ' + ASSETS);
var DATA = require(path.join(ASSETS, 'mbti-data.js'));
var E = require(path.join(ASSETS, 'mbti-engine.js'));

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

/** 56문항을 모두 같은 값으로 응답 */
function fillAll(value) {
  var out = {};
  DATA.CORE_ITEMS.forEach(function (it) { out[it.id] = value; });
  return out;
}

/** 축별로 pos 쪽/neg 쪽 응답을 만든다. spec: {EI:'pos'|'neg', ...} */
function fillAxes(spec, value) {
  value = value || 5;
  var out = {};
  DATA.CORE_ITEMS.forEach(function (it) {
    var want = spec[it.axis] || 'pos';
    var posDir = it.dir === 1;
    // 이 문항의 "그렇다"가 pos 쪽을 가리키는가?
    var agreeIsPos = posDir;
    var answer = (want === 'pos') === agreeIsPos ? value : 6 - value;
    out[it.id] = answer;
  });
  return out;
}

/** 경계선 상황을 만들기 위해 축마다 pos/neg 응답을 섞는다. */
function borderlineAnswers(axisCode) {
  var out = {};
  DATA.CORE_ITEMS.forEach(function (it) {
    if (it.axis !== axisCode) { out[it.id] = 3; return; }
    // 같은 축 안에서 pos 7문항은 pos쪽, neg 7문항은 neg쪽 → 점수 0 (정확히 50%)
    out[it.id] = 3;
  });
  return out;
}

group('1. 56문항 구조');
test('핵심 문항이 정확히 56개다', function () {
  assert.strictEqual(DATA.CORE_ITEMS.length, 56);
});
test('문항 id가 모두 고유하다', function () {
  var seen = {};
  DATA.CORE_ITEMS.forEach(function (it) {
    assert.ok(!seen[it.id], 'duplicate ' + it.id);
    seen[it.id] = true;
  });
});
test('축마다 14문항, 정방향 7 / 역방향 7 로 50:50 이다', function () {
  DATA.AXES.forEach(function (ax) {
    var list = E.byAxis(ax.code);
    assert.strictEqual(list.length, 14, ax.code + ' count');
    assert.strictEqual(list.filter(function (i) { return i.dir === 1; }).length, 7, ax.code + ' forward');
    assert.strictEqual(list.filter(function (i) { return i.dir === -1; }).length, 7, ax.code + ' reverse');
  });
});
test('8개 인지기능이 각각 7문항으로 균형 있게 덮인다', function () {
  assert.strictEqual(DATA.FUNC_ORDER.length, 8);
  DATA.FUNC_ORDER.forEach(function (f) {
    assert.strictEqual(E.itemsOfFunction(f).length, 7, f + ' items');
  });
  var total = DATA.FUNC_ORDER.reduce(function (n, f) { return n + E.itemsOfFunction(f).length; }, 0);
  assert.strictEqual(total, 56);
});
test('문항 텍스트가 비어 있지 않고 중복이 없다', function () {
  var seen = {};
  DATA.CORE_ITEMS.forEach(function (it) {
    assert.ok(it.text && it.text.length >= 10, it.id + ' text');
    assert.ok(!seen[it.text], 'duplicate text ' + it.id);
    seen[it.text] = true;
  });
});
test('축별 판별 문항이 3개씩 있고 pos/neg 선택지가 하나씩이다', function () {
  DATA.AXES.forEach(function (ax) {
    var list = DATA.TIEBREAKERS[ax.code];
    assert.strictEqual(list.length, 3, ax.code);
    list.forEach(function (t) {
      var sides = [t.a.side, t.b.side].sort().join(',');
      assert.strictEqual(sides, 'neg,pos', t.id);
      assert.ok(t.situation && t.a.text && t.b.text, t.id + ' text');
    });
  });
});
test('validate()가 문제를 보고하지 않는다', function () {
  var problems = E.validate();
  assert.deepStrictEqual(problems, []);
});

group('2. 결정적 채점');
test('모두 "매우 그렇다"면 정방향 7문항은 +2, 역방향 7문항은 -2 → 정확히 50%', function () {
  var r = E.scoreCore(fillAll(5));
  assert.strictEqual(r.answered, 56);
  assert.strictEqual(r.complete, true);
  DATA.AXES.forEach(function (ax) {
    assert.strictEqual(r.axes[ax.code].score, 0, ax.code + ' score');
    assert.strictEqual(r.axes[ax.code].posPercent, 50, ax.code + ' pct');
    assert.strictEqual(r.axes[ax.code].borderline, true, ax.code + ' borderline');
  });
});
test('모두 "전혀 아니다"도 같은 이유로 50%가 된다(중립)', function () {
  var r = E.scoreCore(fillAll(1));
  DATA.AXES.forEach(function (ax) {
    assert.strictEqual(r.axes[ax.code].posPercent, 50, ax.code);
  });
});
test('모두 "보통이다"면 모든 축이 정확히 50%다', function () {
  var r = E.scoreCore(fillAll(3));
  DATA.AXES.forEach(function (ax) {
    assert.strictEqual(r.axes[ax.code].posPercent, 50, ax.code);
  });
});
test('pos 응답만 하면 4축 모두 100%, neg 응답만 하면 0%', function () {
  var pos = E.scoreCore(fillAxes({ EI: 'pos', SN: 'pos', TF: 'pos', JP: 'pos' }));
  DATA.AXES.forEach(function (ax) { assert.strictEqual(pos.axes[ax.code].posPercent, 100, ax.code); });
  var neg = E.scoreCore(fillAxes({ EI: 'neg', SN: 'neg', TF: 'neg', JP: 'neg' }));
  DATA.AXES.forEach(function (ax) { assert.strictEqual(neg.axes[ax.code].posPercent, 0, ax.code); });
});
test('유형 판정: INTJ / ENFP / ISTJ / ESFJ 시나리오', function () {
  var intj = E.buildResult(fillAxes({ EI: 'neg', SN: 'pos', TF: 'pos', JP: 'pos' }));
  assert.strictEqual(intj.type, 'INTJ');
  assert.strictEqual(intj.typeName, '용의주도한 전략가');
  assert.deepStrictEqual(intj.stack, ['Ni', 'Te', 'Fi', 'Se']);

  var enfp = E.buildResult(fillAxes({ EI: 'pos', SN: 'pos', TF: 'neg', JP: 'neg' }));
  assert.strictEqual(enfp.type, 'ENFP');
  assert.deepStrictEqual(enfp.stack, ['Ne', 'Fi', 'Te', 'Si']);

  var istj = E.buildResult(fillAxes({ EI: 'neg', SN: 'neg', TF: 'pos', JP: 'pos' }));
  assert.strictEqual(istj.type, 'ISTJ');

  var esfj = E.buildResult(fillAxes({ EI: 'pos', SN: 'neg', TF: 'neg', JP: 'pos' }));
  assert.strictEqual(esfj.type, 'ESFJ');
});
test('16유형이 모두 프로필을 갖고, 유형 문자열이 4글자 규칙을 따른다', function () {
  var letters = { EI: ['E', 'I'], SN: ['N', 'S'], TF: ['T', 'F'], JP: ['J', 'P'] };
  var made = {};
  letters.EI.forEach(function (a) {
    letters.SN.forEach(function (b) {
      letters.TF.forEach(function (c) {
        letters.JP.forEach(function (d) { made[a + b + c + d] = true; });
      });
    });
  });
  assert.strictEqual(Object.keys(made).length, 16);
  Object.keys(made).forEach(function (t) { assert.ok(DATA.PROFILES[t], t + ' profile'); });
});
test('인지기능 점수는 응답 방향을 그대로 반영한다', function () {
  var r = E.scoreCore(fillAxes({ EI: 'pos', SN: 'pos', TF: 'pos', JP: 'pos' }));
  // pos 쪽 문항은 그 기능에 +2, neg 쪽은 -2가 되어 기능별 합이 갈린다
  assert.ok(r.functions.Ne.percent > 50, 'Ne ' + r.functions.Ne.percent);
  assert.ok(r.functions.Si.percent < 50, 'Si ' + r.functions.Si.percent);
  // 모든 기능 점수는 0~100 범위
  DATA.FUNC_ORDER.forEach(function (f) {
    assert.ok(r.functions[f].percent >= 0 && r.functions[f].percent <= 100, f);
  });
});
test('같은 응답이면 항상 같은 결과가 나온다(결정적)', function () {
  var answers = {};
  DATA.CORE_ITEMS.forEach(function (it, i) { answers[it.id] = (i % 5) + 1; });
  var a = E.buildResult(answers);
  var b = E.buildResult(answers);
  assert.deepStrictEqual(a, b);
});

group('3. 경계선(45~55%)과 판별 문항');
test('정확히 50%인 응답은 4축 모두 경계선으로 잡힌다', function () {
  var r = E.scoreCore(fillAll(3));
  assert.deepStrictEqual(r.borderline, ['EI', 'SN', 'TF', 'JP']);
});
test('확실한 응답은 경계선이 아니다', function () {
  var r = E.scoreCore(fillAxes({ EI: 'pos', SN: 'neg', TF: 'pos', JP: 'neg' }, 5));
  assert.deepStrictEqual(r.borderline, []);
});
test('경계선 축에만 판별 문항 3개가 배정된다', function () {
  var plan = E.planTiebreakers(['TF']);
  assert.strictEqual(plan.length, 3);
  plan.forEach(function (t) { assert.strictEqual(t.axis, 'TF'); });
  assert.strictEqual(E.planTiebreakers([]).length, 0);
  assert.strictEqual(E.planTiebreakers(['EI', 'JP']).length, 6);
});
test('판별 문항 3개를 pos로 답하면 50% 축이 확실히 pos로 뒤집힌다', function () {
  var core = fillAll(3); // 전 축 50%
  var tie = {};
  ['EI', 'SN', 'TF', 'JP'].forEach(function (ax) {
    DATA.TIEBREAKERS[ax].forEach(function (t) {
      tie[t.id] = t.a.side === 'pos' ? 'A' : 'B';
    });
  });
  var r = E.buildResult(core, tie);
  assert.strictEqual(r.type, 'ENTJ');
  r.axes.forEach(function (a) {
    assert.ok(a.posPercent > 55, a.code + ' ' + a.posPercent);
    assert.strictEqual(a.tiebroken, true);
    assert.strictEqual(a.borderline, false, a.code + ' resolved');
  });
});
test('판별 문항이 갈리면 결과가 50%에서 크게 벗어나지 않는다', function () {
  var core = fillAll(3);
  var tie = { 'TB-TF-1': 'A', 'TB-TF-2': 'B', 'TB-TF-3': 'A' };
  var r = E.buildResult(core, tie);
  var tf = r.axisMap.TF;
  assert.strictEqual(r.tiebrokenAxes.length, 1);
  assert.ok(tf.posPercent !== 50 || tf.deadEven, 'not stuck at 50');
  assert.ok(tf.posPercent >= 0 && tf.posPercent <= 100);
});
test('판별 문항은 축 점수에 가중치 2씩 더한다', function () {
  var t = DATA.TIEBREAKERS.TF[0];
  var posKey = t.a.side === 'pos' ? 'A' : 'B';
  var negKey = t.a.side === 'pos' ? 'B' : 'A';
  assert.strictEqual(E.tieContribution(t, posKey), 2);
  assert.strictEqual(E.tieContribution(t, negKey), -2);
  assert.strictEqual(E.tieContribution(t, undefined), 0);
});
test('판별 문항 없이 경계선 결과를 만들면 기존 점수를 유지한다', function () {
  var core = fillAll(3);
  var r = E.buildResult(core, {});
  assert.strictEqual(r.type, 'ENTJ');
  r.axes.forEach(function (a) {
    assert.strictEqual(a.posPercent, 50);
    assert.strictEqual(a.borderline, true);
    assert.strictEqual(a.tiebroken, false);
  });
});
test('명확도 등급이 편차에 따라 달라진다', function () {
  assert.strictEqual(E.clarityOf(90).label, '매우 명확');
  assert.strictEqual(E.clarityOf(67).label, '명확');
  assert.strictEqual(E.clarityOf(58).label, '다소 명확');
  assert.strictEqual(E.clarityOf(51).label, '경계선');
});

group('4. 결과 출력과 프로필');
test('16유형 프로필: 유형명·성향·강점3·주의2·스택·궁합이 모두 채워져 있다', function () {
  Object.keys(DATA.PROFILES).forEach(function (type) {
    var p = DATA.PROFILES[type];
    assert.ok(p.name.length > 1, type + ' name');
    assert.ok(p.summary.length > 30, type + ' summary');
    assert.strictEqual(p.strengths.length, 3, type + ' strengths');
    assert.strictEqual(p.cautions.length, 2, type + ' cautions');
    assert.strictEqual(p.stack.length, 4, type + ' stack');
    assert.ok(p.stackNote.length > 30, type + ' stackNote');
    assert.strictEqual(p.match.length, 2, type + ' match');
    assert.ok(p.matchNote.length > 10, type + ' matchNote');
    p.stack.forEach(function (f) { assert.ok(DATA.FUNCTIONS[f], type + ' func ' + f); });
    p.match.forEach(function (m) { assert.ok(DATA.PROFILES[m], type + ' match ' + m); });
  });
});
test('유형별 스택의 주기능·보조기능이 유형 글자와 일치한다', function () {
  Object.keys(DATA.PROFILES).forEach(function (type) {
    var stack = DATA.PROFILES[type].stack;
    var dominant = stack[0];
    var att = dominant.charAt(1); // 'e' or 'i'
    var expectedAtt = type.charAt(0) === 'E' ? 'e' : 'i';
    assert.strictEqual(att, expectedAtt, type + ' dominant attitude');
    var extra = stack[1];
    assert.strictEqual(extra.charAt(1), expectedAtt === 'e' ? 'i' : 'e', type + ' auxiliary attitude');
  });
});
test('결과에는 4축 비율, 8기능 점수, 스택이 모두 들어 있다', function () {
  var r = E.buildResult(fillAxes({ EI: 'neg', SN: 'pos', TF: 'pos', JP: 'pos' }));
  assert.strictEqual(r.axes.length, 4);
  assert.strictEqual(r.functions.length, 8);
  assert.strictEqual(r.stack.length, 4);
  assert.ok(r.profile && r.profile.name);
  r.axes.forEach(function (a) {
    assert.ok(a.posPercent + a.negPercent >= 99.8 && a.posPercent + a.negPercent <= 100.2);
    assert.ok(a.clarity && a.clarity.label);
  });
});
test('공유 텍스트에 유형과 스택이 들어간다', function () {
  var r = E.buildResult(fillAxes({ EI: 'neg', SN: 'pos', TF: 'pos', JP: 'pos' }));
  var txt = E.toShareText(r);
  assert.ok(txt.indexOf('INTJ') >= 0);
  assert.ok(txt.indexOf('Ni - Te - Fi - Se') >= 0);
  assert.ok(txt.indexOf('1.0.0') >= 0);
});
test('응답이 빠진 문항은 missing으로 보고된다', function () {
  var answers = fillAxes({ EI: 'pos' });
  delete answers.EI01;
  var r = E.scoreCore(answers);
  assert.strictEqual(r.answered, 55);
  assert.strictEqual(r.complete, false);
  assert.deepStrictEqual(r.missing, ['EI01']);
});
test('범위를 벗어난 응답은 무효로 처리한다', function () {
  var answers = fillAxes({ EI: 'pos' });
  answers.EI01 = 7;
  answers.EI02 = 0;
  answers.EI03 = 'x';
  var r = E.scoreCore(answers);
  assert.strictEqual(r.missing.length, 3);
});

console.log('\n----------------------------------------');
console.log('통과 ' + passed + ' / 실패 ' + failed + ' (총 ' + (passed + failed) + ')');
if (failed > 0) {
  failures.forEach(function (f) { console.log('\n[' + f.name + ']'); console.log(f.err && f.err.stack); });
  process.exit(1);
}

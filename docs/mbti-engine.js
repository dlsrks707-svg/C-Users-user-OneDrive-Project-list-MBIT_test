/*
 * MBTI 정밀 테스트 - 채점 엔진 (순수 자바스크립트)
 *
 * 점수 규칙
 *  - 5점 리커트 응답 v(1~5)는 raw = v - 3 (-2 ~ +2)로 바꾼다.
 *  - 각 문항은 축 하나에 속하고, dir = +1 이면 "그렇다"가 축의 pos 글자,
 *    dir = -1 이면 neg 글자를 가리킨다. 축 점수 += dir * raw.
 *  - 축마다 14문항이므로 축 점수 범위는 -28 ~ +28, pos 비율 = (점수+28)/56*100.
 *  - 8개 인지기능은 각 7문항의 raw 합이다(그 문항이 그 기능을 지지하는 방향으로 쓰였으므로).
 *  - 45%~55% 경계선 축에는 축별 상황 판별 문항 3개를 더 묻고, 선택마다 가중치 2를 준다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./mbti-data.js'));
  } else {
    root.MbtiEngine = factory(root.MbtiData);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (DATA) {
  'use strict';

  var ITEMS_PER_AXIS = 14;
  var MAX_AXIS = 28;          // 14문항 × 최대 2
  var MAX_FUNC = 14;          // 7문항 × 최대 2
  var TIE_WEIGHT = 2;         // 판별 문항 1개 = 핵심 문항 2개만큼
  var TIE_PER_AXIS = 3;
  var BORDERLINE_LOW = 45;
  var BORDERLINE_HIGH = 55;

  function clamp(n, lo, hi) { return n < lo ? lo : (n > hi ? hi : n); }
  function round1(n) { return Math.round(n * 10) / 10; }

  function byAxis(axisCode) {
    return DATA.CORE_ITEMS.filter(function (it) { return it.axis === axisCode; });
  }

  function itemsOfFunction(func) {
    return DATA.CORE_ITEMS.filter(function (it) { return it.func === func; });
  }

  /** 축/정역/기능 배분이 설계대로인지 확인한다(테스트와 런타임 자가 점검에 사용). */
  function validate() {
    var problems = [];
    var ids = Object.create(null);
    DATA.CORE_ITEMS.forEach(function (it) {
      if (ids[it.id]) problems.push('duplicate id: ' + it.id);
      ids[it.id] = true;
    });
    if (DATA.CORE_ITEMS.length !== 56) problems.push('core items != 56');

    DATA.AXES.forEach(function (ax) {
      var list = byAxis(ax.code);
      if (list.length !== ITEMS_PER_AXIS) problems.push(ax.code + ' items != 14');
      var fwd = list.filter(function (it) { return it.dir === 1; }).length;
      var rev = list.filter(function (it) { return it.dir === -1; }).length;
      if (fwd !== 7 || rev !== 7) problems.push(ax.code + ' forward/reverse != 7/7');
      var tb = DATA.TIEBREAKERS[ax.code] || [];
      if (tb.length !== TIE_PER_AXIS) problems.push(ax.code + ' tie-breakers != 3');
      tb.forEach(function (t) {
        var sides = [t.a.side, t.b.side].sort().join(',');
        if (sides !== 'neg,pos') problems.push(t.id + ' must offer one pos and one neg option');
      });
    });

    DATA.FUNC_ORDER.forEach(function (f) {
      if (itemsOfFunction(f).length !== 7) problems.push(f + ' items != 7');
    });

    Object.keys(DATA.PROFILES).forEach(function (type) {
      var p = DATA.PROFILES[type];
      if (type.length !== 4) problems.push('bad type key ' + type);
      if (!p.name || !p.summary) problems.push(type + ' missing name/summary');
      if (!p.strengths || p.strengths.length !== 3) problems.push(type + ' strengths != 3');
      if (!p.cautions || p.cautions.length !== 2) problems.push(type + ' cautions != 2');
      if (!p.stack || p.stack.length !== 4) problems.push(type + ' stack != 4');
      if (!p.match || p.match.length !== 2) problems.push(type + ' match != 2');
      if (p.stack && p.stack.join('-').split('-').some(function (f) { return DATA.FUNC_ORDER.indexOf(f) < 0; })) {
        problems.push(type + ' unknown function in stack');
      }
      if (p.match) {
        p.match.forEach(function (m) { if (!DATA.PROFILES[m]) problems.push(type + ' match unknown ' + m); });
      }
    });
    if (Object.keys(DATA.PROFILES).length !== 16) problems.push('profiles != 16');
    return problems;
  }

  /** 핵심 56문항 채점 */
  function scoreCore(answers) {
    answers = answers || {};
    var axisScore = {};
    DATA.AXES.forEach(function (ax) { axisScore[ax.code] = 0; });

    var funcScore = {};
    DATA.FUNC_ORDER.forEach(function (f) { funcScore[f] = 0; });

    var answered = 0;
    var missing = [];

    DATA.CORE_ITEMS.forEach(function (it) {
      var v = answers[it.id];
      var n = typeof v === 'string' ? parseInt(v, 10) : v;
      var valid = typeof n === 'number' && n === n && n >= 1 && n <= 5 && Math.floor(n) === n;
      if (!valid) { missing.push(it.id); return; }
      answered += 1;
      var raw = n - 3;
      axisScore[it.axis] += it.dir * raw;
      funcScore[it.func] += raw;
    });

    var axes = {};
    var borderline = [];
    DATA.AXES.forEach(function (ax) {
      var score = axisScore[ax.code];
      var pct = round1((score + MAX_AXIS) / (MAX_AXIS * 2) * 100);
      var isBorder = pct >= BORDERLINE_LOW && pct <= BORDERLINE_HIGH;
      if (isBorder) borderline.push(ax.code);
      axes[ax.code] = {
        code: ax.code,
        pos: ax.pos,
        neg: ax.neg,
        posPercent: pct,
        negPercent: round1(100 - pct),
        score: score,
        maxScore: MAX_AXIS,
        borderline: isBorder
      };
    });

    var functions = {};
    DATA.FUNC_ORDER.forEach(function (f) {
      var s = funcScore[f];
      functions[f] = {
        code: f,
        score: s,
        percent: round1((s + MAX_FUNC) / (MAX_FUNC * 2) * 100),
        name: DATA.FUNCTIONS[f].name,
        short: DATA.FUNCTIONS[f].short,
        desc: DATA.FUNCTIONS[f].desc
      };
    });

    return {
      answered: answered,
      total: DATA.CORE_ITEMS.length,
      complete: answered === DATA.CORE_ITEMS.length,
      missing: missing,
      axes: axes,
      functions: functions,
      borderline: borderline
    };
  }

  /** 경계선 축에 대해 물어야 할 상황 판별 문항을 순서대로 모은다. */
  function planTiebreakers(borderlineAxes) {
    var plan = [];
    (borderlineAxes || []).forEach(function (code) {
      var list = DATA.TIEBREAKERS[code] || [];
      list.forEach(function (t) { plan.push(t); });
    });
    return plan;
  }

  /** 판별 문항 응답이 축 점수에 더하는 값 */
  function tieContribution(item, answer) {
    if (!answer) return 0;
    var opt = answer === 'A' ? item.a : (answer === 'B' ? item.b : null);
    if (!opt) return 0;
    return opt.side === 'pos' ? TIE_WEIGHT : -TIE_WEIGHT;
  }

  function clarityOf(pct) {
    var gap = Math.abs(pct - 50);
    if (gap >= 30) return { key: 'very_clear', label: '매우 명확', gap: round1(gap) };
    if (gap >= 15) return { key: 'clear', label: '명확', gap: round1(gap) };
    if (gap >= 5) return { key: 'leaning', label: '다소 명확', gap: round1(gap) };
    return { key: 'borderline', label: '경계선', gap: round1(gap) };
  }

  /**
   * 최종 결과 계산
   * @param {object} answers  핵심 문항 응답 {문항id: 1~5}
   * @param {object} tieAnswers 판별 문항 응답 {문항id: 'A'|'B'}
   */
  function buildResult(answers, tieAnswers) {
    answers = answers || {};
    tieAnswers = tieAnswers || {};

    var core = scoreCore(answers);
    var axes = {};
    var typeLetters = [];

    DATA.AXES.forEach(function (ax) {
      var base = core.axes[ax.code];
      var plan = DATA.TIEBREAKERS[ax.code] || [];
      var used = plan.filter(function (t) { return tieAnswers[t.id] === 'A' || tieAnswers[t.id] === 'B'; });
      var tieSum = 0;
      used.forEach(function (t) { tieSum += tieContribution(t, tieAnswers[t.id]); });

      var maxTotal = MAX_AXIS + used.length * TIE_WEIGHT;
      var total = base.score + tieSum;
      var pct = round1((clamp(total, -maxTotal, maxTotal) + maxTotal) / (maxTotal * 2) * 100);

      var letter = total > 0 ? ax.pos : (total < 0 ? ax.neg : ax.pos);
      if (base.borderline && used.length === 0) {
        // 판별 문항을 묻지 못한 경우(중단)에도 편향 없이 기존 점수를 유지한다.
        letter = base.score > 0 ? ax.pos : (base.score < 0 ? ax.neg : ax.pos);
        pct = base.posPercent;
      }

      typeLetters.push(letter);
      axes[ax.code] = {
        code: ax.code,
        pos: ax.pos,
        neg: ax.neg,
        leftName: ax.left,
        rightName: ax.right,
        label: ax.label,
        posPercent: pct,
        negPercent: round1(100 - pct),
        letter: letter,
        score: Math.round(total * 10) / 10,
        maxScore: maxTotal,
        borderline: pct >= BORDERLINE_LOW && pct <= BORDERLINE_HIGH,
        tiebroken: used.length > 0,
        tieCount: used.length,
        corePercent: base.posPercent,
        deadEven: total === 0,
        clarity: clarityOf(pct)
      };
    });

    var type = typeLetters.join('');
    var profile = DATA.PROFILES[type] || null;

    var funcs = DATA.FUNC_ORDER.map(function (f) { return core.functions[f]; })
      .sort(function (a, b) { return b.score - a.score; });

    var order = ['EI', 'SN', 'TF', 'JP'];
    var stacked = order.map(function (code) { return axes[code]; });

    return {
      type: type,
      typeName: profile ? profile.name : type,
      profile: profile,
      axes: stacked,
      axisMap: axes,
      functions: funcs,
      stack: profile ? profile.stack.slice() : [],
      clarity: clarityOf(axes.EI.posPercent),
      answered: core.answered,
      tieAnswered: Object.keys(tieAnswers).length,
      borderlineAxes: stacked.filter(function (a) { return a.borderline; }).map(function (a) { return a.code; }),
      tiebrokenAxes: stacked.filter(function (a) { return a.tiebroken; }).map(function (a) { return a.code; }),
      completedAt: null
    };
  }

  /** 결과를 공유/복사하기 좋은 텍스트로 만든다. */
  function toShareText(result) {
    if (!result) return '';
    var lines = [];
    lines.push('[MBTI 정밀 테스트] ' + result.type + ' · ' + result.typeName);
    result.axes.forEach(function (a) {
      var strong = a.letter === a.pos ? a.pos : a.neg;
      var strongPct = a.letter === a.pos ? a.posPercent : a.negPercent;
      var weakPct = a.letter === a.pos ? a.negPercent : a.posPercent;
      lines.push(a.pos + ' ' + (a.letter === a.pos ? strongPct : weakPct) + '% / ' +
        a.neg + ' ' + (a.letter === a.neg ? strongPct : weakPct) + '%');
    });
    if (result.stack && result.stack.length) {
      lines.push('인지기능 스택: ' + result.stack.join(' - '));
    }
    lines.push('');
    lines.push('MBTI 정밀 테스트 v' + DATA.VERSION);
    return lines.join('\n');
  }

  return {
    VERSION: DATA.VERSION,
    ITEMS_PER_AXIS: ITEMS_PER_AXIS,
    MAX_AXIS: MAX_AXIS,
    TIE_WEIGHT: TIE_WEIGHT,
    BORDERLINE_LOW: BORDERLINE_LOW,
    BORDERLINE_HIGH: BORDERLINE_HIGH,
    validate: validate,
    scoreCore: scoreCore,
    planTiebreakers: planTiebreakers,
    tieContribution: tieContribution,
    clarityOf: clarityOf,
    buildResult: buildResult,
    toShareText: toShareText,
    itemsOfFunction: itemsOfFunction,
    byAxis: byAxis
  };
});

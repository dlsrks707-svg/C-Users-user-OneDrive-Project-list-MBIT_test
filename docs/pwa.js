/*
 * MBTI 정밀 테스트 - PWA 부가 스크립트 (v1.0.0 PWA)
 *  - Service Worker 등록 (오프라인 실행 / 자동 업데이트)
 *  - Chrome 의 beforeinstallprompt 를 잡아 "홈 화면에 앱으로 설치" 안내 표시
 *  - 이미 설치되어 standalone 으로 실행 중이면 안내를 숨김
 *  - iOS Safari 는 설치 프롬프트가 없어 "공유 → 홈 화면에 추가" 안내로 대체
 *
 * 앱 본체(app.js)는 안드로이드 WebView 와 똑같이 두고, 웹에만 필요한 동작을 여기에 모았다.
 * 이 파일이 없거나 실패해도 테스트·앱 동작에는 영향이 없다.
 */
(function () {
  'use strict';

  var STORE_DISMISS = 'mbti_install_dismissed_v1';
  var DISMISS_DAYS = 14;
  var deferredPrompt = null;

  function $(id) { return document.getElementById(id); }

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return true;
      if (window.matchMedia && window.matchMedia('(display-mode: minimal-ui)').matches) return true;
    } catch (e) { /* 무시 */ }
    return !!(window.navigator && window.navigator.standalone === true);
  }

  function isIOS() {
    var ua = window.navigator && window.navigator.userAgent ? window.navigator.userAgent : '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    // iPadOS 13+ 는 데스크톱 UA 로 오지만 터치가 있다
    return /Macintosh/.test(ua) && !!(window.navigator && window.navigator.maxTouchPoints > 1);
  }

  function storeGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function storeSet(key, value) {
    try { window.localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }

  function recentlyDismissed() {
    var raw = storeGet(STORE_DISMISS);
    if (!raw) return false;
    var at = parseInt(raw, 10);
    if (!isFinite(at)) return false;
    return (Date.now() - at) < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  }

  function banner() { return $('install-banner'); }

  function showBanner(mode) {
    var el = banner();
    if (!el || isStandalone() || recentlyDismissed()) return;
    var hint = $('install-hint');
    var btn = $('btn-install');
    var title = $('install-title');

    if (mode === 'ios') {
      if (title) title.textContent = '홈 화면에 추가';
      if (hint) hint.textContent = 'Safari 하단 공유 버튼 → "홈 화면에 추가"를 누르면 앱처럼 열려요.';
      if (btn) btn.classList.add('is-hidden');
    } else if (mode === 'prompt') {
      if (title) title.textContent = '홈 화면에 앱으로 설치';
      if (hint) hint.textContent = '오프라인에서도 열리고, 주소창 없이 전체 화면으로 실행돼요.';
      if (btn) btn.classList.remove('is-hidden');
    } else {
      if (title) title.textContent = '홈 화면에 앱으로 설치';
      if (hint) hint.textContent = '브라우저 메뉴 → "앱 설치" 또는 "홈 화면에 추가"로 앱처럼 쓸 수 있어요.';
      if (btn) btn.classList.add('is-hidden');
    }
    el.classList.remove('is-hidden');
  }

  function hideBanner() {
    var el = banner();
    if (el) el.classList.add('is-hidden');
  }

  function install() {
    if (!deferredPrompt) return;
    var promptEvent = deferredPrompt;
    deferredPrompt = null;
    try {
      promptEvent.prompt();
      var choice = promptEvent.userChoice;
      if (choice && typeof choice.then === 'function') {
        choice.then(function (result) {
          if (result && result.outcome === 'accepted') storeSet(STORE_DISMISS, String(Date.now()));
          hideBanner();
        }).catch(function () { hideBanner(); });
      } else {
        hideBanner();
      }
    } catch (e) {
      hideBanner();
    }
  }

  /* ---------------- Service Worker ---------------- */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    var proto = window.location.protocol;
    // file:// (로컬 파일 열기) 나 blob: 에서는 등록하지 않는다
    if (proto !== 'http:' && proto !== 'https:') return;

    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {
        /* 등록 실패(사생활 보호 모드 등)는 조용히 넘어간다 */
      });
    });
  }

  /* ---------------- 초기화 ---------------- */
  function init() {
    // 버전 배지에 PWA 표시 (app.js 가 먼저 'v1.0.0' 을 넣는다)
    var badge = $('version-badge');
    if (badge) {
      var ver = (window.MbtiData && window.MbtiData.VERSION) ? window.MbtiData.VERSION : '1.0.0';
      badge.textContent = 'v' + ver + ' PWA';
    }

    var btnInstall = $('btn-install');
    var btnClose = $('btn-install-close');
    if (btnInstall) btnInstall.addEventListener('click', function (e) { e.preventDefault(); install(); });
    if (btnClose) btnClose.addEventListener('click', function (e) {
      e.preventDefault();
      storeSet(STORE_DISMISS, String(Date.now()));
      hideBanner();
    });

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
      showBanner('prompt');
    });

    window.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      storeSet(STORE_DISMISS, String(Date.now()));
      hideBanner();
    });

    try {
      var mq = window.matchMedia('(display-mode: standalone)');
      var onChange = function (ev) { if (ev.matches) hideBanner(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    } catch (e) { /* 무시 */ }

    registerSW();

    // beforeinstallprompt 가 늦게 오는 경우를 위해, 모바일에서만 잠시 뒤 안내를 띄운다.
    // (Chrome 은 프롬프트가 도착하면 'prompt' 모드로 다시 그린다. 데스크톱에는 띄우지 않는다)
    if (isStandalone() || recentlyDismissed()) return;
    var mobile = ('ontouchstart' in window) &&
      Math.min(window.innerWidth || 0, window.innerHeight || 0) < 900;
    if (!isIOS() && !mobile) return;
    var mode = isIOS() ? 'ios' : 'fallback';
    window.setTimeout(function () { showBanner(deferredPrompt ? 'prompt' : mode); }, 900);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

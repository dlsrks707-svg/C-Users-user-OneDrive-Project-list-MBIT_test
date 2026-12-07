/*
 * MBTI 정밀 테스트 - Service Worker (PWA v1.0.0)
 *  - 설치 시 앱 셸을 미리 캐시
 *  - 활성화 시 이전 버전 캐시 정리
 *  - 이동(navigation) 요청: 네트워크 우선 + 오프라인 시 캐시된 index.html
 *  - 정적 파일: 캐시 우선 + 백그라운드 갱신(stale-while-revalidate)으로 깨끗한 업데이트
 */
'use strict';

var VERSION = '1.0.0';
var CACHE_PREFIX = 'mbti-pwa-';
var CACHE_NAME = CACHE_PREFIX + 'v' + VERSION;

var APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './mbti-data.js',
  './mbti-engine.js',
  './app.js',
  './pwa.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL.map(function (url) {
        return new Request(url, { cache: 'reload' });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME) {
          return caches.delete(key);
        }
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', function (event) {
  var request = event.request;

  if (request.method !== 'GET') return;

  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;   // 외부 요청은 건드리지 않는다

  // 화면 이동: 네트워크 우선, 실패하면 캐시된 앱 셸
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(function (response) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put('./index.html', copy).catch(function () { /* 무시 */ });
        });
        return response;
      }).catch(function () {
        return caches.match('./index.html', { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match('./');
        });
      })
    );
    return;
  }

  // 정적 파일: 캐시 우선 + 뒤에서 갱신
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (hit) {
      var fresh = fetch(request).then(function (response) {
        if (response && response.status === 200 && response.type === 'basic') {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(request, copy).catch(function () { /* 무시 */ });
          });
        }
        return response;
      }).catch(function () {
        return hit;
      });

      return hit || fresh;
    })
  );
});

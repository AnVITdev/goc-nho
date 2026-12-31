/*
 * Góc nhỏ — service worker (đợt 10).
 * Chỉ cache tài nguyên tĩnh cùng nguồn (HTML/CSS/JS/font/ảnh biểu tượng).
 * TUYỆT ĐỐI không cache dữ liệu riêng tư: mọi dữ liệu người dùng nằm ở
 * localStorage, không qua mạng và không bao giờ vào Cache Storage.
 * Nâng phiên bản: đổi CACHE_VERSION khi nội dung tĩnh thay đổi; bản
 * service worker mới sẽ chờ (waiting) để trang chủ hỏi người dùng cập
 * nhật chủ động thay vì tự thay giữa chừng.
 */
var CACHE_VERSION = 'goc-nho-static-v11';

var CORE_ASSETS = [
  './',
  './index.html',
  './gioi-thieu.html',
  './manifest.webmanifest',
  './fonts.css',
  './suite.css',
  './suite.js',
  './og-image.png',
  './dashboard.js',
  './home.js',
  './quick-create.js',
  './register-sw.js',
  './shared-trash.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './nhip-hoc/index.html',
  './nhip-hoc/assets/css/styles.css',
  './nhip-hoc/assets/js/core.js',
  './nhip-hoc/assets/js/app.js',
  './the-nho/index.html',
  './the-nho/assets/css/styles.css',
  './the-nho/assets/js/core.js',
  './the-nho/assets/js/app.js',
  './gpa-la-ban/index.html',
  './gpa-la-ban/assets/css/styles.css',
  './gpa-la-ban/assets/js/core.js',
  './gpa-la-ban/assets/js/app.js',
  './so-thu-chi/index.html',
  './so-thu-chi/assets/css/styles.css',
  './so-thu-chi/assets/js/core.js',
  './so-thu-chi/assets/js/app.js',
  './thuc-don-tuan/index.html',
  './thuc-don-tuan/assets/css/styles.css',
  './thuc-don-tuan/assets/js/core.js',
  './thuc-don-tuan/assets/js/app.js',
  './ghi-chu/index.html',
  './ghi-chu/assets/css/styles.css',
  './ghi-chu/assets/js/core.js',
  './ghi-chu/assets/js/app.js',
  './thoi-quen/index.html',
  './thoi-quen/assets/css/styles.css',
  './thoi-quen/assets/js/core.js',
  './thoi-quen/assets/js/app.js',
  './tien-ich/index.html',
  './tien-ich/assets/css/styles.css',
  './tien-ich/assets/js/core.js',
  './tien-ich/assets/js/app.js',
  './tien-ich/assets/js/tools/calc.js',
  './tien-ich/assets/js/tools/media.js',
  './tien-ich/assets/js/tools/text.js',
  './tien-ich/assets/js/tools/timers.js',
  './van-phong/index.html',
  './van-phong/assets/css/styles.css',
  './van-phong/assets/js/app.js',
  './ung-tuyen/index.html',
  './ung-tuyen/assets/css/styles.css',
  './ung-tuyen/assets/js/core.js',
  './ung-tuyen/assets/js/app.js',
  './bien-ban/index.html',
  './bien-ban/assets/css/styles.css',
  './bien-ban/assets/js/core.js',
  './bien-ban/assets/js/app.js',
  './okr/index.html',
  './okr/assets/css/styles.css',
  './okr/assets/js/core.js',
  './okr/assets/js/app.js',
  './fonts/be-vietnam-pro-400-normal-latin.woff2',
  './fonts/be-vietnam-pro-400-normal-vietnamese.woff2',
  './fonts/be-vietnam-pro-500-normal-latin.woff2',
  './fonts/be-vietnam-pro-500-normal-vietnamese.woff2',
  './fonts/be-vietnam-pro-600-normal-latin.woff2',
  './fonts/be-vietnam-pro-600-normal-vietnamese.woff2',
  './fonts/be-vietnam-pro-700-normal-latin.woff2',
  './fonts/be-vietnam-pro-700-normal-vietnamese.woff2',
  './fonts/be-vietnam-pro-800-normal-latin.woff2',
  './fonts/be-vietnam-pro-800-normal-vietnamese.woff2',
  './fonts/lora-500-italic-latin.woff2',
  './fonts/lora-500-italic-vietnamese.woff2',
  './fonts/lora-600-italic-latin.woff2',
  './fonts/lora-600-italic-vietnamese.woff2',
  './fonts/lora-600-normal-latin.woff2',
  './fonts/lora-600-normal-vietnamese.woff2',
  './fonts/lora-700-normal-latin.woff2',
  './fonts/lora-700-normal-vietnamese.woff2'
];

function isStaticAsset(request, url) {
  if (request.method !== 'GET') return false;
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.indexOf('/api/') !== -1) return false;
  if (request.headers.has('Authorization')) return false;
  var dest = request.destination;
  if (dest === 'document' || dest === 'style' || dest === 'script' || dest === 'font' || dest === 'image' || dest === 'manifest') {
    return true;
  }
  return /\.(html|css|js|woff2|svg|png|webmanifest)(\?|$)/.test(url.pathname);
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      return cache.addAll(CORE_ASSETS);
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key !== CACHE_VERSION ? caches.delete(key) : Promise.resolve(false);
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
  var url = new URL(request.url);
  if (!isStaticAsset(request, url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(function (response) {
        var copy = response.clone();
        caches.open(CACHE_VERSION).then(function (cache) { cache.put(request, copy); });
        return response;
      }).catch(function () {
        /* Ngoại tuyến: ưu tiên đúng trang đang mở (kể cả đường dẫn dạng /ten-app/), rồi mới về trang chủ. */
        return caches.match(request, { ignoreSearch: true }).then(function (cached) {
          if (cached) return cached;
          if (url.pathname.charAt(url.pathname.length - 1) === '/') {
            return caches.match(url.pathname + 'index.html');
          }
          return caches.match('./index.html', { ignoreSearch: true });
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE_VERSION).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      }).catch(function () {
        return cached;
      });
      return cached || network;
    })
  );
});

/*
 * Đăng ký service worker của Góc nhỏ từ mọi trang (gốc hoặc thư mục con).
 * Hiển thị trạng thái ngoại tuyến và thông báo bản mới (chỉ khi trang
 * có sẵn các phần tử #offline-status / #update-banner).
 */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;

  var scriptUrl = document.currentScript && document.currentScript.src
    ? document.currentScript.src
    : window.location.href;
  var rootUrl = new URL('.', scriptUrl);

  function setOffline(text) {
    var el = document.getElementById('offline-status');
    if (el) el.textContent = text;
  }

  function showUpdateBanner(registration) {
    var banner = document.getElementById('update-banner');
    if (!banner) return;
    banner.hidden = false;
    var btn = document.getElementById('btn-apply-update');
    if (btn && !btn.dataset.wired) {
      btn.dataset.wired = '1';
      btn.addEventListener('click', function () {
        var waiting = registration.waiting;
        if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
      });
    }
  }

  function watchRegistration(registration) {
    registration.addEventListener('updatefound', function () {
      var worker = registration.installing;
      if (!worker) return;
      worker.addEventListener('statechange', function () {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          showUpdateBanner(registration);
        }
      });
    });
    if (registration.waiting && navigator.serviceWorker.controller) {
      showUpdateBanner(registration);
    }
  }

  navigator.serviceWorker.register(new URL('sw.js', rootUrl).href, { scope: rootUrl.href })
    .then(watchRegistration)
    .catch(function () { /* môi trường không hỗ trợ SW: trang vẫn chạy trực tuyến */ });

  var refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  function syncOnlineStatus() {
    if (navigator.onLine) {
      setOffline('Đang trực tuyến.');
    } else {
      setOffline('Đang ngoại tuyến — các trang đã tải vẫn dùng được; dữ liệu lưu trên thiết bị này.');
    }
  }
  window.addEventListener('online', syncOnlineStatus);
  window.addEventListener('offline', syncOnlineStatus);
  if (document.getElementById('offline-status')) syncOnlineStatus();
})();

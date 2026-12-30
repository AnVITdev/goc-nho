/*
 * Góc nhỏ — suite.js
 * Điều hướng gọn dùng chung cho 12 ứng dụng: đóng bảng chuyển ứng dụng khi
 * bấm ra ngoài hoặc nhấn Esc, và đồng bộ aria-current theo đường dẫn hiện tại.
 */
(function () {
  'use strict';
  var menus = Array.prototype.slice.call(document.querySelectorAll('.suite__menu'));
  if (!menus.length) return;

  function closeMenu(menu, restoreFocus) {
    if (!menu.open) return;
    menu.open = false;
    if (restoreFocus) {
      var summary = menu.querySelector('summary');
      if (summary) summary.focus();
    }
  }

  menus.forEach(function (menu) {
    menu.addEventListener('toggle', function () {
      if (!menu.open) return;
      menus.forEach(function (other) { if (other !== menu) other.open = false; });
    });
  });

  document.addEventListener('pointerdown', function (e) {
    menus.forEach(function (menu) {
      if (menu.open && !menu.contains(e.target)) closeMenu(menu, false);
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      menus.forEach(function (menu) { closeMenu(menu, true); });
    }
  });

  /* Đồng bộ aria-current kể cả khi truy cập bằng /ten-app/ không có index.html. */
  var here = location.pathname.replace(/index\.html$/i, '');
  Array.prototype.forEach.call(document.querySelectorAll('.suite__panel .suite__group a[href]'), function (a) {
    var url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch (e) { return; }
    if (!url.hash && url.origin === location.origin && url.pathname.replace(/index\.html$/i, '') === here) {
      a.setAttribute('aria-current', 'page');
    }
  });
})();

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
  var panelLinks = Array.prototype.slice.call(document.querySelectorAll('.suite__panel .suite__group a[href]'));
  panelLinks.forEach(function (a) {
    var url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch (e) { return; }
    if (!url.hash && url.origin === location.origin && url.pathname.replace(/index\.html$/i, '') === here) {
      a.setAttribute('aria-current', 'page');
    }
  });

  /*
   * Bảng chuyển ứng dụng chỉ hiện các ứng dụng người dùng đã chọn ở trang chủ.
   * Ứng dụng đang mở luôn được hiện; nút ở chân bảng mở đủ 12 ứng dụng.
   */
  function readSelectedApps() {
    try {
      var raw = JSON.parse(localStorage.getItem('goc-nho-home/v1') || '{}');
      if (raw && Array.isArray(raw.apps) && raw.apps.length) return raw.apps;
    } catch (e) { /* không đọc được thì hiện tất cả */ }
    return null;
  }

  var selected = readSelectedApps();
  if (selected) {
    function toolIdOf(a) {
      var m = /(?:^|\/)([^\/]+)\/index\.html/i.exec(a.getAttribute('href') || '');
      return m ? m[1] : null;
    }
    function applyFilter(showAll) {
      panelLinks.forEach(function (a) {
        if (a.getAttribute('aria-current') === 'page') { a.hidden = false; return; }
        var id = toolIdOf(a);
        a.hidden = !showAll && !!id && selected.indexOf(id) === -1;
      });
      Array.prototype.forEach.call(document.querySelectorAll('.suite__panel .suite__group'), function (g) {
        var links = Array.prototype.slice.call(g.querySelectorAll('a'));
        g.hidden = !links.some(function (a) { return !a.hidden; });
      });
    }
    applyFilter(false);
    var hiddenCount = panelLinks.filter(function (a) { return a.hidden; }).length;
    if (hiddenCount > 0) {
      var foot = document.querySelector('.suite__panel .suite__foot');
      if (foot) {
        var toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'suite__all';
        toggle.textContent = 'Hiện tất cả 12 ứng dụng';
        toggle.setAttribute('aria-expanded', 'false');
        toggle.addEventListener('click', function () {
          var showAll = toggle.getAttribute('aria-expanded') !== 'true';
          applyFilter(showAll);
          toggle.setAttribute('aria-expanded', showAll ? 'true' : 'false');
          toggle.textContent = showAll ? 'Chỉ hiện ứng dụng của tôi' : 'Hiện tất cả 12 ứng dụng';
        });
        foot.appendChild(toggle);
      }
    }
  }
})();

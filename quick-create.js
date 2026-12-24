/*
 * Góc nhỏ — quick-create.js
 * Dùng chung cho các app con: khi trang chủ mở ứng dụng kèm #<id-ô-nhập>
 * (tạo nhanh), cuộn tới và tập trung vào đúng biểu mẫu nhập liệu đó.
 */
(function () {
  'use strict';

  function openQuickCreate() {
    var id = (window.location.hash || '').slice(1);
    if (!id) return;
    try { id = decodeURIComponent(id); } catch (e) { /* giữ nguyên id thô */ }
    var el = document.getElementById(id);
    if (!el) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '')) {
      el.focus();
    } else if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', openQuickCreate);
  } else {
    openQuickCreate();
  }
})();

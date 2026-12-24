/*
 * Góc nhỏ — shared-trash.js
 * Ghi một bản sao vào thùng rác dùng chung (goc-nho-trash/v1) mỗi khi
 * người dùng xóa bản ghi ở một app con, để Trung tâm dữ liệu ở trang
 * chủ khôi phục lại được. Chỉ giữ tối đa 200 mục gần nhất.
 */
(function () {
  'use strict';

  var KEY = 'goc-nho-trash/v1';

  function push(moduleId, recordId, title, snapshot) {
    try {
      var current = [];
      try {
        current = JSON.parse(window.localStorage.getItem(KEY) || '[]');
      } catch (e) {
        current = [];
      }
      if (!Array.isArray(current)) current = [];
      current.push({
        id: 'trash-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36),
        module: moduleId,
        recordId: String(recordId || ''),
        title: String(title || '').slice(0, 120),
        deletedAt: Date.now(),
        snapshot: snapshot
      });
      while (current.length > 200) current.shift();
      window.localStorage.setItem(KEY, JSON.stringify(current));
    } catch (e) {
      /* Thùng rác dùng chung là lớp an toàn phụ; lỗi không chặn xóa ở app con. */
    }
  }

  window.GocNhoSharedTrash = { KEY: KEY, push: push };
})();

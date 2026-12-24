/*
 * Hộp Tiện Ích — app.js (vỏ)
 * Liệt kê 12 công cụ và chỉ tải tệp module của nhóm công cụ khi người
 * dùng mở công cụ đầu tiên thuộc nhóm đó (tải lười), rồi gọi hàm khởi
 * tạo của công cụ trong window.TienIchTools.
 */
(function () {
  'use strict';

  var TOOLS = [
    { id: 'may-tinh', name: 'Máy tính biểu thức', group: 'calc' },
    { id: 'doi-don-vi', name: 'Đổi đơn vị', group: 'calc' },
    { id: 'khoang-cach-ngay', name: 'Khoảng cách hai ngày', group: 'calc' },
    { id: 'doi-mui-gio', name: 'Đổi giờ giữa múi giờ', group: 'calc' },
    { id: 'stopwatch', name: 'Bấm giờ nhiều vòng', group: 'timers' },
    { id: 'countdown', name: 'Đếm ngược song song', group: 'timers' },
    { id: 'dem-tu', name: 'Đếm từ và thời gian đọc', group: 'text' },
    { id: 'lam-sach-van-ban', name: 'Làm sạch văn bản', group: 'text' },
    { id: 'so-sanh-dong', name: 'So sánh theo dòng', group: 'text' },
    { id: 'json', name: 'Định dạng JSON', group: 'text' },
    { id: 'anh', name: 'Nén và đổi kích thước ảnh', group: 'media' },
    { id: 'chia-nhom', name: 'Chia nhóm ngẫu nhiên', group: 'media' }
  ];
  var GROUP_FILES = {
    calc: 'assets/js/tools/calc.js',
    timers: 'assets/js/tools/timers.js',
    text: 'assets/js/tools/text.js',
    media: 'assets/js/tools/media.js'
  };

  var loadedGroups = {};
  var loadingGroups = {};
  var announceTimer = null;

  function byId(id) { return document.getElementById(id); }

  function announce(message) {
    var el = byId('sr-status');
    if (!el) return;
    window.clearTimeout(announceTimer);
    el.textContent = '';
    announceTimer = window.setTimeout(function () { el.textContent = message; }, 30);
  }
  window.TienIchAnnounce = announce;

  function toolById(id) {
    for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i].id === id) return TOOLS[i];
    return null;
  }

  function ensureGroup(group) {
    if (loadedGroups[group]) return Promise.resolve();
    if (loadingGroups[group]) return loadingGroups[group];
    var promise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = GROUP_FILES[group];
      script.onload = function () {
        loadedGroups[group] = true;
        resolve();
      };
      script.onerror = function () {
        delete loadingGroups[group];
        reject(new Error('Không tải được module công cụ.'));
      };
      document.body.appendChild(script);
    });
    loadingGroups[group] = promise;
    return promise;
  }

  function openTool(id) {
    var tool = toolById(id);
    if (!tool) return;
    TOOLS.forEach(function (t) {
      var panel = byId('panel-' + t.id);
      if (panel) panel.hidden = t.id !== id;
      var btn = byId('tool-btn-' + t.id);
      if (btn) btn.classList.toggle('is-active', t.id === id);
    });
    try { window.history.replaceState(null, '', '#' + id); } catch (e) { /* bỏ qua */ }
    ensureGroup(tool.group).then(function () {
      var registry = window.TienIchTools || {};
      var panel = byId('panel-' + id);
      if (typeof registry[id] === 'function' && panel && !panel.dataset.initialized) {
        panel.dataset.initialized = '1';
        registry[id](panel);
      }
    }).catch(function () {
      announce('Không tải được công cụ ' + tool.name + '. Hãy tải lại trang và thử lại.');
    });
  }

  function renderNav() {
    var nav = byId('tool-nav');
    nav.textContent = '';
    TOOLS.forEach(function (tool) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--small';
      btn.id = 'tool-btn-' + tool.id;
      btn.textContent = tool.name;
      btn.addEventListener('click', function () { openTool(tool.id); });
      nav.appendChild(btn);
    });
  }

  function init() {
    renderNav();
    var fromHash = /^#(.+)$/.exec(window.location.hash || '');
    var initial = fromHash && toolById(fromHash[1]) ? fromHash[1] : TOOLS[0].id;
    openTool(initial);
    window.addEventListener('hashchange', function () {
      var m = /^#(.+)$/.exec(window.location.hash || '');
      if (m && toolById(m[1])) openTool(m[1]);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

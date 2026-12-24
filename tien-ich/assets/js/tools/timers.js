/* Hộp Tiện Ích — nhóm bấm giờ & đếm ngược (tải lười). */
(function () {
  'use strict';
  var core = window.TienIchCore;
  if (!core) return;
  window.TienIchTools = window.TienIchTools || {};

  function byId(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function announce(msg) {
    if (window.TienIchAnnounce) window.TienIchAnnounce(msg);
  }

  window.TienIchTools.stopwatch = function () {
    var display = byId('sw-display');
    var lapsList = byId('sw-laps');
    var toggleBtn = byId('btn-sw-toggle');
    var running = false;
    var startedAt = 0;
    var accumulated = 0;
    var laps = [];
    var tickId = null;

    function elapsed() {
      return running ? accumulated + (Date.now() - startedAt) : accumulated;
    }

    function render() {
      display.textContent = core.formatDuration(elapsed());
      toggleBtn.textContent = running ? 'Tạm dừng' : (accumulated > 0 ? 'Tiếp tục' : 'Bắt đầu');
      lapsList.textContent = '';
      core.lapSplits(laps).forEach(function (row) {
        var li = el('li', '');
        li.appendChild(el('span', '', 'Vòng ' + row.lap + ' — ' + core.formatDuration(row.split)));
        li.appendChild(el('span', '', 'Tổng ' + core.formatDuration(row.total)));
        lapsList.appendChild(li);
      });
      byId('sw-empty').hidden = laps.length > 0;
    }

    toggleBtn.addEventListener('click', function () {
      if (running) {
        accumulated += Date.now() - startedAt;
        running = false;
        if (tickId) window.clearInterval(tickId);
        tickId = null;
      } else {
        startedAt = Date.now();
        running = true;
        tickId = window.setInterval(render, 100);
      }
      render();
    });
    byId('btn-sw-lap').addEventListener('click', function () {
      if (!running) {
        announce('Hãy bắt đầu bấm giờ trước khi ghi vòng.');
        return;
      }
      laps.push(elapsed());
      render();
    });
    byId('btn-sw-reset').addEventListener('click', function () {
      running = false;
      accumulated = 0;
      laps = [];
      if (tickId) window.clearInterval(tickId);
      tickId = null;
      render();
    });
    render();
  };

  window.TienIchTools.countdown = function () {
    var KEY = 'tien-ich/v1';
    var labelInput = byId('cd-label');
    var whenInput = byId('cd-when');
    var list = byId('cd-list');
    var errorEl = byId('cd-error');
    var idSeq = 0;

    function makeId() {
      idSeq += 1;
      return 'c' + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
    }

    function loadCountdowns() {
      try {
        var raw = window.localStorage.getItem(KEY);
        if (!raw) return [];
        var parsed = JSON.parse(raw);
        return core.cleanCountdowns(parsed && parsed.countdowns);
      } catch (e) {
        return [];
      }
    }

    function saveCountdowns(items) {
      var obj = {};
      try {
        var raw = window.localStorage.getItem(KEY);
        obj = raw ? JSON.parse(raw) : {};
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) obj = {};
      } catch (e) {
        obj = {};
      }
      obj.countdowns = items;
      try {
        window.localStorage.setItem(KEY, JSON.stringify(obj));
      } catch (e) { /* bỏ qua, danh sách vẫn hiển thị trong phiên */ }
    }

    var items = loadCountdowns();

    function render() {
      list.textContent = '';
      var sorted = items.slice().sort(function (a, b) { return a.endsAt - b.endsAt; });
      sorted.forEach(function (item) {
        var rem = core.remainingMs(item, Date.now());
        var li = el('li', '');
        var endText = new Date(item.endsAt).toLocaleString('vi-VN');
        li.appendChild(el('span', '', item.label + ' — ' +
          (rem > 0 ? 'còn ' + core.formatDuration(rem) : 'Đã đến lúc') + ' (' + endText + ')'));
        var del = el('button', 'btn btn--small btn--ghost', 'Xóa');
        del.type = 'button';
        del.setAttribute('aria-label', 'Xóa bộ đếm ngược ' + item.label);
        del.addEventListener('click', function () {
          items = items.filter(function (x) { return x.id !== item.id; });
          saveCountdowns(items);
          render();
        });
        li.appendChild(del);
        list.appendChild(li);
      });
      byId('cd-empty').hidden = items.length > 0;
    }

    byId('btn-cd-add').addEventListener('click', function () {
      var endsAt = whenInput.value ? Date.parse(whenInput.value) : NaN;
      var res = core.validateCountdown({ label: labelInput.value, endsAt: endsAt }, Date.now());
      if (!res.ok) {
        errorEl.textContent = [res.errors.label, res.errors.endsAt].filter(Boolean).join(' ');
        labelInput.focus();
        return;
      }
      errorEl.textContent = '';
      items.push({ id: makeId(), label: res.value.label, endsAt: res.value.endsAt });
      saveCountdowns(items);
      render();
      labelInput.value = '';
      whenInput.value = '';
      announce('Đã thêm bộ đếm ngược: ' + res.value.label + '.');
    });

    window.setInterval(render, 500);
    render();
  };
})();

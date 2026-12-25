/* Hộp Tiện Ích — nhóm máy tính/đơn vị/ngày giờ (tải lười khi mở công cụ đầu tiên của nhóm). */
(function () {
  'use strict';
  var core = window.TienIchCore;
  if (!core) return;
  window.TienIchTools = window.TienIchTools || {};

  function byId(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtNum(n) {
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 10 }).format(n);
  }
  function localToday() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  var CALC_KEY = 'tien-ich/v1';

  function loadCalcHistory() {
    try {
      var raw = window.localStorage.getItem(CALC_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return core.cleanCalcHistory(parsed && parsed.calcHistory);
    } catch (e) {
      return [];
    }
  }

  function saveCalcHistory(items) {
    var obj = {};
    try {
      var raw = window.localStorage.getItem(CALC_KEY);
      obj = raw ? JSON.parse(raw) : {};
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) obj = {};
    } catch (e) {
      obj = {};
    }
    obj.calcHistory = items;
    try {
      window.localStorage.setItem(CALC_KEY, JSON.stringify(obj));
    } catch (e) { /* bỏ qua, lịch sử vẫn hiển thị trong phiên */ }
  }

  window.TienIchTools['may-tinh'] = function () {
    var input = byId('calc-expr');
    var result = byId('calc-result');
    var historyBox = byId('calc-history');
    var clearBtn = byId('btn-calc-clear-history');
    var history = loadCalcHistory();

    function renderHistory() {
      if (!historyBox) return;
      historyBox.textContent = '';
      historyBox.hidden = !history.length;
      if (clearBtn) clearBtn.hidden = !history.length;
      history.forEach(function (item) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'calc-history-chip';
        btn.textContent = item.expr + ' = ' + fmtNum(item.value);
        btn.title = 'Dùng lại biểu thức này';
        btn.addEventListener('click', function () {
          input.value = item.expr;
          run();
          input.focus();
        });
        historyBox.appendChild(btn);
      });
    }

    function run() {
      var res = core.evaluateExpression(input.value);
      if (res.ok) {
        result.style.color = '';
        result.textContent = '= ' + fmtNum(res.value);
        history = core.pushCalcHistory(history, { expr: input.value, value: res.value, at: Date.now() });
        saveCalcHistory(history);
        renderHistory();
      } else {
        result.style.color = '#b14325';
        result.textContent = 'Lỗi: ' + res.error;
      }
    }
    byId('btn-calc-run').addEventListener('click', run);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        run();
      }
    });
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        history = [];
        saveCalcHistory(history);
        renderHistory();
      });
    }
    renderHistory();
  };

  var UNIT_LABELS = {
    length: { mm: 'mi-li-mét (mm)', cm: 'xăng-ti-mét (cm)', m: 'mét (m)', km: 'ki-lô-mét (km)', inch: 'inch (in)', in: 'inch (in)', ft: 'foot (ft)', foot: 'foot (ft)', yd: 'yard (yd)', yard: 'yard (yd)', mile: 'dặm (mile)', mi: 'dặm (mile)' },
    mass: { mg: 'mi-li-gam (mg)', g: 'gam (g)', kg: 'ki-lô-gam (kg)', 'tấn': 'tấn', tan: 'tấn', ta: 'tạ', 'tạ': 'tạ', 'lạng': 'lạng', lang: 'lạng', oz: 'ounce (oz)', ounce: 'ounce (oz)', lb: 'pound (lb)', pound: 'pound (lb)' },
    temperature: { c: 'Độ C (°C)', f: 'Độ F (°F)', k: 'Kelvin (K)' }
  };

  window.TienIchTools['doi-don-vi'] = function () {
    var category = byId('unit-category');
    var fromSel = byId('unit-from');
    var toSel = byId('unit-to');
    var valueInput = byId('unit-value');
    var result = byId('unit-result');

    function fill() {
      var units = core.unitsOf(category.value);
      var labels = UNIT_LABELS[category.value] || {};
      [fromSel, toSel].forEach(function (sel) {
        sel.textContent = '';
        units.forEach(function (u) {
          var o = document.createElement('option');
          o.value = u;
          o.textContent = labels[u] || u;
          sel.appendChild(o);
        });
      });
      fromSel.value = units[0];
      toSel.value = units[1] || units[0];
    }

    function run() {
      var res = core.convertUnit(valueInput.value, fromSel.value, toSel.value);
      if (res.ok) {
        result.style.color = '';
        result.textContent = valueInput.value + ' ' + fromSel.value + ' = ' + fmtNum(res.value) + ' ' + toSel.value;
      } else {
        result.style.color = '#b14325';
        result.textContent = 'Lỗi: ' + res.error;
      }
    }

    category.addEventListener('change', fill);
    byId('btn-unit-convert').addEventListener('click', run);
    fill();
    run();
  };

  window.TienIchTools['khoang-cach-ngay'] = function () {
    var fromInput = byId('days-from');
    var toInput = byId('days-to');
    var result = byId('days-result');
    fromInput.value = localToday();
    toInput.value = localToday();

    function fmtDay(day) {
      return day.slice(8, 10) + '/' + day.slice(5, 7) + '/' + day.slice(0, 4);
    }

    function run() {
      var total = core.daysBetween(fromInput.value, toInput.value);
      if (total === null) {
        result.style.color = '#b14325';
        result.textContent = 'Hãy chọn hai ngày hợp lệ.';
        return;
      }
      var diff = core.calendarDiff(fromInput.value, toInput.value);
      result.style.color = '';
      result.textContent = 'Từ ' + fmtDay(fromInput.value) + ' đến ' + fmtDay(toInput.value) +
        ': ' + total + ' ngày' +
        (diff ? ' (chênh lệch lịch: ' + Math.abs(diff.years) + ' năm, ' + Math.abs(diff.months) +
          ' tháng, ' + Math.abs(diff.days) + ' ngày)' : '') + '.';
    }

    byId('btn-days-calc').addEventListener('click', run);
    run();
  };

  var ZONES = [
    'UTC', 'Asia/Ho_Chi_Minh', 'Asia/Singapore', 'Asia/Tokyo', 'Asia/Shanghai',
    'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Chicago',
    'America/Los_Angeles', 'Australia/Sydney', 'Pacific/Auckland'
  ];

  window.TienIchTools['doi-mui-gio'] = function () {
    var input = byId('tz-input');
    var fromSel = byId('tz-from');
    var toSel = byId('tz-to');
    var result = byId('tz-result');
    [fromSel, toSel].forEach(function (sel) {
      ZONES.forEach(function (z) {
        var o = document.createElement('option');
        o.value = z;
        o.textContent = z;
        sel.appendChild(o);
      });
    });
    var localZone = 'UTC';
    try { localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { /* giữ UTC */ }
    fromSel.value = ZONES.indexOf(localZone) !== -1 ? localZone : 'UTC';
    toSel.value = 'UTC';

    var now = new Date();
    input.value = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate()) +
      'T' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());

    function run() {
      var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(input.value || '');
      if (!m) {
        result.style.color = '#b14325';
        result.textContent = 'Hãy nhập ngày giờ hợp lệ.';
        return;
      }
      var res = core.convertTimeZone({
        year: Number(m[1]), month: Number(m[2]), day: Number(m[3]),
        hour: Number(m[4]), minute: Number(m[5]), second: Number(m[6] || 0)
      }, fromSel.value, toSel.value);
      if (!res.ok) {
        result.style.color = '#b14325';
        result.textContent = 'Lỗi: ' + res.error;
        return;
      }
      var v = res.value;
      result.style.color = '';
      result.textContent = pad2(v.day) + '/' + pad2(v.month) + '/' + v.year + ' ' +
        pad2(v.hour) + ':' + pad2(v.minute) + ':' + pad2(v.second) + ' (' + v.weekday + ') tại ' + toSel.value;
    }

    byId('btn-tz-convert').addEventListener('click', run);
    run();
  };
})();

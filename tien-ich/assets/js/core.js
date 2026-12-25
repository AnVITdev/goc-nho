/*
 * Hộp Tiện Ích — core.js
 * Logic thuần cho 12 công cụ chạy cục bộ: máy tính biểu thức không dùng
 * eval, đổi đơn vị, khoảng cách ngày, đổi giờ giữa múi giờ (kể cả DST),
 * bấm giờ nhiều vòng, nhiều bộ đếm ngược, thống kê văn bản, làm sạch
 * văn bản, so sánh theo dòng, định dạng JSON, tính kích thước ảnh và
 * chia nhóm ngẫu nhiên cân bằng. Không gửi dữ liệu ra mạng.
 * Dùng được ở trình duyệt (window.TienIchCore) và Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TienIchCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------- 08.1 Máy tính biểu thức (không eval) ---------- */

  function tokenizeExpression(source) {
    var text = String(source === undefined || source === null ? '' : source);
    var tokens = [];
    var i = 0;
    while (i < text.length) {
      var ch = text.charAt(i);
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
        i += 1;
        continue;
      }
      if ((ch >= '0' && ch <= '9') || ch === '.' || ch === ',') {
        var start = i;
        var num = '';
        var sawDot = false;
        while (i < text.length) {
          var c = text.charAt(i);
          if (c >= '0' && c <= '9') {
            num += c;
            i += 1;
          } else if ((c === '.' || c === ',') && !sawDot) {
            // Dấu phẩy thập phân kiểu Việt: chỉ coi là thập phân khi không phải nhóm nghìn.
            sawDot = true;
            num += '.';
            i += 1;
          } else if (c === ' ' && /\d/.test(text.charAt(i + 1) || '')) {
            i += 1; // khoảng trắng phân cách nghìn trong số
          } else {
            break;
          }
        }
        if (num === '.' || num === '') {
          return { ok: false, error: 'Số không hợp lệ tại vị trí ' + (start + 1) + '.', tokens: [] };
        }
        tokens.push({ type: 'number', value: Number(num), pos: start });
        continue;
      }
      if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '(' || ch === ')' || ch === '%') {
        tokens.push({ type: ch, pos: i });
        i += 1;
        continue;
      }
      if (ch === 'x' || ch === 'X' || ch === '×') {
        tokens.push({ type: '*', pos: i });
        i += 1;
        continue;
      }
      if (ch === '÷') {
        tokens.push({ type: '/', pos: i });
        i += 1;
        continue;
      }
      return { ok: false, error: 'Ký tự không hợp lệ “' + ch + '” tại vị trí ' + (i + 1) + '.', tokens: [] };
    }
    return { ok: true, error: null, tokens: tokens };
  }

  function evaluateExpression(source) {
    var lex = tokenizeExpression(source);
    if (!lex.ok) return { ok: false, error: lex.error, value: null };
    var tokens = lex.tokens;
    if (!tokens.length) return { ok: false, error: 'Hãy nhập một biểu thức.', value: null };
    var pos = 0;

    function peek() { return tokens[pos] || null; }
    function fail(message) {
      var err = new Error(message);
      err.isCalcError = true;
      return err;
    }

    function parsePrimary() {
      var tok = peek();
      if (!tok) throw fail('Biểu thức chưa trọn: thiếu số hoặc dấu ngoặc đóng.');
      if (tok.type === '-') {
        pos += 1;
        return -parsePrimary();
      }
      if (tok.type === '+') {
        pos += 1;
        return parsePrimary();
      }
      if (tok.type === 'number') {
        pos += 1;
        var v = tok.value;
        if (peek() && peek().type === '%') {
          pos += 1;
          v = v / 100;
        }
        return v;
      }
      if (tok.type === '(') {
        pos += 1;
        var inner = parseExpression();
        if (!peek() || peek().type !== ')') throw fail('Thiếu dấu ngoặc đóng.');
        pos += 1;
        if (peek() && peek().type === '%') {
          pos += 1;
          inner = inner / 100;
        }
        return inner;
      }
      throw fail('Vị trí ' + (tok.pos + 1) + ': cần một con số hoặc dấu ngoặc mở.');
    }

    function parseFactor() {
      var value = parsePrimary();
      for (;;) {
        var tok = peek();
        if (!tok) return value;
        if (tok.type === '*' || tok.type === '/') {
          pos += 1;
          var rhs = parsePrimary();
          if (tok.type === '/' && rhs === 0) throw fail('Không chia được cho 0.');
          value = tok.type === '*' ? value * rhs : value / rhs;
        } else if (tok.type === '(' || tok.type === 'number') {
          // Nhân ngầm: 2(3+4), (1+2)(3+4)
          value = value * parsePrimary();
        } else {
          return value;
        }
      }
    }

    function parseExpression() {
      var value = parseFactor();
      for (;;) {
        var tok = peek();
        if (!tok || (tok.type !== '+' && tok.type !== '-')) return value;
        pos += 1;
        var rhs = parseFactor();
        value = tok.type === '+' ? value + rhs : value - rhs;
      }
    }

    try {
      var result = parseExpression();
      if (pos < tokens.length) {
        return { ok: false, error: 'Biểu thức còn thừa ký tự tại vị trí ' + (tokens[pos].pos + 1) + '.', value: null };
      }
      if (!isFinite(result)) return { ok: false, error: 'Kết quả không hợp lệ.', value: null };
      return { ok: true, error: null, value: Math.round(result * 1e10) / 1e10 };
    } catch (e) {
      return { ok: false, error: e.message || 'Biểu thức không hợp lệ.', value: null };
    }
  }

  /* ---------- 08.2 Đổi đơn vị độ dài / khối lượng / nhiệt độ ---------- */

  var UNIT_TABLES = {
    length: {
      mm: 0.001, cm: 0.01, m: 1, km: 1000,
      inch: 0.0254, in: 0.0254, ft: 0.3048, foot: 0.3048, yd: 0.9144, yard: 0.9144, mile: 1609.344, mi: 1609.344
    },
    mass: {
      mg: 0.001, g: 1, kg: 1000, 'tấn': 1000000, tan: 1000000, ta: 100000, 'tạ': 100000,
      'lạng': 100, lang: 100, oz: 28.349523125, ounce: 28.349523125, lb: 453.59237, pound: 453.59237
    }
  };
  var TEMP_UNITS = ['c', 'f', 'k'];

  function unitCategory(unit) {
    var u = String(unit || '').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(UNIT_TABLES.length, u)) return 'length';
    if (Object.prototype.hasOwnProperty.call(UNIT_TABLES.mass, u)) return 'mass';
    if (TEMP_UNITS.indexOf(u) !== -1) return 'temperature';
    return null;
  }

  function convertUnit(value, fromUnit, toUnit) {
    var v = Number(value);
    if (!isFinite(v)) return { ok: false, error: 'Giá trị cần đổi phải là một số.', value: null };
    var from = String(fromUnit || '').trim().toLowerCase();
    var to = String(toUnit || '').trim().toLowerCase();
    var catFrom = unitCategory(from);
    var catTo = unitCategory(to);
    if (!catFrom || !catTo || catFrom !== catTo) {
      return { ok: false, error: 'Hai đơn vị không cùng loại (độ dài, khối lượng hoặc nhiệt độ).', value: null };
    }
    if (catFrom === 'temperature') {
      var celsius = from === 'c' ? v : from === 'f' ? (v - 32) * 5 / 9 : v - 273.15;
      var outTemp = to === 'c' ? celsius : to === 'f' ? celsius * 9 / 5 + 32 : celsius + 273.15;
      return { ok: true, error: null, value: Math.round(outTemp * 1e10) / 1e10, category: catFrom };
    }
    var table = UNIT_TABLES[catFrom];
    var converted = v * table[from] / table[to];
    return { ok: true, error: null, value: Math.round(converted * 1e10) / 1e10, category: catFrom };
  }

  function unitsOf(category) {
    if (category === 'temperature') return TEMP_UNITS.slice();
    var table = UNIT_TABLES[category] || {};
    return Object.keys(table);
  }

  /* ---------- 08.3 Khoảng cách hai ngày ---------- */

  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

  function parseDayParts(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var dim = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1] || 0;
    if (mo < 1 || mo > 12 || d < 1 || d > dim) return null;
    return { y: y, m: mo, d: d };
  }

  function isValidDayStr(str) { return parseDayParts(str) !== null; }

  function daySerial(str) {
    var p = parseDayParts(str);
    return p ? Date.UTC(p.y, p.m - 1, p.d) / 86400000 : NaN;
  }

  function addDaysStr(dayStr, n) {
    var s = daySerial(dayStr);
    if (!isFinite(s)) return null;
    var dt = new Date((s + Math.round(Number(n) || 0)) * 86400000);
    function p2(x) { return (x < 10 ? '0' : '') + x; }
    return dt.getUTCFullYear() + '-' + p2(dt.getUTCMonth() + 1) + '-' + p2(dt.getUTCDate());
  }

  function daysBetween(fromDay, toDay) {
    var a = daySerial(fromDay);
    var b = daySerial(toDay);
    if (!isFinite(a) || !isFinite(b)) return null;
    return b - a;
  }

  function calendarDiff(fromDay, toDay) {
    var a = parseDayParts(fromDay);
    var b = parseDayParts(toDay);
    if (!a || !b) return null;
    var sign = 1;
    if (daySerial(toDay) < daySerial(fromDay)) {
      var tmp = a;
      a = b;
      b = tmp;
      sign = -1;
    }
    var years = b.y - a.y;
    var anchor = { y: a.y + years, m: a.m, d: a.d };
    var anchorStr = anchor.y + '-' + (anchor.m < 10 ? '0' : '') + anchor.m + '-' + (anchor.d < 10 ? '0' : '') + anchor.d;
    if (!isValidDayStr(anchorStr)) {
      anchor.d = 28;
      anchorStr = anchor.y + '-' + (anchor.m < 10 ? '0' : '') + anchor.m + '-28';
    }
    if (daySerial(anchorStr) > daySerial(toDay)) {
      years -= 1;
      anchor.y = a.y + years;
      anchorStr = anchor.y + '-' + (anchor.m < 10 ? '0' : '') + anchor.m + '-' + (anchor.d < 10 ? '0' : '') + anchor.d;
      if (!isValidDayStr(anchorStr)) {
        anchorStr = anchor.y + '-' + (anchor.m < 10 ? '0' : '') + anchor.m + '-28';
      }
    }
    var monthsTotal = (b.y - anchor.y) * 12 + (b.m - anchor.m);
    var monthAnchor = monthsTotal;
    var cursor = anchorStr;
    for (var i = 0; i < monthsTotal; i++) {
      var parts = parseDayParts(cursor);
      var ny = parts.m === 12 ? parts.y + 1 : parts.y;
      var nm = parts.m === 12 ? 1 : parts.m + 1;
      var dim = [31, isLeap(ny) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][nm - 1];
      var nd = Math.min(parts.d, dim);
      cursor = ny + '-' + (nm < 10 ? '0' : '') + nm + '-' + (nd < 10 ? '0' : '') + nd;
      if (daySerial(cursor) > daySerial(toDay)) {
        monthAnchor = i;
        break;
      }
      if (i === monthsTotal - 1) monthAnchor = monthsTotal;
    }
    // Lùi lại ngày neo theo số tháng đã cộng để tính dư ngày.
    var base = anchorStr;
    for (var j = 0; j < monthAnchor; j++) {
      var bp = parseDayParts(base);
      var by = bp.m === 12 ? bp.y + 1 : bp.y;
      var bm = bp.m === 12 ? 1 : bp.m + 1;
      var bdim = [31, isLeap(by) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][bm - 1];
      var bd = Math.min(bp.d, bdim);
      base = by + '-' + (bm < 10 ? '0' : '') + bm + '-' + (bd < 10 ? '0' : '') + bd;
    }
    var days = daySerial(toDay) - daySerial(base);
    return {
      sign: sign,
      years: years * sign,
      months: monthAnchor * sign,
      days: days * sign,
      totalDays: (daySerial(toDay) - daySerial(fromDay)) * sign
    };
  }

  /* ---------- 08.4 Đổi giờ giữa múi giờ (kể cả DST) ---------- */

  function zoneOffsetMs(timeZone, utcMs) {
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone,
      hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(new Date(utcMs));
    var map = {};
    parts.forEach(function (p) { map[p.type] = p.value; });
    var asUtc = Date.UTC(
      Number(map.year), Number(map.month) - 1, Number(map.day),
      Number(map.hour) % 24, Number(map.minute), Number(map.second)
    );
    return asUtc - Math.floor(utcMs / 1000) * 1000;
  }

  /** Đổi giờ tường (wall time) ở múi giờ nguồn sang UTC ms, xử lý DST một lần lặp tinh chỉnh. */
  function zonedWallTimeToUtc(wall, timeZone) {
    if (!wall || typeof wall !== 'object') return null;
    var y = Number(wall.year), mo = Number(wall.month), d = Number(wall.day);
    var h = Number(wall.hour || 0), mi = Number(wall.minute || 0), s = Number(wall.second || 0);
    var probe = y + '-' + pad2Local(mo) + '-' + pad2Local(d);
    if (!isValidDayStr(probe) || !isFinite(h) || h < 0 || h > 23 || !isFinite(mi) || mi < 0 || mi > 59) return null;
    function pad2Local(n) { return (n < 10 ? '0' : '') + n; }
    var wallUtc = Date.UTC(y, mo - 1, d, h, mi, s);
    try {
      var offset1 = zoneOffsetMs(timeZone, wallUtc);
      var utc1 = wallUtc - offset1;
      var offset2 = zoneOffsetMs(timeZone, utc1);
      return wallUtc - offset2;
    } catch (e) {
      return null;
    }
  }

  function convertTimeZone(wall, fromZone, toZone) {
    var utcMs = zonedWallTimeToUtc(wall, fromZone);
    if (utcMs === null) {
      return { ok: false, error: 'Giờ hoặc múi giờ không hợp lệ.', value: null };
    }
    try {
      var parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: toZone,
        hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        weekday: 'short'
      }).formatToParts(new Date(utcMs));
      var map = {};
      parts.forEach(function (p) { map[p.type] = p.value; });
      return {
        ok: true,
        error: null,
        utcMs: utcMs,
        value: {
          year: Number(map.year), month: Number(map.month), day: Number(map.day),
          hour: Number(map.hour) % 24, minute: Number(map.minute), second: Number(map.second),
          weekday: map.weekday
        }
      };
    } catch (e) {
      return { ok: false, error: 'Múi giờ đích không hợp lệ: ' + toZone, value: null };
    }
  }

  /* ---------- 08.5 Bấm giờ nhiều vòng & 08.6 Đếm ngược ---------- */

  function formatDuration(ms) {
    var total = Math.max(0, Math.floor(Number(ms) || 0));
    var cs = Math.floor((total % 1000) / 10);
    var sec = Math.floor(total / 1000) % 60;
    var min = Math.floor(total / 60000) % 60;
    var hr = Math.floor(total / 3600000);
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    var base = p2(min) + ':' + p2(sec) + '.' + p2(cs);
    return hr > 0 ? hr + ':' + base : base;
  }

  function lapSplits(lapTotals) {
    var out = [];
    var prev = 0;
    (Array.isArray(lapTotals) ? lapTotals : []).forEach(function (total, idx) {
      var t = Math.max(0, Number(total) || 0);
      out.push({ lap: idx + 1, total: t, split: Math.max(0, t - prev) });
      prev = t;
    });
    return out;
  }

  function cleanCountdown(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var label = typeof raw.label === 'string' ? raw.label.trim() : '';
    if (!label || label.length > 60) return null;
    var endsAt = Number(raw.endsAt);
    if (!isFinite(endsAt) || endsAt <= 0) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      label: label,
      endsAt: endsAt
    };
  }

  function cleanCountdowns(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 50).forEach(function (raw) {
      var c = cleanCountdown(raw);
      if (!c) return;
      if (c.id && seen[c.id]) return;
      if (c.id) seen[c.id] = true;
      out.push(c);
    });
    return out;
  }

  var CALC_HISTORY_MAX = 8;

  function cleanCalcHistory(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      var expr = typeof raw.expr === 'string' ? raw.expr.trim().slice(0, 120) : '';
      var value = Number(raw.value);
      var at = Number(raw.at);
      if (!expr || !isFinite(value)) return;
      if (seen[expr]) return;
      seen[expr] = true;
      out.push({ expr: expr, value: value, at: isFinite(at) ? Math.floor(at) : 0 });
    });
    return out.slice(0, CALC_HISTORY_MAX);
  }

  function pushCalcHistory(list, entry) {
    var cleaned = cleanCalcHistory([entry].concat(Array.isArray(list) ? list : []));
    return cleaned;
  }

  function validateCountdown(input, nowMs) {
    input = input || {};
    var errors = {};
    var label = typeof input.label === 'string' ? input.label.trim() : '';
    if (!label) errors.label = 'Hãy nhập tên bộ đếm ngược.';
    else if (label.length > 60) errors.label = 'Tên bộ đếm ngược tối đa 60 ký tự.';
    var endsAt = Number(input.endsAt);
    var now = isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    if (!isFinite(endsAt) || endsAt <= now) errors.endsAt = 'Thời điểm kết thúc phải ở tương lai.';
    var ok = Object.keys(errors).length === 0;
    return { ok: ok, errors: errors, value: ok ? { label: label, endsAt: endsAt } : null };
  }

  function remainingMs(countdown, nowMs) {
    if (!countdown) return 0;
    var now = isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    return Math.max(0, Number(countdown.endsAt) - now);
  }

  /* ---------- 08.7–08.10 Văn bản & JSON ---------- */

  function countGraphemes(text) {
    var str = String(text || '');
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      var seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
      var count = 0;
      var iterator = seg.segment(str)[Symbol.iterator]();
      while (!iterator.next().done) count += 1;
      return count;
    }
    return Array.from(str).length;
  }

  function textStats(text) {
    var str = String(text || '');
    var words = str.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || [];
    var charsNoSpace = str.replace(/\s/g, '').length;
    var lines = str === '' ? 0 : str.split(/\r\n|\r|\n/).length;
    return {
      words: words.length,
      chars: Array.from(str).length,
      graphemes: countGraphemes(str),
      charsNoSpaces: charsNoSpace,
      lines: lines,
      readingMinutes: Math.ceil(words.length / 200),
      speakingMinutes: Math.ceil(words.length / 130)
    };
  }

  function cleanTextWhitespace(text, options) {
    options = options || {};
    var lines = String(text || '').split(/\r\n|\r|\n/);
    var out = [];
    lines.forEach(function (line) {
      var l = line;
      if (options.trimLines !== false) l = l.trim();
      if (options.collapseSpaces) l = l.replace(/[ \t]+/g, ' ');
      if (options.removeEmptyLines && l === '') return;
      out.push(l);
    });
    return out.join('\n');
  }

  function foldText(s) {
    return String(s === undefined || s === null ? '' : s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function foldLineKey(line, ignoreCase) {
    var s = String(line === undefined || line === null ? '' : line);
    if (ignoreCase) {
      s = s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
    }
    return s.trim();
  }

  function dedupeLines(text, options) {
    options = options || {};
    var seen = {};
    var out = [];
    String(text || '').split(/\r\n|\r|\n/).forEach(function (line) {
      var key = foldLineKey(line, options.ignoreCase === true);
      var probe = options.trimForCompare ? key : foldLineKey(line, options.ignoreCase === true);
      if (seen[probe]) return;
      seen[probe] = true;
      out.push(line);
    });
    return out.join('\n');
  }

  function diffLines(beforeText, afterText) {
    var a = String(beforeText || '').split(/\r\n|\r|\n/);
    var b = String(afterText || '').split(/\r\n|\r|\n/);
    if (a.length > 2000 || b.length > 2000) {
      return { ok: false, error: 'Văn bản quá dài để so sánh theo dòng (tối đa 2000 dòng mỗi bên).', rows: [] };
    }
    var n = a.length;
    var m = b.length;
    var dp = [];
    for (var i = n; i >= 0; i--) {
      dp[i] = [];
      for (var j = m; j >= 0; j--) {
        if (i === n || j === m) dp[i][j] = 0;
        else if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
        else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    var rows = [];
    var x = 0;
    var y = 0;
    while (x < n && y < m) {
      if (a[x] === b[y]) {
        rows.push({ type: 'same', text: a[x] });
        x += 1;
        y += 1;
      } else if (dp[x + 1][y] >= dp[x][y + 1]) {
        rows.push({ type: 'del', text: a[x] });
        x += 1;
      } else {
        rows.push({ type: 'add', text: b[y] });
        y += 1;
      }
    }
    while (x < n) {
      rows.push({ type: 'del', text: a[x] });
      x += 1;
    }
    while (y < m) {
      rows.push({ type: 'add', text: b[y] });
      y += 1;
    }
    return { ok: true, error: null, rows: rows };
  }

  function sortJsonValue(value) {
    if (Array.isArray(value)) return value.map(sortJsonValue);
    if (value && typeof value === 'object') {
      var out = {};
      Object.keys(value).sort().forEach(function (k) { out[k] = sortJsonValue(value[k]); });
      return out;
    }
    return value;
  }

  function formatJson(text, options) {
    options = options || {};
    var indent = options.indent === 4 ? 4 : 2;
    try {
      var parsed = JSON.parse(String(text || ''));
      var value = options.sortKeys ? sortJsonValue(parsed) : parsed;
      return { ok: true, error: null, text: JSON.stringify(value, null, indent) };
    } catch (e) {
      return { ok: false, error: 'JSON không hợp lệ: ' + e.message, text: '' };
    }
  }

  /* ---------- 08.11 Ảnh: tính kích thước đích ---------- */

  function fitWithin(width, height, maxWidth, maxHeight, allowUpscale) {
    var w = Number(width);
    var h = Number(height);
    var mw = Number(maxWidth);
    var mh = Number(maxHeight);
    if (!isFinite(w) || !isFinite(h) || w <= 0 || h <= 0) return null;
    if (!isFinite(mw) || mw <= 0) mw = w;
    if (!isFinite(mh) || mh <= 0) mh = h;
    var scale = Math.min(mw / w, mh / h);
    if (!allowUpscale) scale = Math.min(1, scale);
    return {
      width: Math.max(1, Math.round(w * scale)),
      height: Math.max(1, Math.round(h * scale)),
      scale: scale
    };
  }

  /* ---------- 08.12 Chia nhóm ngẫu nhiên cân bằng ---------- */

  function createSeededRandom(seed) {
    var state = (Math.floor(Number(seed) || 0) >>> 0) || 1;
    return function () {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function splitBalanced(items, groupCount, randomFn) {
    var list = Array.isArray(items) ? items.slice() : [];
    var n = Number(groupCount);
    if (!isFinite(n) || Math.floor(n) !== n || n < 1) {
      return { ok: false, error: 'Số nhóm phải là số nguyên từ 1 trở lên.', groups: [] };
    }
    if (n > list.length) {
      return { ok: false, error: 'Số nhóm không thể vượt quá số người (' + list.length + ').', groups: [] };
    }
    var rand = typeof randomFn === 'function' ? randomFn : Math.random;
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      if (j < 0) j = 0;
      if (j > i) j = i;
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    var groups = [];
    for (var g = 0; g < n; g++) groups.push([]);
    list.forEach(function (item, idx) { groups[idx % n].push(item); });
    return { ok: true, error: null, groups: groups };
  }

  function parseNameList(text) {
    var seen = {};
    var out = [];
    String(text || '').split(/[\n,;]+/).forEach(function (part) {
      var name = part.trim();
      if (!name || seen[name]) return;
      seen[name] = true;
      out.push(name);
    });
    return out;
  }

  return {
    VERSION: '1.0.0',
    evaluateExpression: evaluateExpression,
    tokenizeExpression: tokenizeExpression,
    convertUnit: convertUnit,
    unitCategory: unitCategory,
    unitsOf: unitsOf,
    isValidDay: isValidDayStr,
    daysBetween: daysBetween,
    calendarDiff: calendarDiff,
    addDays: addDaysStr,
    zonedWallTimeToUtc: zonedWallTimeToUtc,
    zoneOffsetMs: zoneOffsetMs,
    convertTimeZone: convertTimeZone,
    formatDuration: formatDuration,
    lapSplits: lapSplits,
    cleanCountdown: cleanCountdown,
    cleanCountdowns: cleanCountdowns,
    cleanCalcHistory: cleanCalcHistory,
    pushCalcHistory: pushCalcHistory,
    CALC_HISTORY_MAX: CALC_HISTORY_MAX,
    validateCountdown: validateCountdown,
    remainingMs: remainingMs,
    foldText: foldText,
    countGraphemes: countGraphemes,
    textStats: textStats,
    cleanTextWhitespace: cleanTextWhitespace,
    dedupeLines: dedupeLines,
    diffLines: diffLines,
    sortJsonValue: sortJsonValue,
    formatJson: formatJson,
    fitWithin: fitWithin,
    createSeededRandom: createSeededRandom,
    splitBalanced: splitBalanced,
    parseNameList: parseNameList
  };
});

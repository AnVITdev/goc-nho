/*
 * Mục Tiêu Quý (OKR) — core.js
 * Logic thuần (không phụ thuộc DOM): mục tiêu theo quý, kết quả then chốt
 * (KR) đo được với điểm bắt đầu/đích/hiện tại, tiến độ chuẩn hóa 0–1.
 * Dùng được ở trình duyệt (window.OkrCore) và Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OkrCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TITLE_MAX = 120;
  var KR_TEXT_MAX = 160;
  var UNIT_MAX = 20;
  var MAX_OBJECTIVES = 100;
  var MAX_KRS = 20;

  /* ---------- Tiện ích ---------- */

  function cleanText(v) { return typeof v === 'string' ? v.trim() : ''; }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

  function isValidDay(s) {
    if (typeof s !== 'string') return false;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return false;
    var y = Number(m[1]); var mo = Number(m[2]); var d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1) return false;
    var md = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return d <= md[mo - 1];
  }

  function todayString() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function isValidQuarter(q) {
    return typeof q === 'string' && /^\d{4}-Q[1-4]$/.test(q);
  }

  function quarterOf(day) {
    var s = isValidDay(day) ? day : todayString();
    var y = Number(s.slice(0, 4));
    var mo = Number(s.slice(5, 7));
    return y + '-Q' + (Math.floor((mo - 1) / 3) + 1);
  }

  function quarterLabel(q) {
    if (!isValidQuarter(q)) return String(q || '');
    return 'Quý ' + q.slice(6, 7) + '/' + q.slice(0, 4);
  }

  function parseNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = cleanText(v).replace(',', '.');
    if (s === '') return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  /* ---------- Kết quả then chốt ---------- */

  function cleanKr(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var text = cleanText(raw.text).slice(0, KR_TEXT_MAX);
    if (!text) return null;
    var start = parseNumber(raw.start);
    var target = parseNumber(raw.target);
    var current = parseNumber(raw.current);
    if (!isFinite(start)) start = 0;
    if (!isFinite(target)) target = start;
    if (!isFinite(current)) current = start;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      text: text,
      start: start,
      target: target,
      current: current,
      unit: cleanText(raw.unit).slice(0, UNIT_MAX)
    };
  }

  function krProgress(kr) {
    if (!kr) return 0;
    var start = Number(kr.start);
    var target = Number(kr.target);
    var current = Number(kr.current);
    if (!isFinite(start)) start = 0;
    if (!isFinite(target)) target = start;
    if (!isFinite(current)) current = start;
    if (target === start) return current >= target ? 1 : 0;
    var p = (current - start) / (target - start);
    if (p < 0) p = 0;
    if (p > 1) p = 1;
    return Math.round(p * 10000) / 10000;
  }

  function parseKrLines(text) {
    var items = [];
    var bad = [];
    String(text || '').split(/\r?\n/).forEach(function (line, idx) {
      var trimmed = line.trim();
      if (!trimmed) return;
      var parts = trimmed.split('|').map(function (p) { return p.trim(); });
      var krText = (parts[0] || '').slice(0, KR_TEXT_MAX);
      var start = parts.length > 1 ? parseNumber(parts[1]) : 0;
      var target = parts.length > 2 ? parseNumber(parts[2]) : NaN;
      var current = parts.length > 3 ? parseNumber(parts[3]) : start;
      if (!krText || !isFinite(target)) { bad.push(idx + 1); return; }
      if (!isFinite(start)) start = 0;
      if (!isFinite(current)) current = start;
      items.push({
        text: krText,
        start: start,
        target: target,
        current: current,
        unit: (parts[4] || '').slice(0, UNIT_MAX)
      });
    });
    return { items: items.slice(0, MAX_KRS), bad: bad };
  }

  function krLines(krs) {
    return (krs || []).map(function (kr) {
      var parts = [kr.text, String(kr.start), String(kr.target), String(kr.current)];
      if (kr.unit) parts.push(kr.unit);
      return parts.join(' | ');
    }).join('\n');
  }

  /* ---------- Mục tiêu ---------- */

  function cleanObjective(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var title = cleanText(raw.title).slice(0, TITLE_MAX);
    if (!title) return null;
    var krs = [];
    var seen = {};
    if (Array.isArray(raw.keyResults)) {
      raw.keyResults.slice(0, MAX_KRS).forEach(function (item) {
        var c = cleanKr(item);
        if (!c) return;
        if (c.id && seen[c.id]) return;
        if (c.id) seen[c.id] = true;
        krs.push(c);
      });
    }
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      title: title,
      quarter: isValidQuarter(raw.quarter) ? raw.quarter : quarterOf(raw.day || todayString()),
      keyResults: krs,
      updatedAt: isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) >= 0 ? Number(raw.updatedAt) : 0
    };
  }

  function validateObjective(input) {
    input = input || {};
    var errors = {};
    var title = cleanText(input.title);
    if (!title) errors.title = 'Hãy nhập tên mục tiêu.';
    else if (title.length > TITLE_MAX) errors.title = 'Tên mục tiêu tối đa 120 ký tự.';
    var quarter = cleanText(input.quarter) || quarterOf(todayString());
    if (!isValidQuarter(quarter)) errors.quarter = 'Quý chưa hợp lệ (định dạng 2026-Q4).';
    var parsed = parseKrLines(input.keyResultsText || '');
    if (parsed.bad.length) errors.keyResults = 'Dòng ' + parsed.bad.join(', ') + ' chưa đúng định dạng: Tên KR | bắt đầu | đích | hiện tại | đơn vị.';
    if (Object.keys(errors).length) return { ok: false, errors: errors };
    return {
      ok: true,
      value: { title: title, quarter: quarter, keyResults: parsed.items }
    };
  }

  function objectiveProgress(objective) {
    if (!objective || !Array.isArray(objective.keyResults) || !objective.keyResults.length) return 0;
    var sum = objective.keyResults.reduce(function (acc, kr) { return acc + krProgress(kr); }, 0);
    return Math.round((sum / objective.keyResults.length) * 10000) / 10000;
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var objectives = [];
    var seen = {};
    if (Array.isArray(raw.objectives)) {
      raw.objectives.slice(0, MAX_OBJECTIVES).forEach(function (item) {
        var c = cleanObjective(item);
        if (!c) return;
        if (c.id && seen[c.id]) return;
        if (c.id) seen[c.id] = true;
        objectives.push(c);
      });
    }
    return { objectives: objectives };
  }

  function objectivesInQuarter(state, quarter) {
    var items = state && Array.isArray(state.objectives) ? state.objectives : [];
    var q = isValidQuarter(quarter) ? quarter : quarterOf(todayString());
    return items.filter(function (o) { return o.quarter === q; });
  }

  function quarterStats(state, quarter) {
    var items = objectivesInQuarter(state, quarter);
    var krCount = 0;
    var doneKrs = 0;
    var progressSum = 0;
    items.forEach(function (o) {
      progressSum += objectiveProgress(o);
      (o.keyResults || []).forEach(function (kr) {
        krCount += 1;
        if (krProgress(kr) >= 1) doneKrs += 1;
      });
    });
    return {
      objectives: items.length,
      keyResults: krCount,
      doneKeyResults: doneKrs,
      avgProgress: items.length ? Math.round((progressSum / items.length) * 10000) / 10000 : 0
    };
  }

  function quartersInState(state) {
    var items = state && Array.isArray(state.objectives) ? state.objectives : [];
    var seen = {};
    var out = [];
    items.forEach(function (o) {
      if (o.quarter && !seen[o.quarter]) { seen[o.quarter] = true; out.push(o.quarter); }
    });
    var current = quarterOf(todayString());
    if (!seen[current]) out.push(current);
    out.sort(function (a, b) { return a < b ? 1 : -1; });
    return out;
  }

  return {
    TITLE_MAX: TITLE_MAX,
    MAX_KRS: MAX_KRS,
    isValidDay: isValidDay,
    todayString: todayString,
    isValidQuarter: isValidQuarter,
    quarterOf: quarterOf,
    quarterLabel: quarterLabel,
    parseNumber: parseNumber,
    cleanKr: cleanKr,
    krProgress: krProgress,
    parseKrLines: parseKrLines,
    krLines: krLines,
    cleanObjective: cleanObjective,
    validateObjective: validateObjective,
    objectiveProgress: objectiveProgress,
    normalizeState: normalizeState,
    objectivesInQuarter: objectivesInQuarter,
    quarterStats: quarterStats,
    quartersInState: quartersInState
  };
});

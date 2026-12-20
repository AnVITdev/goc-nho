/*
 * Nhịp Học — core.js
 * Logic thuần (không phụ thuộc DOM): kiểm tra việc/cài đặt, tính thời gian
 * còn lại theo mốc kết thúc, vòng lặp Pomodoro và thống kê phiên tập trung.
 * Dùng được ở trình duyệt (window.NhipHocCore) và Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NhipHocCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TASK_TEXT_MAX = 120;
  var ESTIMATE_MIN = 1;
  var ESTIMATE_MAX = 8;
  var SETTING_MIN = 1;
  var SETTING_MAX = 120;

  var MODES = [
    { id: 'focus', label: 'Tập trung' },
    { id: 'short', label: 'Nghỉ ngắn' },
    { id: 'long', label: 'Nghỉ dài' }
  ];
  var MODE_LABEL = { focus: 'Tập trung', short: 'Nghỉ ngắn', long: 'Nghỉ dài' };
  var SETTING_KEYS = { focus: 'focusMin', short: 'shortMin', long: 'longMin' };
  var DEFAULT_SETTINGS = { focusMin: 25, shortMin: 5, longMin: 15 };

  var MESSAGES = {
    taskRequired: 'Nhập tên việc cần làm.',
    taskTooLong: 'Tên việc tối đa 120 ký tự.',
    estimateInvalid: 'Số phiên ước lượng phải từ 1 đến 8.',
    focusInvalid: 'Phiên tập trung phải từ 1 đến 120 phút.',
    shortInvalid: 'Nghỉ ngắn phải từ 1 đến 120 phút.',
    longInvalid: 'Nghỉ dài phải từ 1 đến 120 phút.'
  };

  /* ---------- Ngày tháng ---------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m) {
    var D = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return D[m - 1] || 0;
  }

  function parseDay(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    return { y: y, m: mo, d: d };
  }

  function isValidDay(str) { return parseDay(str) !== null; }
  function formatDay(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }

  function toSerial(dayStr) {
    var p = parseDay(dayStr);
    if (!p) return NaN;
    return Date.UTC(p.y, p.m - 1, p.d) / 86400000;
  }

  function fromSerial(serial) {
    var dt = new Date(serial * 86400000);
    return formatDay(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  function addDays(dayStr, n) {
    var s = toSerial(dayStr);
    if (!isFinite(s)) return null;
    return fromSerial(s + Math.round(Number(n) || 0));
  }

  function todayString(now) {
    var d = now instanceof Date ? now : new Date();
    return formatDay(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function displayDay(dayStr) {
    var p = parseDay(dayStr);
    if (!p) return '';
    return pad2(p.d) + '/' + pad2(p.m);
  }

  /* ---------- Kiểm tra dữ liệu ---------- */

  function cleanText(v) { return typeof v === 'string' ? v.trim() : ''; }

  function parseBoundedInt(value, min, max) {
    var raw = typeof value === 'string' ? value.trim() : value;
    if (raw === '' || raw === undefined || raw === null) return null;
    if (typeof raw === 'string' && !/^\d+$/.test(raw)) return null;
    var n = Number(raw);
    if (!isFinite(n) || Math.floor(n) !== n || n < min || n > max) return null;
    return n;
  }

  function validateTask(input) {
    input = input || {};
    var errors = {};
    var text = cleanText(input.text);
    if (!text) errors.text = MESSAGES.taskRequired;
    else if (text.length > TASK_TEXT_MAX) errors.text = MESSAGES.taskTooLong;
    var estimate = parseBoundedInt(input.estimate, ESTIMATE_MIN, ESTIMATE_MAX);
    if (estimate === null) errors.estimate = MESSAGES.estimateInvalid;
    var ok = Object.keys(errors).length === 0;
    return { ok: ok, errors: errors, value: ok ? { text: text, estimate: estimate } : null };
  }

  function validateSettings(input) {
    input = input || {};
    var errors = {};
    var focusMin = parseBoundedInt(input.focusMin, SETTING_MIN, SETTING_MAX);
    var shortMin = parseBoundedInt(input.shortMin, SETTING_MIN, SETTING_MAX);
    var longMin = parseBoundedInt(input.longMin, SETTING_MIN, SETTING_MAX);
    if (focusMin === null) errors.focusMin = MESSAGES.focusInvalid;
    if (shortMin === null) errors.shortMin = MESSAGES.shortInvalid;
    if (longMin === null) errors.longMin = MESSAGES.longInvalid;
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { focusMin: focusMin, shortMin: shortMin, longMin: longMin } : null
    };
  }

  function cleanSettings(raw) {
    var res = validateSettings(raw || {});
    return res.ok ? res.value : { focusMin: DEFAULT_SETTINGS.focusMin, shortMin: DEFAULT_SETTINGS.shortMin, longMin: DEFAULT_SETTINGS.longMin };
  }

  function cleanTask(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var text = cleanText(raw.text);
    if (!text || text.length > TASK_TEXT_MAX) return null;
    var estimate = parseBoundedInt(raw.estimate, ESTIMATE_MIN, ESTIMATE_MAX);
    if (estimate === null) return null;
    var focused = parseBoundedInt(raw.focusedCount, 0, 100000);
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      text: text,
      estimate: estimate,
      done: raw.done === true,
      focusedCount: focused === null ? 0 : focused,
      createdDay: isValidDay(raw.createdDay) ? raw.createdDay : null
    };
  }

  function cleanSession(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (!isValidDay(raw.day)) return null;
    var minutes = parseBoundedInt(raw.minutes, 1, 100000);
    if (minutes === null) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      day: raw.day,
      minutes: minutes,
      taskId: typeof raw.taskId === 'string' ? raw.taskId : null,
      taskText: cleanText(raw.taskText) || null
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var tasks = [];
    if (Array.isArray(raw.tasks)) {
      raw.tasks.forEach(function (t) { var c = cleanTask(t); if (c) tasks.push(c); });
    }
    var sessions = [];
    if (Array.isArray(raw.sessions)) {
      raw.sessions.forEach(function (s) { var c = cleanSession(s); if (c) sessions.push(c); });
    }
    return { tasks: tasks, sessions: sessions, settings: cleanSettings(raw.settings) };
  }

  /* ---------- Đồng hồ & vòng lặp ---------- */

  function durationMs(mode, settings) {
    var s = cleanSettings(settings);
    var key = SETTING_KEYS[mode] || 'focusMin';
    return s[key] * 60000;
  }

  /** Giây còn lại làm tròn lên tới giây kế tiếp (còn 24:59 ngay sau khi bắt đầu). */
  function remainingSeconds(endAtMs, nowMs) {
    var end = Number(endAtMs), now = Number(nowMs);
    if (!isFinite(end) || !isFinite(now)) return 0;
    return Math.max(0, Math.ceil((end - now) / 1000));
  }

  function formatClock(totalSeconds) {
    var s = Math.max(0, Math.round(Number(totalSeconds) || 0));
    var m = Math.floor(s / 60);
    var sec = s - m * 60;
    return pad2(m) + ':' + pad2(sec);
  }

  /**
   * Phần tiếp theo sau khi một phần kết thúc đúng hạn.
   * completedFocusCount gồm cả phiên vừa xong: mỗi 4 phiên tập trung -> nghỉ dài.
   */
  function nextMode(completedMode, completedFocusCount) {
    if (completedMode === 'focus') {
      var c = Math.floor(Number(completedFocusCount) || 0);
      return c > 0 && c % 4 === 0 ? 'long' : 'short';
    }
    return 'focus';
  }

  /* ---------- Thống kê ---------- */

  function summarizeDay(sessions, day) {
    var list = sessions || [];
    var minutes = 0, count = 0;
    list.forEach(function (s) {
      if (s.day === day) { minutes += s.minutes; count += 1; }
    });
    return { minutes: minutes, sessions: count };
  }

  /** 7 ngày kết thúc ở endDay (mặc định hôm nay), cũ nhất trước. */
  function weekStats(sessions, endDay) {
    var end = isValidDay(endDay) ? endDay : todayString();
    var out = [];
    for (var i = 6; i >= 0; i--) {
      var day = addDays(end, -i);
      var s = summarizeDay(sessions, day);
      out.push({ day: day, label: displayDay(day), minutes: s.minutes, sessions: s.sessions });
    }
    return out;
  }

  function taskProgress(task) {
    if (!task) return { focused: 0, estimate: 0, pct: 0, remaining: 0 };
    var focused = parseBoundedInt(task.focusedCount, 0, 100000) || 0;
    var estimate = parseBoundedInt(task.estimate, ESTIMATE_MIN, ESTIMATE_MAX) || 0;
    return {
      focused: focused,
      estimate: estimate,
      pct: estimate > 0 ? Math.min(100, Math.round((focused / estimate) * 100)) : 0,
      remaining: Math.max(0, estimate - focused)
    };
  }

  return {
    VERSION: '1.0.0',
    TASK_TEXT_MAX: TASK_TEXT_MAX,
    ESTIMATE_MIN: ESTIMATE_MIN,
    ESTIMATE_MAX: ESTIMATE_MAX,
    SETTING_MIN: SETTING_MIN,
    SETTING_MAX: SETTING_MAX,
    MODES: MODES,
    MODE_LABEL: MODE_LABEL,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    MESSAGES: MESSAGES,
    todayString: todayString,
    addDays: addDays,
    displayDay: displayDay,
    isValidDay: isValidDay,
    validateTask: validateTask,
    validateSettings: validateSettings,
    cleanSettings: cleanSettings,
    normalizeState: normalizeState,
    durationMs: durationMs,
    remainingSeconds: remainingSeconds,
    formatClock: formatClock,
    nextMode: nextMode,
    summarizeDay: summarizeDay,
    weekStats: weekStats,
    taskProgress: taskProgress
  };
});

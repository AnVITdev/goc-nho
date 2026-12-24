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

  var PRIORITIES = ['low', 'medium', 'high'];
  var PRIORITY_LABEL = { low: 'Thấp', medium: 'Trung bình', high: 'Cao' };
  var STATUSES = ['todo', 'doing', 'done'];
  var STATUS_LABEL = { todo: 'Việc cần làm', doing: 'Đang làm', done: 'Đã xong' };
  var RECURRENCE_FREQS = ['daily', 'weekly'];
  var PROJECT_NAME_MAX = 40;
  var PROJECT_COLOR_DEFAULT = '#2563eb';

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

  function cleanDayOrNull(v) { return isValidDay(v) ? v : null; }

  function cleanTimeStr(v) {
    return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null;
  }

  function timeToMinutes(t) {
    var m = cleanTimeStr(t);
    if (!m) return null;
    return Number(m.slice(0, 2)) * 60 + Number(m.slice(3, 5));
  }

  function cleanRecurrence(raw, startDay) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (RECURRENCE_FREQS.indexOf(raw.freq) === -1) return null;
    if (!isValidDay(startDay)) return null;
    var until = cleanDayOrNull(raw.untilDay);
    if (until && until < startDay) until = startDay;
    return { freq: raw.freq, untilDay: until };
  }

  function cleanExceptions(raw, startDay) {
    var out = [];
    var seen = {};
    if (!Array.isArray(raw)) return out;
    raw.slice(0, 366).forEach(function (ex) {
      if (!ex || typeof ex !== 'object' || Array.isArray(ex)) return;
      if (!isValidDay(ex.day) || seen[ex.day]) return;
      if (ex.action === 'skipped' || ex.action === 'done') {
        seen[ex.day] = true;
        out.push({ day: ex.day, action: ex.action });
      } else if (ex.action === 'moved') {
        var to = cleanDayOrNull(ex.movedTo);
        if (!to || to === ex.day) return;
        seen[ex.day] = true;
        out.push({ day: ex.day, action: 'moved', movedTo: to });
      }
    });
    out.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
    return out;
  }

  function cleanProject(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = cleanText(raw.name);
    if (!name || name.length > PROJECT_NAME_MAX) return null;
    var color = typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color)
      ? raw.color : PROJECT_COLOR_DEFAULT;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      name: name,
      color: color
    };
  }

  function cleanProjects(list) {
    var out = [];
    var seen = {};
    if (!Array.isArray(list)) return out;
    list.slice(0, 100).forEach(function (raw) {
      var p = cleanProject(raw);
      if (!p) return;
      if (p.id && seen[p.id]) return;
      if (p.id) seen[p.id] = true;
      out.push(p);
    });
    return out;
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
    var scheduledDay = cleanDayOrNull(raw.scheduledDay);
    var start = cleanTimeStr(raw.scheduledStart);
    var end = cleanTimeStr(raw.scheduledEnd);
    if (start && end && timeToMinutes(end) <= timeToMinutes(start)) { start = null; end = null; }
    var status = STATUSES.indexOf(raw.status) !== -1
      ? raw.status
      : (raw.done === true ? 'done' : 'todo');
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      text: text,
      estimate: estimate,
      done: status === 'done',
      focusedCount: focused === null ? 0 : focused,
      createdDay: isValidDay(raw.createdDay) ? raw.createdDay : null,
      projectId: typeof raw.projectId === 'string' && raw.projectId ? raw.projectId : null,
      parentId: typeof raw.parentId === 'string' && raw.parentId ? raw.parentId : null,
      priority: PRIORITIES.indexOf(raw.priority) !== -1 ? raw.priority : 'medium',
      status: status,
      dueDay: cleanDayOrNull(raw.dueDay),
      scheduledDay: scheduledDay,
      scheduledStart: start,
      scheduledEnd: end,
      recurrence: cleanRecurrence(raw.recurrence, scheduledDay),
      exceptions: cleanExceptions(raw.exceptions, scheduledDay),
      subjectId: typeof raw.subjectId === 'string' && raw.subjectId ? raw.subjectId : null,
      subjectName: typeof raw.subjectName === 'string' && raw.subjectName.trim() && raw.subjectName.trim().length <= 80
        ? raw.subjectName.trim() : null
    };
  }

  function cleanTimerSession(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var kind = raw.kind === 'countdown' ? 'countdown' : 'pomodoro';
    var mode = MODES.some(function (m) { return m.id === raw.mode; }) ? raw.mode : 'focus';
    var custom = kind === 'countdown' ? parseBoundedInt(raw.customMinutes, 1, 480) : null;
    if (kind === 'countdown' && custom === null) kind = 'pomodoro';
    var endAt = Number(raw.endAt);
    var running = raw.running === true && isFinite(endAt) && endAt > 0;
    var remaining = Number(raw.remainingMs);
    var total = Number(raw.totalMs);
    var startedAt = Number(raw.startedAt);
    return {
      sessionId: typeof raw.sessionId === 'string' && raw.sessionId ? raw.sessionId : null,
      kind: kind,
      mode: mode,
      customMinutes: custom,
      taskId: typeof raw.taskId === 'string' && raw.taskId ? raw.taskId : null,
      endAt: running ? endAt : null,
      startedAt: isFinite(startedAt) && startedAt > 0 ? startedAt : null,
      remainingMs: isFinite(remaining) && remaining > 0 ? remaining : null,
      totalMs: isFinite(total) && total > 0 ? total : null,
      running: running
    };
  }

  function cleanPreset(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var subjectName = cleanText(raw.subjectName);
    if (!subjectName || subjectName.length > 80) return null;
    var focusMin = parseBoundedInt(raw.focusMin, SETTING_MIN, SETTING_MAX);
    var shortMin = parseBoundedInt(raw.shortMin, SETTING_MIN, SETTING_MAX);
    var longMin = parseBoundedInt(raw.longMin, SETTING_MIN, SETTING_MAX);
    if (focusMin === null || shortMin === null || longMin === null) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      subjectName: subjectName,
      focusMin: focusMin,
      shortMin: shortMin,
      longMin: longMin
    };
  }

  function cleanPresets(list) {
    var out = [];
    var seen = {};
    if (!Array.isArray(list)) return out;
    list.slice(0, 20).forEach(function (raw) {
      var p = cleanPreset(raw);
      if (!p) return;
      var key = p.subjectName.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push(p);
    });
    return out;
  }

  function validatePreset(input) {
    input = input || {};
    var errors = {};
    var subjectName = cleanText(input.subjectName);
    if (!subjectName) errors.subjectName = 'Nhập tên môn cho mẫu Pomodoro.';
    else if (subjectName.length > 80) errors.subjectName = 'Tên môn tối đa 80 ký tự.';
    var res = validateSettings(input);
    if (!res.ok) {
      Object.keys(res.errors).forEach(function (k) { errors[k] = res.errors[k]; });
    }
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? {
        subjectName: subjectName,
        focusMin: res.value.focusMin,
        shortMin: res.value.shortMin,
        longMin: res.value.longMin
      } : null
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
    var projects = cleanProjects(raw.projects);
    var projectIds = {};
    projects.forEach(function (p) { if (p.id) projectIds[p.id] = true; });
    var taskIds = {};
    tasks.forEach(function (t) { if (t.id) taskIds[t.id] = true; });
    tasks.forEach(function (t) {
      if (t.projectId && !projectIds[t.projectId]) t.projectId = null;
      if (t.parentId && (t.parentId === t.id || !taskIds[t.parentId])) t.parentId = null;
    });
    return {
      tasks: tasks,
      sessions: sessions,
      settings: cleanSettings(raw.settings),
      projects: projects,
      timerSession: cleanTimerSession(raw.timerSession),
      pomodoroPresets: cleanPresets(raw.pomodoroPresets)
    };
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

  /* ---------- Kế hoạch: lịch, lặp lại, xung đột, ICS ---------- */

  function mondayOf(dayStr) {
    if (!isValidDay(dayStr)) return null;
    var p = parseDay(dayStr);
    var dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
    return addDays(dayStr, -((dow + 6) % 7));
  }

  function weekDays(dayStr) {
    var mon = mondayOf(dayStr);
    if (!mon) return [];
    var out = [];
    for (var i = 0; i < 7; i++) out.push(addDays(mon, i));
    return out;
  }

  function exceptionMap(task) {
    var map = {};
    ((task && task.exceptions) || []).forEach(function (ex) {
      if (ex && isValidDay(ex.day)) map[ex.day] = ex;
    });
    return map;
  }

  function inRange(day, start, end) { return day >= start && day <= end; }

  /**
   * Mở rộng việc thành các lần xuất hiện trong [rangeStart, rangeEnd].
   * Ngoại lệ 'skipped' ẩn lần đó, 'moved' đổi lần đó sang movedTo,
   * 'done' giữ lần đó với dấu đã xong.
   */
  function expandOccurrences(task, rangeStart, rangeEnd) {
    if (!task || !isValidDay(rangeStart) || !isValidDay(rangeEnd) || rangeStart > rangeEnd) return [];
    var map = exceptionMap(task);
    var out = [];
    function push(day, ex) {
      out.push({
        taskId: task.id || '',
        day: day,
        start: task.scheduledStart || null,
        end: task.scheduledEnd || null,
        exception: ex ? { day: ex.day, action: ex.action, movedTo: ex.movedTo || null } : null
      });
    }
    var base = cleanDayOrNull(task.scheduledDay);
    if (!task.recurrence) {
      var ex0 = base ? map[base] : null;
      if (base && ex0 && ex0.action === 'moved') {
        if (inRange(ex0.movedTo, rangeStart, rangeEnd)) push(ex0.movedTo, ex0);
      } else if (base && inRange(base, rangeStart, rangeEnd) && !(ex0 && ex0.action === 'skipped')) {
        push(base, ex0);
      }
      return out;
    }
    if (!base) return [];
    var until = cleanDayOrNull(task.recurrence.untilDay) || rangeEnd;
    if (until > rangeEnd) until = rangeEnd;
    var step = task.recurrence.freq === 'daily' ? 1 : 7;
    var cur = base;
    var guard = 0;
    while (cur && cur <= until && guard < 1100) {
      var ex = map[cur];
      if (ex && ex.action === 'moved' || ex && ex.action === 'skipped') {
        /* ẩn lần gốc; lần dời được thêm ở dưới */
      } else if (inRange(cur, rangeStart, rangeEnd)) {
        push(cur, ex);
      }
      cur = addDays(cur, step);
      guard += 1;
    }
    Object.keys(map).forEach(function (day) {
      var ex = map[day];
      if (ex.action === 'moved' && inRange(ex.movedTo, rangeStart, rangeEnd)) push(ex.movedTo, ex);
    });
    out.sort(function (a, b) {
      if (a.day !== b.day) return a.day < b.day ? -1 : 1;
      return (a.start || '') < (b.start || '') ? -1 : (a.start || '') > (b.start || '') ? 1 : 0;
    });
    return out;
  }

  function isSeriesDate(task, day) {
    var start = task ? cleanDayOrNull(task.scheduledDay) : null;
    if (!start || !isValidDay(day)) return false;
    if (!task.recurrence) return day === start;
    if (day < start) return false;
    var until = cleanDayOrNull(task.recurrence.untilDay);
    if (until && day > until) return false;
    var step = task.recurrence.freq === 'daily' ? 1 : 7;
    return (toSerial(day) - toSerial(start)) % step === 0;
  }

  function copyTaskWithExceptions(task, exceptions) {
    var copy = {};
    Object.keys(task).forEach(function (k) { copy[k] = task[k]; });
    copy.exceptions = exceptions;
    return copy;
  }

  /** Trả bản sao việc sau khi đặt ngoại lệ cho một lần; null nếu không hợp lệ. */
  function withOccurrenceException(task, day, action, movedTo) {
    if (!task || ['skipped', 'done', 'moved'].indexOf(action) === -1) return null;
    if (!isSeriesDate(task, day)) return null;
    if (action === 'moved' && (!isValidDay(movedTo) || movedTo === day)) return null;
    var list = cleanExceptions(task.exceptions, task.scheduledDay)
      .filter(function (ex) { return ex.day !== day; });
    if (action === 'moved') list.push({ day: day, action: action, movedTo: movedTo });
    else list.push({ day: day, action: action });
    list.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
    return copyTaskWithExceptions(task, list);
  }

  /** Trả bản sao việc đã gỡ ngoại lệ của một ngày. */
  function removeOccurrenceException(task, day) {
    if (!task || !isValidDay(day)) return null;
    var list = cleanExceptions(task.exceptions, task.scheduledDay)
      .filter(function (ex) { return ex.day !== day; });
    return copyTaskWithExceptions(task, list);
  }

  /** Các lần xuất hiện có giờ chồng lên [start, end) trong cùng một ngày. */
  function occurrenceConflicts(tasks, candidate) {
    if (!candidate || !isValidDay(candidate.day)) return [];
    var cs = timeToMinutes(candidate.start);
    if (cs === null) return [];
    var ce = timeToMinutes(candidate.end);
    if (ce === null || ce <= cs) ce = cs + 60;
    var out = [];
    (tasks || []).forEach(function (task) {
      if (!task || (candidate.taskId && task.id === candidate.taskId)) return;
      expandOccurrences(task, candidate.day, candidate.day).forEach(function (occ) {
        var os = timeToMinutes(occ.start);
        if (os === null || (occ.exception && occ.exception.action === 'done')) return;
        var oe = timeToMinutes(occ.end);
        if (oe === null || oe <= os) oe = os + 60;
        if (cs < oe && os < ce) {
          out.push({ taskId: task.id, text: task.text, day: occ.day, start: occ.start, end: occ.end });
        }
      });
    });
    return out;
  }

  function minutesForTaskDay(sessions, taskId, day) {
    var sum = 0;
    (sessions || []).forEach(function (s) {
      if (s && s.taskId === taskId && s.day === day && isFinite(Number(s.minutes))) sum += Number(s.minutes);
    });
    return sum;
  }

  function taskMinutes(sessions, taskId) {
    var sum = 0;
    (sessions || []).forEach(function (s) {
      if (s && s.taskId === taskId && isFinite(Number(s.minutes))) sum += Number(s.minutes);
    });
    return sum;
  }

  function subtaskProgress(tasks, parentId) {
    var subs = (tasks || []).filter(function (t) { return t && t.parentId === parentId; });
    var done = subs.filter(function (t) { return t.done === true || t.status === 'done'; }).length;
    return { total: subs.length, done: done, pct: subs.length ? Math.round((done / subs.length) * 100) : 0 };
  }

  function inboxTasks(tasks) {
    return (tasks || []).filter(function (t) {
      return t && !t.parentId && !t.scheduledDay && t.done !== true && t.status !== 'done';
    });
  }

  function validateProject(input) {
    input = input || {};
    var errors = {};
    var name = cleanText(input.name);
    if (!name) errors.name = 'Nhập tên dự án.';
    else if (name.length > PROJECT_NAME_MAX) errors.name = 'Tên dự án tối đa 40 ký tự.';
    var color = PROJECT_COLOR_DEFAULT;
    if (input.color !== undefined && input.color !== '' && input.color !== null) {
      if (typeof input.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.color)) color = input.color;
      else errors.color = 'Mã màu phải có dạng #RRGGBB.';
    }
    var ok = Object.keys(errors).length === 0;
    return { ok: ok, errors: errors, value: ok ? { name: name, color: color } : null };
  }

  function icsEscape(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r\n|\r|\n/g, '\\n');
  }

  var utf8Encoder = null;
  function utf8Bytes(ch) {
    if (typeof TextEncoder === 'function') {
      if (!utf8Encoder) utf8Encoder = new TextEncoder();
      return utf8Encoder.encode(ch).length;
    }
    return unescape(encodeURIComponent(ch)).length;
  }

  function icsFold(line) {
    var chunks = [];
    var cur = '';
    var bytes = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      var len = utf8Bytes(ch);
      if (bytes + len > 73 && cur) {
        chunks.push(cur);
        cur = ' ' + ch;
        bytes = 1 + len;
      } else {
        cur += ch;
        bytes += len;
      }
    }
    chunks.push(cur);
    return chunks.join('\r\n');
  }

  function icsDateTimeFromMinutes(day, minutes) {
    var p = parseDay(day);
    if (!p) return null;
    var d = new Date(Date.UTC(p.y, p.m - 1, p.d) + minutes * 60000);
    return formatDay(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()).replace(/-/g, '') +
      'T' + pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + '00';
  }

  function icsStamp(date) {
    return formatDay(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()).replace(/-/g, '') +
      'T' + pad2(date.getUTCHours()) + pad2(date.getUTCMinutes()) + pad2(date.getUTCSeconds()) + 'Z';
  }

  /** Xuất lịch ICS cho các lần xuất hiện từ fromDay (tối đa maxEvents sự kiện). */
  function toICS(tasks, options) {
    options = options || {};
    var now = options.now instanceof Date && isFinite(options.now.getTime()) ? options.now : new Date();
    var from = isValidDay(options.fromDay) ? options.fromDay : todayString(now);
    var maxEvents = parseBoundedInt(options.maxEvents, 1, 1000);
    if (maxEvents === null) maxEvents = 200;
    var horizon = addDays(from, 366);
    var events = [];
    (tasks || []).forEach(function (task) {
      if (!task || task.parentId || events.length >= maxEvents) return;
      var until = horizon;
      if (task.recurrence && isValidDay(task.recurrence.untilDay) && task.recurrence.untilDay < horizon) {
        until = task.recurrence.untilDay;
      }
      expandOccurrences(task, from, until).forEach(function (occ) {
        if (events.length < maxEvents) events.push({ task: task, occ: occ });
      });
    });
    events.sort(function (a, b) {
      if (a.occ.day !== b.occ.day) return a.occ.day < b.occ.day ? -1 : 1;
      return (a.occ.start || '') < (b.occ.start || '') ? -1 : (a.occ.start || '') > (b.occ.start || '') ? 1 : 0;
    });
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Goc Nho//Nhip Hoc Planner//VI',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Góc nhỏ'
    ];
    var stamp = icsStamp(now);
    events.forEach(function (ev) {
      var task = ev.task;
      var occ = ev.occ;
      var desc = [];
      desc.push('Ưu tiên: ' + (PRIORITY_LABEL[task.priority] || PRIORITY_LABEL.medium));
      if (task.recurrence) {
        desc.push(task.recurrence.freq === 'daily' ? 'Lặp hằng ngày' : 'Lặp hằng tuần');
        if (task.recurrence.untilDay) desc.push('đến ' + task.recurrence.untilDay);
      }
      if (isValidDay(task.dueDay)) desc.push('Hạn chót: ' + task.dueDay);
      if (occ.exception && occ.exception.action === 'done') desc.push('Đã xong lần này');
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + (task.id || 'task') + '-' + occ.day + '@goc-nho');
      lines.push('DTSTAMP:' + stamp);
      if (occ.start) {
        var startMin = timeToMinutes(occ.start);
        var endMin = timeToMinutes(occ.end);
        if (endMin === null || endMin <= startMin) endMin = startMin + 60;
        lines.push('DTSTART:' + icsDateTimeFromMinutes(occ.day, startMin));
        lines.push('DTEND:' + icsDateTimeFromMinutes(occ.day, endMin));
      } else {
        lines.push('DTSTART;VALUE=DATE:' + occ.day.replace(/-/g, ''));
        lines.push('DTEND;VALUE=DATE:' + addDays(occ.day, 1).replace(/-/g, ''));
      }
      lines.push('SUMMARY:' + icsEscape(task.text));
      lines.push('DESCRIPTION:' + icsEscape(desc.join(' · ')));
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(icsFold).join('\r\n') + '\r\n';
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
    PRIORITIES: PRIORITIES,
    PRIORITY_LABEL: PRIORITY_LABEL,
    STATUSES: STATUSES,
    STATUS_LABEL: STATUS_LABEL,
    PROJECT_NAME_MAX: PROJECT_NAME_MAX,
    mondayOf: mondayOf,
    weekDays: weekDays,
    expandOccurrences: expandOccurrences,
    isSeriesDate: isSeriesDate,
    withOccurrenceException: withOccurrenceException,
    removeOccurrenceException: removeOccurrenceException,
    occurrenceConflicts: occurrenceConflicts,
    minutesForTaskDay: minutesForTaskDay,
    taskMinutes: taskMinutes,
    subtaskProgress: subtaskProgress,
    inboxTasks: inboxTasks,
    cleanProject: cleanProject,
    validateProject: validateProject,
    cleanTimerSession: cleanTimerSession,
    cleanPreset: cleanPreset,
    cleanPresets: cleanPresets,
    validatePreset: validatePreset,
    toICS: toICS,
    summarizeDay: summarizeDay,
    weekStats: weekStats,
    taskProgress: taskProgress
  };
});

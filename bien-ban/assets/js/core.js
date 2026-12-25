/*
 * Biên Bản Họp — core.js
 * Logic thuần (không phụ thuộc DOM): biên bản gồm tiêu đề, ngày, người
 * tham dự, quyết định và đầu việc; chuyển đầu việc chưa xong thành
 * nhiệm vụ cho Nhịp Học (app.js ghi qua NhipHocCore).
 * Dùng được ở trình duyệt (window.BienBanCore) và Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BienBanCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TITLE_MAX = 120;
  var PERSON_MAX = 60;
  var DECISION_MAX = 300;
  var ACTION_MAX = 200;
  var OWNER_MAX = 60;
  var NOTE_MAX = 1000;
  var MAX_MEETINGS = 200;
  var MAX_ITEMS = 30;

  /* ---------- Tiện ích ---------- */

  function cleanText(v) { return typeof v === 'string' ? v.trim() : ''; }

  function foldText(s) {
    return String(s === undefined || s === null ? '' : s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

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

  function parseLines(text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(function (line) { return line.trim(); })
      .filter(function (line) { return line !== ''; });
  }

  function parseAttendees(text) {
    var out = [];
    parseLines(text).forEach(function (line) {
      line.split(/[,;]/).forEach(function (part) {
        var name = part.trim().slice(0, PERSON_MAX);
        if (name) out.push(name);
      });
    });
    return out.slice(0, MAX_ITEMS);
  }

  function parseActionLines(text) {
    return parseLines(text).slice(0, MAX_ITEMS).map(function (line) {
      var idx = line.indexOf('|');
      if (idx === -1) return { text: line.slice(0, ACTION_MAX), owner: '', done: false };
      return {
        text: line.slice(0, idx).trim().slice(0, ACTION_MAX),
        owner: line.slice(idx + 1).trim().slice(0, OWNER_MAX),
        done: false
      };
    }).filter(function (a) { return a.text !== ''; });
  }

  function actionLines(actions) {
    return (actions || []).map(function (a) {
      return a.owner ? a.text + ' | ' + a.owner : a.text;
    }).join('\n');
  }

  /* ---------- Biên bản ---------- */

  function cleanActions(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.slice(0, MAX_ITEMS).forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      var text = cleanText(item.text).slice(0, ACTION_MAX);
      if (!text) return;
      out.push({
        text: text,
        owner: cleanText(item.owner).slice(0, OWNER_MAX),
        done: item.done === true
      });
    });
    return out;
  }

  function cleanStringList(raw, maxLen) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.slice(0, MAX_ITEMS).forEach(function (item) {
      var s = cleanText(item).slice(0, maxLen);
      if (s) out.push(s);
    });
    return out;
  }

  function cleanMeeting(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var title = cleanText(raw.title).slice(0, TITLE_MAX);
    if (!title) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      title: title,
      day: isValidDay(raw.day) ? raw.day : todayString(),
      attendees: cleanStringList(raw.attendees, PERSON_MAX),
      decisions: cleanStringList(raw.decisions, DECISION_MAX),
      actions: cleanActions(raw.actions),
      note: cleanText(raw.note).slice(0, NOTE_MAX),
      updatedAt: isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) >= 0 ? Number(raw.updatedAt) : 0
    };
  }

  function validateMeeting(input) {
    input = input || {};
    var errors = {};
    var title = cleanText(input.title);
    if (!title) errors.title = 'Hãy nhập tiêu đề cuộc họp.';
    else if (title.length > TITLE_MAX) errors.title = 'Tiêu đề tối đa 120 ký tự.';
    var day = cleanText(input.day) || todayString();
    if (!isValidDay(day)) errors.day = 'Ngày họp chưa hợp lệ.';
    if (Object.keys(errors).length) return { ok: false, errors: errors };
    return {
      ok: true,
      value: {
        title: title,
        day: day,
        attendees: Array.isArray(input.attendees) ? input.attendees : parseAttendees(input.attendeesText || ''),
        decisions: Array.isArray(input.decisions) ? input.decisions : parseLines(input.decisionsText || ''),
        actions: Array.isArray(input.actions) ? cleanActions(input.actions) : parseActionLines(input.actionsText || ''),
        note: cleanText(input.note).slice(0, NOTE_MAX)
      }
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var meetings = [];
    var seen = {};
    if (Array.isArray(raw.meetings)) {
      raw.meetings.slice(0, MAX_MEETINGS).forEach(function (item) {
        var c = cleanMeeting(item);
        if (!c) return;
        if (c.id && seen[c.id]) return;
        if (c.id) seen[c.id] = true;
        meetings.push(c);
      });
    }
    return { meetings: meetings };
  }

  function searchMeetings(state, query) {
    var items = state && Array.isArray(state.meetings) ? state.meetings : [];
    var q = foldText(query || '').trim();
    if (!q) return items.slice();
    return items.filter(function (m) {
      var hay = foldText(
        m.title + ' ' + (m.attendees || []).join(' ') + ' ' + (m.decisions || []).join(' ') + ' ' +
        (m.actions || []).map(function (a) { return a.text + ' ' + a.owner; }).join(' ') + ' ' + (m.note || '')
      );
      return hay.indexOf(q) !== -1;
    });
  }

  function actionsToTaskInputs(meeting) {
    if (!meeting || !Array.isArray(meeting.actions)) return [];
    var out = [];
    meeting.actions.forEach(function (a) {
      if (a.done) return;
      out.push({
        text: '[Họp] ' + a.text + (a.owner ? ' — ' + a.owner : ''),
        scheduledDay: isValidDay(meeting.day) ? meeting.day : todayString(),
        estimate: 1
      });
    });
    return out;
  }

  function meetingsOnDay(state, day) {
    var items = state && Array.isArray(state.meetings) ? state.meetings : [];
    var target = isValidDay(day) ? day : todayString();
    return items.filter(function (m) { return m.day === target; });
  }

  return {
    TITLE_MAX: TITLE_MAX,
    NOTE_MAX: NOTE_MAX,
    isValidDay: isValidDay,
    todayString: todayString,
    foldText: foldText,
    parseLines: parseLines,
    parseAttendees: parseAttendees,
    parseActionLines: parseActionLines,
    actionLines: actionLines,
    cleanMeeting: cleanMeeting,
    validateMeeting: validateMeeting,
    normalizeState: normalizeState,
    searchMeetings: searchMeetings,
    actionsToTaskInputs: actionsToTaskInputs,
    meetingsOnDay: meetingsOnDay
  };
});

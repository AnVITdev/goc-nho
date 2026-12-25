/*
 * Theo Dõi Ứng Tuyển — core.js
 * Logic thuần (không phụ thuộc DOM): hồ sơ ứng tuyển theo giai đoạn,
 * thống kê đường ống tuyển dụng và tìm kiếm không dấu.
 * Dùng được ở trình duyệt (window.UngTuyenCore) và Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.UngTuyenCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var COMPANY_MAX = 80;
  var ROLE_MAX = 80;
  var CONTACT_MAX = 80;
  var LINK_MAX = 300;
  var NOTE_MAX = 500;
  var MAX_APPS = 200;

  var STAGES = ['Đã lưu', 'Đã gửi', 'Phỏng vấn', 'Kiểm tra năng lực', 'Chờ kết quả', 'Có offer', 'Trượt', 'Từ chối'];
  var TERMINAL_STAGES = { 'Có offer': true, 'Trượt': true, 'Từ chối': true };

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

  function daySerial(dayStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayStr || '');
    if (!m) return NaN;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000;
  }

  function todayString() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function cleanHttpLink(v) {
    var s = cleanText(v).slice(0, LINK_MAX);
    if (!s) return '';
    return /^https?:\/\//i.test(s) ? s : '';
  }

  /* ---------- Hồ sơ ứng tuyển ---------- */

  function cleanApplication(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var company = cleanText(raw.company).slice(0, COMPANY_MAX);
    var role = cleanText(raw.role).slice(0, ROLE_MAX);
    if (!company && !role) return null;
    var salary = Number(raw.salaryExpect);
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      company: company,
      role: role,
      stage: STAGES.indexOf(raw.stage) !== -1 ? raw.stage : 'Đã lưu',
      appliedDay: isValidDay(raw.appliedDay) ? raw.appliedDay : null,
      interviewDay: isValidDay(raw.interviewDay) ? raw.interviewDay : null,
      salaryExpect: isFinite(salary) && salary >= 0 ? Math.floor(salary) : null,
      contact: cleanText(raw.contact).slice(0, CONTACT_MAX),
      link: cleanHttpLink(raw.link),
      note: cleanText(raw.note).slice(0, NOTE_MAX),
      updatedAt: isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) >= 0 ? Number(raw.updatedAt) : 0
    };
  }

  function validateApplication(input) {
    input = input || {};
    var errors = {};
    var company = cleanText(input.company);
    var role = cleanText(input.role);
    if (!company) errors.company = 'Hãy nhập tên công ty.';
    else if (company.length > COMPANY_MAX) errors.company = 'Tên công ty tối đa 80 ký tự.';
    if (role.length > ROLE_MAX) errors.role = 'Tên vị trí tối đa 80 ký tự.';
    var stage = cleanText(input.stage) || 'Đã lưu';
    if (STAGES.indexOf(stage) === -1) errors.stage = 'Giai đoạn chưa hợp lệ.';
    var appliedDay = cleanText(input.appliedDay);
    if (appliedDay && !isValidDay(appliedDay)) errors.appliedDay = 'Ngày gửi chưa hợp lệ.';
    var interviewDay = cleanText(input.interviewDay);
    if (interviewDay && !isValidDay(interviewDay)) errors.interviewDay = 'Ngày phỏng vấn chưa hợp lệ.';
    var salaryRaw = cleanText(input.salaryExpect) === '' ? null : Number(input.salaryExpect);
    if (salaryRaw !== null && !(isFinite(salaryRaw) && salaryRaw >= 0)) {
      errors.salaryExpect = 'Lương mong muốn phải là số không âm (để trống nếu chưa rõ).';
    }
    var link = cleanHttpLink(input.link);
    if (cleanText(input.link) && !link) errors.link = 'Chỉ nhận liên kết http/https hợp lệ.';
    if (Object.keys(errors).length) return { ok: false, errors: errors };
    return {
      ok: true,
      value: {
        company: company,
        role: role,
        stage: stage,
        appliedDay: appliedDay || null,
        interviewDay: interviewDay || null,
        salaryExpect: salaryRaw === null ? null : Math.floor(salaryRaw),
        contact: cleanText(input.contact).slice(0, CONTACT_MAX),
        link: link,
        note: cleanText(input.note).slice(0, NOTE_MAX)
      }
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var applications = [];
    var seen = {};
    if (Array.isArray(raw.applications)) {
      raw.applications.slice(0, MAX_APPS).forEach(function (item) {
        var c = cleanApplication(item);
        if (!c) return;
        if (c.id && seen[c.id]) return;
        if (c.id) seen[c.id] = true;
        applications.push(c);
      });
    }
    return { applications: applications };
  }

  function searchApplications(state, query, stage) {
    var apps = state && Array.isArray(state.applications) ? state.applications : [];
    var q = foldText(query || '').trim();
    return apps.filter(function (a) {
      if (stage && a.stage !== stage) return false;
      if (!q) return true;
      var hay = foldText(a.company + ' ' + a.role + ' ' + a.contact + ' ' + a.note);
      return hay.indexOf(q) !== -1;
    });
  }

  function pipelineStats(state, today) {
    var day = isValidDay(today) ? today : todayString();
    var base = daySerial(day);
    var apps = state && Array.isArray(state.applications) ? state.applications : [];
    var byStage = {};
    STAGES.forEach(function (s) { byStage[s] = 0; });
    var soon = [];
    var overdue = [];
    apps.forEach(function (a) {
      byStage[a.stage] = (byStage[a.stage] || 0) + 1;
      if (a.interviewDay && !TERMINAL_STAGES[a.stage]) {
        var diff = daySerial(a.interviewDay) - base;
        if (diff >= 0 && diff <= 7) soon.push(a);
        else if (diff < 0 && a.stage === 'Phỏng vấn') overdue.push(a);
      }
    });
    soon.sort(function (x, y) { return x.interviewDay < y.interviewDay ? -1 : 1; });
    overdue.sort(function (x, y) { return x.interviewDay < y.interviewDay ? -1 : 1; });
    return {
      total: apps.length,
      byStage: byStage,
      active: apps.filter(function (a) { return !TERMINAL_STAGES[a.stage]; }).length,
      interviewing: byStage['Phỏng vấn'] || 0,
      offers: byStage['Có offer'] || 0,
      interviewsSoon: soon.slice(0, 5),
      interviewsOverdue: overdue.slice(0, 5)
    };
  }

  return {
    STAGES: STAGES,
    TERMINAL_STAGES: TERMINAL_STAGES,
    COMPANY_MAX: COMPANY_MAX,
    ROLE_MAX: ROLE_MAX,
    isValidDay: isValidDay,
    todayString: todayString,
    foldText: foldText,
    cleanApplication: cleanApplication,
    validateApplication: validateApplication,
    normalizeState: normalizeState,
    searchApplications: searchApplications,
    pipelineStats: pipelineStats
  };
});

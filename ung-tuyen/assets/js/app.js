/*
 * Theo Dõi Ứng Tuyển — app.js
 * Giao diện: thống kê đường ống, biểu mẫu hồ sơ, lọc/tìm và đổi giai đoạn nhanh.
 * Xóa hồ sơ đẩy vào thùng rác dùng chung (shared-trash.js) để khôi phục ở Trung tâm dữ liệu.
 */
(function () {
  'use strict';

  var core = window.UngTuyenCore;
  if (!core) return;

  var STORAGE_KEY = 'ung-tuyen/v1';
  var state = null;
  var ui = {};
  var editingId = null;
  var idSeq = 0;

  function byId(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeId() {
    idSeq += 1;
    return 'j' + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function addDays(dayStr, delta) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayStr || '');
    if (!m) return dayStr;
    var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + delta));
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function fmtDay(dayStr) {
    if (!dayStr) return '—';
    var p = dayStr.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function fmtMoney(n) {
    return new Intl.NumberFormat('vi-VN').format(n) + ' ₫';
  }

  function announce(message) {
    if (ui.srStatus) ui.srStatus.textContent = message;
  }

  /* ---------- Trạng thái & lưu trữ ---------- */

  function sampleState() {
    var t = core.todayString();
    return {
      applications: [
        { id: 'job-sample-1', company: 'Công ty ABC', role: 'Nhân viên kinh doanh', stage: 'Phỏng vấn', appliedDay: addDays(t, -6), interviewDay: addDays(t, 3), salaryExpect: 12000000, contact: 'Chị HR tuyển dụng', link: '', note: 'Vòng 2 gặp trưởng phòng. Mang theo CV bản in.', updatedAt: Date.now() },
        { id: 'job-sample-2', company: 'Studio Minh Tâm', role: 'Thiết kế đồ họa', stage: 'Đã gửi', appliedDay: addDays(t, -2), interviewDay: null, salaryExpect: 15000000, contact: '', link: '', note: 'Chờ phản hồi, dự kiến một tuần.', updatedAt: Date.now() },
        { id: 'job-sample-3', company: 'Ngân hàng XYZ', role: 'Giao dịch viên', stage: 'Đã lưu', appliedDay: null, interviewDay: null, salaryExpect: null, contact: '', link: '', note: 'Hạn nộp hồ sơ cuối tháng.', updatedAt: Date.now() }
      ],
      isSample: true
    };
  }

  function loadInitialState() {
    var raw = null;
    try { raw = window.localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    if (raw) {
      var parsed = null;
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
      var norm = parsed ? core.normalizeState(parsed) : null;
      if (norm) {
        norm.isSample = parsed.isSample === true;
        return norm;
      }
    }
    return sampleState();
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        applications: state.applications,
        isSample: state.isSample === true
      }));
      if (ui.storageWarning) ui.storageWarning.hidden = true;
    } catch (e) {
      if (ui.storageWarning) ui.storageWarning.hidden = false;
    }
  }

  function hasStoredState() {
    try { return window.localStorage.getItem(STORAGE_KEY) !== null; } catch (e) { return false; }
  }

  function markEdited() {
    state.isSample = false;
    saveState();
    renderSampleBanner();
  }

  function renderSampleBanner() {
    if (ui.sampleBanner) ui.sampleBanner.hidden = !state.isSample;
  }

  function resetToEmpty(message) {
    var empty = core.normalizeState({});
    state = { applications: empty.applications || [], isSample: false };
    editingId = null;
    saveState();
    if (ui.form) {
      ui.form.reset();
      fillForm(null);
      clearFormErrors();
      ui.formTitle.textContent = 'Thêm hồ sơ ứng tuyển';
      ui.saveBtn.textContent = 'Thêm hồ sơ';
      ui.cancelBtn.hidden = true;
    }
    renderSampleBanner();
    renderStats();
    renderList();
    announce(message || 'Đã xóa dữ liệu mẫu.');
  }

  function findApp(id) {
    for (var i = 0; i < state.applications.length; i++) {
      if (state.applications[i].id === id) return state.applications[i];
    }
    return null;
  }

  /* ---------- Thống kê ---------- */

  function renderStats() {
    var stats = core.pipelineStats(state, core.todayString());
    ui.statTotal.textContent = String(stats.total);
    ui.statInterviewing.textContent = String(stats.interviewing);
    ui.statOffers.textContent = String(stats.offers);
    ui.statSoon.textContent = String(stats.interviewsSoon.length);

    var overdueBox = byId('overdue-box');
    var overdueList = byId('overdue-list');
    overdueList.textContent = '';
    stats.interviewsOverdue.forEach(function (a) {
      overdueList.appendChild(el('li', '', a.company + ' — ' + (a.role || 'Chưa ghi vị trí') + ' · ' + fmtDay(a.interviewDay)));
    });
    overdueBox.hidden = !stats.interviewsOverdue.length;

    var soonBox = byId('soon-box');
    var soonList = byId('soon-list');
    soonList.textContent = '';
    stats.interviewsSoon.forEach(function (a) {
      soonList.appendChild(el('li', '', fmtDay(a.interviewDay) + ' — ' + a.company + ' · ' + (a.role || 'Chưa ghi vị trí')));
    });
    soonBox.hidden = !stats.interviewsSoon.length;
  }

  /* ---------- Danh sách ---------- */

  function stageTone(stage) {
    if (stage === 'Có offer') return 'tone-good';
    if (stage === 'Trượt' || stage === 'Từ chối') return 'tone-bad';
    if (stage === 'Phỏng vấn' || stage === 'Kiểm tra năng lực') return 'tone-hot';
    return 'tone-neutral';
  }

  function renderList() {
    var query = ui.search.value;
    var stage = ui.stageFilter.value;
    var items = core.searchApplications(state, query, stage);
    ui.list.textContent = '';
    items.forEach(function (a) {
      var li = el('li', 'job-card');
      li.id = 'job-' + a.id;
      var head = el('div', 'job-card__head');
      var titleWrap = el('div', '');
      titleWrap.appendChild(el('h3', 'job-card__company', a.company || '—'));
      if (a.role) titleWrap.appendChild(el('p', 'job-card__role', a.role));
      head.appendChild(titleWrap);
      var badge = el('span', 'stage-badge ' + stageTone(a.stage), a.stage);
      head.appendChild(badge);
      li.appendChild(head);

      var meta = [];
      if (a.appliedDay) meta.push('Gửi hồ sơ: ' + fmtDay(a.appliedDay));
      if (a.interviewDay) meta.push('Phỏng vấn: ' + fmtDay(a.interviewDay));
      if (a.salaryExpect !== null) meta.push('Mong muốn: ' + fmtMoney(a.salaryExpect) + '/tháng');
      if (a.contact) meta.push('Liên hệ: ' + a.contact);
      if (meta.length) li.appendChild(el('p', 'job-card__meta', meta.join(' · ')));
      if (a.link) {
        var link = el('a', 'job-card__link', 'Xem tin tuyển dụng');
        link.href = a.link;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        li.appendChild(link);
      }
      if (a.note) li.appendChild(el('p', 'job-card__note', a.note));

      var actions = el('div', 'job-card__actions');
      var stageWrap = el('label', 'job-stage-change');
      stageWrap.appendChild(el('span', '', 'Chuyển giai đoạn'));
      var sel = el('select', 'stage-select');
      sel.setAttribute('aria-label', 'Giai đoạn của hồ sơ ' + a.company);
      core.STAGES.forEach(function (s) {
        var opt = el('option', '', s);
        opt.value = s;
        if (s === a.stage) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', function () {
        a.stage = sel.value;
        a.updatedAt = Date.now();
        markEdited();
        renderStats();
        renderList();
        announce('Đã chuyển hồ sơ ' + a.company + ' sang giai đoạn ' + a.stage + '.');
      });
      stageWrap.appendChild(sel);
      actions.appendChild(stageWrap);

      var editBtn = el('button', 'btn btn--small btn--ghost', 'Sửa');
      editBtn.type = 'button';
      editBtn.addEventListener('click', function () { startEdit(a.id); });
      actions.appendChild(editBtn);

      var delBtn = el('button', 'btn btn--small btn--ghost', 'Xóa');
      delBtn.type = 'button';
      delBtn.addEventListener('click', function () { removeApp(a.id); });
      actions.appendChild(delBtn);
      li.appendChild(actions);
      ui.list.appendChild(li);
    });
    ui.empty.hidden = items.length > 0;
  }

  /* ---------- Biểu mẫu ---------- */

  function clearFormErrors() {
    ui.error.textContent = '';
    [ui.company, ui.role, ui.stage, ui.salary, ui.applied, ui.interview, ui.contact, ui.link].forEach(function (f) {
      if (f) f.removeAttribute('aria-invalid');
    });
  }

  function showErrors(errors, fields) {
    var msgs = [];
    var first = null;
    Object.keys(errors).forEach(function (k) {
      msgs.push(errors[k]);
      var f = fields[k];
      if (f) { f.setAttribute('aria-invalid', 'true'); if (!first) first = f; }
    });
    ui.error.textContent = msgs.join(' ');
    if (first) first.focus();
  }

  function fillForm(a) {
    ui.company.value = a ? a.company : '';
    ui.role.value = a ? a.role : '';
    ui.stage.value = a ? a.stage : 'Đã lưu';
    ui.salary.value = a && a.salaryExpect !== null ? String(a.salaryExpect) : '';
    ui.applied.value = a && a.appliedDay ? a.appliedDay : '';
    ui.interview.value = a && a.interviewDay ? a.interviewDay : '';
    ui.contact.value = a ? a.contact : '';
    ui.link.value = a ? a.link : '';
    ui.note.value = a ? a.note : '';
  }

  function startEdit(id) {
    var a = findApp(id);
    if (!a) return;
    editingId = id;
    fillForm(a);
    clearFormErrors();
    ui.formTitle.textContent = 'Sửa hồ sơ: ' + a.company;
    ui.saveBtn.textContent = 'Lưu thay đổi';
    ui.cancelBtn.hidden = false;
    ui.company.focus();
    ui.company.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function stopEdit() {
    editingId = null;
    fillForm(null);
    clearFormErrors();
    ui.formTitle.textContent = 'Thêm hồ sơ ứng tuyển';
    ui.saveBtn.textContent = 'Thêm hồ sơ';
    ui.cancelBtn.hidden = true;
  }

  function handleSubmit(e) {
    e.preventDefault();
    clearFormErrors();
    var res = core.validateApplication({
      company: ui.company.value,
      role: ui.role.value,
      stage: ui.stage.value,
      appliedDay: ui.applied.value,
      interviewDay: ui.interview.value,
      salaryExpect: ui.salary.value,
      contact: ui.contact.value,
      link: ui.link.value,
      note: ui.note.value
    });
    if (!res.ok) {
      showErrors(res.errors, {
        company: ui.company, role: ui.role, stage: ui.stage,
        appliedDay: ui.applied, interviewDay: ui.interview,
        salaryExpect: ui.salary, link: ui.link
      });
      return;
    }
    if (editingId) {
      var a = findApp(editingId);
      if (a) {
        Object.keys(res.value).forEach(function (k) { a[k] = res.value[k]; });
        a.updatedAt = Date.now();
        announce('Đã cập nhật hồ sơ ' + a.company + '.');
      }
    } else {
      var created = Object.assign({}, res.value, { id: makeId(), updatedAt: Date.now() });
      state.applications.unshift(created);
      announce('Đã thêm hồ sơ ' + created.company + '.');
    }
    markEdited();
    stopEdit();
    renderStats();
    renderList();
  }

  function removeApp(id) {
    var a = findApp(id);
    if (!a) return;
    if (!window.confirm('Xóa hồ sơ ' + a.company + '?')) return;
    if (window.GocNhoSharedTrash) {
      window.GocNhoSharedTrash.push('ung-tuyen', a.id, a.company, JSON.parse(JSON.stringify(a)));
    }
    state.applications = state.applications.filter(function (x) { return x.id !== id; });
    if (editingId === id) stopEdit();
    markEdited();
    renderStats();
    renderList();
    announce('Đã xóa hồ sơ ' + a.company + '.');
  }

  /* ---------- Khởi tạo ---------- */

  function fillStageOptions(select, withAll) {
    select.textContent = '';
    if (withAll) {
      var all = el('option', '', 'Tất cả giai đoạn');
      all.value = '';
      select.appendChild(all);
    }
    core.STAGES.forEach(function (s) {
      var opt = el('option', '', s);
      opt.value = s;
      select.appendChild(opt);
    });
  }

  function cacheUI() {
    ui = {
      storageWarning: byId('storage-warning'),
      sampleBanner: byId('sample-banner'),
      btnClearSample: byId('btn-clear-sample'),
      statTotal: byId('stat-total'),
      statInterviewing: byId('stat-interviewing'),
      statOffers: byId('stat-offers'),
      statSoon: byId('stat-soon'),
      form: byId('job-form'),
      formTitle: byId('job-form-title'),
      company: byId('job-company'),
      role: byId('job-role'),
      stage: byId('job-stage'),
      salary: byId('job-salary'),
      applied: byId('job-applied'),
      interview: byId('job-interview'),
      contact: byId('job-contact'),
      link: byId('job-link'),
      note: byId('job-note'),
      error: byId('job-error'),
      saveBtn: byId('btn-save-job'),
      cancelBtn: byId('btn-cancel-edit'),
      search: byId('job-search'),
      stageFilter: byId('job-stage-filter'),
      list: byId('job-list'),
      empty: byId('job-empty'),
      srStatus: byId('sr-status')
    };
  }

  function wireEvents() {
    ui.form.addEventListener('submit', handleSubmit);
    ui.cancelBtn.addEventListener('click', stopEdit);
    ui.search.addEventListener('input', renderList);
    ui.stageFilter.addEventListener('change', renderList);
    window.addEventListener('hashchange', focusFromHash);
    if (ui.btnClearSample) {
      ui.btnClearSample.addEventListener('click', function () {
        resetToEmpty('Đã xóa dữ liệu mẫu. Bạn có thể bắt đầu danh sách ứng tuyển của riêng mình.');
      });
    }
  }

  function focusFromHash() {
    var m = /^#job-(.+)$/.exec(window.location.hash || '');
    if (!m) return;
    var target = byId('job-' + m[1]);
    if (!target) {
      announce('Không tìm thấy hồ sơ ứng tuyển này (có thể đã bị xóa).');
      return;
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.add('is-flash');
    window.setTimeout(function () { target.classList.remove('is-flash'); }, 1800);
  }

  function init() {
    cacheUI();
    state = loadInitialState();
    if (state.isSample && !hasStoredState()) saveState();
    fillStageOptions(ui.stage, false);
    ui.stage.value = 'Đã lưu';
    fillStageOptions(ui.stageFilter, true);
    fillForm(null);
    wireEvents();
    renderSampleBanner();
    renderStats();
    renderList();
    focusFromHash();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

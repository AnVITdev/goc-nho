/*
 * Biên Bản Họp — app.js
 * Biểu mẫu biên bản, danh sách đã lưu và chuyển đầu việc sang Nhịp Học.
 * Xóa biên bản đẩy vào thùng rác dùng chung để khôi phục ở Trung tâm dữ liệu.
 */
(function () {
  'use strict';

  var core = window.BienBanCore;
  if (!core) return;

  var STORAGE_KEY = 'bien-ban/v1';
  var NHIP_KEY = 'nhip-hoc/v1';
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

  function makeId(prefix) {
    idSeq += 1;
    return (prefix || 'm') + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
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

  function announce(message) {
    if (ui.srStatus) ui.srStatus.textContent = message;
  }

  /* ---------- Trạng thái & lưu trữ ---------- */

  function sampleState() {
    var t = core.todayString();
    return {
      meetings: [
        {
          id: 'meet-sample-1',
          title: 'Họp giao ban tuần',
          day: t,
          attendees: ['Nguyễn Văn A', 'Trần Thị B', 'Lê Văn C'],
          decisions: ['Chốt ra mắt bản thử vào thứ Sáu', 'Mỗi sáng 9h45 điểm danh 10 phút'],
          actions: [
            { text: 'Hoàn thiện báo cáo doanh thu tuần', owner: 'Nguyễn Văn A', done: false },
            { text: 'Đặt lịch quay video sản phẩm', owner: 'Trần Thị B', done: true }
          ],
          note: 'Tuần sau họp lại vào thứ Hai 9h để chốt ngân sách quý.',
          updatedAt: Date.now()
        },
        {
          id: 'meet-sample-2',
          title: 'Trao đổi với khách hàng về phạm vi dự án',
          day: addDays(t, -3),
          attendees: ['Trần Thị B', 'Phạm D'],
          decisions: ['Giai đoạn 1 chốt 6 tuần', 'Mốc thanh toán 40%-40%-20%'],
          actions: [{ text: 'Gửi bản mô tả phạm vi đã chốt', owner: 'Trần Thị B', done: false }],
          note: '',
          updatedAt: Date.now()
        }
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
        meetings: state.meetings,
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
    state = { meetings: empty.meetings || [], isSample: false };
    stopEdit();
    saveState();
    renderSampleBanner();
    renderList();
    announce(message || 'Đã xóa dữ liệu mẫu.');
  }

  function findMeeting(id) {
    for (var i = 0; i < state.meetings.length; i++) {
      if (state.meetings[i].id === id) return state.meetings[i];
    }
    return null;
  }

  /* ---------- Chuyển đầu việc sang Nhịp Học ---------- */

  function appendToNhip(inputs) {
    var nhipCore = window.NhipHocCore;
    var raw = null;
    try { raw = window.localStorage.getItem(NHIP_KEY); } catch (e) { raw = null; }
    var parsed = null;
    var norm = null;
    if (raw) {
      try { parsed = JSON.parse(raw); } catch (e) {
        return { created: 0, skipped: 0, error: 'Dữ liệu Nhịp Học đang hỏng nên chưa tạo việc được. Hãy mở Nhịp Học kiểm tra trước.' };
      }
      norm = nhipCore && typeof nhipCore.normalizeState === 'function' ? nhipCore.normalizeState(parsed) : null;
      if (!norm) return { created: 0, skipped: 0, error: 'Dữ liệu Nhịp Học không hợp lệ nên chưa tạo việc được.' };
    } else if (nhipCore && typeof nhipCore.normalizeState === 'function') {
      norm = nhipCore.normalizeState({ tasks: [], sessions: [] });
    }
    if (!norm) return { created: 0, skipped: 0, error: 'Thiếu công cụ Nhịp Học nên chưa tạo việc được.' };

    var created = 0;
    var skipped = 0;
    inputs.forEach(function (input) {
      var exists = norm.tasks.some(function (t) {
        return !t.parentId && t.text === input.text && t.scheduledDay === input.scheduledDay;
      });
      if (exists) { skipped += 1; return; }
      norm.tasks.push({
        id: makeId('nh'),
        text: input.text,
        estimate: input.estimate || 1,
        done: false,
        focusedCount: 0,
        createdDay: core.todayString(),
        scheduledDay: input.scheduledDay,
        scheduledStart: null,
        scheduledEnd: null,
        dueDay: input.scheduledDay,
        priority: 'medium',
        status: 'todo',
        projectId: null,
        parentId: null,
        recurrence: null,
        exceptions: []
      });
      created += 1;
    });
    try {
      window.localStorage.setItem(NHIP_KEY, JSON.stringify({
        version: 1,
        tasks: norm.tasks,
        projects: norm.projects || [],
        sessions: norm.sessions,
        settings: norm.settings,
        pomodoroPresets: norm.pomodoroPresets || [],
        timerSession: norm.timerSession || null,
        isSample: parsed ? parsed.isSample === true : false
      }));
    } catch (e) {
      return { created: 0, skipped: 0, error: 'Không lưu được vào Nhịp Học vì trình duyệt chặn lưu trữ.' };
    }
    return { created: created, skipped: skipped, error: null };
  }

  /* ---------- Danh sách ---------- */

  function sortedMeetings(items) {
    return items.slice().sort(function (a, b) {
      if (a.day !== b.day) return a.day < b.day ? 1 : -1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }

  function renderList() {
    var items = sortedMeetings(core.searchMeetings(state, ui.search.value));
    ui.list.textContent = '';
    items.forEach(function (m) {
      var li = el('li', 'meeting-card');
      li.id = 'meeting-' + m.id;

      var head = el('div', 'meeting-card__head');
      var titleWrap = el('div', '');
      titleWrap.appendChild(el('h3', 'meeting-card__title', m.title));
      titleWrap.appendChild(el('p', 'meeting-card__day', 'Ngày họp: ' + fmtDay(m.day)));
      head.appendChild(titleWrap);
      li.appendChild(head);

      if (m.attendees.length) {
        li.appendChild(el('p', 'meeting-card__label', 'Tham dự'));
        var who = el('ul', 'chip-list');
        m.attendees.forEach(function (name) { who.appendChild(el('li', 'chip', name)); });
        li.appendChild(who);
      }

      if (m.decisions.length) {
        li.appendChild(el('p', 'meeting-card__label', 'Quyết định'));
        var dec = el('ul', 'decision-list');
        m.decisions.forEach(function (d) { dec.appendChild(el('li', '', d)); });
        li.appendChild(dec);
      }

      if (m.actions.length) {
        li.appendChild(el('p', 'meeting-card__label', 'Đầu việc'));
        var list = el('ul', 'action-list');
        m.actions.forEach(function (a, idx) {
          var row = el('li', 'action-row' + (a.done ? ' is-done' : ''));
          var check = document.createElement('input');
          check.type = 'checkbox';
          check.checked = a.done === true;
          check.setAttribute('aria-label', 'Đánh dấu đã xong: ' + a.text);
          check.addEventListener('change', function () {
            a.done = check.checked;
            m.updatedAt = Date.now();
            markEdited();
            row.classList.toggle('is-done', check.checked);
          });
          row.appendChild(check);
          row.appendChild(el('span', 'action-text', a.text + (a.owner ? ' — ' + a.owner : '')));
          list.appendChild(row);
          void idx;
        });
        li.appendChild(list);
      }

      if (m.note) li.appendChild(el('p', 'meeting-card__note', m.note));

      var actions = el('div', 'meeting-card__actions');
      if (m.actions.some(function (a) { return !a.done; })) {
        var toTask = el('button', 'btn btn--small btn--primary', 'Tạo việc từ đầu việc');
        toTask.type = 'button';
        toTask.addEventListener('click', function () {
          var res = appendToNhip(core.actionsToTaskInputs(m));
          if (res.error) { ui.statusBox.textContent = res.error; }
          else {
            ui.statusBox.textContent = 'Đã tạo ' + res.created + ' việc trong Nhịp Học' +
              (res.skipped ? ' (' + res.skipped + ' việc đã có sẵn)' : '') + '.';
          }
          announce(ui.statusBox.textContent);
        });
        actions.appendChild(toTask);
      }
      var editBtn = el('button', 'btn btn--small btn--ghost', 'Sửa');
      editBtn.type = 'button';
      editBtn.addEventListener('click', function () { startEdit(m.id); });
      actions.appendChild(editBtn);
      var delBtn = el('button', 'btn btn--small btn--ghost', 'Xóa');
      delBtn.type = 'button';
      delBtn.addEventListener('click', function () { removeMeeting(m.id); });
      actions.appendChild(delBtn);
      li.appendChild(actions);
      ui.list.appendChild(li);
    });
    ui.empty.hidden = items.length > 0;
  }

  /* ---------- Biểu mẫu ---------- */

  function clearFormErrors() {
    ui.error.textContent = '';
    [ui.title, ui.day].forEach(function (f) { if (f) f.removeAttribute('aria-invalid'); });
  }

  function fillForm(m) {
    ui.title.value = m ? m.title : '';
    ui.day.value = m ? m.day : core.todayString();
    ui.attendees.value = m ? m.attendees.join('\n') : '';
    ui.decisions.value = m ? m.decisions.join('\n') : '';
    ui.actions.value = m ? core.actionLines(m.actions) : '';
    ui.note.value = m ? m.note : '';
  }

  function startEdit(id) {
    var m = findMeeting(id);
    if (!m) return;
    editingId = id;
    fillForm(m);
    clearFormErrors();
    ui.formTitle.textContent = 'Sửa biên bản: ' + m.title;
    ui.saveBtn.textContent = 'Lưu thay đổi';
    ui.cancelBtn.hidden = false;
    ui.title.focus();
    ui.title.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function stopEdit() {
    editingId = null;
    fillForm(null);
    clearFormErrors();
    ui.formTitle.textContent = 'Ghi biên bản mới';
    ui.saveBtn.textContent = 'Lưu biên bản';
    ui.cancelBtn.hidden = true;
  }

  function handleSubmit(e) {
    e.preventDefault();
    clearFormErrors();
    var res = core.validateMeeting({
      title: ui.title.value,
      day: ui.day.value,
      attendeesText: ui.attendees.value,
      decisionsText: ui.decisions.value,
      actionsText: ui.actions.value,
      note: ui.note.value
    });
    if (!res.ok) {
      var msgs = [];
      Object.keys(res.errors).forEach(function (k) {
        msgs.push(res.errors[k]);
        var f = k === 'title' ? ui.title : ui.day;
        f.setAttribute('aria-invalid', 'true');
      });
      ui.error.textContent = msgs.join(' ');
      (res.errors.title ? ui.title : ui.day).focus();
      return;
    }
    if (editingId) {
      var m = findMeeting(editingId);
      if (m) {
        Object.keys(res.value).forEach(function (k) { m[k] = res.value[k]; });
        m.updatedAt = Date.now();
        announce('Đã cập nhật biên bản ' + m.title + '.');
      }
    } else {
      var created = Object.assign({}, res.value, { id: makeId(), updatedAt: Date.now() });
      state.meetings.unshift(created);
      announce('Đã lưu biên bản ' + created.title + '.');
    }
    markEdited();
    stopEdit();
    renderList();
  }

  function removeMeeting(id) {
    var m = findMeeting(id);
    if (!m) return;
    if (!window.confirm('Xóa biên bản “' + m.title + '”?')) return;
    if (window.GocNhoSharedTrash) {
      window.GocNhoSharedTrash.push('bien-ban', m.id, m.title, JSON.parse(JSON.stringify(m)));
    }
    state.meetings = state.meetings.filter(function (x) { return x.id !== id; });
    if (editingId === id) stopEdit();
    markEdited();
    renderList();
    announce('Đã xóa biên bản ' + m.title + '.');
  }

  /* ---------- Khởi tạo ---------- */

  function cacheUI() {
    ui = {
      storageWarning: byId('storage-warning'),
      sampleBanner: byId('sample-banner'),
      btnClearSample: byId('btn-clear-sample'),
      form: byId('meeting-form'),
      formTitle: byId('meeting-form-title'),
      title: byId('meeting-title'),
      day: byId('meeting-day'),
      attendees: byId('meeting-attendees'),
      decisions: byId('meeting-decisions'),
      actions: byId('meeting-actions'),
      note: byId('meeting-note'),
      error: byId('meeting-error'),
      saveBtn: byId('btn-save-meeting'),
      cancelBtn: byId('btn-cancel-edit-meeting'),
      search: byId('meeting-search'),
      list: byId('meeting-list'),
      empty: byId('meeting-empty'),
      statusBox: byId('meeting-status'),
      srStatus: byId('sr-status')
    };
  }

  function wireEvents() {
    ui.form.addEventListener('submit', handleSubmit);
    ui.cancelBtn.addEventListener('click', stopEdit);
    ui.search.addEventListener('input', renderList);
    window.addEventListener('hashchange', focusFromHash);
    if (ui.btnClearSample) {
      ui.btnClearSample.addEventListener('click', function () {
        resetToEmpty('Đã xóa dữ liệu mẫu. Bạn có thể bắt đầu sổ biên bản của riêng mình.');
      });
    }
  }

  function focusFromHash() {
    var m = /^#meeting-(.+)$/.exec(window.location.hash || '');
    if (!m) return;
    var target = byId('meeting-' + m[1]);
    if (!target) {
      announce('Không tìm thấy biên bản này (có thể đã bị xóa).');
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
    fillForm(null);
    wireEvents();
    renderSampleBanner();
    renderList();
    focusFromHash();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

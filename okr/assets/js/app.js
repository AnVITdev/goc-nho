/*
 * Mục Tiêu Quý (OKR) — app.js
 * Chọn quý, thêm/sửa mục tiêu, cập nhật "hiện tại" từng KR và theo dõi tiến độ.
 * Xóa mục tiêu đẩy vào thùng rác dùng chung để khôi phục ở Trung tâm dữ liệu.
 */
(function () {
  'use strict';

  var core = window.OkrCore;
  if (!core) return;

  var STORAGE_KEY = 'okr/v1';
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
    return (prefix || 'o') + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function fmtNum(n) {
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(n);
  }

  function fmtPct(p) {
    return Math.round((p || 0) * 100) + '%';
  }

  function announce(message) {
    if (ui.srStatus) ui.srStatus.textContent = message;
  }

  /* ---------- Trạng thái & lưu trữ ---------- */

  function sampleState() {
    var q = core.quarterOf(core.todayString());
    return {
      objectives: [
        {
          id: 'okr-sample-1',
          title: 'Tăng trưởng doanh thu và giữ khách hàng trung thành',
          quarter: q,
          keyResults: [
            { id: 'kr-s1', text: 'Doanh thu tháng', start: 80, target: 120, current: 95, unit: 'triệu' },
            { id: 'kr-s2', text: 'Khách hàng mới mỗi tháng', start: 0, target: 30, current: 12, unit: 'khách' }
          ],
          updatedAt: Date.now()
        },
        {
          id: 'okr-sample-2',
          title: 'Nâng kỹ năng chuyên môn để thăng tiến',
          quarter: q,
          keyResults: [
            { id: 'kr-s3', text: 'Hoàn thành khóa học quản lý dự án', start: 0, target: 100, current: 40, unit: '%' }
          ],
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
        objectives: state.objectives,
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
    state = { objectives: empty.objectives || [], isSample: false };
    stopEdit();
    saveState();
    renderSampleBanner();
    renderAll();
    announce(message || 'Đã xóa dữ liệu mẫu.');
  }

  function findObjective(id) {
    for (var i = 0; i < state.objectives.length; i++) {
      if (state.objectives[i].id === id) return state.objectives[i];
    }
    return null;
  }

  function selectedQuarter() {
    return ui.quarter.value || core.quarterOf(core.todayString());
  }

  /* ---------- Danh sách ---------- */

  function renderQuarterOptions() {
    var current = selectedQuarter() && core.isValidQuarter(selectedQuarter()) ? selectedQuarter() : core.quarterOf(core.todayString());
    var quarters = core.quartersInState(state);
    ui.quarter.textContent = '';
    quarters.forEach(function (q) {
      var opt = el('option', '', core.quarterLabel(q));
      opt.value = q;
      ui.quarter.appendChild(opt);
    });
    ui.quarter.value = current;
  }

  function renderSummary() {
    var q = selectedQuarter();
    var stats = core.quarterStats(state, q);
    ui.summary.textContent = core.quarterLabel(q) + ': ' + stats.objectives + ' mục tiêu · ' +
      stats.keyResults + ' kết quả then chốt (' + stats.doneKeyResults + ' đã hoàn thành) · tiến độ trung bình ' +
      fmtPct(stats.avgProgress) + '.';
  }

  function renderList() {
    var items = core.objectivesInQuarter(state, selectedQuarter());
    ui.list.textContent = '';
    items.forEach(function (o) {
      var li = el('li', 'okr-card');
      li.id = 'okr-' + o.id;

      var head = el('div', 'okr-card__head');
      head.appendChild(el('h3', 'okr-card__title', o.title));
      var pct = core.objectiveProgress(o);
      var badge = el('span', 'okr-pct', fmtPct(pct));
      head.appendChild(badge);
      li.appendChild(head);

      var bar = el('div', 'goal-bar okr-bar');
      bar.setAttribute('aria-hidden', 'true');
      var fill = el('div', 'goal-bar__fill');
      fill.style.width = Math.round(pct * 100) + '%';
      bar.appendChild(fill);
      li.appendChild(bar);

      if (o.keyResults.length) {
        var list = el('ul', 'kr-list');
        o.keyResults.forEach(function (kr) {
          var row = el('li', 'kr-row');
          var textWrap = el('div', 'kr-row__text');
          textWrap.appendChild(el('span', 'kr-row__name', kr.text));
          var meta = fmtNum(kr.start) + ' → ' + fmtNum(kr.target) + (kr.unit ? ' ' + kr.unit : '') +
            ' · hiện tại ' + fmtNum(kr.current) + (kr.unit ? ' ' + kr.unit : '') +
            ' · ' + fmtPct(core.krProgress(kr));
          textWrap.appendChild(el('span', 'kr-row__meta', meta));
          row.appendChild(textWrap);

          var upd = el('div', 'kr-row__update');
          var input = document.createElement('input');
          input.type = 'text';
          input.inputMode = 'decimal';
          input.value = String(kr.current);
          input.setAttribute('aria-label', 'Hiện tại của KR ' + kr.text);
          input.className = 'kr-current-input';
          var btn = el('button', 'btn btn--small btn--ghost', 'Cập nhật');
          btn.type = 'button';
          btn.addEventListener('click', function () {
            var v = core.parseNumber(input.value);
            if (!isFinite(v)) {
              input.setAttribute('aria-invalid', 'true');
              announce('Giá trị hiện tại chưa hợp lệ cho KR ' + kr.text + '.');
              input.focus();
              return;
            }
            input.removeAttribute('aria-invalid');
            kr.current = v;
            o.updatedAt = Date.now();
            markEdited();
            renderSummary();
            renderList();
            announce('Đã cập nhật KR ' + kr.text + ': hiện tại ' + fmtNum(v) + (kr.unit ? ' ' + kr.unit : '') + '.');
          });
          upd.appendChild(input);
          upd.appendChild(btn);
          row.appendChild(upd);
          list.appendChild(row);
        });
        li.appendChild(list);
      } else {
        li.appendChild(el('p', 'okr-card__empty', 'Chưa có kết quả then chốt nào. Bấm Sửa để thêm KR.'));
      }

      var actions = el('div', 'okr-card__actions');
      var editBtn = el('button', 'btn btn--small btn--ghost', 'Sửa');
      editBtn.type = 'button';
      editBtn.addEventListener('click', function () { startEdit(o.id); });
      actions.appendChild(editBtn);
      var delBtn = el('button', 'btn btn--small btn--ghost', 'Xóa');
      delBtn.type = 'button';
      delBtn.addEventListener('click', function () { removeObjective(o.id); });
      actions.appendChild(delBtn);
      li.appendChild(actions);
      ui.list.appendChild(li);
    });
    ui.empty.hidden = items.length > 0;
  }

  function renderAll() {
    renderQuarterOptions();
    renderSummary();
    renderList();
  }

  /* ---------- Biểu mẫu ---------- */

  function formQuarter() {
    return ui.year.value + '-Q' + ui.qnum.value;
  }

  function setFormQuarter(q) {
    if (!core.isValidQuarter(q)) return;
    ui.year.value = q.slice(0, 4);
    ui.qnum.value = q.slice(6, 7);
  }

  function clearFormErrors() {
    ui.error.textContent = '';
    [ui.title, ui.krs].forEach(function (f) { if (f) f.removeAttribute('aria-invalid'); });
  }

  function startEdit(id) {
    var o = findObjective(id);
    if (!o) return;
    editingId = id;
    ui.title.value = o.title;
    setFormQuarter(o.quarter);
    ui.krs.value = core.krLines(o.keyResults);
    clearFormErrors();
    ui.formTitle.textContent = 'Sửa mục tiêu: ' + o.title;
    ui.saveBtn.textContent = 'Lưu thay đổi';
    ui.cancelBtn.hidden = false;
    ui.title.focus();
    ui.title.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function stopEdit() {
    editingId = null;
    ui.title.value = '';
    ui.krs.value = '';
    setFormQuarter(core.quarterOf(core.todayString()));
    clearFormErrors();
    ui.formTitle.textContent = 'Thêm mục tiêu';
    ui.saveBtn.textContent = 'Thêm mục tiêu';
    ui.cancelBtn.hidden = true;
  }

  function handleSubmit(e) {
    e.preventDefault();
    clearFormErrors();
    var res = core.validateObjective({
      title: ui.title.value,
      quarter: formQuarter(),
      keyResultsText: ui.krs.value
    });
    if (!res.ok) {
      var msgs = [];
      Object.keys(res.errors).forEach(function (k) {
        msgs.push(res.errors[k]);
        if (k === 'title') ui.title.setAttribute('aria-invalid', 'true');
        if (k === 'keyResults') ui.krs.setAttribute('aria-invalid', 'true');
      });
      ui.error.textContent = msgs.join(' ');
      (res.errors.title ? ui.title : ui.krs).focus();
      return;
    }
    if (editingId) {
      var o = findObjective(editingId);
      if (o) {
        var oldByText = {};
        (o.keyResults || []).forEach(function (kr) { oldByText[kr.text] = kr; });
        o.title = res.value.title;
        o.quarter = res.value.quarter;
        o.keyResults = res.value.keyResults.map(function (kr) {
          var prev = oldByText[kr.text];
          return {
            id: prev && prev.id ? prev.id : makeId('kr'),
            text: kr.text, start: kr.start, target: kr.target, current: kr.current, unit: kr.unit
          };
        });
        o.updatedAt = Date.now();
        announce('Đã cập nhật mục tiêu ' + o.title + '.');
      }
    } else {
      var created = {
        id: makeId(),
        title: res.value.title,
        quarter: res.value.quarter,
        keyResults: res.value.keyResults.map(function (kr) {
          return Object.assign({ id: makeId('kr') }, kr);
        }),
        updatedAt: Date.now()
      };
      state.objectives.unshift(created);
      announce('Đã thêm mục tiêu ' + created.title + ' cho ' + core.quarterLabel(created.quarter) + '.');
    }
    markEdited();
    var quarterToShow = res.value.quarter;
    stopEdit();
    renderAll();
    ui.quarter.value = quarterToShow;
    renderSummary();
    renderList();
  }

  function removeObjective(id) {
    var o = findObjective(id);
    if (!o) return;
    if (!window.confirm('Xóa mục tiêu “' + o.title + '”?')) return;
    if (window.GocNhoSharedTrash) {
      window.GocNhoSharedTrash.push('okr', o.id, o.title, JSON.parse(JSON.stringify(o)));
    }
    state.objectives = state.objectives.filter(function (x) { return x.id !== id; });
    if (editingId === id) stopEdit();
    markEdited();
    renderAll();
    announce('Đã xóa mục tiêu ' + o.title + '.');
  }

  /* ---------- Khởi tạo ---------- */

  function fillYearOptions() {
    var nowYear = Number(core.todayString().slice(0, 4));
    ui.year.textContent = '';
    for (var y = nowYear - 1; y <= nowYear + 2; y++) {
      var opt = el('option', '', String(y));
      opt.value = String(y);
      ui.year.appendChild(opt);
    }
  }

  function cacheUI() {
    ui = {
      storageWarning: byId('storage-warning'),
      sampleBanner: byId('sample-banner'),
      btnClearSample: byId('btn-clear-sample'),
      quarter: byId('okr-quarter'),
      summary: byId('quarter-summary'),
      form: byId('okr-form'),
      formTitle: byId('okr-form-title'),
      title: byId('okr-title'),
      year: byId('okr-year'),
      qnum: byId('okr-qnum'),
      krs: byId('okr-krs'),
      error: byId('okr-error'),
      saveBtn: byId('btn-save-okr'),
      cancelBtn: byId('btn-cancel-edit-okr'),
      list: byId('okr-list'),
      empty: byId('okr-empty'),
      srStatus: byId('sr-status')
    };
  }

  function wireEvents() {
    ui.form.addEventListener('submit', handleSubmit);
    ui.cancelBtn.addEventListener('click', stopEdit);
    ui.quarter.addEventListener('change', function () {
      renderSummary();
      renderList();
    });
    window.addEventListener('hashchange', focusFromHash);
    if (ui.btnClearSample) {
      ui.btnClearSample.addEventListener('click', function () {
        resetToEmpty('Đã xóa dữ liệu mẫu. Bạn có thể đặt mục tiêu quý của riêng mình.');
      });
    }
  }

  function focusFromHash() {
    var m = /^#okr-(.+)$/.exec(window.location.hash || '');
    if (!m) return;
    var target = byId('okr-' + m[1]);
    if (!target) {
      announce('Không tìm thấy mục tiêu này (có thể đã bị xóa).');
      return;
    }
    var o = findObjective(m[1]);
    if (o && ui.quarter.value !== o.quarter) {
      ui.quarter.value = o.quarter;
      renderSummary();
      renderList();
      target = byId('okr-' + m[1]);
    }
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.classList.add('is-flash');
      window.setTimeout(function () { target.classList.remove('is-flash'); }, 1800);
    }
  }

  function init() {
    cacheUI();
    state = loadInitialState();
    if (state.isSample && !hasStoredState()) saveState();
    fillYearOptions();
    setFormQuarter(core.quarterOf(core.todayString()));
    wireEvents();
    renderSampleBanner();
    renderAll();
    focusFromHash();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

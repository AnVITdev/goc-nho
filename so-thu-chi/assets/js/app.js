/*
 * Sổ Thu Chi — app.js
 * Giao diện, lưu trữ và xuất CSV. Phép tính nằm ở core.js (window.SoThuChiCore).
 */
(function () {
  'use strict';

  var core = window.SoThuChiCore;
  if (!core) return;

  var STORAGE_KEY = 'so-thu-chi/v1';

  var TRASH_SVG =
    '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">' +
    '<path d="M4 6h12M8 6V4.5h4V6m-6.5 0 .7 9.5h7.6l.7-9.5M8.5 9v4M11.5 9v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

  var state = null;
  var ui = {};
  var editingId = null;
  var editingBudgetCat = null;
  var idSeq = 0;
  var announceTimer = null;

  /* ---------- Tiện ích ---------- */

  function byId(id) { return document.getElementById(id); }
  function todayNow() { return core.todayString(); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeId() {
    idSeq += 1;
    return 't' + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function announce(message) {
    if (!ui.srStatus) return;
    window.clearTimeout(announceTimer);
    ui.srStatus.textContent = '';
    announceTimer = window.setTimeout(function () { ui.srStatus.textContent = message; }, 30);
  }

  function findTx(id) {
    for (var i = 0; i < state.transactions.length; i++) if (state.transactions[i].id === id) return state.transactions[i];
    return null;
  }

  function daysAgoStr(n) {
    var d = new Date();
    d.setDate(d.getDate() - n);
    return core.todayString(d);
  }

  function checkedType() {
    var radios = ui.txForm.querySelectorAll('input[name="txType"]');
    for (var i = 0; i < radios.length; i++) if (radios[i].checked) return radios[i].value;
    return 'expense';
  }

  function setCheckedType(type) {
    var radios = ui.txForm.querySelectorAll('input[name="txType"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === type;
  }

  /* ---------- Trạng thái & lưu trữ ---------- */

  function sampleState(today) {
    var monthStart = today.slice(0, 7) + '-01';
    var prevStart = core.shiftMonth(today.slice(0, 7), -1) + '-01';
    function tx(type, amount, category, date, note) {
      return { id: makeId(), type: type, amount: amount, category: category, date: date, note: note };
    }
    return {
      transactions: [
        tx('income', 8500000, 'Lương', prevStart, 'Lương tháng trước'),
        tx('income', 8500000, 'Lương', monthStart, 'Lương tháng này'),
        tx('expense', 200000, 'Học tập', monthStart, 'Mua sách giáo trình'),
        tx('expense', 50000, 'Đi lại', daysAgoStr(5), 'Xăng xe'),
        tx('expense', 85000, 'Ăn uống', daysAgoStr(2), 'Cơm trưa + cà phê'),
        tx('expense', 120000, 'Giải trí', daysAgoStr(1), 'Xem phim cuối tuần')
      ],
      budgets: { 'Ăn uống': 2000000, 'Đi lại': 500000, 'Học tập': 1000000 },
      viewedMonth: today.slice(0, 7),
      isSample: true
    };
  }

  function emptyState() {
    return { transactions: [], budgets: {}, viewedMonth: todayNow().slice(0, 7), isSample: false };
  }

  function normalizeLoaded(txs) {
    var used = {};
    return txs.map(function (t) {
      var id = t.id;
      if (typeof id !== 'string' || !id || used[id]) id = makeId();
      used[id] = true;
      t.id = id;
      return t;
    });
  }

  function loadInitialState() {
    var raw = null;
    try { raw = window.localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    if (raw) {
      var parsed = null;
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
      var norm = core.normalizeState(parsed);
      if (norm) {
        return {
          transactions: normalizeLoaded(norm.transactions),
          budgets: norm.budgets,
          viewedMonth: norm.viewedMonth || todayNow().slice(0, 7),
          isSample: parsed.isSample === true
        };
      }
    }
    return sampleState(todayNow());
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        transactions: state.transactions,
        budgets: state.budgets,
        viewedMonth: state.viewedMonth,
        isSample: state.isSample
      }));
      if (ui.storageWarning) ui.storageWarning.hidden = true;
    } catch (e) {
      if (ui.storageWarning) ui.storageWarning.hidden = false;
    }
  }

  function markEdited() {
    state.isSample = false;
    saveState();
    renderSampleBanner();
  }

  /* ---------- Tổng quan tháng ---------- */

  function renderMonth() {
    var month = state.viewedMonth;
    var sum = core.summarizeMonth(state.transactions, month);
    var cumulative = core.balanceThrough(state.transactions, month);
    ui.monthTitle.textContent = core.monthLabel(month);
    ui.btnCurrentMonth.hidden = month === core.currentMonth(todayNow());
    ui.statIncome.textContent = core.formatVND(sum.income);
    ui.statExpense.textContent = core.formatVND(sum.expense);
    ui.statBalance.textContent = core.formatVND(sum.balance);
    ui.statBalance.classList.toggle('is-negative', sum.balance < 0);
    ui.statCumulative.textContent = 'Số dư lũy kế tới hết tháng đã chọn: ' + core.formatVND(cumulative) + ' (' + core.monthLabel(month).toLowerCase() + ').';
  }

  function renderBars(container, rows, tone, emptyText) {
    container.textContent = '';
    if (!rows.length) {
      container.appendChild(el('p', 'bars-empty', emptyText));
      return;
    }
    var max = rows[0].total || 1;
    rows.forEach(function (r) {
      var item = el('div', 'bar-item');
      var head = el('div', 'bar-item__head');
      head.appendChild(el('span', 'bar-item__name', r.category + ' · ' + r.count + ' khoản'));
      head.appendChild(el('span', 'bar-item__value bar-item__value--' + tone, core.formatVND(r.total)));
      item.appendChild(head);
      var track = el('div', 'bar-track');
      track.setAttribute('aria-hidden', 'true');
      var fill = el('div', 'bar-fill bar-fill--' + tone);
      fill.style.width = Math.max(2, Math.round((r.total / max) * 100)) + '%';
      track.appendChild(fill);
      item.appendChild(track);
      container.appendChild(item);
    });
  }

  function renderBarsAll() {
    var month = state.viewedMonth;
    renderBars(ui.barsExpense, core.byCategory(state.transactions, month, 'expense'), 'expense', 'Chưa có khoản chi nào trong tháng này.');
    renderBars(ui.barsIncome, core.byCategory(state.transactions, month, 'income'), 'income', 'Chưa có khoản thu nào trong tháng này.');
  }

  /* ---------- Hạn mức ---------- */

  function renderBudgetHints() {
    var cats = {};
    core.CATEGORIES.expense.forEach(function (c) { cats[c] = true; });
    Object.keys(state.budgets).forEach(function (c) { cats[c] = true; });
    core.categoriesOf(state.transactions, 'expense').forEach(function (c) { cats[c] = true; });
    ui.budgetCategoryList.textContent = '';
    Object.keys(cats).sort(function (a, b) { return a.localeCompare(b, 'vi'); }).forEach(function (c) {
      var o = document.createElement('option');
      o.value = c;
      ui.budgetCategoryList.appendChild(o);
    });
  }

  function renderBudgets() {
    var wrap = ui.budgetList;
    wrap.textContent = '';
    var rows = core.budgetProgress(state.transactions, state.budgets, state.viewedMonth);
    if (!rows.length) {
      wrap.appendChild(el('p', 'bars-empty', 'Chưa đặt hạn mức nào. Đặt trần cho một nhóm chi ở biểu mẫu ngay dưới đây.'));
      return;
    }
    rows.forEach(function (r) {
      var item = el('div', 'budget-item' + (r.over ? ' is-over' : ''));
      var head = el('div', 'budget-item__head');
      head.appendChild(el('span', 'budget-item__name', r.category));
      if (r.over) {
        head.appendChild(el('span', 'badge badge--over', 'Vượt ' + core.formatVND(-r.remaining)));
      } else {
        head.appendChild(el('span', 'badge badge--ok', 'Còn ' + core.formatVND(r.remaining)));
      }
      item.appendChild(head);

      var track = el('div', 'bar-track');
      track.setAttribute('aria-hidden', 'true');
      var fill = el('div', 'bar-fill ' + (r.over ? 'bar-fill--over' : 'bar-fill--expense'));
      fill.style.width = Math.min(100, Math.max(0, r.pct)) + '%';
      track.appendChild(fill);
      item.appendChild(track);

      item.appendChild(el('p', 'budget-item__meta',
        'Đã chi ' + core.formatVND(r.spent) + ' / hạn mức ' + core.formatVND(r.limit) + ' (' + r.pct + '%)'));

      var actions = el('div', 'item__actions');
      var editBtn = el('button', 'btn btn--mini btn--ghost', 'Sửa');
      editBtn.type = 'button';
      editBtn.dataset.action = 'edit-budget';
      editBtn.dataset.category = r.category;
      editBtn.setAttribute('aria-label', 'Sửa hạn mức nhóm ' + r.category);
      editBtn.addEventListener('click', function () { startEditBudget(r.category); });
      var delBtn = el('button', 'btn btn--mini btn--ghost btn--mini-danger', 'Xóa');
      delBtn.type = 'button';
      delBtn.dataset.action = 'delete-budget';
      delBtn.dataset.category = r.category;
      delBtn.setAttribute('aria-label', 'Xóa hạn mức nhóm ' + r.category);
      delBtn.innerHTML = TRASH_SVG + '<span>Xóa</span>';
      delBtn.addEventListener('click', function () { removeBudget(r.category); });
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      item.appendChild(actions);

      wrap.appendChild(item);
    });
  }

  function clearBudgetError() {
    ui.budgetError.textContent = '';
    [ui.budgetCategory, ui.budgetAmount].forEach(function (f) { f.removeAttribute('aria-invalid'); });
  }

  function showBudgetError(errors) {
    var fields = { category: ui.budgetCategory, amount: ui.budgetAmount };
    var msgs = [];
    var first = null;
    ['category', 'amount'].forEach(function (key) {
      if (errors[key]) {
        msgs.push(errors[key]);
        fields[key].setAttribute('aria-invalid', 'true');
        if (!first) first = fields[key];
      }
    });
    ui.budgetError.textContent = msgs.join(' ');
    if (first) first.focus();
  }

  function startEditBudget(category) {
    editingBudgetCat = category;
    ui.budgetCategory.value = category;
    ui.budgetAmount.value = String(state.budgets[category] || '');
    clearBudgetError();
    ui.btnSaveBudget.textContent = 'Lưu hạn mức';
    ui.budgetCategory.scrollIntoView({ block: 'center' });
    ui.budgetAmount.focus();
    announce('Đang sửa hạn mức nhóm ' + category + '.');
  }

  function removeBudget(category) {
    delete state.budgets[category];
    if (editingBudgetCat === category) {
      editingBudgetCat = null;
      ui.budgetCategory.value = '';
      ui.budgetAmount.value = '';
    }
    markEdited();
    renderBudgets();
    renderBudgetHints();
    announce('Đã xóa hạn mức nhóm ' + category + '.');
    ui.budgetCategory.focus();
  }

  function handleBudgetSubmit(e) {
    e.preventDefault();
    clearBudgetError();
    var res = core.validateBudget({ category: ui.budgetCategory.value, amount: ui.budgetAmount.value });
    if (!res.ok) { showBudgetError(res.errors); return; }
    if (editingBudgetCat && editingBudgetCat !== res.value.category) delete state.budgets[editingBudgetCat];
    state.budgets[res.value.category] = res.value.amount;
    editingBudgetCat = null;
    markEdited();
    renderBudgets();
    renderBudgetHints();
    announce('Đã lưu hạn mức ' + res.value.category + ': ' + core.formatVND(res.value.amount) + ' trong tháng.');
    ui.budgetCategory.value = '';
    ui.budgetAmount.value = '';
    ui.budgetCategory.focus();
  }

  /* ---------- Giao dịch: form ---------- */

  function renderCategoryHints(type) {
    var seen = {};
    var list = [];
    (core.CATEGORIES[type] || []).forEach(function (c) { if (!seen[c]) { seen[c] = true; list.push(c); } });
    core.categoriesOf(state.transactions, type).forEach(function (c) {
      if (!seen[c]) { seen[c] = true; list.push(c); }
    });
    ui.txCategoryList.textContent = '';
    list.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c;
      ui.txCategoryList.appendChild(o);
    });
  }

  function clearFormError() {
    ui.formError.textContent = '';
    [ui.txAmount, ui.txCategory, ui.txDate, ui.txNote].forEach(function (f) { f.removeAttribute('aria-invalid'); });
  }

  function showFormError(errors) {
    var fields = { amount: ui.txAmount, category: ui.txCategory, date: ui.txDate, note: ui.txNote };
    var order = ['amount', 'category', 'date', 'note'];
    var msgs = [];
    var first = null;
    order.forEach(function (key) {
      if (errors[key]) {
        msgs.push(errors[key]);
        fields[key].setAttribute('aria-invalid', 'true');
        if (!first) first = fields[key];
      }
    });
    ui.formError.textContent = msgs.join(' ');
    if (first) first.focus();
  }

  function setFormMode(editing) {
    ui.txTitle.textContent = editing ? 'Sửa giao dịch' : 'Ghi một khoản';
    ui.btnSubmitTx.textContent = editing ? 'Lưu thay đổi' : 'Thêm giao dịch';
    ui.btnCancelEdit.hidden = !editing;
  }

  function resetTxForm() {
    editingId = null;
    ui.txForm.reset();
    setCheckedType('expense');
    ui.txDate.value = todayNow();
    renderCategoryHints('expense');
    clearFormError();
    setFormMode(false);
  }

  function startEditTx(id) {
    var tx = findTx(id);
    if (!tx) return;
    editingId = id;
    setCheckedType(tx.type);
    renderCategoryHints(tx.type);
    ui.txAmount.value = String(tx.amount);
    ui.txCategory.value = tx.category;
    ui.txDate.value = tx.date;
    ui.txNote.value = tx.note || '';
    clearFormError();
    setFormMode(true);
    ui.txAmount.scrollIntoView({ block: 'center' });
    ui.txAmount.focus();
    announce('Đang sửa giao dịch ' + tx.category + ' ' + core.formatVND(tx.amount) + '.');
  }

  function handleTxSubmit(e) {
    e.preventDefault();
    clearFormError();
    var res = core.validateTransaction({
      type: checkedType(),
      amount: ui.txAmount.value,
      category: ui.txCategory.value,
      date: ui.txDate.value,
      note: ui.txNote.value
    });
    if (!res.ok) { showFormError(res.errors); return; }

    var saved;
    if (editingId) {
      var tx = findTx(editingId);
      if (!tx) { editingId = null; }
      else {
        tx.type = res.value.type;
        tx.amount = res.value.amount;
        tx.category = res.value.category;
        tx.date = res.value.date;
        tx.note = res.value.note;
        saved = tx;
      }
    }
    if (!saved) {
      saved = {
        id: makeId(),
        type: res.value.type,
        amount: res.value.amount,
        category: res.value.category,
        date: res.value.date,
        note: res.value.note
      };
      state.transactions.push(saved);
    }

    state.viewedMonth = core.monthOf(saved.date) || state.viewedMonth;
    markEdited();
    var wasEditing = editingId !== null;
    resetTxForm();
    renderAll();
    announce(wasEditing
      ? 'Đã lưu thay đổi giao dịch ' + saved.category + ' ' + core.formatVND(saved.amount) + '.'
      : 'Đã ghi ' + (saved.type === 'income' ? 'khoản thu' : 'khoản chi') + ' ' + saved.category + ' ' + core.formatVND(saved.amount) + '.');
    ui.txAmount.focus();
  }

  /* ---------- Danh sách & bộ lọc ---------- */

  function monthTransactions() {
    return state.transactions.filter(function (tx) { return core.monthOf(tx.date) === state.viewedMonth; });
  }

  function filteredTransactions() {
    var type = ui.filterType.value || '';
    var cat = ui.filterCategory.value || '';
    var q = (ui.filterSearch.value || '').trim().toLowerCase();
    return monthTransactions().filter(function (tx) {
      if (type && tx.type !== type) return false;
      if (cat && tx.category !== cat) return false;
      if (q) {
        var hay = (tx.category + ' ' + (tx.note || '') + ' ' + core.displayDay(tx.date)).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function sortedForList(list) {
    return list.map(function (tx, i) { return { tx: tx, i: i }; }).sort(function (a, b) {
      if (a.tx.date !== b.tx.date) return a.tx.date < b.tx.date ? 1 : -1;
      return b.i - a.i;
    }).map(function (x) { return x.tx; });
  }

  function renderFilterCategories() {
    var cats = core.categoriesOf(monthTransactions(), '');
    var prev = ui.filterCategory.value;
    ui.filterCategory.textContent = '';
    var all = el('option', '', 'Tất cả nhóm');
    all.value = '';
    ui.filterCategory.appendChild(all);
    cats.forEach(function (c) {
      var o = el('option', '', c);
      o.value = c;
      ui.filterCategory.appendChild(o);
    });
    ui.filterCategory.value = cats.indexOf(prev) !== -1 ? prev : '';
  }

  function renderList() {
    renderFilterCategories();
    var monthList = monthTransactions();
    var list = sortedForList(filteredTransactions());
    ui.txList.textContent = '';

    list.forEach(function (tx) {
      var li = el('li', 'item');
      var amount = el('span', 'item__amount item__amount--' + tx.type, core.formatSigned(tx.type, tx.amount));
      amount.setAttribute('aria-label', (tx.type === 'income' ? 'Thu vào ' : 'Chi ra ') + core.formatVND(tx.amount));
      li.appendChild(amount);

      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__category', tx.category));
      var metaText = core.displayDay(tx.date) + (tx.note ? ' · ' + tx.note : '');
      main.appendChild(el('span', 'item__meta', metaText));
      li.appendChild(main);

      var actions = el('div', 'item__actions');
      var editBtn = el('button', 'btn btn--mini btn--ghost', 'Sửa');
      editBtn.type = 'button';
      editBtn.dataset.action = 'edit';
      editBtn.dataset.id = tx.id;
      editBtn.setAttribute('aria-label', 'Sửa giao dịch ' + tx.category + ' ' + core.formatVND(tx.amount));
      editBtn.addEventListener('click', function () { startEditTx(tx.id); });

      var delBtn = el('button', 'btn btn--mini btn--ghost btn--mini-danger', 'Xóa');
      delBtn.type = 'button';
      delBtn.dataset.action = 'delete';
      delBtn.dataset.id = tx.id;
      delBtn.setAttribute('aria-label', 'Xóa giao dịch ' + tx.category + ' ' + core.formatVND(tx.amount));
      delBtn.innerHTML = TRASH_SVG + '<span>Xóa</span>';
      delBtn.addEventListener('click', function () { removeTx(tx.id); });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      li.appendChild(actions);
      ui.txList.appendChild(li);
    });

    ui.listEmpty.hidden = list.length > 0;
    ui.txList.hidden = list.length === 0;
    ui.listSummary.textContent = monthList.length
      ? 'Hiển thị ' + list.length + ' / ' + monthList.length + ' giao dịch trong ' + core.monthLabel(state.viewedMonth).toLowerCase() + '.'
      : '';
  }

  function removeTx(id) {
    var tx = findTx(id);
    if (!tx) return;
    var before = filteredTransactions();
    var preIdx = -1;
    for (var i = 0; i < before.length; i++) if (before[i].id === id) preIdx = i;
    var wasEditing = editingId === id;

    state.transactions = state.transactions.filter(function (t) { return t.id !== id; });
    if (wasEditing) resetTxForm();
    markEdited();
    renderAll();
    announce('Đã xóa giao dịch ' + tx.category + ' ' + core.formatVND(tx.amount) + '.');

    if (wasEditing) {
      ui.txAmount.focus();
      return;
    }
    var editBtns = ui.txList.querySelectorAll('button[data-action="edit"]');
    if (editBtns.length) {
      var at = preIdx < 0 ? 0 : Math.min(preIdx, editBtns.length - 1);
      editBtns[at].focus();
    } else {
      ui.filterSearch.focus();
    }
  }

  function renderSampleBanner() {
    ui.sampleBanner.hidden = !state.isSample;
  }

  function renderAll() {
    renderSampleBanner();
    renderMonth();
    renderBarsAll();
    renderBudgets();
    renderBudgetHints();
    renderCategoryHints(checkedType());
    renderList();
  }

  /* ---------- Làm lại & xuất CSV ---------- */

  function resetToEmpty(message) {
    state = emptyState();
    editingId = null;
    editingBudgetCat = null;
    saveState();
    resetTxForm();
    clearBudgetError();
    ui.budgetCategory.value = '';
    ui.budgetAmount.value = '';
    ui.filterSearch.value = '';
    ui.filterType.value = '';
    renderAll();
    ui.txAmount.focus();
    announce(message);
  }

  function openResetDialog() {
    if (ui.confirmDialog && typeof ui.confirmDialog.showModal === 'function') {
      if (!ui.confirmDialog.open) ui.confirmDialog.showModal();
    } else if (window.confirm('Xóa toàn bộ giao dịch và hạn mức đã nhập?')) {
      resetToEmpty('Đã xóa toàn bộ sổ. Bạn có thể bắt đầu ghi lại từ đầu.');
    }
  }

  function handleExport() {
    try {
      var blob = new Blob(['\uFEFF' + core.toCSV(state.transactions)], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'so-thu-chi.csv';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      announce('Đã tạo tệp so-thu-chi.csv trong thư mục Tải về.');
    } catch (e) {
      announce('Trình duyệt không cho tạo tệp tải về.');
    }
  }

  function shiftViewed(delta) {
    state.viewedMonth = core.shiftMonth(state.viewedMonth, delta);
    saveState();
    renderAll();
  }

  /* ---------- Gắn sự kiện & khởi động ---------- */

  function cacheUI() {
    ui = {
      monthTitle: byId('month-title'),
      btnPrevMonth: byId('btn-prev-month'),
      btnNextMonth: byId('btn-next-month'),
      btnCurrentMonth: byId('btn-current-month'),
      statIncome: byId('stat-income'),
      statExpense: byId('stat-expense'),
      statBalance: byId('stat-balance'),
      statCumulative: byId('stat-cumulative'),
      barsExpense: byId('bars-expense'),
      barsIncome: byId('bars-income'),
      budgetList: byId('budget-list'),
      budgetForm: byId('budget-form'),
      budgetCategory: byId('budget-category'),
      budgetCategoryList: byId('budget-category-list'),
      budgetAmount: byId('budget-amount'),
      budgetError: byId('budget-error'),
      btnSaveBudget: byId('btn-save-budget'),
      sampleBanner: byId('sample-banner'),
      btnClearSample: byId('btn-clear-sample'),
      txTitle: byId('tx-title'),
      txForm: byId('tx-form'),
      txAmount: byId('tx-amount'),
      txCategory: byId('tx-category'),
      txCategoryList: byId('tx-category-list'),
      txDate: byId('tx-date'),
      txNote: byId('tx-note'),
      formError: byId('form-error'),
      btnSubmitTx: byId('btn-submit-tx'),
      btnCancelEdit: byId('btn-cancel-edit'),
      filterSearch: byId('filter-search'),
      filterType: byId('filter-type'),
      filterCategory: byId('filter-category'),
      txList: byId('tx-list'),
      listEmpty: byId('list-empty'),
      btnClearFilter: byId('btn-clear-filter'),
      listSummary: byId('list-summary'),
      btnExport: byId('btn-export'),
      btnReset: byId('btn-reset'),
      storageWarning: byId('storage-warning'),
      confirmDialog: byId('confirm-dialog'),
      confirmCancel: byId('confirm-cancel'),
      confirmOk: byId('confirm-ok'),
      srStatus: byId('sr-status')
    };
  }

  function wireEvents() {
    ui.btnPrevMonth.addEventListener('click', function () { shiftViewed(-1); });
    ui.btnNextMonth.addEventListener('click', function () { shiftViewed(1); });
    ui.btnCurrentMonth.addEventListener('click', function () {
      state.viewedMonth = core.currentMonth(todayNow());
      saveState();
      renderAll();
      ui.monthTitle.focus();
    });

    ui.budgetForm.addEventListener('submit', handleBudgetSubmit);
    ui.budgetForm.addEventListener('input', function () {
      if (ui.budgetError.textContent) clearBudgetError();
    });

    ui.txForm.addEventListener('submit', handleTxSubmit);
    ui.txForm.addEventListener('input', function () {
      if (ui.formError.textContent) clearFormError();
    });
    ui.txForm.addEventListener('change', function (e) {
      if (e.target && e.target.name === 'txType') renderCategoryHints(checkedType());
    });
    ui.btnCancelEdit.addEventListener('click', function () {
      resetTxForm();
      announce('Đã hủy sửa giao dịch.');
      ui.txAmount.focus();
    });

    ui.filterSearch.addEventListener('input', renderList);
    ui.filterType.addEventListener('change', renderList);
    ui.filterCategory.addEventListener('change', renderList);
    if (ui.btnClearFilter) {
      ui.btnClearFilter.addEventListener('click', function () {
        ui.filterSearch.value = '';
        ui.filterType.value = '';
        ui.filterCategory.value = '';
        renderList();
        announce('Đã xóa bộ lọc.');
        ui.filterSearch.focus();
      });
    }

    ui.btnClearSample.addEventListener('click', function () {
      resetToEmpty('Đã xóa dữ liệu mẫu. Bạn có thể bắt đầu sổ của riêng mình.');
    });

    ui.btnReset.addEventListener('click', openResetDialog);
    ui.confirmCancel.addEventListener('click', function () { ui.confirmDialog.close(); });
    ui.confirmOk.addEventListener('click', function () {
      ui.confirmDialog.close();
      resetToEmpty('Đã xóa toàn bộ sổ. Bạn có thể bắt đầu ghi lại từ đầu.');
    });
    ui.confirmDialog.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var focusables = [ui.confirmCancel, ui.confirmOk].filter(function (b) { return b && !b.disabled; });
      if (!focusables.length) return;
      var index = focusables.indexOf(document.activeElement);
      e.preventDefault();
      if (e.shiftKey) {
        focusables[index <= 0 ? focusables.length - 1 : index - 1].focus();
      } else {
        focusables[index === focusables.length - 1 || index === -1 ? 0 : index + 1].focus();
      }
    });
    ui.confirmDialog.addEventListener('click', function (e) {
      if (e.target !== ui.confirmDialog) return;
      var r = ui.confirmDialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.left + r.width || e.clientY < r.top || e.clientY > r.top + r.height) {
        ui.confirmDialog.close();
      }
    });

    ui.btnExport.addEventListener('click', handleExport);
  }

  function init() {
    cacheUI();
    state = loadInitialState();
    wireEvents();
    resetTxForm();
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

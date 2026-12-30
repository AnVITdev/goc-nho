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
      return {
        id: makeId(), type: type, amount: amount, category: category, date: date, note: note,
        walletId: 'main', splits: []
      };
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
      wallets: [{ id: 'main', name: 'Ví chính', initialBalance: 0, active: true }],
      transfers: [],
      recurring: [],
      savingsGoals: [],
      groupExpenses: [],
      trash: [],
      isSample: true
    };
  }

  function emptyState() {
    return {
      transactions: [],
      budgets: {},
      viewedMonth: todayNow().slice(0, 7),
      wallets: [core.defaultWallet ? core.defaultWallet() : { id: 'main', name: 'Ví chính', initialBalance: 0, active: true }],
      transfers: [],
      recurring: [],
      savingsGoals: [],
      groupExpenses: [],
      trash: [],
      isSample: false
    };
  }

  function assignIds(items) {
    var used = {};
    return (items || []).map(function (item) {
      var copy = {};
      Object.keys(item).forEach(function (k) { copy[k] = item[k]; });
      if (typeof copy.id !== 'string' || !copy.id || used[copy.id]) copy.id = makeId();
      used[copy.id] = true;
      return copy;
    });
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
          wallets: assignIds(norm.wallets),
          transfers: assignIds(norm.transfers),
          recurring: assignIds(norm.recurring),
          savingsGoals: assignIds(norm.savingsGoals),
          groupExpenses: assignIds(norm.groupExpenses),
          trash: norm.trash || [],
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
        wallets: state.wallets || [],
        transfers: state.transfers || [],
        recurring: state.recurring || [],
        savingsGoals: state.savingsGoals || [],
        groupExpenses: state.groupExpenses || [],
        trash: state.trash || [],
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

  function fillOneWalletSelect(select, includeAll) {
    if (!select) return;
    var prev = select.value;
    select.textContent = '';
    if (includeAll) {
      var all = el('option', '', 'Mọi ví');
      all.value = '';
      select.appendChild(all);
    }
    (state.wallets || []).forEach(function (w) {
      var o = el('option', '', w.name);
      o.value = w.id;
      select.appendChild(o);
    });
    var exists = (state.wallets || []).some(function (w) { return w.id === prev; });
    if (exists || (includeAll && prev === '')) select.value = prev;
    else if (!includeAll && (state.wallets || []).some(function (w) { return w.id === 'main'; })) {
      select.value = 'main';
    }
  }

  function fillWalletSelects() {
    fillOneWalletSelect(ui.txWallet, false);
    fillOneWalletSelect(ui.filterWallet, true);
    fillOneWalletSelect(ui.transferFrom, false);
    fillOneWalletSelect(ui.transferTo, false);
    fillOneWalletSelect(ui.recWallet, false);
    if (ui.transferFrom && ui.transferTo && ui.transferFrom.value === ui.transferTo.value) {
      var other = (state.wallets || []).filter(function (w) { return w.id !== ui.transferFrom.value; })[0];
      if (other) ui.transferTo.value = other.id;
    }
  }

  function walletName(id) {
    var list = state.wallets || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name;
    return id === 'main' ? 'Ví chính' : id;
  }

  function parseSplitsText(text) {
    return String(text || '').split(/\n/).map(function (l) { return l.trim(); })
      .filter(Boolean)
      .map(function (line) {
        var parts = line.split('|').map(function (p) { return p.trim(); });
        return { category: parts[0] || '', amount: parts[1] || '' };
      });
  }

  function splitsToText(splits) {
    return (splits || []).map(function (s) { return s.category + ' | ' + s.amount; }).join('\n');
  }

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
    [ui.txAmount, ui.txCategory, ui.txDate, ui.txNote, ui.txSplits].forEach(function (f) {
      if (f) f.removeAttribute('aria-invalid');
    });
  }

  function showFormError(errors) {
    var fields = {
      amount: ui.txAmount, category: ui.txCategory, date: ui.txDate, note: ui.txNote, splits: ui.txSplits
    };
    var order = ['amount', 'category', 'date', 'note', 'splits'];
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
    if (ui.txWallet && (state.wallets || []).some(function (w) { return w.id === 'main'; })) {
      ui.txWallet.value = 'main';
    }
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
    if (ui.txWallet) ui.txWallet.value = tx.walletId || 'main';
    if (ui.txSplits) ui.txSplits.value = splitsToText(tx.splits);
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
      note: ui.txNote.value,
      walletId: ui.txWallet ? ui.txWallet.value : 'main',
      splits: parseSplitsText(ui.txSplits ? ui.txSplits.value : '')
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
        tx.walletId = res.value.walletId;
        tx.splits = res.value.splits;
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
        note: res.value.note,
        walletId: res.value.walletId,
        splits: res.value.splits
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

  function parseFilterAmount(text) {
    var raw = String(text || '').trim();
    if (!raw) return undefined;
    var amt = core.parseAmount(raw);
    return amt.ok ? amt.value : undefined;
  }

  function filteredTransactions() {
    var allMonths = ui.filterAllMonths ? ui.filterAllMonths.checked : false;
    var base = allMonths ? state.transactions : monthTransactions();
    return core.filterTransactions(base, {
      query: ui.filterSearch.value || '',
      type: ui.filterType.value || '',
      category: ui.filterCategory.value || '',
      walletId: ui.filterWallet ? ui.filterWallet.value : '',
      fromMonth: allMonths ? '' : state.viewedMonth,
      toMonth: allMonths ? '' : state.viewedMonth,
      minAmount: parseFilterAmount(ui.filterMin ? ui.filterMin.value : ''),
      maxAmount: parseFilterAmount(ui.filterMax ? ui.filterMax.value : '')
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
      li.id = 'tx-' + tx.id;
      var amount = el('span', 'item__amount item__amount--' + tx.type, core.formatSigned(tx.type, tx.amount));
      amount.setAttribute('aria-label', (tx.type === 'income' ? 'Thu vào ' : 'Chi ra ') + core.formatVND(tx.amount));
      li.appendChild(amount);

      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__category', tx.category));
      var metaText = core.displayDay(tx.date) + ' · ' + walletName(tx.walletId || 'main') +
        (tx.note ? ' · ' + tx.note : '');
      if (tx.splits && tx.splits.length) {
        metaText += ' · Tách: ' + tx.splits.map(function (s) {
          return s.category + ' ' + core.formatVND(s.amount);
        }).join(', ');
      }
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
    var allMonths = ui.filterAllMonths ? ui.filterAllMonths.checked : false;
    ui.listSummary.textContent = allMonths
      ? (state.transactions.length
        ? 'Hiển thị ' + list.length + ' / ' + state.transactions.length + ' giao dịch (mọi tháng).'
        : '')
      : (monthList.length
        ? 'Hiển thị ' + list.length + ' / ' + monthList.length + ' giao dịch trong ' + core.monthLabel(state.viewedMonth).toLowerCase() + '.'
        : '');
  }

  function removeTx(id) {
    var tx = findTx(id);
    if (!tx) return;
    var before = filteredTransactions();
    var preIdx = -1;
    for (var i = 0; i < before.length; i++) if (before[i].id === id) preIdx = i;
    var wasEditing = editingId === id;
    if (window.GocNhoSharedTrash) {
      window.GocNhoSharedTrash.push('so-thu-chi', tx.id, tx.category, JSON.parse(JSON.stringify(tx)));
    }

    var stateIndex = -1;
    for (var j = 0; j < state.transactions.length; j++) {
      if (state.transactions[j].id === id) stateIndex = j;
    }
    state.transactions = state.transactions.filter(function (t) { return t.id !== id; });
    if (!Array.isArray(state.trash)) state.trash = [];
    state.trash.push({
      tx: JSON.parse(JSON.stringify(tx)),
      deletedAt: Date.now(),
      index: stateIndex < 0 ? 0 : stateIndex
    });
    state.trash = state.trash.slice(-100);
    if (wasEditing) resetTxForm();
    markEdited();
    renderAll();
    announce('Đã xóa giao dịch ' + tx.category + ' ' + core.formatVND(tx.amount) +
      '. Có thể hoàn tác ở mục Thùng rác giao dịch.');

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

  /* ---------- Ví, chuyển tiền, định kỳ, tiết kiệm, nhóm, dòng tiền, CSV, thùng rác ---------- */

  var csvPending = null;

  function renderWallets() {
    if (!ui.walletList) return;
    var rows = core.walletBalances(state);
    ui.walletList.textContent = '';
    rows.forEach(function (row) {
      var li = el('li', 'item');
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__category', row.name));
      main.appendChild(el('span', 'item__meta',
        'Số dư ban đầu ' + core.formatVND(row.initialBalance) + ' · Thu ' + core.formatVND(row.income) +
        ' · Chi ' + core.formatVND(row.expense) + ' · Chuyển vào ' + core.formatVND(row.transfersIn) +
        ' · Chuyển ra ' + core.formatVND(row.transfersOut)));
      li.appendChild(main);
      var bal = el('span', 'item__amount' + (row.balance < 0 ? ' item__amount--expense' : ' item__amount--income'),
        core.formatVND(row.balance));
      li.appendChild(bal);
      ui.walletList.appendChild(li);
    });
    if (ui.walletTotal) {
      ui.walletTotal.textContent = 'Tổng số dư mọi ví: ' + core.formatVND(core.totalBalance(state)) + '.';
    }
  }

  function handleWalletSubmit(e) {
    e.preventDefault();
    var res = core.validateWallet({ name: ui.walletName.value, initialBalance: ui.walletInitial.value });
    if (!res.ok) {
      ui.walletError.textContent = [res.errors.name, res.errors.initialBalance].filter(Boolean).join(' ');
      ui.walletName.focus();
      return;
    }
    ui.walletError.textContent = '';
    if (!Array.isArray(state.wallets)) state.wallets = [core.defaultWallet()];
    state.wallets.push({
      id: makeId(), name: res.value.name, initialBalance: res.value.initialBalance, active: true
    });
    markEdited();
    renderAll();
    ui.walletName.value = '';
    ui.walletInitial.value = '';
    announce('Đã thêm ví: ' + res.value.name + '.');
    ui.walletName.focus();
  }

  function handleTransferSubmit(e) {
    e.preventDefault();
    var res = core.validateTransfer({
      fromWalletId: ui.transferFrom.value,
      toWalletId: ui.transferTo.value,
      amount: ui.transferAmount.value,
      date: ui.transferDate.value,
      note: ui.transferNote.value
    });
    if (!res.ok) {
      ui.walletError.textContent = [res.errors.wallet, res.errors.amount, res.errors.date, res.errors.note]
        .filter(Boolean).join(' ');
      return;
    }
    ui.walletError.textContent = '';
    if (!Array.isArray(state.transfers)) state.transfers = [];
    state.transfers.push({
      id: makeId(),
      fromWalletId: res.value.fromWalletId,
      toWalletId: res.value.toWalletId,
      amount: res.value.amount,
      date: res.value.date,
      note: res.value.note
    });
    markEdited();
    renderAll();
    announce('Đã chuyển ' + core.formatVND(res.value.amount) + ' từ ' +
      walletName(res.value.fromWalletId) + ' sang ' + walletName(res.value.toWalletId) + '.');
  }

  function renderRecurringList() {
    if (!ui.recurringList) return;
    ui.recurringList.textContent = '';
    (state.recurring || []).forEach(function (r) {
      var li = el('li', 'item');
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__category', r.name));
      main.appendChild(el('span', 'item__meta',
        (r.type === 'income' ? 'Thu vào' : 'Chi ra') + ' ' + core.formatVND(r.amount) + ' · ' + r.category +
        ' · ngày ' + r.dayOfMonth + ' hằng tháng · ' + walletName(r.walletId) +
        (r.active ? '' : ' · đã tắt')));
      li.appendChild(main);
      var toggle = el('button', 'btn btn--mini btn--ghost', r.active ? 'Tắt' : 'Bật lại');
      toggle.type = 'button';
      toggle.setAttribute('aria-label', (r.active ? 'Tắt' : 'Bật lại') + ' khoản định kỳ ' + r.name);
      toggle.addEventListener('click', function () {
        r.active = !r.active;
        markEdited();
        renderRecurringList();
        renderBills();
        announce((r.active ? 'Đã bật lại khoản định kỳ: ' : 'Đã tắt khoản định kỳ: ') + r.name + '.');
      });
      li.appendChild(toggle);
      var del = el('button', 'btn btn--mini btn--ghost', 'Xóa');
      del.type = 'button';
      del.setAttribute('aria-label', 'Xóa khoản định kỳ ' + r.name);
      del.addEventListener('click', function () {
        state.recurring = (state.recurring || []).filter(function (x) { return x.id !== r.id; });
        markEdited();
        renderRecurringList();
        renderBills();
        announce('Đã xóa khoản định kỳ: ' + r.name + '.');
      });
      li.appendChild(del);
      ui.recurringList.appendChild(li);
    });
    if (!ui.recurringList.children.length) {
      ui.recurringList.appendChild(el('li', 'list-empty', 'Chưa có khoản định kỳ nào.'));
    }
  }

  function renderBills() {
    if (!ui.billList) return;
    ui.billList.textContent = '';
    var bills = core.upcomingBills(state.recurring || [], todayNow(), 14);
    bills.forEach(function (b) {
      var li = el('li', 'item');
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__category', b.name));
      main.appendChild(el('span', 'item__meta',
        (b.kind === 'pending' ? 'Chờ xác nhận · ' : 'Sắp đến hạn · ') +
        core.displayDay(b.dueDay) + ' · ' + b.category + ' · ' + walletName(b.walletId)));
      li.appendChild(main);
      li.appendChild(el('span', 'item__amount item__amount--expense', core.formatVND(b.amount)));
      if (b.kind === 'pending') {
        var confirmBtn = el('button', 'btn btn--mini btn--primary', 'Xác nhận đã chi');
        confirmBtn.type = 'button';
        confirmBtn.setAttribute('aria-label', 'Xác nhận khoản định kỳ ' + b.name + ' kỳ ' + b.period);
        confirmBtn.addEventListener('click', function () { confirmRecurring(b.recurringId, b.period); });
        li.appendChild(confirmBtn);
      }
      ui.billList.appendChild(li);
    });
    ui.billEmpty.hidden = bills.length > 0;
  }

  function readFreshState() {
    var raw = null;
    try { raw = window.localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
    if (!raw) return core.normalizeState({ transactions: [], budgets: {} });
    try { return core.normalizeState(JSON.parse(raw)); } catch (e) { return null; }
  }

  function confirmRecurring(recurringId, period) {
    var fresh = readFreshState();
    if (!fresh) {
      announce('Dữ liệu sổ đang hỏng nên chưa xác nhận được. Hãy kiểm tra sổ trước khi ghi.');
      return;
    }
    var rec = null;
    (fresh.recurring || []).forEach(function (r) { if (r.id === recurringId) rec = r; });
    if (!rec) {
      announce('Khoản định kỳ không còn tồn tại.');
      return;
    }
    fresh.transactions = assignIds(fresh.transactions);
    if (rec.confirmedPeriods.indexOf(period) !== -1) {
      state = fresh;
      state.viewedMonth = state.viewedMonth || todayNow().slice(0, 7);
      state.isSample = false;
      if (editingId) resetTxForm();
      renderAll();
      announce('Khoản ' + rec.name + ' kỳ ' + period + ' đã được xác nhận ở một tab khác nên không ghi thêm giao dịch.');
      return;
    }
    var txInput = core.makeTransactionFromRecurring(rec, period);
    if (!txInput) return;
    fresh.transactions.push({
      id: makeId(), type: txInput.type, amount: txInput.amount, category: txInput.category,
      date: txInput.date, note: txInput.note, walletId: txInput.walletId, splits: []
    });
    rec.confirmedPeriods.push(period);
    rec.confirmedPeriods.sort();
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        transactions: fresh.transactions,
        budgets: fresh.budgets,
        viewedMonth: fresh.viewedMonth || state.viewedMonth,
        wallets: fresh.wallets,
        transfers: fresh.transfers,
        recurring: fresh.recurring,
        savingsGoals: fresh.savingsGoals,
        groupExpenses: fresh.groupExpenses,
        trash: fresh.trash,
        isSample: state.isSample === true
      }));
    } catch (e) {
      if (ui.storageWarning) ui.storageWarning.hidden = false;
      announce('Không lưu được khoản đã xác nhận vì trình duyệt chặn lưu trữ.');
      return;
    }
    state = fresh;
    state.viewedMonth = state.viewedMonth || todayNow().slice(0, 7);
    state.isSample = state.isSample === true;
    if (editingId) resetTxForm();
    renderAll();
    announce('Đã xác nhận khoản ' + rec.name + ' kỳ ' + period + ' và ghi giao dịch ngày ' + core.displayDay(txInput.date) + '.');
  }

  function handleRecurringSubmit(e) {
    e.preventDefault();
    var res = core.validateRecurring({
      name: ui.recName.value,
      type: ui.recType.value,
      amount: ui.recAmount.value,
      category: ui.recCategory.value,
      dayOfMonth: ui.recDay.value,
      walletId: ui.recWallet.value
    });
    if (!res.ok) {
      ui.recurringError.textContent = [res.errors.name, res.errors.type, res.errors.amount, res.errors.category, res.errors.dayOfMonth]
        .filter(Boolean).join(' ');
      ui.recName.focus();
      return;
    }
    ui.recurringError.textContent = '';
    if (!Array.isArray(state.recurring)) state.recurring = [];
    state.recurring.push({
      id: makeId(),
      name: res.value.name,
      type: res.value.type,
      amount: res.value.amount,
      category: res.value.category,
      walletId: res.value.walletId,
      dayOfMonth: res.value.dayOfMonth,
      active: true,
      startPeriod: core.currentMonth(todayNow()),
      confirmedPeriods: []
    });
    markEdited();
    renderRecurringList();
    renderBills();
    ui.recName.value = '';
    ui.recAmount.value = '';
    ui.recCategory.value = '';
    announce('Đã thêm khoản định kỳ: ' + res.value.name + '. Các kỳ chưa xác nhận sẽ nằm ở hàng chờ, không tự ghi giao dịch.');
    ui.recName.focus();
  }

  function renderSavings() {
    if (!ui.savingsList) return;
    ui.savingsList.textContent = '';
    (state.savingsGoals || []).forEach(function (goal) {
      var progress = core.savingsProgress(goal);
      var li = el('li', 'item');
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__category', goal.name));
      main.appendChild(el('span', 'item__meta',
        core.formatVND(goal.currentAmount) + ' / ' + core.formatVND(goal.targetAmount) +
        ' (' + progress.pct + '%)' + (goal.deadlineDay ? ' · hạn ' + core.displayDay(goal.deadlineDay) : '')));
      var bar = el('div', 'goal-bar');
      bar.setAttribute('aria-hidden', 'true');
      var fill = el('div', 'goal-bar__fill');
      fill.style.width = progress.pct + '%';
      bar.appendChild(fill);
      main.appendChild(bar);
      li.appendChild(main);

      var addInput = document.createElement('input');
      addInput.type = 'text';
      addInput.inputMode = 'numeric';
      addInput.placeholder = 'Số tiền thêm';
      addInput.className = 'count-input';
      addInput.setAttribute('aria-label', 'Số tiền thêm vào mục tiêu ' + goal.name);
      li.appendChild(addInput);
      var addBtn = el('button', 'btn btn--mini btn--primary', 'Thêm tiền');
      addBtn.type = 'button';
      addBtn.addEventListener('click', function () {
        var amt = core.parseAmount(addInput.value);
        if (!amt.ok) {
          announce('Số tiền thêm không hợp lệ.');
          addInput.focus();
          return;
        }
        goal.currentAmount = Math.min(999999999999, goal.currentAmount + amt.value);
        markEdited();
        renderSavings();
        announce('Đã thêm ' + core.formatVND(amt.value) + ' vào mục tiêu ' + goal.name + '.');
      });
      li.appendChild(addBtn);
      var delBtn = el('button', 'btn btn--mini btn--ghost', 'Xóa');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', 'Xóa mục tiêu tiết kiệm ' + goal.name);
      delBtn.addEventListener('click', function () {
        state.savingsGoals = (state.savingsGoals || []).filter(function (g) { return g.id !== goal.id; });
        markEdited();
        renderSavings();
      });
      li.appendChild(delBtn);
      ui.savingsList.appendChild(li);
    });
    ui.savingsEmpty.hidden = (state.savingsGoals || []).length > 0;
  }

  function handleSavingsSubmit(e) {
    e.preventDefault();
    var res = core.validateSavingsGoal({
      name: ui.savingsName.value,
      targetAmount: ui.savingsTarget.value,
      deadlineDay: ui.savingsDeadline.value || null
    });
    if (!res.ok) {
      ui.savingsError.textContent = [res.errors.name, res.errors.targetAmount, res.errors.deadlineDay]
        .filter(Boolean).join(' ');
      ui.savingsName.focus();
      return;
    }
    ui.savingsError.textContent = '';
    if (!Array.isArray(state.savingsGoals)) state.savingsGoals = [];
    state.savingsGoals.push({
      id: makeId(), name: res.value.name, targetAmount: res.value.targetAmount,
      currentAmount: 0, deadlineDay: res.value.deadlineDay
    });
    markEdited();
    renderSavings();
    ui.savingsName.value = '';
    ui.savingsTarget.value = '';
    ui.savingsDeadline.value = '';
    announce('Đã thêm mục tiêu tiết kiệm: ' + res.value.name + '.');
    ui.savingsName.focus();
  }

  function renderGroups() {
    if (!ui.groupList) return;
    ui.groupList.textContent = '';
    (state.groupExpenses || []).forEach(function (g) {
      var li = el('li', 'item');
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__category', g.title));
      var sharesText = core.groupShares(g).map(function (s) {
        return s.name + ' ' + core.formatVND(s.share);
      }).join(' · ');
      main.appendChild(el('span', 'item__meta',
        core.displayDay(g.date) + ' · ' + core.formatVND(g.totalAmount) + ' · ' + g.paidBy + ' đã trả · ' + sharesText));
      li.appendChild(main);
      var del = el('button', 'btn btn--mini btn--ghost', 'Xóa');
      del.type = 'button';
      del.setAttribute('aria-label', 'Xóa khoản chia: ' + g.title);
      del.addEventListener('click', function () {
        state.groupExpenses = (state.groupExpenses || []).filter(function (x) { return x.id !== g.id; });
        markEdited();
        renderGroups();
      });
      li.appendChild(del);
      ui.groupList.appendChild(li);
    });
    var balances = core.memberBalances(state.groupExpenses || []);
    ui.groupBalances.textContent = '';
    balances.forEach(function (b) {
      var li = el('li', 'item');
      var label = b.balance > 0 ? 'được lại' : b.balance < 0 ? 'còn nợ' : 'đã cân bằng';
      li.appendChild(el('span', 'item__category', b.name));
      li.appendChild(el('span', 'item__meta',
        'Đã trả ' + core.formatVND(b.paid) + ' · Phần phải chịu ' + core.formatVND(b.share) + ' · ' + label));
      var amt = el('span', 'item__amount ' + (b.balance < 0 ? 'item__amount--expense' : 'item__amount--income'),
        (b.balance > 0 ? '+' : '') + core.formatVND(b.balance));
      li.appendChild(amt);
      ui.groupBalances.appendChild(li);
    });
    if (!balances.length) {
      ui.groupBalances.appendChild(el('li', 'list-empty', 'Chưa có khoản chia nào để cân bằng.'));
    }
  }

  function handleGroupSubmit(e) {
    e.preventDefault();
    var res = core.validateGroupExpense({
      title: ui.groupTitleInput.value,
      totalAmount: ui.groupTotal.value,
      date: ui.groupDate.value,
      participants: ui.groupParticipants.value,
      paidBy: ui.groupPaidby.value
    });
    if (!res.ok) {
      ui.groupError.textContent = [res.errors.title, res.errors.totalAmount, res.errors.date, res.errors.participants, res.errors.paidBy]
        .filter(Boolean).join(' ');
      ui.groupTitleInput.focus();
      return;
    }
    ui.groupError.textContent = '';
    if (!Array.isArray(state.groupExpenses)) state.groupExpenses = [];
    state.groupExpenses.push({
      id: makeId(),
      title: res.value.title,
      totalAmount: res.value.totalAmount,
      date: res.value.date,
      participants: res.value.participants,
      paidBy: res.value.paidBy
    });
    markEdited();
    renderGroups();
    ui.groupTitleInput.value = '';
    ui.groupTotal.value = '';
    ui.groupParticipants.value = '';
    ui.groupPaidby.value = '';
    announce('Đã thêm khoản chia: ' + res.value.title + '.');
    ui.groupTitleInput.focus();
  }

  function renderCashflow() {
    if (!ui.cashflowList) return;
    var months = [];
    for (var i = -5; i <= 0; i++) months.push(core.shiftMonth(state.viewedMonth, i));
    var rows = core.cashflowByMonth(state.transactions, months);
    var maxIE = rows.reduce(function (m, r) { return Math.max(m, r.income, r.expense); }, 0) || 1;
    ui.cashflowList.textContent = '';
    rows.forEach(function (r) {
      var li = el('div', 'cashflow-row');
      li.appendChild(el('span', 'cashflow-label', r.label));
      li.appendChild(el('span', 'cashflow-text',
        'Thu ' + core.formatVND(r.income) + ' · Chi ' + core.formatVND(r.expense) +
        ' · Chênh lệch ' + core.formatVND(r.balance)));
      var bars = el('div', 'cashflow-bars');
      bars.setAttribute('aria-hidden', 'true');
      var incomeBar = el('div', 'goal-bar cashflow-bar');
      var incomeFill = el('div', 'goal-bar__fill');
      incomeFill.style.width = Math.round((r.income / maxIE) * 100) + '%';
      incomeBar.appendChild(incomeFill);
      var expenseBar = el('div', 'goal-bar cashflow-bar');
      var expenseFill = el('div', 'goal-bar__fill is-negative');
      expenseFill.style.width = Math.round((r.expense / maxIE) * 100) + '%';
      expenseBar.appendChild(expenseFill);
      bars.appendChild(incomeBar);
      bars.appendChild(expenseBar);
      li.appendChild(bars);
      ui.cashflowList.appendChild(li);
    });
  }

  function renderTrash() {
    if (!ui.trashText) return;
    var trash = state.trash || [];
    if (!trash.length) {
      ui.trashText.textContent = 'Chưa có giao dịch nào bị xóa trong phiên này.';
    } else {
      var last = trash[trash.length - 1];
      ui.trashText.textContent = 'Thùng rác giữ ' + trash.length + ' giao dịch. Gần nhất: ' +
        last.tx.category + ' ' + core.formatVND(last.tx.amount) + ' (' + core.displayDay(last.tx.date) + ').';
    }
    ui.btnUndoDelete.disabled = !trash.length;
  }

  function handleUndoDelete() {
    var trash = state.trash || [];
    if (!trash.length) return;
    var last = trash[trash.length - 1];
    state.trash = trash.slice(0, -1);
    var exists = state.transactions.some(function (t) { return t.id === last.tx.id; });
    if (!exists) {
      var at = Math.min(Math.max(0, last.index), state.transactions.length);
      state.transactions.splice(at, 0, last.tx);
    }
    markEdited();
    renderAll();
    announce(exists
      ? 'Giao dịch này đã có trong sổ nên không khôi phục thêm bản sao.'
      : 'Đã hoàn tác xóa giao dịch ' + last.tx.category + ' ' + core.formatVND(last.tx.amount) + '.');
  }

  function resolveImportWallet(name) {
    var cleanName = String(name || '').trim();
    if (cleanName) {
      var found = null;
      (state.wallets || []).forEach(function (w) {
        if (core.foldText(w.name) === core.foldText(cleanName)) found = w;
      });
      if (found) return found.id;
      var created = { id: makeId(), name: cleanName.slice(0, 40), initialBalance: 0, active: true };
      if (!Array.isArray(state.wallets)) state.wallets = [core.defaultWallet()];
      state.wallets.push(created);
      return created.id;
    }
    return 'main';
  }

  function renderCsvPreview() {
    csvPending = null;
    ui.btnCsvImport.disabled = true;
    ui.csvPreview.textContent = '';
    var parsed = core.parseTransactionsCsv(ui.csvText.value);
    if (!parsed.ok) {
      ui.csvStatus.textContent = parsed.error;
      return;
    }
    var validInputs = [];
    var errorRows = [];
    parsed.items.forEach(function (item) {
      if (item.errors.length) {
        errorRows.push(item);
        return;
      }
      validInputs.push({
        date: item.input.date,
        type: item.input.type,
        category: item.input.category,
        amount: item.input.amount,
        note: item.input.note,
        walletId: resolveImportWallet(item.input.walletName),
        splits: []
      });
    });
    var dup = core.findTransactionDuplicates(validInputs, state.transactions);
    csvPending = { fresh: dup.fresh, duplicates: dup.duplicates, errors: errorRows };
    ui.csvStatus.textContent = 'Mới: ' + dup.fresh.length + ' dòng · Trùng: ' + dup.duplicates.length +
      ' dòng · Lỗi: ' + errorRows.length + ' dòng.';
    if (errorRows.length) {
      var errList = el('ul', 'mini-list');
      errorRows.slice(0, 10).forEach(function (item) {
        errList.appendChild(el('li', '', 'Dòng ' + item.row + ': ' + item.errors.join(' ')));
      });
      ui.csvPreview.appendChild(errList);
    }
    var show = dup.fresh.concat(dup.duplicates).slice(0, 20);
    if (show.length) {
      var list = el('ul', 'mini-list');
      show.forEach(function (input) {
        var li = el('li', '');
        li.appendChild(el('span', '',
          core.displayDay(input.date) + ' · ' + input.category + ' · ' + core.formatVND(input.amount) +
          ' · ' + walletName(input.walletId) + (input.reason ? ' · ' + input.reason : ' · Mới')));
        list.appendChild(li);
      });
      ui.csvPreview.appendChild(list);
    }
    ui.btnCsvImport.disabled = !(dup.fresh.length ||
      (ui.csvIncludeDup.checked && dup.duplicates.length));
  }

  function handleCsvImport() {
    if (!csvPending) return;
    var inputs = csvPending.fresh.slice();
    if (ui.csvIncludeDup.checked) {
      csvPending.duplicates.forEach(function (d) {
        inputs.push({
          date: d.date, type: d.type, category: d.category, amount: d.amount,
          note: d.note, walletId: d.walletId, splits: []
        });
      });
    }
    inputs.forEach(function (input) {
      state.transactions.push({
        id: makeId(), type: input.type, amount: input.amount, category: input.category,
        date: input.date, note: input.note, walletId: input.walletId, splits: []
      });
    });
    markEdited();
    renderAll();
    ui.csvStatus.textContent = 'Đã nhập ' + inputs.length + ' giao dịch vào sổ.';
    announce(ui.csvStatus.textContent);
    csvPending = null;
    ui.btnCsvImport.disabled = true;
  }

  function handleCsvFile() {
    var file = ui.csvFile.files && ui.csvFile.files[0];
    if (!file) return;
    function done(text) {
      ui.csvText.value = text;
      renderCsvPreview();
    }
    if (typeof file.text === 'function') {
      file.text().then(done).catch(function () {
        ui.csvStatus.textContent = 'Không đọc được tệp CSV đã chọn.';
      });
    } else {
      var reader = new FileReader();
      reader.onload = function () { done(String(reader.result || '')); };
      reader.onerror = function () { ui.csvStatus.textContent = 'Không đọc được tệp CSV đã chọn.'; };
      reader.readAsText(file);
    }
  }

  function wireExtraEvents() {
    if (ui.walletForm) ui.walletForm.addEventListener('submit', handleWalletSubmit);
    if (ui.transferForm) ui.transferForm.addEventListener('submit', handleTransferSubmit);
    if (ui.recurringForm) ui.recurringForm.addEventListener('submit', handleRecurringSubmit);
    if (ui.savingsForm) ui.savingsForm.addEventListener('submit', handleSavingsSubmit);
    if (ui.groupForm) ui.groupForm.addEventListener('submit', handleGroupSubmit);
    if (ui.btnCsvPreview) ui.btnCsvPreview.addEventListener('click', renderCsvPreview);
    if (ui.btnCsvImport) ui.btnCsvImport.addEventListener('click', handleCsvImport);
    if (ui.csvFile) ui.csvFile.addEventListener('change', handleCsvFile);
    if (ui.csvIncludeDup) {
      ui.csvIncludeDup.addEventListener('change', function () {
        if (csvPending) {
          ui.btnCsvImport.disabled = !(csvPending.fresh.length ||
            (ui.csvIncludeDup.checked && csvPending.duplicates.length));
        }
      });
    }
    if (ui.btnUndoDelete) ui.btnUndoDelete.addEventListener('click', handleUndoDelete);
    if (ui.filterWallet) ui.filterWallet.addEventListener('change', renderList);
    if (ui.filterMin) ui.filterMin.addEventListener('input', renderList);
    if (ui.filterMax) ui.filterMax.addEventListener('input', renderList);
    if (ui.filterAllMonths) ui.filterAllMonths.addEventListener('change', renderList);
  }

  function renderAll() {
    renderSampleBanner();
    fillWalletSelects();
    renderMonth();
    renderBarsAll();
    renderBudgets();
    renderBudgetHints();
    renderCategoryHints(checkedType());
    renderList();
    renderWallets();
    renderRecurringList();
    renderBills();
    renderSavings();
    renderGroups();
    renderCashflow();
    renderTrash();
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
    if (ui.filterWallet) ui.filterWallet.value = '';
    if (ui.filterMin) ui.filterMin.value = '';
    if (ui.filterMax) ui.filterMax.value = '';
    if (ui.filterAllMonths) ui.filterAllMonths.checked = false;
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
      txWallet: byId('tx-wallet'),
      txSplits: byId('tx-splits'),
      formError: byId('form-error'),
      btnSubmitTx: byId('btn-submit-tx'),
      btnCancelEdit: byId('btn-cancel-edit'),
      filterSearch: byId('filter-search'),
      filterType: byId('filter-type'),
      filterCategory: byId('filter-category'),
      filterWallet: byId('filter-wallet'),
      filterMin: byId('filter-min'),
      filterMax: byId('filter-max'),
      filterAllMonths: byId('filter-all-months'),
      walletList: byId('wallet-list'),
      walletTotal: byId('wallet-total'),
      walletForm: byId('wallet-form'),
      walletName: byId('wallet-name'),
      walletInitial: byId('wallet-initial'),
      walletError: byId('wallet-error'),
      transferForm: byId('transfer-form'),
      transferFrom: byId('transfer-from'),
      transferTo: byId('transfer-to'),
      transferAmount: byId('transfer-amount'),
      transferDate: byId('transfer-date'),
      transferNote: byId('transfer-note'),
      recurringForm: byId('recurring-form'),
      recName: byId('rec-name'),
      recType: byId('rec-type'),
      recAmount: byId('rec-amount'),
      recCategory: byId('rec-category'),
      recDay: byId('rec-day'),
      recWallet: byId('rec-wallet'),
      recurringError: byId('recurring-error'),
      recurringList: byId('recurring-list'),
      billList: byId('bill-list'),
      billEmpty: byId('bill-empty'),
      savingsForm: byId('savings-form'),
      savingsName: byId('savings-name'),
      savingsTarget: byId('savings-target'),
      savingsDeadline: byId('savings-deadline'),
      savingsError: byId('savings-error'),
      savingsList: byId('savings-list'),
      savingsEmpty: byId('savings-empty'),
      groupForm: byId('group-form'),
      groupTitleInput: byId('group-title-input'),
      groupTotal: byId('group-total'),
      groupDate: byId('group-date'),
      groupParticipants: byId('group-participants'),
      groupPaidby: byId('group-paidby'),
      groupError: byId('group-error'),
      groupList: byId('group-list'),
      groupBalances: byId('group-balances'),
      cashflowList: byId('cashflow-list'),
      csvText: byId('csv-text'),
      csvFile: byId('csv-file'),
      btnCsvPreview: byId('btn-csv-preview'),
      csvIncludeDup: byId('csv-include-dup'),
      btnCsvImport: byId('btn-csv-import'),
      csvStatus: byId('csv-status'),
      csvPreview: byId('csv-preview'),
      trashText: byId('trash-text'),
      btnUndoDelete: byId('btn-undo-delete'),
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
        if (ui.filterWallet) ui.filterWallet.value = '';
        if (ui.filterMin) ui.filterMin.value = '';
        if (ui.filterMax) ui.filterMax.value = '';
        if (ui.filterAllMonths) ui.filterAllMonths.checked = false;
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
    /* Lưu dữ liệu mẫu ngay lần mở đầu để trang chủ và Văn Phòng Hôm Nay đọc được cùng một nguồn. */
    if (state.isSample) {
      try { if (window.localStorage.getItem(STORAGE_KEY) === null) saveState(); } catch (e) { /* bỏ qua khi trình duyệt chặn lưu trữ */ }
    }
    wireEvents();
    wireExtraEvents();
    if (ui.transferDate && !ui.transferDate.value) ui.transferDate.value = todayNow();
    if (ui.groupDate && !ui.groupDate.value) ui.groupDate.value = todayNow();
    resetTxForm();
    var hashTx = /^#tx-(.+)$/.exec(window.location.hash || '');
    var hashTxId = hashTx ? decodeURIComponent(hashTx[1]) : null;
    var hashTxFound = null;
    if (hashTxId) {
      state.transactions.forEach(function (tx) { if (tx.id === hashTxId) hashTxFound = tx; });
      if (hashTxFound) {
        state.viewedMonth = core.monthOf(hashTxFound.date) || state.viewedMonth;
        if (ui.filterSearch) ui.filterSearch.value = '';
        if (ui.filterType) ui.filterType.value = '';
        if (ui.filterCategory) ui.filterCategory.value = '';
        if (ui.filterWallet) ui.filterWallet.value = '';
        if (ui.filterMin) ui.filterMin.value = '';
        if (ui.filterMax) ui.filterMax.value = '';
        if (ui.filterAllMonths) ui.filterAllMonths.checked = false;
      }
    }
    renderAll();
    if (hashTxId) {
      var txEl = byId('tx-' + hashTxId);
      if (txEl) {
        txEl.scrollIntoView({ block: 'center' });
      } else {
        announce('Không tìm thấy giao dịch này (có thể đã bị xóa).');
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

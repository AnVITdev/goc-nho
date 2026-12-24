/*
 * Sổ Thu Chi — core.js
 * Logic thuần (không phụ thuộc DOM): phân tích số tiền VND nguyên đồng,
 * kiểm tra giao dịch, tổng hợp theo tháng/nhóm, hạn mức và xuất CSV.
 * Dùng được ở trình duyệt (window.SoThuChiCore) và Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SoThuChiCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_AMOUNT = 999999999999;
  var CATEGORY_MAX = 30;
  var NOTE_MAX = 140;
  var DEFAULT_WALLET_ID = 'main';
  var WALLET_NAME_MAX = 40;
  var MAX_SPLITS = 10;

  var TYPES = [
    { id: 'expense', label: 'Chi ra' },
    { id: 'income', label: 'Thu vào' }
  ];
  var TYPE_LABEL = { expense: 'Chi ra', income: 'Thu vào' };

  var CATEGORIES = {
    expense: ['Ăn uống', 'Đi lại', 'Học tập', 'Giải trí', 'Y tế', 'Mua sắm', 'Khác'],
    income: ['Lương', 'Bán hàng', 'Được cho', 'Khác']
  };

  var MESSAGES = {
    typeRequired: 'Chọn loại giao dịch: Thu vào hoặc Chi ra.',
    amountEmpty: 'Nhập số tiền (đồng).',
    amountInvalid: 'Số tiền phải là số nguyên dương, ví dụ 150000 hoặc 150.000.',
    amountTooBig: 'Số tiền tối đa là 999.999.999.999 đồng.',
    categoryRequired: 'Nhập nhóm giao dịch.',
    categoryTooLong: 'Nhóm giao dịch tối đa 30 ký tự.',
    dateRequired: 'Chọn ngày giao dịch.',
    dateInvalid: 'Ngày không hợp lệ.',
    noteTooLong: 'Ghi chú tối đa 140 ký tự.'
  };

  /* ---------- Số tiền VND nguyên đồng ---------- */

  var groupedRe = /^\d{1,3}([.,]\d{3})+$/;
  var plainRe = /^\d+$/;

  /**
   * Phân tích số tiền người dùng nhập. Chấp nhận: 150000, 150.000, 150,000,
   * khoảng trắng phân cách ("150 000"), số có dấu ₫/đ ở cuối. Chặn số thập phân,
   * số âm/0 và vượt trần.
   */
  function parseAmount(value) {
    var n;
    if (typeof value === 'number') {
      if (!isFinite(value) || Math.floor(value) !== value) return { ok: false, error: MESSAGES.amountInvalid };
      n = value;
    } else if (typeof value === 'string') {
      var raw = value.trim().replace(/\s+/g, '');
      raw = raw.replace(/^(vnđ|vnd|đ|₫)/i, '').replace(/(vnđ|vnd|đ|₫)$/i, '');
      if (raw === '') return { ok: false, error: MESSAGES.amountEmpty };
      if (/^-/.test(raw)) return { ok: false, error: MESSAGES.amountInvalid };
      if (!plainRe.test(raw) && !groupedRe.test(raw)) return { ok: false, error: MESSAGES.amountInvalid };
      n = Number(raw.replace(/[.,]/g, ''));
    } else {
      return { ok: false, error: MESSAGES.amountEmpty };
    }
    if (!isFinite(n) || n <= 0) return { ok: false, error: MESSAGES.amountInvalid };
    if (n > MAX_AMOUNT) return { ok: false, error: MESSAGES.amountTooBig };
    return { ok: true, value: Math.round(n) };
  }

  var VND_FMT = null;
  function formatVND(amount) {
    var n = Number(amount);
    if (!isFinite(n)) n = 0;
    if (typeof Intl !== 'undefined' && Intl.NumberFormat) {
      if (!VND_FMT) {
        VND_FMT = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
      }
      return VND_FMT.format(Math.round(n));
    }
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' ₫';
  }

  /** Định dạng số_signed cho danh sách: +150.000 ₫ / −150.000 ₫. */
  function formatSigned(type, amount) {
    var abs = formatVND(Math.abs(Number(amount) || 0));
    return type === 'income' ? '+' + abs : '−' + abs;
  }

  /* ---------- Ngày tháng & tháng ---------- */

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

  function todayString(now) {
    var d = now instanceof Date ? now : new Date();
    return formatDay(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function displayDay(dayStr) {
    var p = parseDay(dayStr);
    if (!p) return '';
    return pad2(p.d) + '/' + pad2(p.m) + '/' + p.y;
  }

  function monthOf(dayStr) {
    return isValidDay(dayStr) ? dayStr.slice(0, 7) : '';
  }

  function parseMonth(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})$/.exec(str);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]);
    if (mo < 1 || mo > 12) return null;
    return { y: y, m: mo };
  }

  function isValidMonth(str) { return parseMonth(str) !== null; }

  function formatMonth(y, m) { return y + '-' + pad2(m); }

  function shiftMonth(monthStr, delta) {
    var p = parseMonth(monthStr);
    if (!p) return '';
    var total = p.y * 12 + (p.m - 1) + Math.round(Number(delta) || 0);
    var y = Math.floor(total / 12);
    var m = total - y * 12 + 1;
    return formatMonth(y, m);
  }

  function monthLabel(monthStr) {
    var p = parseMonth(monthStr);
    if (!p) return '';
    return 'Tháng ' + p.m + '/' + p.y;
  }

  function addDays(dayStr, n) {
    var p = parseDay(dayStr);
    if (!p) return null;
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d) + Math.round(Number(n) || 0) * 86400000);
    return formatMonth(dt.getUTCFullYear(), dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate());
  }

  function currentMonth(today) {
    var t = today || todayString();
    return isValidDay(t) ? t.slice(0, 7) : formatMonth(new Date().getFullYear(), new Date().getMonth() + 1);
  }

  /* ---------- Kiểm tra giao dịch ---------- */

  function cleanText(v) { return typeof v === 'string' ? v.trim() : ''; }

  function validateTransaction(input) {
    input = input || {};
    var errors = {};
    var type = input.type;
    if (type !== 'income' && type !== 'expense') errors.type = MESSAGES.typeRequired;

    var amt = parseAmount(input.amount);
    if (!amt.ok) errors.amount = amt.error;

    var category = cleanText(input.category);
    if (!category) errors.category = MESSAGES.categoryRequired;
    else if (category.length > CATEGORY_MAX) errors.category = MESSAGES.categoryTooLong;

    var date = typeof input.date === 'string' ? input.date.trim() : '';
    if (!date) errors.date = MESSAGES.dateRequired;
    else if (!isValidDay(date)) errors.date = MESSAGES.dateInvalid;

    var note = cleanText(input.note);
    if (note.length > NOTE_MAX) errors.note = MESSAGES.noteTooLong;

    var walletId = cleanWalletId(input.walletId);
    var splitsRes = validateSplits(input.splits, amt.ok ? amt.value : NaN);
    if (!splitsRes.ok) errors.splits = splitsRes.error;

    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? {
        type: type, amount: amt.value, category: category, date: date, note: note,
        walletId: walletId, splits: splitsRes.value
      } : null
    };
  }

  function validateBudget(input) {
    input = input || {};
    var errors = {};
    var category = cleanText(input.category);
    if (!category) errors.category = MESSAGES.categoryRequired;
    else if (category.length > CATEGORY_MAX) errors.category = MESSAGES.categoryTooLong;
    var amt = parseAmount(input.amount);
    if (!amt.ok) errors.amount = amt.error;
    var ok = Object.keys(errors).length === 0;
    return { ok: ok, errors: errors, value: ok ? { category: category, amount: amt.value } : null };
  }

  function foldText(s) {
    return String(s === undefined || s === null ? '' : s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function parseSignedAmount(value) {
    if (typeof value === 'number') {
      if (!isFinite(value) || Math.floor(value) !== value || Math.abs(value) > MAX_AMOUNT) return { ok: false };
      return { ok: true, value: value };
    }
    if (typeof value !== 'string') return { ok: false };
    var raw = value.trim().replace(/\s+/g, '');
    var neg = false;
    if (raw.charAt(0) === '-') {
      neg = true;
      raw = raw.slice(1);
    }
    raw = raw.replace(/^(vnđ|vnd|đ|₫)/i, '').replace(/(vnđ|vnd|đ|₫)$/i, '');
    if (!(/^\d+$/.test(raw) || /^\d{1,3}([.,]\d{3})+$/.test(raw))) return { ok: false };
    var n = Number(raw.replace(/[.,]/g, ''));
    if (!isFinite(n) || n > MAX_AMOUNT) return { ok: false };
    return { ok: true, value: neg ? -n : n };
  }

  function cleanWalletId(v) {
    var id = cleanText(typeof v === 'string' ? v : '');
    return id && id.length <= 64 ? id : DEFAULT_WALLET_ID;
  }

  function cleanWallet(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = cleanText(raw.name);
    if (!name || name.length > WALLET_NAME_MAX) return null;
    var initial = parseSignedAmount(raw.initialBalance === undefined ? 0 : raw.initialBalance);
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : '',
      name: name,
      initialBalance: initial.ok ? initial.value : 0,
      active: raw.active !== false
    };
  }

  function defaultWallet() {
    return { id: DEFAULT_WALLET_ID, name: 'Ví chính', initialBalance: 0, active: true };
  }

  function cleanWallets(list) {
    var out = [];
    var seen = {};
    if (Array.isArray(list)) {
      list.slice(0, 50).forEach(function (raw) {
        var w = cleanWallet(raw);
        if (!w) return;
        if (w.id && seen[w.id]) return;
        if (w.id) seen[w.id] = true;
        out.push(w);
      });
    }
    if (!seen[DEFAULT_WALLET_ID]) out.unshift(defaultWallet());
    return out;
  }

  function validateWallet(input) {
    input = input || {};
    var errors = {};
    var name = cleanText(input.name);
    if (!name) errors.name = 'Hãy nhập tên ví.';
    else if (name.length > WALLET_NAME_MAX) errors.name = 'Tên ví tối đa 40 ký tự.';
    var initial = parseSignedAmount(input.initialBalance === undefined || input.initialBalance === '' ? 0 : input.initialBalance);
    if (!initial.ok) errors.initialBalance = 'Số dư ban đầu phải là số nguyên hợp lệ.';
    var ok = Object.keys(errors).length === 0;
    return { ok: ok, errors: errors, value: ok ? { name: name, initialBalance: initial.value } : null };
  }

  function cleanSplits(raw, totalAmount) {
    if (!Array.isArray(raw) || !raw.length) return [];
    var out = [];
    raw.slice(0, MAX_SPLITS).forEach(function (s) {
      if (!s || typeof s !== 'object') return;
      var category = cleanText(s.category);
      if (!category || category.length > CATEGORY_MAX) return;
      var amt = parseAmount(s.amount);
      if (!amt.ok) return;
      out.push({ category: category, amount: amt.value });
    });
    var sum = out.reduce(function (a, s) { return a + s.amount; }, 0);
    return out.length && sum === totalAmount ? out : [];
  }

  function validateSplits(raw, totalAmount) {
    if (raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && raw.length === 0)) return { ok: true, value: [] };
    if (!Array.isArray(raw) || raw.length > MAX_SPLITS) {
      return { ok: false, error: 'Danh sách tách giao dịch không hợp lệ.' };
    }
    var out = [];
    var sum = 0;
    for (var i = 0; i < raw.length; i++) {
      var s = raw[i] || {};
      var category = cleanText(s.category);
      if (!category || category.length > CATEGORY_MAX) {
        return { ok: false, error: 'Nhóm trong phần tách không hợp lệ.' };
      }
      var amt = parseAmount(s.amount);
      if (!amt.ok) return { ok: false, error: 'Số tiền từng phần tách không hợp lệ.' };
      sum += amt.value;
      out.push({ category: category, amount: amt.value });
    }
    if (isFinite(totalAmount) && sum !== totalAmount) {
      return { ok: false, error: 'Tổng các phần tách phải đúng bằng số tiền giao dịch.' };
    }
    return { ok: true, value: out };
  }

  /* ---------- Làm sạch dữ liệu đã lưu ---------- */

  function cleanTx(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.type !== 'income' && raw.type !== 'expense') return null;
    var amt = parseAmount(raw.amount);
    if (!amt.ok) return null;
    var category = cleanText(raw.category);
    if (!category || category.length > CATEGORY_MAX) return null;
    if (!isValidDay(raw.date)) return null;
    var note = cleanText(raw.note);
    if (note.length > NOTE_MAX) note = note.slice(0, NOTE_MAX);
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      type: raw.type,
      amount: amt.value,
      category: category,
      date: raw.date,
      note: note,
      walletId: cleanWalletId(raw.walletId),
      splits: cleanSplits(raw.splits, amt.value)
    };
  }

  function cleanTransactions(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var t = cleanTx(list[i]);
      if (t) out.push(t);
    }
    return out;
  }

  function cleanBudgets(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (key) {
      var cat = cleanText(key);
      if (!cat || cat.length > CATEGORY_MAX) return;
      var amt = parseAmount(raw[key]);
      if (amt.ok) out[cat] = amt.value;
    });
    return out;
  }

  function cleanTransfer(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var amt = parseAmount(raw.amount);
    if (!amt.ok || !isValidDay(raw.date)) return null;
    var fromId = cleanWalletId(raw.fromWalletId);
    var toId = cleanWalletId(raw.toWalletId);
    if (fromId === toId) return null;
    var note = cleanText(raw.note);
    if (note.length > NOTE_MAX) note = note.slice(0, NOTE_MAX);
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      fromWalletId: fromId,
      toWalletId: toId,
      amount: amt.value,
      date: raw.date,
      note: note
    };
  }

  function cleanTransfers(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.slice(0, 1000).forEach(function (raw) {
      var t = cleanTransfer(raw);
      if (t) out.push(t);
    });
    return out;
  }

  function validateTransfer(input) {
    input = input || {};
    var errors = {};
    var amt = parseAmount(input.amount);
    if (!amt.ok) errors.amount = amt.error;
    var date = typeof input.date === 'string' ? input.date.trim() : '';
    if (!date) errors.date = MESSAGES.dateRequired;
    else if (!isValidDay(date)) errors.date = MESSAGES.dateInvalid;
    var fromId = cleanWalletId(input.fromWalletId);
    var toId = cleanWalletId(input.toWalletId);
    if (fromId === toId) errors.wallet = 'Ví chuyển đi và ví nhận phải khác nhau.';
    var note = cleanText(input.note);
    if (note.length > NOTE_MAX) errors.note = MESSAGES.noteTooLong;
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { fromWalletId: fromId, toWalletId: toId, amount: amt.value, date: date, note: note } : null
    };
  }

  function cleanRecurring(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.type !== 'income' && raw.type !== 'expense') return null;
    var name = cleanText(raw.name);
    if (!name || name.length > 60) return null;
    var amt = parseAmount(raw.amount);
    if (!amt.ok) return null;
    var category = cleanText(raw.category);
    if (!category || category.length > CATEGORY_MAX) return null;
    var dom = Number(raw.dayOfMonth);
    if (!isFinite(dom) || Math.floor(dom) !== dom || dom < 1 || dom > 28) dom = 1;
    var startPeriod = isValidMonth(raw.startPeriod)
      ? raw.startPeriod
      : (isValidDay(raw.createdDay) ? monthOf(raw.createdDay) : currentMonth());
    var confirmed = [];
    if (Array.isArray(raw.confirmedPeriods)) {
      raw.confirmedPeriods.forEach(function (p) {
        if (isValidMonth(p) && confirmed.indexOf(p) === -1) confirmed.push(p);
      });
    }
    confirmed.sort();
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      name: name,
      type: raw.type,
      amount: amt.value,
      category: category,
      walletId: cleanWalletId(raw.walletId),
      dayOfMonth: dom,
      active: raw.active !== false,
      startPeriod: startPeriod,
      confirmedPeriods: confirmed.slice(-240)
    };
  }

  function cleanRecurringList(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 200).forEach(function (raw) {
      var r = cleanRecurring(raw);
      if (!r) return;
      if (r.id && seen[r.id]) return;
      if (r.id) seen[r.id] = true;
      out.push(r);
    });
    return out;
  }

  function validateRecurring(input) {
    input = input || {};
    var errors = {};
    var name = cleanText(input.name);
    if (!name) errors.name = 'Hãy nhập tên khoản định kỳ.';
    else if (name.length > 60) errors.name = 'Tên khoản định kỳ tối đa 60 ký tự.';
    if (input.type !== 'income' && input.type !== 'expense') errors.type = MESSAGES.typeRequired;
    var amt = parseAmount(input.amount);
    if (!amt.ok) errors.amount = amt.error;
    var category = cleanText(input.category);
    if (!category) errors.category = MESSAGES.categoryRequired;
    else if (category.length > CATEGORY_MAX) errors.category = MESSAGES.categoryTooLong;
    var dom = Number(input.dayOfMonth);
    if (!isFinite(dom) || Math.floor(dom) !== dom || dom < 1 || dom > 28) {
      errors.dayOfMonth = 'Ngày trong tháng phải từ 1 đến 28.';
    }
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? {
        name: name, type: input.type, amount: amt.value, category: category,
        walletId: cleanWalletId(input.walletId), dayOfMonth: dom
      } : null
    };
  }

  function recurringDueDay(recurring, period) {
    if (!recurring || !isValidMonth(period)) return null;
    var dom = recurring.dayOfMonth;
    if (!isFinite(dom) || dom < 1 || dom > 28) dom = 1;
    return period + '-' + pad2(dom);
  }

  function periodsBetween(startPeriod, endPeriod) {
    var out = [];
    if (!isValidMonth(startPeriod) || !isValidMonth(endPeriod) || startPeriod > endPeriod) return out;
    var cur = startPeriod;
    var guard = 0;
    while (cur <= endPeriod && guard < 240) {
      out.push(cur);
      cur = shiftMonth(cur, 1);
      guard += 1;
    }
    return out;
  }

  function pendingRecurring(list, today) {
    var todayStr = isValidDay(today) ? today : todayString();
    var currentPeriod = monthOf(todayStr);
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (r) {
      if (!r.active) return;
      var confirmed = {};
      (r.confirmedPeriods || []).forEach(function (p) { confirmed[p] = true; });
      periodsBetween(r.startPeriod, currentPeriod).forEach(function (period) {
        if (confirmed[period]) return;
        out.push({
          recurringId: r.id,
          period: period,
          dueDay: recurringDueDay(r, period),
          name: r.name,
          type: r.type,
          amount: r.amount,
          category: r.category,
          walletId: r.walletId || DEFAULT_WALLET_ID
        });
      });
    });
    out.sort(function (a, b) { return a.dueDay < b.dueDay ? -1 : a.dueDay > b.dueDay ? 1 : a.name.localeCompare(b.name, 'vi'); });
    return out;
  }

  function upcomingBills(list, today, daysAhead) {
    var todayStr = isValidDay(today) ? today : todayString();
    var ahead = isFinite(Number(daysAhead)) ? Math.max(0, Math.floor(Number(daysAhead))) : 14;
    var limitDay = addDays(todayStr, ahead);
    var out = pendingRecurring(list, todayStr)
      .filter(function (p) { return p.type === 'expense'; })
      .map(function (p) {
        return {
          kind: 'pending', recurringId: p.recurringId, period: p.period, dueDay: p.dueDay,
          name: p.name, amount: p.amount, category: p.category, walletId: p.walletId, type: p.type
        };
      });
    (Array.isArray(list) ? list : []).forEach(function (r) {
      if (!r.active || r.type !== 'expense') return;
      var confirmed = {};
      (r.confirmedPeriods || []).forEach(function (p) { confirmed[p] = true; });
      var periods = periodsBetween(monthOf(todayStr), shiftMonth(monthOf(todayStr), 2));
      periods.forEach(function (period) {
        if (confirmed[period]) return;
        var due = recurringDueDay(r, period);
        if (due > todayStr && due <= limitDay) {
          out.push({
            kind: 'upcoming', recurringId: r.id, period: period, dueDay: due,
            name: r.name, amount: r.amount, category: r.category,
            walletId: r.walletId || DEFAULT_WALLET_ID, type: r.type
          });
        }
      });
    });
    out.sort(function (a, b) {
      if (a.dueDay !== b.dueDay) return a.dueDay < b.dueDay ? -1 : 1;
      return a.kind === 'pending' ? -1 : 1;
    });
    return out;
  }

  function makeTransactionFromRecurring(recurring, period) {
    if (!recurring || !isValidMonth(period)) return null;
    return {
      type: recurring.type,
      amount: recurring.amount,
      category: recurring.category,
      date: recurringDueDay(recurring, period),
      note: 'Khoản định kỳ: ' + recurring.name,
      walletId: recurring.walletId || DEFAULT_WALLET_ID,
      splits: []
    };
  }

  function cleanSavingsGoal(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = cleanText(raw.name);
    if (!name || name.length > 60) return null;
    var target = parseAmount(raw.targetAmount);
    if (!target.ok) return null;
    var current = Number(raw.currentAmount);
    if (!isFinite(current) || Math.floor(current) !== current || current < 0) current = 0;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      name: name,
      targetAmount: target.value,
      currentAmount: Math.min(current, MAX_AMOUNT),
      deadlineDay: isValidDay(raw.deadlineDay) ? raw.deadlineDay : null
    };
  }

  function cleanSavingsGoals(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 100).forEach(function (raw) {
      var g = cleanSavingsGoal(raw);
      if (!g) return;
      if (g.id && seen[g.id]) return;
      if (g.id) seen[g.id] = true;
      out.push(g);
    });
    return out;
  }

  function validateSavingsGoal(input) {
    input = input || {};
    var errors = {};
    var name = cleanText(input.name);
    if (!name) errors.name = 'Hãy nhập tên mục tiêu tiết kiệm.';
    else if (name.length > 60) errors.name = 'Tên mục tiêu tối đa 60 ký tự.';
    var target = parseAmount(input.targetAmount);
    if (!target.ok) errors.targetAmount = target.error;
    var deadlineDay = null;
    if (input.deadlineDay) {
      if (!isValidDay(input.deadlineDay)) errors.deadlineDay = 'Ngày hết hạn không hợp lệ.';
      else deadlineDay = input.deadlineDay;
    }
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { name: name, targetAmount: target.value, deadlineDay: deadlineDay } : null
    };
  }

  function savingsProgress(goal) {
    if (!goal || !goal.targetAmount) return { pct: 0, remaining: 0 };
    return {
      pct: Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100)),
      remaining: Math.max(0, goal.targetAmount - goal.currentAmount)
    };
  }

  function cleanParticipants(raw) {
    var list = Array.isArray(raw) ? raw : String(raw || '').split(',');
    var out = [];
    var seen = {};
    list.forEach(function (p) {
      var name = cleanText(typeof p === 'string' ? p : '');
      if (!name || name.length > 40 || seen[name]) return;
      seen[name] = true;
      out.push(name);
    });
    return out.slice(0, 20);
  }

  function cleanGroupExpense(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var title = cleanText(raw.title);
    if (!title || title.length > 80) return null;
    var amt = parseAmount(raw.totalAmount);
    if (!amt.ok || !isValidDay(raw.date)) return null;
    var participants = cleanParticipants(raw.participants);
    if (!participants.length) return null;
    var paidBy = cleanText(raw.paidBy);
    if (participants.indexOf(paidBy) === -1) paidBy = participants[0];
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      title: title,
      totalAmount: amt.value,
      date: raw.date,
      participants: participants,
      paidBy: paidBy
    };
  }

  function cleanGroupExpenses(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.slice(0, 500).forEach(function (raw) {
      var g = cleanGroupExpense(raw);
      if (g) out.push(g);
    });
    return out;
  }

  function validateGroupExpense(input) {
    input = input || {};
    var errors = {};
    var title = cleanText(input.title);
    if (!title) errors.title = 'Hãy nhập tiêu đề khoản chia chung.';
    else if (title.length > 80) errors.title = 'Tiêu đề tối đa 80 ký tự.';
    var amt = parseAmount(input.totalAmount);
    if (!amt.ok) errors.totalAmount = amt.error;
    var date = typeof input.date === 'string' ? input.date.trim() : '';
    if (!date) errors.date = MESSAGES.dateRequired;
    else if (!isValidDay(date)) errors.date = MESSAGES.dateInvalid;
    var participants = cleanParticipants(input.participants);
    if (participants.length < 2) errors.participants = 'Cần ít nhất 2 người để chia chi phí.';
    var paidBy = cleanText(input.paidBy);
    if (participants.length && participants.indexOf(paidBy) === -1) {
      errors.paidBy = 'Người trả tiền phải nằm trong danh sách người tham gia.';
    }
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { title: title, totalAmount: amt.value, date: date, participants: participants, paidBy: paidBy } : null
    };
  }

  function splitEqualAmount(totalAmount, count) {
    var total = Math.round(Number(totalAmount) || 0);
    var n = Math.max(1, Math.floor(Number(count) || 1));
    var base = Math.floor(total / n);
    var rem = total - base * n;
    var out = [];
    for (var i = 0; i < n; i++) out.push(base + (i < rem ? 1 : 0));
    return out;
  }

  function groupShares(group) {
    var participants = (group && group.participants) || [];
    var shares = splitEqualAmount(group ? group.totalAmount : 0, participants.length || 1);
    return participants.map(function (name, i) {
      var paid = name === group.paidBy ? group.totalAmount : 0;
      return { name: name, share: shares[i], paid: paid, balance: paid - shares[i] };
    });
  }

  function memberBalances(groups) {
    var map = {};
    (Array.isArray(groups) ? groups : []).forEach(function (g) {
      groupShares(g).forEach(function (s) {
        if (!map[s.name]) map[s.name] = { name: s.name, paid: 0, share: 0, balance: 0 };
        map[s.name].paid += s.paid;
        map[s.name].share += s.share;
        map[s.name].balance += s.balance;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'vi'); });
  }

  function cleanTrash(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.slice(-100).forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      var tx = cleanTx(raw.tx);
      if (!tx) return;
      var at = Number(raw.deletedAt);
      var index = Number(raw.index);
      out.push({
        tx: tx,
        deletedAt: isFinite(at) && at > 0 ? at : 0,
        index: isFinite(index) && Math.floor(index) === index && index >= 0 ? index : 0
      });
    });
    return out.slice(-100);
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var wallets = cleanWallets(raw.wallets);
    var walletIds = {};
    wallets.forEach(function (w) { if (w.id) walletIds[w.id] = true; });
    var transactions = cleanTransactions(raw.transactions);
    transactions.forEach(function (tx) {
      if (!walletIds[tx.walletId]) tx.walletId = DEFAULT_WALLET_ID;
    });
    return {
      transactions: transactions,
      budgets: cleanBudgets(raw.budgets),
      viewedMonth: isValidMonth(raw.viewedMonth) ? raw.viewedMonth : null,
      wallets: wallets,
      transfers: cleanTransfers(raw.transfers),
      recurring: cleanRecurringList(raw.recurring),
      savingsGoals: cleanSavingsGoals(raw.savingsGoals),
      groupExpenses: cleanGroupExpenses(raw.groupExpenses),
      trash: cleanTrash(raw.trash)
    };
  }

  function walletBalances(stateLike, throughMonth) {
    var st = stateLike || {};
    var wallets = cleanWallets(st.wallets);
    var byId = {};
    wallets.forEach(function (w) { byId[w.id] = w; });
    function ensure(id) {
      if (!byId[id]) {
        byId[id] = { id: id, name: id === DEFAULT_WALLET_ID ? 'Ví chính' : id, initialBalance: 0, active: true };
        wallets.push(byId[id]);
      }
      return byId[id];
    }
    var rows = {};
    wallets.forEach(function (w) {
      rows[w.id] = {
        walletId: w.id, name: w.name, initialBalance: w.initialBalance,
        income: 0, expense: 0, transfersIn: 0, transfersOut: 0, balance: w.initialBalance
      };
    });
    (st.transactions || []).forEach(function (tx) {
      if (throughMonth && monthOf(tx.date) > throughMonth) return;
      var row = rows[tx.walletId] || (rows[tx.walletId] = {
        walletId: tx.walletId, name: ensure(tx.walletId).name, initialBalance: 0,
        income: 0, expense: 0, transfersIn: 0, transfersOut: 0, balance: 0
      });
      if (tx.type === 'income') row.income += tx.amount;
      else row.expense += tx.amount;
    });
    (st.transfers || []).forEach(function (tr) {
      if (throughMonth && monthOf(tr.date) > throughMonth) return;
      var out = rows[tr.fromWalletId] || (rows[tr.fromWalletId] = {
        walletId: tr.fromWalletId, name: ensure(tr.fromWalletId).name, initialBalance: 0,
        income: 0, expense: 0, transfersIn: 0, transfersOut: 0, balance: 0
      });
      var inn = rows[tr.toWalletId] || (rows[tr.toWalletId] = {
        walletId: tr.toWalletId, name: ensure(tr.toWalletId).name, initialBalance: 0,
        income: 0, expense: 0, transfersIn: 0, transfersOut: 0, balance: 0
      });
      out.transfersOut += tr.amount;
      inn.transfersIn += tr.amount;
    });
    return Object.keys(rows).map(function (id) {
      var r = rows[id];
      r.balance = r.initialBalance + r.income - r.expense + r.transfersIn - r.transfersOut;
      return r;
    }).sort(function (a, b) { return a.name.localeCompare(b.name, 'vi'); });
  }

  function totalBalance(stateLike, throughMonth) {
    return walletBalances(stateLike, throughMonth).reduce(function (s, r) { return s + r.balance; }, 0);
  }

  function filterTransactions(transactions, filter) {
    filter = filter || {};
    var q = foldText(filter.query || '').trim();
    return (Array.isArray(transactions) ? transactions : []).filter(function (tx) {
      if (filter.type && tx.type !== filter.type) return false;
      if (filter.category && tx.category !== filter.category) return false;
      if (filter.walletId && (tx.walletId || DEFAULT_WALLET_ID) !== filter.walletId) return false;
      var month = monthOf(tx.date);
      if (filter.fromMonth && month < filter.fromMonth) return false;
      if (filter.toMonth && month > filter.toMonth) return false;
      if (isFinite(Number(filter.minAmount)) && filter.minAmount !== undefined && filter.minAmount !== null && filter.minAmount !== '' &&
        tx.amount < Number(filter.minAmount)) return false;
      if (isFinite(Number(filter.maxAmount)) && filter.maxAmount !== undefined && filter.maxAmount !== null && filter.maxAmount !== '' &&
        tx.amount > Number(filter.maxAmount)) return false;
      if (q) {
        var hay = foldText(tx.category + ' ' + (tx.note || '') + ' ' + tx.type);
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function cashflowByMonth(transactions, months) {
    return (Array.isArray(months) ? months : []).filter(isValidMonth).map(function (month) {
      var s = summarizeMonth(transactions, month);
      return {
        month: month, label: monthLabel(month),
        income: s.income, expense: s.expense, balance: s.balance, count: s.count
      };
    });
  }

  function transactionSignature(tx) {
    if (!tx) return '';
    return [
      tx.date || '', tx.type || '', foldText(tx.category || '').trim(),
      tx.walletId || DEFAULT_WALLET_ID, String(Math.round(Number(tx.amount) || 0)),
      foldText(tx.note || '').trim()
    ].join('|');
  }

  function findTransactionDuplicates(items, existing) {
    var seen = {};
    (existing || []).forEach(function (tx) { seen[transactionSignature(tx)] = 'đã có trong sổ'; });
    var fresh = [];
    var duplicates = [];
    (items || []).forEach(function (input) {
      var sig = transactionSignature(input);
      if (seen[sig]) {
        duplicates.push(Object.assign({}, input, { reason: seen[sig] }));
      } else {
        seen[sig] = 'trùng trong tệp nhập';
        fresh.push(input);
      }
    });
    return { fresh: fresh, duplicates: duplicates };
  }

  function parseCsvText(text) {
    var source = String(text === undefined || text === null ? '' : text);
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    for (var i = 0; i < source.length; i++) {
      var ch = source.charAt(i);
      if (inQuotes) {
        if (ch === '"') {
          if (source.charAt(i + 1) === '"') {
            field += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"' && field === '') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        field = '';
        rows.push(row);
        row = [];
      } else if (ch === '\r') {
        if (source.charAt(i + 1) !== '\n') {
          row.push(field);
          field = '';
          rows.push(row);
          row = [];
        }
      } else {
        field += ch;
      }
    }
    if (inQuotes) return { ok: false, error: 'CSV có dấu ngoặc kép chưa đóng.', rows: [] };
    if (field !== '' || row.length) {
      row.push(field);
      rows.push(row);
    }
    return { ok: true, error: null, rows: rows };
  }

  function parseImportDate(raw) {
    var text = cleanText(raw);
    if (isValidDay(text)) return text;
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
    if (m) {
      var converted = m[3] + '-' + m[2] + '-' + m[1];
      return isValidDay(converted) ? converted : null;
    }
    return null;
  }

  function parseTransactionsCsv(text) {
    var parsed = parseCsvText(text);
    if (!parsed.ok) return { ok: false, error: parsed.error, items: [] };
    var rows = parsed.rows;
    var idx = { date: 0, type: 1, category: 2, amount: 3, note: 4, wallet: 5 };
    var start = 0;
    var headers = {
      date: ['date', 'ngay'],
      type: ['type', 'loai'],
      category: ['category', 'nhom'],
      amount: ['amount', 'so tien'],
      note: ['note', 'ghi chu'],
      wallet: ['wallet', 'vi']
    };
    if (rows.length) {
      var head = rows[0].map(function (c) { return foldText(c).trim(); });
      var found = {};
      head.forEach(function (h, i) {
        Object.keys(headers).forEach(function (key) {
          if (headers[key].indexOf(h) !== -1) found[key] = i;
        });
      });
      if (found.date !== undefined || found.amount !== undefined) {
        idx = {
          date: found.date !== undefined ? found.date : 0,
          type: found.type !== undefined ? found.type : 1,
          category: found.category !== undefined ? found.category : 2,
          amount: found.amount !== undefined ? found.amount : 3,
          note: found.note !== undefined ? found.note : 4,
          wallet: found.wallet !== undefined ? found.wallet : 5
        };
        start = 1;
      }
    }
    var items = [];
    for (var i = start; i < rows.length; i++) {
      var r = rows[i] || [];
      var blank = r.every(function (c) { return String(c || '').trim() === ''; });
      if (blank) continue;
      var errors = [];
      var date = parseImportDate(r[idx.date]);
      if (!date) errors.push('Ngày không hợp lệ (định dạng yyyy-mm-dd hoặc dd/mm/yyyy).');
      var typeText = foldText(r[idx.type] || '');
      var type = null;
      if (typeText.indexOf('thu') !== -1 || typeText.indexOf('income') !== -1) type = 'income';
      else if (typeText.indexOf('chi') !== -1 || typeText.indexOf('expense') !== -1) type = 'expense';
      else errors.push('Loại phải là Thu vào hoặc Chi ra.');
      var amt = parseAmount(r[idx.amount]);
      if (!amt.ok) errors.push('Số tiền không hợp lệ.');
      var category = cleanText(r[idx.category]);
      if (!category) errors.push('Thiếu nhóm.');
      else if (category.length > CATEGORY_MAX) errors.push('Nhóm quá dài.');
      var note = cleanText(r[idx.note]);
      if (note.length > NOTE_MAX) note = note.slice(0, NOTE_MAX);
      items.push({
        row: i + 1,
        input: {
          date: date,
          type: type,
          category: category,
          amount: amt.ok ? amt.value : 0,
          note: note,
          walletName: cleanText(r[idx.wallet])
        },
        errors: errors
      });
    }
    return { ok: true, error: null, items: items };
  }

  /* ---------- Tổng hợp ---------- */

  function inMonth(tx, month) { return monthOf(tx.date) === month; }

  function summarizeMonth(transactions, month) {
    var income = 0, expense = 0, count = 0;
    var incomeCount = 0, expenseCount = 0;
    (transactions || []).forEach(function (tx) {
      if (!inMonth(tx, month)) return;
      count += 1;
      if (tx.type === 'income') { income += tx.amount; incomeCount += 1; }
      else { expense += tx.amount; expenseCount += 1; }
    });
    return {
      income: income,
      expense: expense,
      balance: income - expense,
      count: count,
      incomeCount: incomeCount,
      expenseCount: expenseCount
    };
  }

  /** Số dư lũy kế tới hết tháng đã chọn (mọi giao dịch có tháng ≤ tháng đó). */
  function balanceThrough(transactions, month) {
    var sum = 0;
    (transactions || []).forEach(function (tx) {
      if (monthOf(tx.date) <= month) sum += tx.type === 'income' ? tx.amount : -tx.amount;
    });
    return sum;
  }

  /** Tổng theo nhóm trong tháng, sắp xếp giảm dần theo số tiền. */
  function byCategory(transactions, month, type) {
    var map = {};
    (transactions || []).forEach(function (tx) {
      if (!inMonth(tx, month) || tx.type !== type) return;
      var parts = Array.isArray(tx.splits) && tx.splits.length ? tx.splits : null;
      if (parts) {
        parts.forEach(function (part) {
          if (!map[part.category]) map[part.category] = { category: part.category, total: 0, count: 0 };
          map[part.category].total += part.amount;
          map[part.category].count += 1;
        });
      } else {
        if (!map[tx.category]) map[tx.category] = { category: tx.category, total: 0, count: 0 };
        map[tx.category].total += tx.amount;
        map[tx.category].count += 1;
      }
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      return b.total - a.total || a.category.localeCompare(b.category, 'vi');
    });
  }

  /** Tiến độ hạn mức chi trong tháng theo từng nhóm có đặt hạn mức, giảm dần theo tỉ lệ. */
  function budgetProgress(transactions, budgets, month) {
    var spent = {};
    byCategory(transactions, month, 'expense').forEach(function (r) { spent[r.category] = r.total; });
    return Object.keys(budgets || {}).map(function (cat) {
      var limit = budgets[cat];
      var s = spent[cat] || 0;
      return {
        category: cat,
        limit: limit,
        spent: s,
        remaining: limit - s,
        pct: limit > 0 ? Math.round((s / limit) * 100) : 0,
        over: s > limit
      };
    }).sort(function (a, b) {
      return b.pct - a.pct || a.category.localeCompare(b.category, 'vi');
    });
  }

  function categoriesOf(transactions, type) {
    var seen = {};
    var out = [];
    (transactions || []).forEach(function (tx) {
      if (type && tx.type !== type) return;
      if (!seen[tx.category]) { seen[tx.category] = true; out.push(tx.category); }
    });
    out.sort(function (a, b) { return a.localeCompare(b, 'vi'); });
    return out;
  }

  /* ---------- CSV ---------- */

  function csvField(v) {
    var s = String(v === undefined || v === null ? '' : v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  /** Toàn bộ giao dịch, sắp xếp ngày tăng dần; số tiền là số nguyên thuần. */
  function toCSV(transactions) {
    var lines = ['Ngày,Loại,Nhóm,Số tiền (đồng),Ghi chú'];
    var sorted = (transactions || []).slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return 0;
    });
    sorted.forEach(function (tx) {
      lines.push([
        displayDay(tx.date),
        tx.type === 'income' ? 'Thu vào' : 'Chi ra',
        tx.category,
        String(Math.round(Number(tx.amount) || 0)),
        tx.note || ''
      ].map(csvField).join(','));
    });
    return lines.join('\r\n') + '\r\n';
  }

  return {
    VERSION: '1.0.0',
    MAX_AMOUNT: MAX_AMOUNT,
    CATEGORY_MAX: CATEGORY_MAX,
    NOTE_MAX: NOTE_MAX,
    TYPES: TYPES,
    TYPE_LABEL: TYPE_LABEL,
    CATEGORIES: CATEGORIES,
    MESSAGES: MESSAGES,
    parseAmount: parseAmount,
    formatVND: formatVND,
    formatSigned: formatSigned,
    isValidDay: isValidDay,
    todayString: todayString,
    displayDay: displayDay,
    monthOf: monthOf,
    isValidMonth: isValidMonth,
    shiftMonth: shiftMonth,
    monthLabel: monthLabel,
    currentMonth: currentMonth,
    addDays: addDays,
    validateTransaction: validateTransaction,
    validateBudget: validateBudget,
    normalizeState: normalizeState,
    summarizeMonth: summarizeMonth,
    balanceThrough: balanceThrough,
    byCategory: byCategory,
    budgetProgress: budgetProgress,
    categoriesOf: categoriesOf,
    DEFAULT_WALLET_ID: DEFAULT_WALLET_ID,
    foldText: foldText,
    parseSignedAmount: parseSignedAmount,
    cleanWallet: cleanWallet,
    cleanWallets: cleanWallets,
    defaultWallet: defaultWallet,
    validateWallet: validateWallet,
    cleanSplits: cleanSplits,
    validateSplits: validateSplits,
    cleanTransfer: cleanTransfer,
    validateTransfer: validateTransfer,
    cleanRecurring: cleanRecurring,
    validateRecurring: validateRecurring,
    recurringDueDay: recurringDueDay,
    pendingRecurring: pendingRecurring,
    upcomingBills: upcomingBills,
    makeTransactionFromRecurring: makeTransactionFromRecurring,
    cleanSavingsGoal: cleanSavingsGoal,
    validateSavingsGoal: validateSavingsGoal,
    savingsProgress: savingsProgress,
    cleanGroupExpense: cleanGroupExpense,
    validateGroupExpense: validateGroupExpense,
    splitEqualAmount: splitEqualAmount,
    groupShares: groupShares,
    memberBalances: memberBalances,
    cleanTrash: cleanTrash,
    walletBalances: walletBalances,
    totalBalance: totalBalance,
    filterTransactions: filterTransactions,
    cashflowByMonth: cashflowByMonth,
    transactionSignature: transactionSignature,
    findTransactionDuplicates: findTransactionDuplicates,
    parseCsvText: parseCsvText,
    parseImportDate: parseImportDate,
    parseTransactionsCsv: parseTransactionsCsv,
    toCSV: toCSV
  };
});

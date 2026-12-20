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

    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { type: type, amount: amt.value, category: category, date: date, note: note } : null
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
      note: note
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

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    return {
      transactions: cleanTransactions(raw.transactions),
      budgets: cleanBudgets(raw.budgets),
      viewedMonth: isValidMonth(raw.viewedMonth) ? raw.viewedMonth : null
    };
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
      if (!map[tx.category]) map[tx.category] = { category: tx.category, total: 0, count: 0 };
      map[tx.category].total += tx.amount;
      map[tx.category].count += 1;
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
    validateTransaction: validateTransaction,
    validateBudget: validateBudget,
    normalizeState: normalizeState,
    summarizeMonth: summarizeMonth,
    balanceThrough: balanceThrough,
    byCategory: byCategory,
    budgetProgress: budgetProgress,
    categoriesOf: categoriesOf,
    toCSV: toCSV
  };
});

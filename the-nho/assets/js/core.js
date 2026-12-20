/*
 * Thẻ Nhớ — core.js
 * Logic thuần (không phụ thuộc DOM): ngày tháng, kiểm tra thẻ, xếp lịch ôn
 * lặp lại ngắt quãng. Dùng được ở trình duyệt (window.TheNhoCore) và Node.
 *
 * Thuật toán xếp lịch (đơn giản, minh bạch, ghi rõ trong giao diện):
 *   Quên (again): ôn lại hôm nay, xem như học lại từ đầu (khoảng cách = 0).
 *   Khó   (hard) : 1 ngày nếu mới, nếu không gấp 1,5 lần khoảng cũ.
 *   Nhớ  (good)  : 1 ngày → 3 ngày → nhân 2,5 lần khoảng cũ.
 *   Dễ   (easy)  : 2 ngày nếu mới, nếu không nhân 3,25 lần khoảng cũ.
 *   Mọi khoảng cách bị kẹp tối đa 365 ngày.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TheNhoCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_INTERVAL = 365;
  var EASE = 2.5;
  var FRONT_MAX = 240;
  var BACK_MAX = 600;
  var DECK_MAX = 40;
  var DEFAULT_DECK = 'Chung';

  var GRADES = [
    { id: 'again', label: 'Quên', hint: 'Ôn lại hôm nay' },
    { id: 'hard', label: 'Khó', hint: 'Gấp rưỡi khoảng cũ' },
    { id: 'good', label: 'Nhớ', hint: 'Theo nhịp bình thường' },
    { id: 'easy', label: 'Dễ', hint: 'Giãn cách nhanh hơn' }
  ];
  var GRADE_IDS = {};
  GRADES.forEach(function (g) { GRADE_IDS[g.id] = true; });

  var MESSAGES = {
    frontRequired: 'Nhập mặt trước của thẻ (câu hỏi hoặc gợi ý).',
    frontTooLong: 'Mặt trước tối đa 240 ký tự.',
    backRequired: 'Nhập mặt sau của thẻ (đáp án).',
    backTooLong: 'Mặt sau tối đa 600 ký tự.',
    deckTooLong: 'Tên bộ thẻ tối đa 40 ký tự.'
  };

  /* ---------- Ngày tháng (YYYY-MM-DD, không lệ thuộc múi giờ) ---------- */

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

  /** Số ngày từ b tới a (a - b). */
  function diffDays(a, b) {
    var sa = toSerial(a), sb = toSerial(b);
    if (!isFinite(sa) || !isFinite(sb)) return NaN;
    return sa - sb;
  }

  function todayString(now) {
    var d = now instanceof Date ? now : new Date();
    return formatDay(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  /** Định dạng dd/mm/yyyy để hiển thị. */
  function displayDay(dayStr) {
    var p = parseDay(dayStr);
    if (!p) return '';
    return pad2(p.d) + '/' + pad2(p.m) + '/' + p.y;
  }

  /* ---------- Kiểm tra dữ liệu thẻ ---------- */

  function cleanText(v) { return typeof v === 'string' ? v.trim() : ''; }

  function validateCard(input) {
    input = input || {};
    var errors = {};
    var front = cleanText(input.front);
    var back = cleanText(input.back);
    var deck = cleanText(input.deck) || DEFAULT_DECK;
    if (!front) errors.front = MESSAGES.frontRequired;
    else if (front.length > FRONT_MAX) errors.front = MESSAGES.frontTooLong;
    if (!back) errors.back = MESSAGES.backRequired;
    else if (back.length > BACK_MAX) errors.back = MESSAGES.backTooLong;
    if (deck.length > DECK_MAX) errors.deck = MESSAGES.deckTooLong;
    var ok = Object.keys(errors).length === 0;
    return { ok: ok, errors: errors, value: ok ? { front: front, back: back, deck: deck } : null };
  }

  function cleanNonNegInt(v, max) {
    var n = Number(v);
    if (!isFinite(n) || Math.floor(n) !== n || n < 0) return 0;
    return typeof max === 'number' ? Math.min(n, max) : n;
  }

  function cleanCard(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var front = cleanText(raw.front);
    var back = cleanText(raw.back);
    if (!front || front.length > FRONT_MAX || !back || back.length > BACK_MAX) return null;
    var deck = cleanText(raw.deck) || DEFAULT_DECK;
    if (deck.length > DECK_MAX) deck = deck.slice(0, DECK_MAX);
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      front: front,
      back: back,
      deck: deck,
      due: isValidDay(raw.due) ? raw.due : null,
      intervalDays: cleanNonNegInt(raw.intervalDays, MAX_INTERVAL),
      reviews: cleanNonNegInt(raw.reviews),
      lapses: cleanNonNegInt(raw.lapses),
      lastGrade: GRADE_IDS[raw.lastGrade] ? raw.lastGrade : null,
      lastReviewed: isValidDay(raw.lastReviewed) ? raw.lastReviewed : null
    };
  }

  function cleanCards(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var c = cleanCard(list[i]);
      if (c) out.push(c);
    }
    return out;
  }

  function cleanCounts(raw) {
    var out = { again: 0, hard: 0, good: 0, easy: 0, sessions: 0 };
    if (!raw || typeof raw !== 'object') return out;
    GRADES.forEach(function (g) { out[g.id] = cleanNonNegInt(raw[g.id]); });
    out.sessions = cleanNonNegInt(raw.sessions);
    return out;
  }

  /** Chuẩn hóa dữ liệu thô từ localStorage; null nếu đầu vào không phải object. */
  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    return { cards: cleanCards(raw.cards), counts: cleanCounts(raw.counts) };
  }

  /* ---------- Tạo & chấm thẻ ---------- */

  function createCard(input, today, id) {
    var v = validateCard(input);
    if (!v.ok) return { ok: false, errors: v.errors, value: null };
    if (!isValidDay(today)) throw new RangeError('Ngày hiện tại không hợp lệ.');
    return {
      ok: true,
      errors: {},
      value: {
        id: typeof id === 'string' && id ? id : '',
        front: v.value.front,
        back: v.value.back,
        deck: v.value.deck,
        due: null,
        intervalDays: 0,
        reviews: 0,
        lapses: 0,
        lastGrade: null,
        lastReviewed: null
      }
    };
  }

  function nextInterval(prev, gradeId) {
    var p = cleanNonNegInt(prev, MAX_INTERVAL);
    switch (gradeId) {
      case 'again': return 0;
      case 'hard': return p === 0 ? 1 : Math.min(MAX_INTERVAL, Math.max(1, Math.round(p * 1.5)));
      case 'good':
        if (p === 0) return 1;
        if (p === 1) return 3;
        return Math.min(MAX_INTERVAL, Math.round(p * EASE));
      case 'easy':
        return p === 0 ? 2 : Math.min(MAX_INTERVAL, Math.round(p * EASE * 1.3));
      default: return p;
    }
  }

  /** Trả về bản sao thẻ sau khi chấm; không sửa thẻ gốc. */
  function reviewCard(card, gradeId, today) {
    if (!GRADE_IDS[gradeId]) throw new RangeError('Mức nhớ không hợp lệ.');
    if (!isValidDay(today)) throw new RangeError('Ngày hiện tại không hợp lệ.');
    var interval = nextInterval(card && card.intervalDays, gradeId);
    var copy = {
      id: card.id || '',
      front: card.front,
      back: card.back,
      deck: card.deck || DEFAULT_DECK,
      due: gradeId === 'again' ? today : addDays(today, interval),
      intervalDays: interval,
      reviews: cleanNonNegInt(card.reviews) + 1,
      lapses: cleanNonNegInt(card.lapses) + (gradeId === 'again' ? 1 : 0),
      lastGrade: gradeId,
      lastReviewed: today
    };
    return copy;
  }

  /* ---------- Hàng đợi ôn & thống kê ---------- */

  function isDue(card, today) {
    if (!card) return false;
    if (card.due === null || card.due === undefined) return true;
    return String(card.due) <= String(today);
  }

  function statusOf(card, today) {
    if (!card || card.due === null || card.due === undefined) return 'new';
    if (card.due < today) return 'overdue';
    if (card.due === today) return 'today';
    return 'upcoming';
  }

  function queueFor(cards, today) {
    var due = [];
    (cards || []).forEach(function (card, index) {
      if (isDue(card, today)) due.push({ card: card, index: index, status: statusOf(card, today) });
    });
    var rank = { overdue: 0, today: 1, new: 2 };
    due.sort(function (a, b) {
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      if (a.status === 'overdue' && a.card.due !== b.card.due) return a.card.due < b.card.due ? -1 : 1;
      return a.index - b.index;
    });
    return due.map(function (d) { return d.card; });
  }

  function computeStats(cards, today) {
    var list = cards || [];
    var stats = {
      total: list.length,
      newCount: 0,
      overdueCount: 0,
      todayCount: 0,
      upcomingCount: 0,
      dueNow: 0,
      masteredCount: 0,
      learningCount: 0
    };
    list.forEach(function (card) {
      var st = statusOf(card, today);
      if (st === 'new') stats.newCount += 1;
      if (st === 'overdue') stats.overdueCount += 1;
      if (st === 'today') stats.todayCount += 1;
      if (st === 'upcoming') stats.upcomingCount += 1;
      if (isDue(card, today)) stats.dueNow += 1;
      if (cleanNonNegInt(card.intervalDays, MAX_INTERVAL) >= 21) stats.masteredCount += 1;
      else if (cleanNonNegInt(card.reviews) > 0) stats.learningCount += 1;
    });
    return stats;
  }

  function decksOf(cards) {
    var seen = {};
    var out = [];
    (cards || []).forEach(function (c) {
      var d = c.deck || DEFAULT_DECK;
      if (!seen[d]) { seen[d] = true; out.push(d); }
    });
    out.sort(function (a, b) { return a.localeCompare(b, 'vi'); });
    return out;
  }

  return {
    VERSION: '1.0.0',
    MAX_INTERVAL: MAX_INTERVAL,
    FRONT_MAX: FRONT_MAX,
    BACK_MAX: BACK_MAX,
    DECK_MAX: DECK_MAX,
    DEFAULT_DECK: DEFAULT_DECK,
    GRADES: GRADES,
    MESSAGES: MESSAGES,
    isValidDay: isValidDay,
    parseDay: parseDay,
    addDays: addDays,
    diffDays: diffDays,
    todayString: todayString,
    displayDay: displayDay,
    validateCard: validateCard,
    normalizeState: normalizeState,
    createCard: createCard,
    nextInterval: nextInterval,
    reviewCard: reviewCard,
    isDue: isDue,
    statusOf: statusOf,
    queueFor: queueFor,
    computeStats: computeStats,
    decksOf: decksOf
  };
});

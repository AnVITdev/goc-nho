'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const dashboard = require('../dashboard.js');
const NhipHocCore = require('../nhip-hoc/assets/js/core.js');
const TheNhoCore = require('../the-nho/assets/js/core.js');
const GpaCore = require('../gpa-la-ban/assets/js/core.js');
const SoThuChiCore = require('../so-thu-chi/assets/js/core.js');
const ThucDonCore = require('../thuc-don-tuan/assets/js/core.js');

const TODAY = '2026-12-21';

/* ---------- storage giả chỉ đếm lượt ghi ---------- */

function makeStorage(initial) {
  const data = new Map(Object.entries(initial || {}));
  const calls = { getItem: 0, setItem: 0, removeItem: 0, clear: 0 };
  return {
    data,
    calls,
    getItem(key) {
      calls.getItem += 1;
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      calls.setItem += 1;
      data.set(key, String(value));
    },
    removeItem(key) {
      calls.removeItem += 1;
      data.delete(key);
    },
    clear() {
      calls.clear += 1;
      data.clear();
    }
  };
}

function makeThrowingStorage(onlyKey) {
  const storage = makeStorage();
  storage.getItem = function (key) {
    storage.calls.getItem += 1;
    if (!onlyKey || key === onlyKey) throw new Error('storage bị khóa');
    return storage.data.has(key) ? storage.data.get(key) : null;
  };
  return storage;
}

function snapshot(storage) {
  return JSON.stringify([...storage.data.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}

function assertNoWrites(storage, before) {
  assert.equal(storage.calls.setItem, 0, 'không được gọi setItem');
  assert.equal(storage.calls.removeItem, 0, 'không được gọi removeItem');
  assert.equal(storage.calls.clear, 0, 'không được gọi clear');
  assert.equal(snapshot(storage), before, 'nội dung storage phải nguyên vẹn');
}

function summarize(storage, extra) {
  const before = snapshot(storage);
  const result = dashboard.summarizeDashboard(Object.assign({ storage }, extra));
  assertNoWrites(storage, before);
  return result;
}

/* ---------- dữ liệu mẫu đúng định dạng app.js đã lưu ---------- */

function nhipState(sessions) {
  return JSON.stringify({
    version: 1,
    tasks: [],
    sessions,
    settings: { focusMin: 25, shortMin: 5, longMin: 15 },
    isSample: false
  });
}

function session(day, minutes, id) {
  return { id, day, minutes, taskId: null, taskText: null };
}

function theNhoState(cards) {
  return JSON.stringify({
    version: 1,
    cards,
    counts: { again: 0, hard: 0, good: 0, easy: 0, sessions: 0 },
    isSample: false
  });
}

function card(due, id) {
  return {
    id,
    front: 'Thẻ ' + id,
    back: 'Đáp án ' + id,
    deck: 'Chung',
    due,
    intervalDays: due ? 3 : 0,
    reviews: due ? 1 : 0,
    lapses: 0,
    lastGrade: due ? 'good' : null,
    lastReviewed: due ? '2026-12-18' : null
  };
}

// Phiên: 20/12 = 50 phút, 21/12 = 25 + 15 phút.
// Thẻ: quá hạn (19/12), đến hạn hôm nay (21/12), sắp tới (22/12), thẻ mới (due null).
function validStorage() {
  return makeStorage({
    'nhip-hoc/v1': nhipState([
      session('2026-12-20', 50, 's1'),
      session(TODAY, 25, 's2'),
      session(TODAY, 15, 's3')
    ]),
    'the-nho/v1': theNhoState([
      card('2026-12-19', 'c1'),
      card(TODAY, 'c2'),
      card('2026-12-22', 'c3'),
      card(null, 'c4')
    ]),
    'gpa-la-ban/v1': JSON.stringify({
      version: 1,
      courses: [
        { name: 'Giải tích', credits: 3, grade: 'A' },
        { name: 'Vật lý', credits: 2, grade: 'B+' }
      ],
      planned: [],
      target: 3.6,
      isSample: false
    }),
    'so-thu-chi/v1': JSON.stringify({
      version: 1,
      transactions: [
        { id: 't1', type: 'income', amount: 5000000, category: 'Lương', date: '2026-12-01', note: '' },
        { id: 't2', type: 'expense', amount: 1500000, category: 'Ăn uống', date: '2026-12-10', note: '' },
        { id: 't3', type: 'income', amount: 900000, category: 'Khác', date: '2026-11-15', note: '' }
      ],
      budgets: {},
      viewedMonth: '2026-12',
      isSample: false
    }),
    'thuc-don-tuan/v1': JSON.stringify({
      version: 1,
      recipes: [{
        id: 'r1', name: 'Phở gà', minutes: 30, servings: 2, note: '',
        ingredients: [
          { name: 'Gà', amount: 500, unit: 'g' },
          { name: 'Bánh phở', amount: 400, unit: 'g' }
        ]
      }],
      plan: [
        { id: 'p1', date: TODAY, recipeId: 'r1', servings: 2 },
        { id: 'p2', date: '2026-12-28', recipeId: 'r1', servings: 2 }
      ],
      bought: {
        [ThucDonCore.boughtKey(TODAY, ThucDonCore.ingredientKey('Gà', 'g'))]: true
      },
      viewedMonday: TODAY,
      isSample: false
    }),
    'ghi-chu/v1': JSON.stringify({
      notes: [
        { id: 'n1', title: 'Nguyên hàm', subject: 'Toán', body: 'Xem [[n2]]', tags: ['ôn thi'], createdAt: 1, updatedAt: 2, versions: [] },
        { id: 'n2', title: 'Dao động', subject: 'Vật lý', body: 'Con lắc đơn', tags: [], createdAt: 1, updatedAt: 2, versions: [] }
      ],
      savedFilters: [],
      mistakes: [],
      cardSources: [],
      draft: null
    }),
    'thoi-quen/v1': JSON.stringify({
      habits: [
        { id: 'h1', name: 'Đọc sách', group: 'evening', kind: 'check', unit: '', targetAmount: 1, days: [1, 3, 5], weeklyTarget: 0, active: true, createdDay: '2026-12-01' },
        { id: 'h2', name: 'Uống nước', group: 'any', kind: 'count', unit: 'ly', targetAmount: 8, days: [], weeklyTarget: 0, active: true, createdDay: '2026-12-01' }
      ],
      entries: {
        h1: { '2026-12-21': { status: 'done', value: null, at: 1 } },
        h2: { '2026-12-21': { status: 'done', value: 6, at: 1 } }
      },
      journal: {},
      goals: [],
      nextWeekPlan: [],
      eye: { workMin: 20, restSec: 20, cycles: 0, day: null }
    }),
    'tien-ich/v1': JSON.stringify({
      countdowns: [
        { id: 'c1', label: 'Thi cuối kỳ', endsAt: 4102444800000 },
        { id: 'c2', label: 'Đã qua', endsAt: 1000 }
      ]
    })
  });
}

/* ---------- kịch bản chính ---------- */

test('dữ liệu hợp lệ: phút hôm nay và thẻ cần ôn theo core thật', () => {
  const result = summarize(validStorage(), {
    today: TODAY,
    nhipHocCore: NhipHocCore,
    theNhoCore: TheNhoCore
  });

  assert.equal(result.day, TODAY);
  assert.equal(result.today, TODAY);
  assert.deepEqual(result.nhipHoc, {
    status: 'ok', value: 40, minutesToday: 40, error: null
  });
  // dueNow đúng theo TheNhoCore.computeStats: quá hạn + hôm nay + thẻ mới.
  assert.deepEqual(result.theNho, {
    status: 'ok', value: 3, dueNow: 3, error: null
  });
});

test('không truyền core ở Node: tự nạp core thật; today nhận Date địa phương', () => {
  const result = summarize(validStorage(), { today: new Date(2026, 11, 21, 23, 30) });

  assert.equal(result.day, TODAY);
  assert.equal(result.nhipHoc.value, 40);
  assert.equal(result.theNho.value, 3);
});

test('khác ngày: chỉ tính dữ liệu của ngày được truyền, 0 hợp lệ khác lỗi', () => {
  const result = summarize(validStorage(), { today: '2026-12-22' });

  assert.equal(result.day, '2026-12-22');
  // Không có phiên nào ngày 22/12: vẫn là 'ok' với 0, không phải 'error'.
  assert.deepEqual(result.nhipHoc, {
    status: 'ok', value: 0, minutesToday: 0, error: null
  });
  // Ngày 22/12 cả thẻ c3 cũng đến hạn: 4 thẻ cần ôn.
  assert.equal(result.theNho.status, 'ok');
  assert.equal(result.theNho.value, 4);
});

test('thiếu khóa: trạng thái empty, giá trị null', () => {
  const both = summarize(makeStorage(), { today: TODAY, nhipHocCore: NhipHocCore, theNhoCore: TheNhoCore });
  assert.deepEqual(both.nhipHoc, { status: 'empty', value: null, minutesToday: null, error: null });
  assert.deepEqual(both.theNho, { status: 'empty', value: null, dueNow: null, error: null });

  // Chỉ thiếu một khóa thì bên còn lại vẫn tính bình thường.
  const oneSide = summarize(
    makeStorage({ 'the-nho/v1': validStorage().data.get('the-nho/v1') }),
    { today: TODAY, nhipHocCore: NhipHocCore, theNhoCore: TheNhoCore }
  );
  assert.equal(oneSide.nhipHoc.status, 'empty');
  assert.equal(oneSide.nhipHoc.value, null);
  assert.equal(oneSide.theNho.status, 'ok');
  assert.equal(oneSide.theNho.value, 3);
});

test('JSON hỏng một bên: bên hỏng là error (không thành 0), bên kia vẫn ok', () => {
  const nhipBroken = validStorage();
  nhipBroken.data.set('nhip-hoc/v1', '{json hỏng');
  const r1 = summarize(nhipBroken, { today: TODAY, nhipHocCore: NhipHocCore, theNhoCore: TheNhoCore });
  assert.equal(r1.nhipHoc.status, 'error');
  assert.equal(r1.nhipHoc.value, null);
  assert.equal(r1.nhipHoc.minutesToday, null);
  assert.match(r1.nhipHoc.error, /JSON/);
  assert.equal(r1.theNho.status, 'ok');
  assert.equal(r1.theNho.value, 3);

  const theNhoBroken = validStorage();
  theNhoBroken.data.set('the-nho/v1', 'không phải json');
  const r2 = summarize(theNhoBroken, { today: TODAY, nhipHocCore: NhipHocCore, theNhoCore: TheNhoCore });
  assert.equal(r2.nhipHoc.status, 'ok');
  assert.equal(r2.nhipHoc.value, 40);
  assert.equal(r2.theNho.status, 'error');
  assert.equal(r2.theNho.value, null);
  assert.equal(r2.theNho.dueNow, null);
});

test('JSON hợp lệ nhưng sai cấu trúc: normalizeState trả null nên là error', () => {
  const storage = validStorage();
  storage.data.set('nhip-hoc/v1', '123');
  storage.data.set('the-nho/v1', 'null');

  const result = summarize(storage, { today: TODAY, nhipHocCore: NhipHocCore, theNhoCore: TheNhoCore });
  assert.equal(result.nhipHoc.status, 'error');
  assert.equal(result.nhipHoc.value, null);
  assert.equal(result.theNho.status, 'error');
  assert.equal(result.theNho.value, null);
});

test('storage ném lỗi: cả hai bên error; ném lỗi một khóa chỉ hỏng bên đó', () => {
  const all = summarize(makeThrowingStorage(), { today: TODAY, nhipHocCore: NhipHocCore, theNhoCore: TheNhoCore });
  assert.equal(all.nhipHoc.status, 'error');
  assert.equal(all.nhipHoc.value, null);
  assert.match(all.nhipHoc.error, /Không đọc được/);
  assert.equal(all.theNho.status, 'error');
  assert.equal(all.theNho.value, null);

  const selective = makeThrowingStorage('nhip-hoc/v1');
  selective.data.set('the-nho/v1', validStorage().data.get('the-nho/v1'));
  const r = summarize(selective, { today: TODAY, nhipHocCore: NhipHocCore, theNhoCore: TheNhoCore });
  assert.equal(r.nhipHoc.status, 'error');
  assert.equal(r.nhipHoc.value, null);
  assert.equal(r.theNho.status, 'ok');
  assert.equal(r.theNho.value, 3);
});

/* ---------- core giả lập / sai lệch ---------- */

test('core giả lập được dùng và nhận đúng dữ liệu đã chuẩn hóa cùng ngày', () => {
  const seen = {};
  const fakeNhip = {
    normalizeState(raw) {
      seen.nhipRaw = raw;
      return { sessions: raw.sessions, tasks: [], settings: {} };
    },
    summarizeDay(sessions, day) {
      seen.nhipSessions = sessions;
      seen.nhipDay = day;
      return { minutes: 777, sessions: 9 };
    }
  };
  const fakeTheNho = {
    normalizeState(raw) {
      seen.theNhoRaw = raw;
      return { cards: raw.cards, counts: {} };
    },
    computeStats(cards, today) {
      seen.theNhoCards = cards;
      seen.theNhoToday = today;
      return { dueNow: 42 };
    }
  };

  const storage = makeStorage({
    'nhip-hoc/v1': JSON.stringify({ sessions: [{ day: 'x', minutes: 1 }] }),
    'the-nho/v1': JSON.stringify({ cards: [{ front: 'a' }] })
  });
  const result = summarize(storage, { today: TODAY, nhipHocCore: fakeNhip, theNhoCore: fakeTheNho });

  assert.equal(result.nhipHoc.value, 777);
  assert.equal(result.theNho.value, 42);
  assert.deepEqual(seen.nhipRaw, { sessions: [{ day: 'x', minutes: 1 }] });
  assert.deepEqual(seen.nhipSessions, [{ day: 'x', minutes: 1 }]);
  assert.equal(seen.nhipDay, TODAY);
  assert.deepEqual(seen.theNhoCards, [{ front: 'a' }]);
  assert.equal(seen.theNhoToday, TODAY);
});

test('core thiếu hàm, core ném lỗi hoặc trả kết quả sai: error thay vì 0', () => {
  const missingFn = summarize(validStorage(), {
    today: TODAY,
    nhipHocCore: { normalizeState: () => ({ sessions: [] }) },
    theNhoCore: TheNhoCore
  });
  assert.equal(missingFn.nhipHoc.status, 'error');
  assert.equal(missingFn.nhipHoc.value, null);
  assert.match(missingFn.nhipHoc.error, /NhipHocCore/);
  assert.equal(missingFn.theNho.status, 'ok');

  const throwing = summarize(validStorage(), {
    today: TODAY,
    nhipHocCore: {
      normalizeState: () => { throw new Error('hỏng'); },
      summarizeDay: () => ({ minutes: 0, sessions: 0 })
    },
    theNhoCore: {
      normalizeState: (raw) => TheNhoCore.normalizeState(raw),
      computeStats: () => { throw new Error('hỏng'); }
    }
  });
  assert.equal(throwing.nhipHoc.status, 'error');
  assert.equal(throwing.nhipHoc.value, null);
  assert.equal(throwing.theNho.status, 'error');
  assert.equal(throwing.theNho.value, null);

  const malformed = summarize(validStorage(), {
    today: TODAY,
    nhipHocCore: {
      normalizeState: (raw) => NhipHocCore.normalizeState(raw),
      summarizeDay: () => ({ minutes: 'nhiều', sessions: 1 })
    },
    theNhoCore: {
      normalizeState: (raw) => TheNhoCore.normalizeState(raw),
      computeStats: () => ({ total: 4 })
    }
  });
  assert.equal(malformed.nhipHoc.status, 'error');
  assert.equal(malformed.nhipHoc.value, null);
  assert.equal(malformed.theNho.status, 'error');
  assert.equal(malformed.theNho.value, null);
});

/* ---------- hàm đọc JSON và ngày mặc định ---------- */

test('readStoredJson tách riêng: ok / empty / error và không ghi', () => {
  const storage = makeStorage({ 'k-ok': '{"a":1}', 'k-bad': '{hỏng' });
  const before = snapshot(storage);

  assert.deepEqual(dashboard.readStoredJson(storage, 'k-ok'), {
    status: 'ok', value: { a: 1 }, raw: '{"a":1}', error: null
  });
  assert.deepEqual(dashboard.readStoredJson(storage, 'k-missing'), {
    status: 'empty', value: null, raw: null, error: null
  });
  const bad = dashboard.readStoredJson(storage, 'k-bad');
  assert.equal(bad.status, 'error');
  assert.equal(bad.value, null);
  assert.match(bad.error, /JSON/);

  assertNoWrites(storage, before);
});

test('không truyền ngày: dùng ngày địa phương hôm nay', () => {
  const now = new Date();
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const localToday = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());

  const storage = makeStorage({
    'nhip-hoc/v1': nhipState([session(localToday, 33, 's-local')]),
    'the-nho/v1': theNhoState([card(localToday, 'c-local')])
  });
  const result = summarize(storage, { nhipHocCore: NhipHocCore, theNhoCore: TheNhoCore });

  assert.equal(result.day, localToday);
  assert.equal(result.nhipHoc.value, 33);
  assert.equal(result.theNho.value, 1);
});

test('ngày không hợp lệ: error cho cả hai bên thay vì tính sai ngày', () => {
  const result = summarize(validStorage(), {
    today: '2026-02-30',
    nhipHocCore: NhipHocCore,
    theNhoCore: TheNhoCore
  });
  assert.equal(result.day, null);
  assert.equal(result.nhipHoc.status, 'error');
  assert.equal(result.nhipHoc.value, null);
  assert.equal(result.theNho.status, 'error');
  assert.equal(result.theNho.value, null);
});

test('API giữ dùng được ở Node và có đủ các hàm chính', () => {
  assert.equal(typeof dashboard.summarizeDashboard, 'function');
  assert.equal(typeof dashboard.summarizeNhipHoc, 'function');
  assert.equal(typeof dashboard.summarizeTheNho, 'function');
  assert.equal(typeof dashboard.summarizeGpa, 'function');
  assert.equal(typeof dashboard.summarizeSoThuChi, 'function');
  assert.equal(typeof dashboard.summarizeThucDon, 'function');
  assert.equal(typeof dashboard.readStoredJson, 'function');
  assert.equal(dashboard.NHIP_HOC_KEY, 'nhip-hoc/v1');
  assert.equal(dashboard.THE_NHO_KEY, 'the-nho/v1');
  assert.equal(dashboard.GPA_KEY, 'gpa-la-ban/v1');
  assert.equal(dashboard.SO_THU_CHI_KEY, 'so-thu-chi/v1');
  assert.equal(dashboard.THUC_DON_KEY, 'thuc-don-tuan/v1');
  assert.equal(dashboard.getDashboardSummary, dashboard.summarizeDashboard);
});

test('ba app mới hợp lệ: GPA, Thực Đơn tính đúng; tiền mặc định bị che hoàn toàn', () => {
  const cores = {
    today: TODAY,
    nhipHocCore: NhipHocCore,
    theNhoCore: TheNhoCore,
    gpaCore: GpaCore,
    soThuChiCore: SoThuChiCore,
    thucDonCore: ThucDonCore
  };
  const result = summarize(validStorage(), cores);

  // (3*4 + 2*3.5) / 5 = 3.8
  assert.deepEqual(result.gpa, {
    status: 'ok', value: 3.8, currentGpa: 3.8, target: 3.6,
    hasCurrent: true, analysisStatus: 'no-plan', error: null
  });

  // Tháng 12: thu 5.000.000, chi 1.500.000 — nhưng mặc định không lộ số tiền.
  assert.equal(result.soThuChi.status, 'ok');
  assert.equal(result.soThuChi.value, null);
  assert.equal(result.soThuChi.masked, true);
  assert.equal(result.soThuChi.month, '2026-12');
  assert.equal(result.soThuChi.transactionCount, 2);
  const serialized = JSON.stringify(result.soThuChi);
  assert.ok(!serialized.includes('3500000'), 'không lộ số dư trong kết quả khi bị che');
  assert.ok(!serialized.includes('5000000'), 'không lộ thu nhập khi bị che');
  assert.ok(!serialized.includes('1500000'), 'không lộ chi tiêu khi bị che');

  // Tuần này có 1 món; 2 nguyên liệu, đã mua 1 nên còn 1.
  assert.deepEqual(result.thucDon, {
    status: 'ok', value: 1, plannedCount: 1, recipes: 1,
    shoppingCount: 1, boughtCount: 1, monday: TODAY, error: null
  });
});

test('showMoney = true mới trả số dư Sổ Thu Chi', () => {
  const result = summarize(validStorage(), {
    today: TODAY,
    soThuChiCore: SoThuChiCore,
    showMoney: true
  });
  assert.equal(result.soThuChi.status, 'ok');
  assert.equal(result.soThuChi.masked, false);
  assert.equal(result.soThuChi.value, 3500000);
  assert.equal(result.soThuChi.balance, 3500000);
  assert.equal(result.soThuChi.income, 5000000);
  assert.equal(result.soThuChi.expense, 1500000);
});

test('ba app mới thiếu khóa / JSON hỏng được cách ly như hai app đầu', () => {
  const empty = summarize(makeStorage(), { today: TODAY });
  for (const key of ['gpa', 'soThuChi', 'thucDon']) {
    assert.equal(empty[key].status, 'empty', key);
    assert.equal(empty[key].value, null, key);
  }

  const storage = validStorage();
  storage.data.set('gpa-la-ban/v1', '{hỏng');
  storage.data.set('thuc-don-tuan/v1', '123');
  const result = summarize(storage, { today: TODAY });
  assert.equal(result.gpa.status, 'error');
  assert.equal(result.gpa.value, null);
  assert.equal(result.thucDon.status, 'error');
  assert.equal(result.thucDon.value, null);
  assert.equal(result.nhipHoc.status, 'ok');
  assert.equal(result.soThuChi.status, 'ok');
});

test('core giả lập cho GPA / Sổ Thu Chi / Thực Đơn được dùng với đúng tham số', () => {
  const seen = {};
  const storage = makeStorage({
    'gpa-la-ban/v1': JSON.stringify({ courses: [{ name: 'X' }], planned: [], target: 3.2 }),
    'so-thu-chi/v1': JSON.stringify({ transactions: [{ id: 't' }] }),
    'thuc-don-tuan/v1': JSON.stringify({ recipes: [], plan: [], bought: {} })
  });
  const result = summarize(storage, {
    today: TODAY,
    showMoney: true,
    gpaCore: {
      normalizeState: (raw) => raw,
      analyze(input) { seen.gpaInput = input; return { currentGpa: 3.14159, hasCurrent: true, status: 'feasible' }; }
    },
    soThuChiCore: {
      normalizeState: (raw) => raw,
      summarizeMonth(tx, month) { seen.soTx = tx; seen.soMonth = month; return { income: 10, expense: 3, balance: 7, count: 4 }; }
    },
    thucDonCore: {
      normalizeState: (raw) => ({ recipes: [{ id: 'r' }], plan: [{ date: TODAY }], bought: { 'k-a': true } }),
      mondayOf(day) { seen.thucDay = day; return TODAY; },
      aggregateShopping(plan, recipes) { seen.thucPlan = plan; seen.thucRecipes = recipes; return [{ key: 'a' }, { key: 'b' }]; },
      boughtKey(monday, ingKey) { return 'k-' + ingKey; }
    }
  });

  assert.equal(result.gpa.value, 3.14);
  assert.equal(seen.gpaInput.target, 3.2);
  assert.equal(result.soThuChi.value, 7);
  assert.equal(seen.soMonth, '2026-12');
  assert.deepEqual(seen.soTx, [{ id: 't' }]);
  assert.equal(result.thucDon.value, 1);
  assert.equal(result.thucDon.shoppingCount, 1);
  assert.equal(result.thucDon.boughtCount, 1);
  assert.equal(seen.thucDay, TODAY);
});

test('registry TOOLS đủ 5 app, đúng URL cũ và có liên kết tạo nhanh', () => {
  assert.deepEqual(
    dashboard.TOOLS.map((t) => t.id),
    ['nhip-hoc', 'the-nho', 'gpa-la-ban', 'so-thu-chi', 'thuc-don-tuan', 'ghi-chu', 'thoi-quen', 'van-phong', 'ung-tuyen', 'bien-ban', 'okr', 'tien-ich']
  );
  for (const tool of dashboard.TOOLS) {
    assert.equal(tool.href, tool.id + '/index.html');
    assert.ok(tool.name && tool.description && tool.group, tool.id);
    assert.ok(tool.quickHref === tool.href || tool.quickHref.startsWith(tool.href + '#'), tool.id);
    assert.ok(tool.quickLabel, tool.id);
  }
});

test('normalizeHomePrefs: mặc định an toàn và lọc dữ liệu hỏng', () => {
  assert.deepEqual(dashboard.normalizeHomePrefs(null), {
    version: 1, theme: 'system', layout: 'wide', privacy: false, showMoney: false,
    hiddenWidgets: [],
    widgetOrder: ['nhip-hoc', 'the-nho', 'gpa-la-ban', 'so-thu-chi', 'thuc-don-tuan', 'ghi-chu', 'thoi-quen', 'van-phong', 'ung-tuyen', 'bien-ban', 'okr', 'tien-ich'],
    pinned: [], recent: []
  });

  const p = dashboard.normalizeHomePrefs({
    theme: 'neon',
    layout: 'hẹp',
    privacy: 1,
    showMoney: true,
    hiddenWidgets: ['so-thu-chi', 'so-thu-chi', 'không-có'],
    widgetOrder: ['the-nho', 'nhip-hoc'],
    pinned: ['gpa-la-ban', 'gpa-la-ban', 'lạ'],
    recent: [
      { id: 'the-nho', at: 123 },
      { id: 'the-nho', at: 999 },
      { id: 'không-có', at: 1 },
      { id: 'nhip-hoc', at: 'x' },
      'rác'
    ]
  });
  assert.equal(p.theme, 'system');
  assert.equal(p.layout, 'wide');
  assert.equal(p.privacy, false);
  assert.equal(p.showMoney, true);
  assert.deepEqual(p.hiddenWidgets, ['so-thu-chi']);
  assert.deepEqual(p.widgetOrder, ['the-nho', 'nhip-hoc', 'gpa-la-ban', 'so-thu-chi', 'thuc-don-tuan', 'ghi-chu', 'thoi-quen', 'van-phong', 'ung-tuyen', 'bien-ban', 'okr', 'tien-ich']);
  assert.deepEqual(p.pinned, ['gpa-la-ban']);
  assert.deepEqual(p.recent, [{ id: 'the-nho', at: 123 }, { id: 'nhip-hoc', at: 0 }]);
});

test('ghi-chu: đếm ghi chú và số môn từ core thật; JSON hỏng chỉ lỗi một bên', () => {
  const result = summarize(validStorage(), { today: TODAY });
  assert.deepEqual(result.ghiChu, {
    status: 'ok', value: 2, notes: 2, subjects: 2, error: null
  });

  const broken = validStorage();
  broken.data.set('ghi-chu/v1', '{hỏng');
  const r2 = summarize(broken, { today: TODAY });
  assert.equal(r2.ghiChu.status, 'error');
  assert.equal(r2.ghiChu.value, null);
  assert.equal(r2.nhipHoc.status, 'ok');

  const empty = summarize(makeStorage(), { today: TODAY });
  assert.equal(empty.ghiChu.status, 'empty');
  assert.equal(empty.ghiChu.value, null);
});

test('tien-ich: chỉ đếm bộ đếm ngược còn hạn trong tương lai', () => {
  const result = summarize(validStorage(), { today: TODAY });
  assert.deepEqual(result.tienIch, {
    status: 'ok', value: 1, countdowns: 1, error: null
  });
});

test('thoi-quen: đếm thói quen đạt hôm nay theo lịch đặt', () => {
  const result = summarize(validStorage(), { today: TODAY });
  // h1 đặt thứ Hai và đã xong; h2 hằng ngày nhưng mới 6/8 ly nên chưa đạt.
  assert.deepEqual(result.thoiQuen, {
    status: 'ok', value: 1, doneToday: 1, scheduledToday: 2, habits: 2, error: null
  });
});

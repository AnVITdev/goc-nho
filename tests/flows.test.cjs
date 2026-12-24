'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const dashboard = require('../dashboard.js');

const TODAY = '2026-12-21';

function makeStorage(map) {
  const data = new Map(Object.entries(map || {}));
  const calls = { setItem: 0, removeItem: 0, clear: 0 };
  return {
    data,
    calls,
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem() { calls.setItem += 1; },
    removeItem() { calls.removeItem += 1; },
    clear() { calls.clear += 1; }
  };
}

function fullStorage() {
  return makeStorage({
    'nhip-hoc/v1': JSON.stringify({
      tasks: [{ id: 'task1', text: 'Giải tích chương 3', estimate: 4, done: false, focusedCount: 0, createdDay: TODAY }],
      sessions: [{ id: 's1', day: TODAY, minutes: 25, taskId: 'task1', taskText: 'Giải tích chương 3' }],
      settings: { focusMin: 25, shortMin: 5, longMin: 15 }
    }),
    'the-nho/v1': JSON.stringify({
      cards: [{ id: 'c1', front: 'Nguyên hàm của 1/x?', back: 'ln|x| + C', deck: 'Toán', due: TODAY }],
      counts: { again: 0, hard: 0, good: 0, easy: 0, sessions: 0 }
    }),
    'gpa-la-ban/v1': JSON.stringify({
      courses: [{ id: 'm1', name: 'Giải tích 1', credits: 4, grade: 'B+', semester: 'HK1' }],
      planned: [], target: 3.5
    }),
    'so-thu-chi/v1': JSON.stringify({
      transactions: [
        { id: 'tx1', type: 'expense', amount: 1500000, category: 'Ăn uống', date: TODAY, note: 'ăn trưa bí mật', walletId: 'main' }
      ],
      budgets: {},
      wallets: [{ id: 'main', name: 'Ví chính', initialBalance: 0 }]
    }),
    'thuc-don-tuan/v1': JSON.stringify({
      recipes: [{ id: 'r1', name: 'Phở gà', minutes: 45, servings: 4, ingredients: [{ name: 'Gà', amount: 800, unit: 'g' }] }],
      plan: [{ id: 'p1', date: TODAY, recipeId: 'r1', servings: 4 }],
      bought: {}
    }),
    'ghi-chu/v1': JSON.stringify({
      notes: [{ id: 'n1', title: 'Nguyên hàm cơ bản', subject: 'Toán', body: 'Công thức nguyên hàm', tags: ['ôn thi'], createdAt: Date.parse(TODAY + 'T08:00:00'), updatedAt: 1, versions: [] }],
      savedFilters: [], mistakes: [], cardSources: [], draft: null
    }),
    'thoi-quen/v1': JSON.stringify({
      habits: [{ id: 'h1', name: 'Đọc sách tối', group: 'evening', kind: 'check', unit: '', targetAmount: 1, days: [1], weeklyTarget: 0, active: true, createdDay: '2026-12-01' }],
      entries: { h1: { '2026-12-21': { status: 'done', value: null, at: 1 } } },
      journal: { '2026-12-21': { answers: { nho: 'camonnhatky-bimat' }, mood: 'tot', updatedAt: 1 } },
      goals: [],
      nextWeekPlan: [],
      eye: { workMin: 20, restSec: 20, cycles: 0, day: null }
    }),
    'tien-ich/v1': JSON.stringify({ countdowns: [] })
  });
}

test('09.1 tìm kiếm liên ứng dụng không dấu, lọc theo loại, không lộ tiền và nhật ký', () => {
  const storage = fullStorage();
  const byText = dashboard.searchAll({ storage, today: TODAY, query: 'giai tich' });
  assert.ok(byText.some((e) => e.kind === 'task' && e.id === 'task1'));
  assert.ok(byText.some((e) => e.kind === 'course' && e.id === 'm1'));

  const cardsOnly = dashboard.searchAll({ storage, today: TODAY, query: 'nguyen ham', kind: 'card' });
  assert.equal(cardsOnly.length, 1);
  assert.equal(cardsOnly[0].href, 'the-nho/index.html#card-c1');

  const txResults = dashboard.searchAll({ storage, today: TODAY, query: 'an uong' });
  assert.equal(txResults.length, 1);
  assert.ok(!JSON.stringify(txResults).includes('1500000'), 'kết quả tìm giao dịch không kèm số tiền');
  assert.ok(!JSON.stringify(txResults).includes('ăn trưa bí mật'), 'ghi chú giao dịch không lộ ở chế độ thường?');

  const privateResults = dashboard.searchAll({ storage, today: TODAY, query: 'an uong', privacy: true });
  assert.equal(privateResults.length, 0, 'chế độ riêng tư loại giao dịch khỏi tìm kiếm');

  const journalResults = dashboard.searchAll({ storage, today: TODAY, query: 'camonnhatky' });
  assert.equal(journalResults.length, 0, 'nhật ký không bao giờ vào chỉ mục tìm kiếm chung');

  assert.equal(storage.calls.setItem, 0, 'tìm kiếm chỉ đọc');
});

test('09.3 khay lưu nhanh từ chối URL nguy hiểm, nhận URL và văn bản', () => {
  assert.equal(dashboard.validateTrayInput('javascript:alert(1)').ok, false);
  assert.equal(dashboard.validateTrayInput('data:text/html;base64,x').ok, false);
  assert.equal(dashboard.validateTrayInput('https://example.com/a').value.kind, 'url');
  assert.equal(dashboard.validateTrayInput('Ý tưởng học chương 4').value.kind, 'text');
  assert.equal(dashboard.validateTrayInput('   ').ok, false);

  const cleaned = dashboard.cleanTrayItems([
    { id: 'a', kind: 'url', text: 'https://example.com', url: 'https://example.com', createdAt: 5 }
  ]);
  assert.equal(cleaned[0].convertedNoteId, null);
});

test('09.9–09.11 luật tự động: xem trước không đổi dữ liệu, phát lại không ghi trùng', () => {
  const flows = dashboard.cleanFlows({
    rules: [{
      id: 'r1', name: 'Nhắc ôn thẻ', enabled: true, event: 'cards-due',
      minDueCards: 5, actionType: 'create-task', titleTemplate: 'Ôn {due} thẻ đến hạn', estimate: 2
    }],
    autoCheck: false,
    processedEvents: [],
    log: []
  });
  const event = { key: 'cards-due:2026-12-21:5', type: 'cards-due', dueCount: 7, day: TODAY };

  const before = JSON.stringify(flows);
  const preview = dashboard.previewRuleActions(flows, event);
  assert.equal(preview.actions.length, 1);
  assert.equal(preview.actions[0].taskInput.text, 'Ôn 7 thẻ đến hạn');
  assert.equal(JSON.stringify(flows), before, 'xem trước không sửa luật');

  const applied = dashboard.applyFlowResults(flows, event.key, preview.actions.map((a) => ({
    id: 'log1', ruleId: a.ruleId, ruleName: a.ruleName, status: 'done', message: 'Đã tạo việc'
  })), 1000);
  const replay = dashboard.evaluateRules(applied, event);
  assert.equal(replay.alreadyProcessed, true);
  assert.equal(replay.actions.length, 0, 'phát lại cùng sự kiện không tạo thêm');

  const below = dashboard.evaluateRules(flows, { key: 'ev2', type: 'cards-due', dueCount: 3, day: TODAY });
  assert.equal(below.actions.length, 0, 'dưới ngưỡng thì không chạy');

  assert.equal(dashboard.validateRule({ name: '', minDueCards: -1, titleTemplate: '', estimate: 0 }).ok, false);
});

test('09.5 mẫu quy trình học và 09.7 việc ôn từ thẻ đến hạn', () => {
  const flow = dashboard.buildStudyFlow({ dueCount: 6, today: TODAY });
  assert.equal(flow.tasks.length, 3);
  assert.equal(flow.tasks[0].text, 'Ôn 6 thẻ đến hạn');
  assert.equal(flow.tasks[0].priority, 'high');
  assert.ok(flow.noteBody.includes('- [ ] Ôn 6 thẻ đến hạn'));

  const noDue = dashboard.buildStudyFlow({ dueCount: 0, today: TODAY });
  assert.equal(noDue.tasks.length, 2);

  const theState = { cards: [{ due: TODAY }, { due: '2026-12-25' }, { due: null }] };
  const input = dashboard.dueReviewTaskInput(theState, TODAY);
  assert.equal(input.text, 'Ôn 2 thẻ đến hạn');
  assert.equal(dashboard.dueReviewTaskInput({ cards: [{ due: '2026-12-25' }] }, TODAY), null);
});

test('09.12 báo cáo tuần liên ứng dụng, tiền chỉ khi tùy chọn bật', () => {
  const storage = fullStorage();
  const report = dashboard.buildWeeklyReport({ storage, today: TODAY });
  assert.equal(report.monday, TODAY);
  assert.equal(report.habits.done, 1);
  assert.equal(report.study.minutes, 25);
  assert.equal(report.cards.dueNow, 1);
  assert.equal(report.notes.createdThisWeek, 1);
  assert.equal(report.journalDays, 1);
  assert.equal(report.money, null, 'mặc định không đưa tiền vào báo cáo');

  const withMoney = dashboard.buildWeeklyReport({ storage, today: TODAY, includeMoney: true });
  assert.equal(withMoney.money.expense, 1500000);
  assert.equal(withMoney.money.balance, -1500000);
  assert.equal(storage.calls.setItem, 0, 'báo cáo chỉ đọc');
});

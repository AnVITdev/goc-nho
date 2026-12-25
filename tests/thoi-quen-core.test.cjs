'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../thoi-quen/assets/js/core.js');

function habit(extra) {
  return core.cleanHabit(Object.assign({
    id: 'h1', name: 'Đọc sách', kind: 'check', days: [1, 3, 5], createdDay: '2026-12-01'
  }, extra || {}));
}

const MON = '2026-12-21'; // thứ Hai

test('validateHabit: mục tiêu tuần không vượt số ngày đặt lịch; thói quen số lượng cần chỉ tiêu', () => {
  assert.equal(core.validateHabit({ name: 'X', days: [1, 3, 5], weeklyTarget: 3 }).ok, true);
  assert.equal(core.validateHabit({ name: 'X', days: [1, 3, 5], weeklyTarget: 4 }).ok, false);
  assert.equal(core.validateHabit({ name: 'Uống nước', kind: 'count', unit: 'ly', targetAmount: 8 }).ok, true);
  assert.equal(core.validateHabit({ name: 'Uống nước', kind: 'count', targetAmount: 0 }).ok, false);
  assert.equal(core.validateHabit({ name: '', days: [1] }).ok, false);
  assert.deepEqual(core.cleanHabit({ name: 'Y', days: [5, 1, 1, 9] }).days, [1, 5]);
});

test('lịch thứ 2/4/6: các lần đặt lịch trong tuần và tiến độ tuần', () => {
  // Thứ trong test là T2/T4/T6 mã hoá 1/3/5; ngày 21/12/2026 là thứ Hai.
  const h = habit();
  assert.deepEqual(core.scheduledOccurrences(h, MON, '2026-12-27'),
    ['2026-12-21', '2026-12-23', '2026-12-25']);
  const entries = { h1: { '2026-12-21': { status: 'done', value: null, at: 1 } } };
  const progress = core.weeklyProgress(h, entries, MON);
  assert.deepEqual(progress, { scheduled: 3, done: 1, target: 3, pct: 33 });
});

test('thói quen dạng số lượng chỉ đạt khi đủ chỉ tiêu mỗi lần', () => {
  const h = habit({ id: 'h2', kind: 'count', unit: 'ly', targetAmount: 8, days: [] });
  assert.equal(core.isSatisfied(h, { status: 'done', value: 6 }), false);
  assert.equal(core.isSatisfied(h, { status: 'done', value: 8 }), true);
  assert.equal(core.isSatisfied(h, { status: 'skip', value: 8 }), false);
});

test('05.4 chuỗi có ngày nghỉ: skip không phá chuỗi, bỏ lỡ mới dừng', () => {
  const h = habit();
  const entries = {
    h1: {
      '2026-12-07': { status: 'done', value: null, at: 1 },
      '2026-12-09': { status: 'done', value: null, at: 1 },
      '2026-12-11': { status: 'done', value: null, at: 1 },
      // Tuần 14/12 nghỉ cả tuần (skip các lần đặt lịch).
      '2026-12-14': { status: 'skip', value: null, at: 1 },
      '2026-12-16': { status: 'skip', value: null, at: 1 },
      '2026-12-18': { status: 'skip', value: null, at: 1 },
      '2026-12-21': { status: 'done', value: null, at: 1 }
    }
  };
  const st = core.streak(h, entries, MON);
  assert.equal(st.count, 4, '3 lần trước tuần nghỉ + hôm nay; tuần nghỉ không phá chuỗi');
  assert.equal(st.lastDoneDay, MON);

  const broken = JSON.parse(JSON.stringify(entries));
  delete broken.h1['2026-12-18'];
  const st2 = core.streak(h, broken, MON);
  assert.equal(st2.count, 1, 'bỏ lỡ lần đã qua thì chuỗi dừng ở lần đạt gần nhất');

  const pendingToday = JSON.parse(JSON.stringify(entries));
  delete pendingToday.h1['2026-12-21'];
  assert.equal(core.streak(h, pendingToday, MON).count, 3, 'hôm nay chưa làm không phá chuỗi');
});

test('sửa ngày cũ: ghi đè entry theo ngày và normalize loại entry sai ngày', () => {
  const state = core.normalizeState({
    habits: [{ id: 'h1', name: 'Đọc', days: [1], createdDay: '2026-12-01' }],
    entries: {
      h1: {
        '2026-12-21': { status: 'done', value: null, at: 5 },
        '2026-13-40': { status: 'done', value: null, at: 5 },
        '2026-12-22': { status: 'không-hợp-lệ', value: null, at: 5 }
      },
      'habit-ma': { '2026-12-21': { status: 'done', value: null, at: 5 } }
    }
  });
  assert.deepEqual(Object.keys(state.entries), ['h1']);
  assert.deepEqual(Object.keys(state.entries.h1), ['2026-12-21']);
});

test('05.5 bản đồ nhiệt giao tháng: đủ 42 ô, ô đã đạt có mức cao', () => {
  const h = habit();
  const entries = { h1: { '2026-12-21': { status: 'done', value: null, at: 1 } } };
  const cells = core.heatmapMonth([h], entries, '2026-12-15');
  assert.equal(cells.length, 42);
  const todayCell = cells.find((c) => c.day === MON);
  assert.equal(todayCell.scheduled, 1);
  assert.equal(todayCell.level, 4);
  assert.ok(cells.some((c) => !c.inMonth), 'có ô thuộc tháng kề');
  const nextMonth = core.heatmapMonth([h], entries, '2027-01-15');
  assert.equal(nextMonth[0].day.slice(0, 7), '2026-12');
});

test('nhật ký: mẫu câu hỏi cố định, tâm trạng tùy chọn, loại giá trị lạ', () => {
  const cleaned = core.cleanJournal({
    '2026-12-21': { answers: { nho: 'Một ngày yên', lac: 'câu lạ' }, mood: 'tot', updatedAt: 5 },
    '2026-12-22': { answers: {}, mood: 'khong-co' },
    'ngày-sai': { answers: { nho: 'x' }, mood: 'tot' }
  });
  assert.deepEqual(Object.keys(cleaned), ['2026-12-21']);
  assert.equal(cleaned['2026-12-21'].answers.nho, 'Một ngày yên');
  assert.equal(cleaned['2026-12-21'].answers.lac, undefined);
  assert.equal(core.validateJournal({ answers: {}, mood: 'vui' }).ok, false);
  assert.equal(core.validateJournal({ answers: { nho: 'x' }, mood: 'tot' }).ok, true);
});

test('05.10 mục tiêu dài hạn: tiến độ cột mốc', () => {
  const goal = core.cleanGoal({
    id: 'g1', title: 'Đọc 12 cuốn sách', deadlineDay: '2027-06-30',
    milestones: [
      { id: 'm1', text: 'Đọc xong 3 cuốn', done: true },
      { id: 'm2', text: 'Đọc xong 6 cuốn', done: false },
      { text: '', done: true }
    ]
  });
  assert.equal(goal.milestones.length, 2);
  assert.deepEqual(core.goalProgress(goal), { total: 2, done: 1, pct: 50 });
});

test('05.12 kế hoạch tuần sau từ việc dang dở, gọi lại không sinh bản sao theo khóa', () => {
  const h = habit();
  const entries = {
    h1: {
      '2026-12-21': { status: 'done', value: null, at: 1 },
      '2026-12-23': { status: 'skip', value: null, at: 1 }
      // 25/12 lỡ, không ghi gì
    }
  };
  const nhipTasks = [
    { id: 't1', text: 'Ôn Giải tích', dueDay: '2026-12-26', status: 'todo', done: false },
    { id: 't2', text: 'Việc quá hạn', dueDay: '2026-12-20', status: 'doing', done: false },
    { id: 't3', text: 'Đã xong', dueDay: '2026-12-30', status: 'done', done: true },
    { id: 't4', text: 'Việc con', parentId: 't1', dueDay: '2026-12-29', status: 'todo', done: false }
  ];
  const input = { habits: [h], entries: entries, nhipTasks: nhipTasks, fromDay: '2026-12-27' };
  const plan = core.generateNextWeekPlan(input);
  const keys = plan.map((p) => core.planItemKey(p));
  assert.equal(new Set(keys).size, keys.length, 'mỗi khóa chỉ xuất hiện một lần');
  assert.ok(plan.some((p) => p.source === 'habit' && p.day === '2026-12-28'));
  assert.ok(plan.some((p) => p.source === 'nhip' && p.sourceId === 't2' && p.day === '2026-12-28'));
  assert.ok(plan.some((p) => p.source === 'nhip' && p.sourceId === 't1' && p.day === '2026-12-29' || p.day === '2026-12-28'));
  assert.ok(!plan.some((p) => p.sourceId === 't3' || p.sourceId === 't4'));

  const again = core.generateNextWeekPlan(input);
  const mergedKeys = new Set(plan.concat(again).map((p) => core.planItemKey(p)));
  assert.equal(mergedKeys.size, plan.length, 'gộp hai lần sinh không thêm bản sao');
});

test('05.11 tổng kết tuần gom thói quen và nhật ký', () => {
  const h = habit();
  const entries = { h1: { '2026-12-21': { status: 'done', value: null, at: 1 } } };
  const journal = {
    '2026-12-21': { answers: { nho: 'x' }, mood: 'tot', updatedAt: 1 },
    '2026-12-22': { answers: { nho: 'y' }, mood: 'tot', updatedAt: 1 },
    '2026-12-28': { answers: { nho: 'ngoài tuần' }, mood: 'te', updatedAt: 1 }
  };
  const summary = core.weeklySummary([h], entries, journal, MON);
  assert.equal(summary.scheduled, 3);
  assert.equal(summary.done, 1);
  assert.equal(summary.journalDays, 2);
  assert.deepEqual(summary.moodCounts, { tot: 2 });
});

test('nghỉ mắt bền qua reload: cleanEyeSession và advanceEyeSession tua đúng chu kỳ', () => {
  assert.equal(core.cleanEyeSession(null), null);
  assert.equal(core.cleanEyeSession({ phase: 'work', running: true }), null);
  const paused = core.cleanEyeSession({ phase: 'rest', running: false, remainingMs: 5000, totalMs: 20000 });
  assert.deepEqual(paused, { phase: 'rest', running: false, endAt: null, remainingMs: 5000, totalMs: 20000 });

  const t0 = 1766419200000;
  const running = { phase: 'work', running: true, endAt: t0 + 60000, remainingMs: 60000, totalMs: 60000 };
  const cfg = { workMin: 1, restSec: 20 };
  const soon = core.advanceEyeSession(running, t0 + 30000, cfg);
  assert.equal(soon.cyclesEarned, 0);
  assert.equal(soon.session.phase, 'work');
  assert.equal(soon.session.remainingMs, 30000);
  const later = core.advanceEyeSession(running, t0 + 60000 + 20000 + 30000, cfg);
  assert.equal(later.cyclesEarned, 1);
  assert.equal(later.session.phase, 'work');
  assert.equal(later.session.remainingMs, 30000);
  const norm = core.normalizeState({ habits: [], entries: {}, journal: {}, goals: [], eyeSession: running });
  assert.equal(norm.eyeSession.running, true);
  const legacy = core.normalizeState({ habits: [], entries: {}, journal: {}, goals: [] });
  assert.equal(legacy.eyeSession, null);
});

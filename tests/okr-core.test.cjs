'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../okr/assets/js/core.js');

test('quarterOf và quarterLabel theo tháng', () => {
  assert.equal(core.quarterOf('2026-01-15'), '2026-Q1');
  assert.equal(core.quarterOf('2026-12-25'), '2026-Q4');
  assert.equal(core.quarterOf('ngày sai'), core.quarterOf(core.todayString()));
  assert.equal(core.quarterLabel('2026-Q4'), 'Quý 4/2026');
  assert.equal(core.isValidQuarter('2026-Q5'), false);
});

test('krProgress tăng, giảm và kẹp trong [0,1]', () => {
  assert.equal(core.krProgress({ start: 0, target: 100, current: 40 }), 0.4);
  assert.equal(core.krProgress({ start: 80, target: 120, current: 95 }), 0.375);
  assert.equal(core.krProgress({ start: 50, target: 10, current: 30 }), 0.5);
  assert.equal(core.krProgress({ start: 0, target: 100, current: 250 }), 1);
  assert.equal(core.krProgress({ start: 10, target: 10, current: 10 }), 1);
  assert.equal(core.krProgress({ start: 10, target: 10, current: 5 }), 0);
});

test('parseKrLines đọc_HSV đúng định dạng và báo dòng sai', () => {
  const parsed = core.parseKrLines('Doanh thu | 80 | 120 | 95 | triệu\nDòng hỏng không số đích\nKhách mới | 0,5 | 1,5 | 1');
  assert.equal(parsed.items.length, 2);
  assert.deepEqual(parsed.bad, [2]);
  assert.equal(parsed.items[0].unit, 'triệu');
  assert.equal(parsed.items[1].start, 0.5);
  assert.equal(core.krLines(parsed.items), 'Doanh thu | 80 | 120 | 95 | triệu\nKhách mới | 0.5 | 1.5 | 1');
});

test('validateObjective và thống kê quý', () => {
  const bad = core.validateObjective({ title: '', quarter: '2026-Q9', keyResultsText: 'KR hỏng | x | y' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.quarter);
  assert.ok(bad.errors.keyResults);

  const st = core.normalizeState({
    objectives: [
      { id: 'o1', title: 'Mục tiêu A', quarter: '2026-Q4', keyResults: [
        { id: 'k1', text: 'KR1', start: 0, target: 100, current: 50 },
        { id: 'k2', text: 'KR2', start: 10, target: 10, current: 10 }
      ] },
      { id: 'o2', title: 'Mục tiêu B', quarter: '2026-Q3', keyResults: [{ text: 'KR3', start: 0, target: 10, current: 10 }] },
      { title: ' ', quarter: '2026-Q4' }
    ]
  });
  assert.equal(st.objectives.length, 2);
  assert.equal(core.objectiveProgress(st.objectives[0]), 0.75);
  const stats = core.quarterStats(st, '2026-Q4');
  assert.equal(stats.objectives, 1);
  assert.equal(stats.keyResults, 2);
  assert.equal(stats.doneKeyResults, 1);
  assert.equal(stats.avgProgress, 0.75);
  const qs = core.quartersInState(st);
  assert.ok(qs.includes('2026-Q4'));
  assert.ok(qs.includes('2026-Q3'));
  assert.ok(qs.includes(core.quarterOf(core.todayString())));
  assert.deepEqual(qs, qs.slice().sort((x, y) => (x < y ? 1 : -1)));
});

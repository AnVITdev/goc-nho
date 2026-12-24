'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../nhip-hoc/assets/js/core.js');

function cleanTask(raw, projects) {
  const state = core.normalizeState({ tasks: [raw], sessions: [], projects: projects || [] });
  return state.tasks[0];
}

// Thứ Hai 21/12/2026 lặp hằng tuần đến 11/01/2027: 21/12, 28/12, 04/01, 11/01.
function weeklyTask(extra) {
  return cleanTask(Object.assign({
    id: 'series1',
    text: 'Học Giải tích',
    estimate: 4,
    scheduledDay: '2026-12-21',
    scheduledStart: '09:00',
    scheduledEnd: '10:30',
    recurrence: { freq: 'weekly', untilDay: '2027-01-11' }
  }, extra || {}));
}

test('tương thích ngược: việc cũ thiếu trường kế hoạch được bổ sung mặc định', () => {
  const t = cleanTask({
    id: 'old1', text: 'Việc cũ', estimate: 2, done: true, focusedCount: 1, createdDay: '2026-12-01'
  });
  assert.equal(t.status, 'done');
  assert.equal(t.priority, 'medium');
  assert.equal(t.projectId, null);
  assert.equal(t.parentId, null);
  assert.equal(t.scheduledDay, null);
  assert.equal(t.recurrence, null);
  assert.deepEqual(t.exceptions, []);

  const doing = cleanTask({ id: 'old2', text: 'Đang làm', estimate: 1, done: false, status: 'doing' });
  assert.equal(doing.status, 'doing');
  assert.equal(doing.done, false);

  const bogus = cleanTask({ id: 'old3', text: 'Lạ', estimate: 1, done: true, status: 'wtf', priority: 'khẩn' });
  assert.equal(bogus.status, 'done');
  assert.equal(bogus.priority, 'medium');
});

test('normalizeState lọc dự án/việc con mồ côi và giữ màu hợp lệ', () => {
  const state = core.normalizeState({
    tasks: [
      { id: 'a', text: 'Cha', estimate: 2, projectId: 'p1' },
      { id: 'b', text: 'Con', estimate: 1, parentId: 'a', projectId: 'ma' },
      { id: 'c', text: 'Mồ côi', estimate: 1, parentId: 'không-có' }
    ],
    projects: [
      { id: 'p1', name: 'Học kỳ 1', color: '#dc2626' },
      { id: 'p2', name: 'Màu hỏng', color: 'đỏ' },
      { id: '', name: '', color: '#000000' }
    ]
  });
  assert.equal(state.tasks[0].projectId, 'p1');
  assert.equal(state.tasks[1].parentId, 'a');
  assert.equal(state.tasks[1].projectId, null);
  assert.equal(state.tasks[2].parentId, null);
  assert.deepEqual(state.projects.map((p) => p.name), ['Học kỳ 1', 'Màu hỏng']);
  assert.equal(state.projects[1].color, '#2563eb');
});

test('lịch lặp hằng tuần 4 lần; bỏ qua tuần 2 và dời một lần', () => {
  const base = weeklyTask();
  assert.deepEqual(
    core.expandOccurrences(base, '2026-12-21', '2027-01-31').map((o) => o.day),
    ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11']
  );

  const skipped = core.withOccurrenceException(base, '2026-12-28', 'skipped');
  assert.deepEqual(base.exceptions, [], 'hàm thuần không sửa việc gốc');
  assert.deepEqual(
    core.expandOccurrences(skipped, '2026-12-21', '2027-01-31').map((o) => o.day),
    ['2026-12-21', '2027-01-04', '2027-01-11']
  );

  const moved = core.withOccurrenceException(skipped, '2027-01-04', 'moved', '2027-01-06');
  const occ = core.expandOccurrences(moved, '2026-12-21', '2027-01-31');
  assert.deepEqual(occ.map((o) => o.day), ['2026-12-21', '2027-01-06', '2027-01-11']);
  assert.equal(occ[1].exception.action, 'moved');
  assert.equal(occ[1].exception.day, '2027-01-04');

  const undone = core.removeOccurrenceException(moved, '2026-12-28');
  assert.deepEqual(
    core.expandOccurrences(undone, '2026-12-21', '2027-01-31').map((o) => o.day),
    ['2026-12-21', '2026-12-28', '2027-01-06', '2027-01-11']
  );

  assert.equal(core.withOccurrenceException(base, '2026-12-22', 'skipped'), null, 'ngày không phải lần lặp');
  assert.equal(core.withOccurrenceException(base, '2026-12-28', 'moved', '2026-12-28'), null);
});

test('ngoại lệ đã xong giữ lần xuất hiện có dấu; việc đơn lẻ dời được', () => {
  const done = core.withOccurrenceException(weeklyTask(), '2026-12-21', 'done');
  const occ = core.expandOccurrences(done, '2026-12-21', '2026-12-21');
  assert.equal(occ.length, 1);
  assert.equal(occ[0].exception.action, 'done');

  const single = cleanTask({ id: 's1', text: 'Một lần', estimate: 1, scheduledDay: '2026-12-21' });
  const movedSingle = core.withOccurrenceException(single, '2026-12-21', 'moved', '2026-12-22');
  assert.deepEqual(
    core.expandOccurrences(movedSingle, '2026-12-21', '2026-12-31').map((o) => o.day),
    ['2026-12-22']
  );
});

test('cảnh báo trùng lịch chỉ tính việc có giờ chồng lấn trong ngày', () => {
  const a = weeklyTask();
  const conflicts = core.occurrenceConflicts([a], {
    day: '2026-12-21', start: '09:30', end: '10:00', taskId: 'khác'
  });
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].text, 'Học Giải tích');

  assert.deepEqual(core.occurrenceConflicts([a], {
    day: '2026-12-21', start: '10:30', end: '11:00', taskId: 'khác'
  }), [], 'chạm đầu cuối không coi là trùng');

  assert.deepEqual(core.occurrenceConflicts([a], {
    day: '2026-12-21', start: null, end: null, taskId: 'khác'
  }), [], 'không có giờ thì không cảnh báo');

  assert.deepEqual(core.occurrenceConflicts([a], {
    day: '2026-12-21', start: '09:30', end: '10:00', taskId: 'series1'
  }), [], 'bỏ qua chính việc đang sửa');
});

test('phút đã học theo việc và theo ngày; tiến độ việc con; hộp thư đến', () => {
  const sessions = [
    { day: '2026-12-21', minutes: 25, taskId: 'a' },
    { day: '2026-12-21', minutes: 15, taskId: 'a' },
    { day: '2026-12-20', minutes: 50, taskId: 'a' },
    { day: '2026-12-21', minutes: 25, taskId: 'b' }
  ];
  assert.equal(core.minutesForTaskDay(sessions, 'a', '2026-12-21'), 40);
  assert.equal(core.taskMinutes(sessions, 'a'), 90);

  const tasks = [
    { id: 'cha', text: 'Cha', status: 'todo' },
    { id: 'c1', text: 'Con 1', parentId: 'cha', done: true },
    { id: 'c2', text: 'Con 2', parentId: 'cha', status: 'doing' },
    { id: 'c3', text: 'Con 3', parentId: 'cha' },
    { id: 'inbox1', text: 'Chưa xếp', status: 'todo' },
    { id: 'done1', text: 'Xong rồi', status: 'done' },
    { id: 'dated', text: 'Đã xếp', scheduledDay: '2026-12-21' }
  ];
  assert.deepEqual(core.subtaskProgress(tasks, 'cha'), { total: 3, done: 1, pct: 33 });
  assert.deepEqual(core.inboxTasks(tasks).map((t) => t.id), ['cha', 'inbox1']);
});

test('mondayOf và weekDays theo tuần bắt đầu thứ Hai', () => {
  assert.equal(core.mondayOf('2026-12-21'), '2026-12-21');
  assert.equal(core.mondayOf('2026-12-27'), '2026-12-21');
  assert.deepEqual(core.weekDays('2026-12-24'), [
    '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'
  ]);
  assert.equal(core.mondayOf('không'), null);
});

test('validateProject kiểm tra tên và màu', () => {
  assert.deepEqual(core.validateProject({ name: '  Môn Anh ', color: '#0f766e' }).value,
    { name: 'Môn Anh', color: '#0f766e' });
  assert.equal(core.validateProject({ name: 'X' }).value.color, '#2563eb');
  assert.equal(core.validateProject({ name: '' }).ok, false);
  assert.equal(core.validateProject({ name: 'X', color: 'xanh' }).ok, false);
});

test('toICS có tiếng Việt, thoát ký tự đặc biệt và tôn trọng ngoại lệ', () => {
  const base = weeklyTask({ text: 'Học, ôn; Giải tích — chương 3' });
  const task = core.withOccurrenceException(base, '2026-12-28', 'skipped');
  const allDay = cleanTask({ id: 'ad1', text: 'Nộp bài tập', estimate: 1, scheduledDay: '2026-12-20' });
  const ics = core.toICS([task, allDay], {
    fromDay: '2026-12-20',
    now: new Date(Date.UTC(2026, 11, 21, 8, 0, 0))
  });

  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 4, '3 lần lặp còn lại + 1 việc cả ngày');

  const unfolded = ics.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('SUMMARY:Học\\, ôn\\; Giải tích — chương 3'));
  assert.ok(unfolded.includes('UID:series1-2026-12-21@goc-nho'));
  assert.ok(unfolded.includes('DTSTART:20261221T090000'));
  assert.ok(unfolded.includes('DTEND:20261221T103000'));
  assert.ok(unfolded.includes('DTSTART;VALUE=DATE:20261220'));
  assert.ok(unfolded.includes('DTEND;VALUE=DATE:20261221'));
  assert.ok(!unfolded.includes('2026-12-28@goc-nho'), 'tuần bị bỏ qua không xuất hiện');
  assert.ok(unfolded.includes('Lặp hằng tuần'));
});

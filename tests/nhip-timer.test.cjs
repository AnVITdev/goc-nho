'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../nhip-hoc/assets/js/core.js');

test('normalizeState mặc định timerSession null và pomodoroPresets rỗng với dữ liệu cũ', () => {
  const state = core.normalizeState({
    tasks: [{ id: 'a', text: 'Việc', estimate: 2 }],
    sessions: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15 }
  });
  assert.equal(state.timerSession, null);
  assert.deepEqual(state.pomodoroPresets, []);
});

test('cleanTimerSession giữ phiên đếm xuôi đang chạy, loại dữ liệu hỏng', () => {
  const running = core.cleanTimerSession({
    sessionId: 's1', kind: 'countdown', mode: 'focus', customMinutes: 50,
    taskId: 't1', endAt: 9999999999999, startedAt: 1000, remainingMs: 500000,
    totalMs: 3000000, running: true
  });
  assert.equal(running.kind, 'countdown');
  assert.equal(running.customMinutes, 50);
  assert.equal(running.running, true);
  assert.equal(running.endAt, 9999999999999);

  const paused = core.cleanTimerSession({
    sessionId: 's2', kind: 'pomodoro', mode: 'short', running: false, remainingMs: 120000, totalMs: 300000
  });
  assert.equal(paused.running, false);
  assert.equal(paused.endAt, null);
  assert.equal(paused.mode, 'short');

  assert.equal(core.cleanTimerSession(null), null);
  assert.equal(core.cleanTimerSession('x'), null);

  const brokenCountdown = core.cleanTimerSession({
    sessionId: 's3', kind: 'countdown', customMinutes: 9999, running: true, endAt: 123
  });
  assert.equal(brokenCountdown.kind, 'pomodoro', 'đếm xuôi không hợp lệ thì về Pomodoro');
  assert.equal(brokenCountdown.customMinutes, null);
});

test('mẫu Pomodoro theo môn: chuẩn hoá, khử trùng theo tên, validate rõ lỗi', () => {
  const state = core.normalizeState({
    tasks: [], sessions: [],
    pomodoroPresets: [
      { id: 'p1', subjectName: 'Giải tích', focusMin: 50, shortMin: 10, longMin: 20 },
      { id: 'p2', subjectName: 'giải tích', focusMin: 25, shortMin: 5, longMin: 15 },
      { id: 'p3', subjectName: '', focusMin: 25, shortMin: 5, longMin: 15 },
      { id: 'p4', subjectName: 'Vật lý', focusMin: 0, shortMin: 5, longMin: 15 }
    ]
  });
  assert.equal(state.pomodoroPresets.length, 1);
  assert.equal(state.pomodoroPresets[0].focusMin, 50);

  assert.equal(core.validatePreset({ subjectName: '', focusMin: 25, shortMin: 5, longMin: 15 }).ok, false);
  assert.equal(core.validatePreset({ subjectName: 'Anh', focusMin: 0, shortMin: 5, longMin: 15 }).ok, false);
  const ok = core.validatePreset({ subjectName: ' Anh văn ', focusMin: '45', shortMin: 10, longMin: 20 });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, { subjectName: 'Anh văn', focusMin: 45, shortMin: 10, longMin: 20 });
});

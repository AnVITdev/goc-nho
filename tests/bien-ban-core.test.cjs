'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../bien-ban/assets/js/core.js');

test('parseAttendees tách dòng và dấu phẩy, parseActionLines tách việc và người phụ trách', () => {
  assert.deepEqual(core.parseAttendees('Nguyễn Văn A\nTrần Thị B, Lê Văn C'), ['Nguyễn Văn A', 'Trần Thị B', 'Lê Văn C']);
  assert.deepEqual(
    core.parseActionLines('Hoàn thiện báo cáo | Nguyễn Văn A\nĐặt lịch quay'),
    [
      { text: 'Hoàn thiện báo cáo', owner: 'Nguyễn Văn A', done: false },
      { text: 'Đặt lịch quay', owner: '', done: false }
    ]
  );
  assert.equal(core.actionLines([{ text: 'Việc 1', owner: 'A' }, { text: 'Việc 2', owner: '' }]), 'Việc 1 | A\nViệc 2');
});

test('validateMeeting bắt thiếu tiêu đề và ngày sai, chấp nhận biên bản tối giản', () => {
  const bad = core.validateMeeting({ title: ' ', day: '2026-13-01' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.day);

  const good = core.validateMeeting({ title: 'Họp tuần', day: '2026-12-25', attendeesText: 'A\nB', decisionsText: 'Chốt X', actionsText: 'Làm Y | A' });
  assert.equal(good.ok, true);
  assert.deepEqual(good.value.attendees, ['A', 'B']);
  assert.deepEqual(good.value.actions, [{ text: 'Làm Y', owner: 'A', done: false }]);
});

test('normalizeState lọc biên bản hỏng, searchMeetings tìm không dấu', () => {
  const st = core.normalizeState({
    meetings: [
      { id: 'm1', title: 'Họp giao ban', day: '2026-12-24', attendees: ['An'], decisions: ['Chốt ngân sách'], actions: [{ text: 'Gửi báo cáo', owner: 'An', done: true }] },
      { title: ' ' },
      null,
      { id: 'm1', title: 'Trùng id' }
    ]
  });
  assert.equal(st.meetings.length, 1);
  assert.equal(core.searchMeetings(st, 'ngan sach').length, 1);
  assert.equal(core.searchMeetings(st, 'báo cáo')[0].id, 'm1');
  assert.equal(core.normalizeState(3), null);
});

test('actionsToTaskInputs chỉ lấy đầu việc chưa xong và gắn ngày họp', () => {
  const inputs = core.actionsToTaskInputs({
    day: '2026-12-25',
    actions: [
      { text: 'Việc A', owner: 'An', done: false },
      { text: 'Việc B', owner: '', done: true },
      { text: 'Việc C', owner: '', done: false }
    ]
  });
  assert.deepEqual(inputs, [
    { text: '[Họp] Việc A — An', scheduledDay: '2026-12-25', estimate: 1 },
    { text: '[Họp] Việc C', scheduledDay: '2026-12-25', estimate: 1 }
  ]);
  assert.equal(core.meetingsOnDay({ meetings: [{ day: '2026-12-25' }, { day: '2026-12-24' }] }, '2026-12-25').length, 1);
});

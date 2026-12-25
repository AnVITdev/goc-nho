'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../ung-tuyen/assets/js/core.js');

const TODAY = '2026-12-25';

test('validateApplication chặn thiếu công ty, ngày sai và liên kết không phải http', () => {
  const bad = core.validateApplication({ company: ' ', stage: 'Chưa rõ', appliedDay: '2026-02-30', link: 'javascript:alert(1)' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.company);
  assert.ok(bad.errors.stage);
  assert.ok(bad.errors.appliedDay);
  assert.ok(bad.errors.link);

  const good = core.validateApplication({
    company: ' Công ty ABC ', role: 'Kinh doanh', stage: 'Đã gửi',
    appliedDay: '2026-12-20', salaryExpect: '12000000', link: 'https://example.com/job/1'
  });
  assert.equal(good.ok, true);
  assert.equal(good.value.company, 'Công ty ABC');
  assert.equal(good.value.salaryExpect, 12000000);
  assert.equal(good.value.interviewDay, null);
});

test('normalizeState lọc hồ sơ hỏng và chuẩn hóa giai đoạn lạ', () => {
  const st = core.normalizeState({
    applications: [
      { id: 'a1', company: 'ABC', role: 'Dev', stage: 'Lạ lẫm', appliedDay: '2026-12-01' },
      { company: '' },
      null,
      { id: 'a1', company: 'Trùng', role: 'X' },
      { company: 'XYZ', stage: 'Có offer', salaryExpect: -5, link: 'ftp://x' }
    ]
  });
  assert.equal(st.applications.length, 2);
  assert.equal(st.applications[0].stage, 'Đã lưu');
  assert.equal(st.applications[1].salaryExpect, null);
  assert.equal(st.applications[1].link, '');
  assert.equal(core.normalizeState(null), null);
});

test('pipelineStats đếm theo giai đoạn và bắt phỏng vấn sắp tới/quá hạn', () => {
  const st = core.normalizeState({
    applications: [
      { id: '1', company: 'A', stage: 'Phỏng vấn', interviewDay: '2026-12-28' },
      { id: '2', company: 'B', stage: 'Phỏng vấn', interviewDay: '2026-12-20' },
      { id: '3', company: 'C', stage: 'Có offer', interviewDay: '2026-12-26' },
      { id: '4', company: 'D', stage: 'Đã gửi' },
      { id: '5', company: 'E', stage: 'Trượt', interviewDay: '2026-12-27' }
    ]
  });
  const stats = core.pipelineStats(st, TODAY);
  assert.equal(stats.total, 5);
  assert.equal(stats.active, 3);
  assert.equal(stats.interviewing, 2);
  assert.equal(stats.offers, 1);
  assert.deepEqual(stats.interviewsSoon.map((a) => a.id), ['1']);
  assert.deepEqual(stats.interviewsOverdue.map((a) => a.id), ['2']);
});

test('searchApplications tìm không dấu theo công ty/vị trí và lọc giai đoạn', () => {
  const st = core.normalizeState({
    applications: [
      { id: '1', company: 'Công ty Ánh Dương', role: 'Kế toán', stage: 'Đã gửi', note: 'Nộp CV qua email' },
      { id: '2', company: 'Beta', role: 'Lập trình viên', stage: 'Phỏng vấn' }
    ]
  });
  assert.deepEqual(core.searchApplications(st, 'anh duong', '').map((a) => a.id), ['1']);
  assert.deepEqual(core.searchApplications(st, 'KE TOAN', 'Đã gửi').map((a) => a.id), ['1']);
  assert.deepEqual(core.searchApplications(st, '', 'Phỏng vấn').map((a) => a.id), ['2']);
  assert.deepEqual(core.searchApplications(st, 'không có', ''), []);
});

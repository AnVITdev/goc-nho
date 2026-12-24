'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const dashboard = require('../dashboard.js');

function makeStorage(map) {
  const data = new Map(Object.entries(map || {}));
  return {
    data,
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); }
  };
}

test('10.10 thống kê dung lượng theo module kể cả module hỏng', () => {
  const storage = makeStorage({
    'nhip-hoc/v1': JSON.stringify({ tasks: [{ id: 'a', text: 'Việc', estimate: 1 }] }),
    'the-nho/v1': '{hỏng json'
  });
  const stats = dashboard.storageStats({ storage });
  const nhip = stats.rows.find((r) => r.id === 'nhip-hoc');
  const the = stats.rows.find((r) => r.id === 'the-nho');
  const gpa = stats.rows.find((r) => r.id === 'gpa-la-ban');
  assert.equal(nhip.present, true);
  assert.ok(nhip.bytes > 0);
  assert.equal(nhip.records, 1);
  assert.equal(the.present, true);
  assert.equal(the.records, 0);
  assert.equal(gpa.present, false);
  assert.equal(stats.totalBytes, nhip.bytes + the.bytes);
});

test('10.5+10.6 xuất sao lưu theo module đã chọn, giữ nguyên văn bản khi hỏng', () => {
  const storage = makeStorage({
    'nhip-hoc/v1': JSON.stringify({ tasks: [{ id: 'a', text: 'Việc', estimate: 1 }], sessions: [] }),
    'the-nho/v1': '{hỏng'
  });
  const backup = dashboard.buildBackup({ storage, modules: ['nhip-hoc', 'the-nho'] });
  assert.equal(backup.version, dashboard.BACKUP_VERSION);
  assert.equal(backup.modules['nhip-hoc'].data.tasks.length, 1);
  assert.equal(backup.modules['the-nho'].corrupt, true);
  assert.equal(backup.modules['the-nho'].raw, '{hỏng');
  assert.equal(backup.modules['gpa-la-ban'], undefined, 'chỉ xuất module đã chọn');
});

test('10.7+10.8 xem trước nhập: đếm bản ghi và xung đột theo ID', () => {
  const storage = makeStorage({
    'nhip-hoc/v1': JSON.stringify({
      tasks: [
        { id: 'keep', text: 'Cũ', estimate: 1 },
        { id: 'same', text: 'Bản hiện tại', estimate: 1 }
      ],
      sessions: []
    })
  });
  const backup = {
    app: 'goc-nho',
    version: dashboard.BACKUP_VERSION,
    exportedAt: '2026-12-21T00:00:00.000Z',
    modules: {
      'nhip-hoc': {
        key: 'nhip-hoc/v1',
        present: true,
        data: {
          tasks: [
            { id: 'same', text: 'Bản nhập', estimate: 2 },
            { id: 'new1', text: 'Mới', estimate: 1 },
            { text: 'Không id', estimate: 1 }
          ],
          sessions: []
        }
      },
      'the-nho': { key: 'the-nho/v1', present: true, data: null, raw: '{hỏng', corrupt: true }
    }
  };
  const preview = dashboard.previewBackup({ storage, backupText: JSON.stringify(backup) });
  assert.equal(preview.ok, true);
  const nhip = preview.modules.find((m) => m.id === 'nhip-hoc');
  assert.equal(nhip.status, 'ok');
  assert.equal(nhip.records, 3);
  assert.equal(nhip.conflicts.overlap, 1);
  assert.equal(nhip.conflicts.new, 2, 'một id mới + một bản ghi không id');
  const the = preview.modules.find((m) => m.id === 'the-nho');
  assert.equal(the.status, 'corrupt');

  assert.equal(dashboard.previewBackup({ storage, backupText: '{}' }).ok, false);
  assert.equal(dashboard.previewBackup({
    storage,
    backupText: JSON.stringify({ app: 'goc-nho', version: 99, modules: {} })
  }).ok, false);
});

test('10.8 gộp theo ID: bản mới hơn thắng, bản cũ hơn không đè, thay thế toàn bộ khi replace', () => {
  const current = {
    notes: [
      { id: 'a', title: 'Hiện tại', updatedAt: 2000 },
      { id: 'b', title: 'Giữ nguyên', updatedAt: 1000 }
    ],
    settings: { keep: 1, both: 'current' }
  };
  const incoming = {
    notes: [
      { id: 'a', title: 'Cũ hơn', updatedAt: 1000 },
      { id: 'b', title: 'Mới hơn', updatedAt: 3000 },
      { id: 'c', title: 'Thêm mới', updatedAt: 500 }
    ],
    settings: { both: 'incoming', extra: 2 }
  };
  const merged = dashboard.mergeModuleData(current, incoming, 'ghi-chu', 'merge');
  assert.equal(merged.notes.length, 3);
  assert.equal(merged.notes.find((n) => n.id === 'a').title, 'Hiện tại');
  assert.equal(merged.notes.find((n) => n.id === 'b').title, 'Mới hơn');
  assert.deepEqual(merged.settings, { keep: 1, both: 'incoming', extra: 2 });

  const replaced = dashboard.mergeModuleData(current, incoming, 'ghi-chu', 'replace');
  assert.equal(replaced.notes.length, 3);
  assert.equal(replaced.notes.find((n) => n.id === 'a').title, 'Cũ hơn');
});

test('10.11 thùng rác dùng chung lọc bản ghi không hợp lệ', () => {
  const cleaned = dashboard.cleanSharedTrash([
    { id: 't1', module: 'nhip-hoc', recordId: 'a', title: 'Việc', deletedAt: 5, snapshot: { id: 'a' } },
    { id: 't2', module: 'không-có', recordId: 'b', title: 'X', deletedAt: 5, snapshot: {} },
    { id: 't3', module: 'the-nho', recordId: 'c', title: 'Thiếu snapshot' }
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].recordId, 'a');
  assert.equal(dashboard.SHARED_TRASH_KEY, 'goc-nho-trash/v1');
});

test('10.12 chẩn đoán phân loại thiếu/hợp lệ/hỏng JSON/sai cấu trúc', () => {
  const storage = makeStorage({
    'nhip-hoc/v1': JSON.stringify({ tasks: [], sessions: [] }),
    'the-nho/v1': '{hỏng',
    'gpa-la-ban/v1': '123'
  });
  const rows = dashboard.diagnoseStorage({ storage });
  const byId = {};
  rows.forEach((r) => { byId[r.id] = r; });
  assert.equal(byId['nhip-hoc'].status, 'ok');
  assert.equal(byId['the-nho'].status, 'corrupt');
  assert.equal(byId['the-nho'].raw, '{hỏng', 'giữ nguyên văn bản gốc để tải xuống');
  assert.equal(byId['gpa-la-ban'].status, 'invalid');
  assert.equal(byId['ghi-chu'].status, 'missing');
});

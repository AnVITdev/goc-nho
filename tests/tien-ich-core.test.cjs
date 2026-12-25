'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../tien-ich/assets/js/core.js');

test('08.1 biểu thức: ngoặc, ưu tiên, nhân ngầm, phần trăm, thập phân phẩy', () => {
  assert.equal(core.evaluateExpression('(1+2)*(3+4)/7').value, 3);
  assert.equal(core.evaluateExpression('2(3+4)').value, 14);
  assert.equal(core.evaluateExpression('-3 * -2').value, 6);
  assert.equal(core.evaluateExpression('50% * 200').value, 100);
  assert.equal(core.evaluateExpression('1,5 + 2,5').value, 4);
  assert.equal(core.evaluateExpression('10 / 4').value, 2.5);
  assert.equal(core.evaluateExpression('1/0').ok, false);
  assert.equal(core.evaluateExpression('(1+2').ok, false);
  assert.equal(core.evaluateExpression('abc').ok, false);
  assert.equal(core.evaluateExpression('').ok, false);
  assert.equal(core.evaluateExpression('1 +').ok, false);
});

test('08.2 đổi đơn vị độ dài/khối lượng/nhiệt độ và lỗi khác loại', () => {
  assert.ok(Math.abs(core.convertUnit(1, 'km', 'm').value - 1000) < 1e-9);
  assert.ok(Math.abs(core.convertUnit(100, 'cm', 'inch').value - 39.3700787402) < 1e-6);
  assert.ok(Math.abs(core.convertUnit(1, 'kg', 'g').value - 1000) < 1e-9);
  assert.equal(core.convertUnit(100, 'c', 'f').value, 212);
  assert.equal(core.convertUnit(32, 'f', 'c').value, 0);
  assert.equal(core.convertUnit(0, 'c', 'k').value, 273.15);
  assert.equal(core.convertUnit(1, 'm', 'kg').ok, false);
  assert.equal(core.convertUnit('x', 'm', 'cm').ok, false);
});

test('08.3 khoảng cách ngày: năm nhuận và hiệu lịch năm/tháng/ngày', () => {
  assert.equal(core.daysBetween('2024-02-28', '2024-03-01'), 2, '2024 là năm nhuận');
  assert.equal(core.daysBetween('2026-02-28', '2026-03-01'), 1, '2026 không nhuận');
  assert.equal(core.daysBetween('2026-12-21', '2026-12-21'), 0);
  assert.deepEqual(core.calendarDiff('2026-01-31', '2026-03-01'),
    { sign: 1, years: 0, months: 1, days: 1, totalDays: 29 });
  assert.deepEqual(core.calendarDiff('2024-02-29', '2025-02-28'),
    { sign: 1, years: 1, months: 0, days: 0, totalDays: 365 });
  assert.equal(core.calendarDiff('2026-12-21', '2027-01-11').days, 21);
  assert.equal(core.daysBetween('sai', '2026-01-01'), null);
});

test('08.4 đổi giờ giữa múi giờ trước/sau DST của Mỹ', () => {
  const before = core.convertTimeZone(
    { year: 2026, month: 3, day: 7, hour: 12, minute: 0, second: 0 },
    'America/New_York', 'UTC'
  );
  assert.equal(before.ok, true);
  assert.equal(before.value.hour, 17, 'trước DST: EST = UTC-5');

  const after = core.convertTimeZone(
    { year: 2026, month: 3, day: 9, hour: 12, minute: 0, second: 0 },
    'America/New_York', 'UTC'
  );
  assert.equal(after.value.hour, 16, 'sau DST: EDT = UTC-4');

  const hcm = core.convertTimeZone(
    { year: 2026, month: 12, day: 21, hour: 9, minute: 0, second: 0 },
    'Asia/Ho_Chi_Minh', 'UTC'
  );
  assert.equal(hcm.value.hour, 2, 'Việt Nam UTC+7 nên 09:00 = 02:00 UTC');

  assert.equal(core.convertTimeZone(
    { year: 2026, month: 13, day: 1, hour: 1 }, 'UTC', 'UTC'
  ).ok, false);
  assert.equal(core.zonedWallTimeToUtc({ year: 2026, month: 1, day: 1, hour: 0 }, 'Vùng/KhôngCó'), null);
});

test('08.5 bấm giờ: định dạng và tách vòng; 08.6 đếm ngược validate/clean', () => {
  assert.equal(core.formatDuration(3661500), '1:01:01.50');
  assert.equal(core.formatDuration(65000), '01:05.00');
  assert.deepEqual(core.lapSplits([1000, 2500, 3000]).map((l) => l.split), [1000, 1500, 500]);

  const cleaned = core.cleanCountdowns([
    { id: 'a', label: 'Thi', endsAt: 9999999999999 },
    { id: 'a', label: 'Trùng id', endsAt: 9999999999999 },
    { id: 'b', label: '', endsAt: 9999999999999 }
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(core.validateCountdown({ label: 'X', endsAt: 1000 }, 2000).ok, false);
  assert.equal(core.validateCountdown({ label: 'X', endsAt: 3000 }, 2000).ok, true);
  assert.equal(core.remainingMs({ endsAt: 5000 }, 2000), 3000);
  assert.equal(core.remainingMs({ endsAt: 1000 }, 2000), 0);
});

test('08.7 đếm từ/ký tự/emoji và thời gian đọc', () => {
  const stats = core.textStats('Xin chào thế giới 👨‍👩‍👧‍👦!');
  assert.equal(stats.words, 4, 'Xin chào thế giới + emoji không tính là từ chữ');
  assert.ok(stats.graphemes < stats.chars, 'emoji gia đình là một grapheme nhưng nhiều code point');
  assert.ok(stats.readingMinutes >= 1);
  assert.equal(core.countGraphemes('👨‍👩‍👧‍👦'), 1);
  assert.equal(core.countGraphemes('é'), 1, 'e + dấu tổ hợp là một grapheme');
});

test('08.8 làm sạch khoảng trắng và dòng trùng', () => {
  const cleaned = core.cleanTextWhitespace('  a   b  \n\n  c  ', {
    trimLines: true, collapseSpaces: true, removeEmptyLines: true
  });
  assert.equal(cleaned, 'a b\nc');
  assert.equal(core.dedupeLines('A\nB\na\nC\nB', { ignoreCase: true }), 'A\nB\nC');
  assert.equal(core.dedupeLines('x\nx\ny'), 'x\ny');
});

test('08.9 so sánh hai đoạn văn theo dòng', () => {
  const diff = core.diffLines('một\nhai\nba', 'một\nHAI\nba\nbốn');
  assert.deepEqual(diff.rows.map((r) => r.type + ':' + r.text),
    ['same:một', 'del:hai', 'add:HAI', 'same:ba', 'add:bốn']);
  assert.equal(diff.ok, true);
});

test('08.10 định dạng và kiểm tra JSON, lỗi JSON được báo rõ', () => {
  const formatted = core.formatJson('{"b":1,"a":{"d":4,"c":3}}', { sortKeys: true });
  assert.equal(formatted.ok, true);
  assert.equal(formatted.text, '{\n  "a": {\n    "c": 3,\n    "d": 4\n  },\n  "b": 1\n}');
  const bad = core.formatJson('{không phải json');
  assert.equal(bad.ok, false);
  assert.ok(bad.error.indexOf('JSON không hợp lệ') === 0);
});

test('08.11 tính kích thước ảnh đích vừa trong giới hạn', () => {
  assert.deepEqual(core.fitWithin(4000, 3000, 1000, 1000, false),
    { width: 1000, height: 750, scale: 0.25 });
  assert.equal(core.fitWithin(100, 50, 400, 400, false).width, 100, 'không phóng to khi không cho phép');
  assert.equal(core.fitWithin(100, 50, 400, 400, true).width, 400);
  assert.equal(core.fitWithin(0, 50, 400, 400, true), null);
});

test('08.12 chia 11 người thành 3 nhóm cân bằng, có hạt giống cố định', () => {
  const people = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
  const first = core.splitBalanced(people, 3, core.createSeededRandom(42));
  assert.equal(first.ok, true);
  assert.deepEqual(first.groups.map((g) => g.length), [4, 4, 3]);
  const flat = first.groups.flat().slice().sort();
  assert.deepEqual(flat, people.slice().sort());

  const second = core.splitBalanced(people, 3, core.createSeededRandom(42));
  assert.deepEqual(second.groups, first.groups, 'cùng hạt giống cho cùng kết quả');

  assert.equal(core.splitBalanced(people, 0).ok, false);
  assert.equal(core.splitBalanced(people, 12).ok, false);
  assert.deepEqual(core.parseNameList('An, Bình\nChi; An'), ['An', 'Bình', 'Chi']);
});

test('lịch sử máy tính: làm sạch, khử trùng và giữ tối đa 8 mục mới nhất', () => {
  assert.deepEqual(core.cleanCalcHistory(null), []);
  assert.deepEqual(core.cleanCalcHistory([{ expr: '  ', value: 1 }, { expr: '1+1', value: 'x' }, null]), []);
  let hist = [];
  for (let i = 1; i <= 10; i++) hist = core.pushCalcHistory(hist, { expr: i + '+' + i, value: i * 2, at: i });
  assert.equal(hist.length, 8);
  assert.equal(hist[0].expr, '10+10');
  hist = core.pushCalcHistory(hist, { expr: '10+10', value: 20, at: 99 });
  assert.equal(hist.length, 8);
  assert.equal(hist[0].at, 99);
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../ghi-chu/assets/js/core.js');

test('normalizeState lọc ghi chú hỏng và mặc định bộ lọc/n mục trống', () => {
  const state = core.normalizeState({
    notes: [
      { id: 'n1', title: 'Giải tích', subject: 'Toán', body: 'Nội dung', tags: 'ôn thi, khó, ÔN THI' },
      { id: 'n1', title: 'Trùng id', body: 'x' },
      { id: 'nx', title: '', body: '' },
      { id: 'n2', title: 'Vật lý', body: 'Dao động', tags: ['lý thuyết'] }
    ],
    savedFilters: [{ id: 'f1', name: 'Toán khó', subject: 'Toán', tag: 'khó' }],
    mistakes: [{ cardId: 'c1', count: 2, at: 123 }],
    cardSources: [{ cardId: 'c1', noteId: 'n1' }],
    draft: { noteId: 'n1', title: '', body: 'bản nháp', updatedAt: 999 }
  });
  assert.equal(state.notes.length, 2);
  assert.deepEqual(state.notes[0].tags, ['ôn thi', 'khó']);
  assert.equal(state.savedFilters[0].name, 'Toán khó');
  assert.equal(state.mistakes[0].count, 2);
  assert.equal(state.draft.body, 'bản nháp');
  assert.equal(core.normalizeState(null), null);
});

test('validateNoteInput và makeVersion giữ tối đa 20 phiên bản khi nội dung đổi', () => {
  assert.equal(core.validateNoteInput({ title: '', body: '' }).ok, false);
  const ok = core.validateNoteInput({ title: 'A', body: 'B', subject: 'Toán', tags: 'x, y' });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value.tags, ['x', 'y']);

  let versions = core.makeVersion({ body: 'v1', versions: [] }, 1000);
  versions = core.makeVersion({ body: 'v1', versions: versions }, 2000);
  assert.equal(versions.length, 1, 'nội dung không đổi thì không thêm phiên bản');
  for (let i = 2; i <= 25; i++) {
    versions = core.makeVersion({ body: 'v' + i, versions: versions }, 1000 + i);
  }
  assert.equal(versions.length, 20);
  assert.equal(versions[versions.length - 1].body, 'v25');
});

test('Markdown an toàn: HTML người dùng bị thoát, chỉ tập con được chuyển', () => {
  const html = core.renderMarkdownSafe([
    '# Tiêu đề',
    '',
    'Đoạn **đậm** và `code <x>` cùng <script>alert(1)</script>',
    '',
    '- một',
    '- hai [[n2|tới n2]]',
    '',
    '[xấu](javascript:alert(1)) và [tốt](https://example.com)',
    '',
    '```',
    'if (a < b) {}',
    '```'
  ].join('\n'));

  assert.ok(html.includes('<h1>Tiêu đề</h1>'));
  assert.ok(html.includes('<strong>đậm</strong>'));
  assert.ok(html.includes('<code>code &lt;x&gt;</code>'));
  assert.ok(!html.includes('<script>'), 'không thực thi/nhúng thẻ script của người dùng');
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('<li>một</li>'));
  assert.ok(html.includes('<a href="#note-n2" data-note-link="n2">tới n2</a>'));
  assert.ok(!html.includes('href="javascript:'), 'liên kết javascript: không thành thẻ a');
  assert.ok(html.includes('<a href="https://example.com"'));
  assert.ok(html.includes('<pre><code>if (a &lt; b) {}</code></pre>'));
});

test('tìm toàn văn không dấu, lọc theo môn/nhãn', () => {
  const notes = [
    { id: '1', title: 'Giải tích chương 3', subject: 'Toán', tags: ['ôn thi'], body: 'Nguyên hàm' },
    { id: '2', title: 'Dao động cơ', subject: 'Vật lý', tags: ['lý thuyết'], body: 'Con lắc' }
  ];
  assert.deepEqual(core.searchNotes(notes, 'giai tich').map((n) => n.id), ['1']);
  assert.deepEqual(core.searchNotes(notes, 'NGUYEN HAM').map((n) => n.id), ['1']);
  assert.deepEqual(core.filterNotes(notes, { subject: 'Vật lý' }).map((n) => n.id), ['2']);
  assert.deepEqual(core.filterNotes(notes, { tag: 'On Thi' }).map((n) => n.id), ['1']);
  assert.deepEqual(core.subjectsOf(notes), ['Toán', 'Vật lý']);
});

test('liên kết hai chiều theo ID thay vì tiêu đề', () => {
  const notes = [
    { id: 'a', title: 'A', body: 'Xem [[b]] và [[c|thư C]]' },
    { id: 'b', title: 'B', body: 'không liên kết' },
    { id: 'c', title: 'C', body: 'Quay lại [[a]]' }
  ];
  assert.deepEqual(core.extractLinks(notes[0].body), ['b', 'c']);
  assert.deepEqual(core.backlinks(notes, 'a').map((n) => n.id), ['c']);
  assert.deepEqual(core.backlinks(notes, 'b').map((n) => n.id), ['a']);
});

test('thẻ điền khuyết: tách đáp án và dựng HTML an toàn', () => {
  const parsed = core.parseCloze('Thủ đô của Việt Nam là {{Hà Nội}}.');
  assert.equal(parsed.front, 'Thủ đô của Việt Nam là ….');
  assert.deepEqual(parsed.answers, ['Hà Nội']);
  assert.equal(parsed.back, 'Hà Nội');
  assert.ok(core.clozeToHtml('a {{<b>x</b>}} b').includes('<mark>…</mark>'));
  assert.ok(!core.clozeToHtml('a {{<b>x</b>}} b').includes('<b>x</b>'));
  assert.equal(core.parseCloze('không có chỗ trống'), null);
});

test('CSV: dấu phẩy trong ngoặc kép, xuống dòng trong trường, header tiếng Việt', () => {
  const csv = 'Mặt trước,Mặt sau,Bộ thẻ\r\n"a, b","dòng một\ndòng hai","Chung"\r\n"Câu hỏi?","Đáp án ""đúng""","Anh"';
  const parsed = core.parseCsv(csv);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.rows.length, 3);
  const mapped = core.csvToCardInputs(parsed.rows);
  assert.equal(mapped.errors.length, 0);
  assert.deepEqual(mapped.inputs[0], { front: 'a, b', back: 'dòng một\ndòng hai', deck: 'Chung' });
  assert.equal(mapped.inputs[1].back, 'Đáp án "đúng"');

  const noHeader = core.csvToCardInputs([['Q1', 'A1'], ['Q2', '']]);
  assert.equal(noHeader.inputs.length, 1);
  assert.equal(noHeader.errors[0].row, 2);

  assert.equal(core.parseCsv('"chưa đóng').ok, false);
});

test('CSV phát hiện trùng với thẻ sẵn có và trùng trong tệp (không phân biệt dấu)', () => {
  const inputs = [
    { front: 'Go quá khứ?', back: 'went', deck: 'Anh' },
    { front: 'go qua khu?', back: 'went', deck: 'Anh' },
    { front: 'Mới?', back: 'Ừ', deck: 'Chung' },
    { front: 'Mới?', back: 'Trùng', deck: 'Chung' }
  ];
  const result = core.findDuplicates(inputs, ['Gò quá khứ?'.replace('ò', 'o')]);
  assert.equal(result.fresh.length, 1);
  assert.equal(result.fresh[0].front, 'Mới?');
  assert.equal(result.duplicates.length, 3);
});

test('thi thử chấm điểm và danh sách câu hay sai cập nhật theo kết quả', () => {
  assert.deepEqual(
    core.scoreQuiz([{ correct: true }, { correct: false }, { correct: true }]),
    { total: 3, correct: 2, pct: 67 }
  );
  let mistakes = core.applyQuizResults([], [
    { cardId: 'a', correct: false },
    { cardId: 'b', correct: true }
  ], 1000);
  assert.deepEqual(mistakes, [{ cardId: 'a', count: 1, at: 1000 }]);

  mistakes = core.applyQuizResults(mistakes, [
    { cardId: 'a', correct: false },
    { cardId: 'c', correct: false }
  ], 2000);
  assert.equal(mistakes.find((m) => m.cardId === 'a').count, 2);

  mistakes = core.applyQuizResults(mistakes, [{ cardId: 'a', correct: true }], 3000);
  assert.ok(!mistakes.some((m) => m.cardId === 'a'), 'làm đúng khi luyện lại thì ra khỏi danh sách sai');
  assert.ok(mistakes.some((m) => m.cardId === 'c'));
});

test('HTML độc hại trong CSV vẫn chỉ là văn bản khi tạo thẻ', () => {
  const mapped = core.csvToCardInputs([['<img onerror=alert(1)>', '<b>đáp</b>']]);
  assert.equal(mapped.inputs[0].front, '<img onerror=alert(1)>');
  const html = core.renderMarkdownSafe(mapped.inputs[0].front);
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img'));
});

test('wordCount đếm từ theo khoảng trắng và ký tự theo điểm mã Unicode', () => {
  assert.deepEqual(core.wordCount(''), { words: 0, chars: 0 });
  assert.deepEqual(core.wordCount('  một   hai\nba  '), { words: 3, chars: 16 });
  assert.deepEqual(core.wordCount('Xin chào thế giới'), { words: 4, chars: 17 });
  assert.deepEqual(core.wordCount(null), { words: 0, chars: 0 });
});

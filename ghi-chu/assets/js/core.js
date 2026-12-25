/*
 * Ghi Chú — core.js
 * Logic thuần (không phụ thuộc DOM): mô hình ghi chú theo môn, Markdown
 * thuộc tập con an toàn (HTML của người dùng luôn được thoát ký tự),
 * tìm toàn văn không dấu, phiên bản, liên kết [[id]] hai chiều, nhập thẻ
 * CSV, thẻ điền khuyết và chấm điểm thi thử. Lịch ôn dùng TheNhoCore
 * ở app.js; tệp này không tự sửa lịch ôn khi thi thử.
 * Dùng được ở trình duyệt (window.GhiChuCore) và Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GhiChuCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TITLE_MAX = 120;
  var BODY_MAX = 20000;
  var SUBJECT_MAX = 40;
  var TAG_MAX = 24;
  var TAGS_MAX = 8;
  var VERSIONS_MAX = 20;
  var FILTER_NAME_MAX = 60;
  var MAX_NOTES = 500;

  /* ---------- Tiện ích ---------- */

  function cleanText(v) { return typeof v === 'string' ? v.trim() : ''; }

  /** Bỏ dấu tiếng Việt để tìm kiếm: "Giải tích" -> "giai tich". */
  function foldText(s) {
    return String(s === undefined || s === null ? '' : s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function escapeHtml(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function todayString(now) {
    var d = now instanceof Date ? now : new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function cleanTags(raw) {
    var list = [];
    if (Array.isArray(raw)) list = raw;
    else if (typeof raw === 'string') list = raw.split(',');
    var out = [];
    var seen = {};
    list.forEach(function (t) {
      var tag = cleanText(typeof t === 'string' ? t : '');
      if (!tag || tag.length > TAG_MAX) return;
      var key = foldText(tag);
      if (seen[key]) return;
      seen[key] = true;
      out.push(tag);
    });
    return out.slice(0, TAGS_MAX);
  }

  /* ---------- Mô hình ghi chú ---------- */

  function cleanVersion(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var at = Number(raw.at);
    return {
      at: isFinite(at) && at > 0 ? at : 0,
      body: typeof raw.body === 'string' ? raw.body.slice(0, BODY_MAX) : ''
    };
  }

  function cleanVersions(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.forEach(function (v) {
      var c = cleanVersion(v);
      if (c) out.push(c);
    });
    return out.slice(-VERSIONS_MAX);
  }

  function cleanNote(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var title = cleanText(raw.title).slice(0, TITLE_MAX);
    var body = typeof raw.body === 'string' ? raw.body.slice(0, BODY_MAX) : '';
    if (!title && !body.trim()) return null;
    var subject = cleanText(raw.subject);
    if (subject.length > SUBJECT_MAX) subject = subject.slice(0, SUBJECT_MAX);
    var createdAt = Number(raw.createdAt);
    var updatedAt = Number(raw.updatedAt);
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      title: title || 'Ghi chú chưa đặt tên',
      subject: subject,
      body: body,
      tags: cleanTags(raw.tags),
      createdAt: isFinite(createdAt) && createdAt > 0 ? createdAt : 0,
      updatedAt: isFinite(updatedAt) && updatedAt > 0 ? updatedAt : 0,
      versions: cleanVersions(raw.versions)
    };
  }

  function cleanNotes(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, MAX_NOTES).forEach(function (raw) {
      var n = cleanNote(raw);
      if (!n) return;
      if (n.id && seen[n.id]) return;
      if (n.id) seen[n.id] = true;
      out.push(n);
    });
    return out;
  }

  function validateNoteInput(input) {
    input = input || {};
    var errors = {};
    var title = cleanText(input.title);
    var body = typeof input.body === 'string' ? input.body : '';
    if (title.length > TITLE_MAX) errors.title = 'Tiêu đề tối đa 120 ký tự.';
    if (body.length > BODY_MAX) errors.body = 'Nội dung tối đa 20000 ký tự.';
    if (!title && !body.trim()) errors.title = errors.title || 'Hãy nhập tiêu đề hoặc nội dung ghi chú.';
    var subject = cleanText(input.subject);
    if (subject.length > SUBJECT_MAX) errors.subject = 'Tên môn tối đa 40 ký tự.';
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? {
        title: title || 'Ghi chú chưa đặt tên',
        body: body,
        subject: subject,
        tags: cleanTags(input.tags)
      } : null
    };
  }

  /** Thêm một phiên bản cũ khi nội dung thay đổi (giữ tối đa VERSIONS_MAX bản mới nhất). */
  function makeVersion(note, at) {
    var versions = cleanVersions(note && note.versions);
    var body = note && typeof note.body === 'string' ? note.body : '';
    var last = versions[versions.length - 1];
    if (last && last.body === body) return versions;
    versions.push({ at: isFinite(Number(at)) && Number(at) > 0 ? Number(at) : 0, body: body });
    return versions.slice(-VERSIONS_MAX);
  }

  function cleanSavedFilters(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.slice(0, 20).forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      var name = cleanText(raw.name).slice(0, FILTER_NAME_MAX);
      if (!name) return;
      out.push({
        id: typeof raw.id === 'string' ? raw.id : '',
        name: name,
        query: cleanText(raw.query).slice(0, 120),
        subject: cleanText(raw.subject).slice(0, SUBJECT_MAX),
        tag: cleanText(raw.tag).slice(0, TAG_MAX)
      });
    });
    return out;
  }

  function validateSavedFilter(input) {
    input = input || {};
    var errors = {};
    var name = cleanText(input.name);
    if (!name) errors.name = 'Hãy nhập tên bộ lọc cần lưu.';
    else if (name.length > FILTER_NAME_MAX) errors.name = 'Tên bộ lọc tối đa 60 ký tự.';
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? {
        name: name,
        query: cleanText(input.query).slice(0, 120),
        subject: cleanText(input.subject).slice(0, SUBJECT_MAX),
        tag: cleanText(input.tag).slice(0, TAG_MAX)
      } : null
    };
  }

  function cleanMistakes(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 500).forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      if (typeof raw.cardId !== 'string' || !raw.cardId || seen[raw.cardId]) return;
      var count = Number(raw.count);
      var at = Number(raw.at);
      seen[raw.cardId] = true;
      out.push({
        cardId: raw.cardId,
        count: isFinite(count) && count >= 1 ? Math.floor(count) : 1,
        at: isFinite(at) && at > 0 ? at : 0
      });
    });
    return out;
  }

  function cleanCardSources(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 1000).forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      if (typeof raw.cardId !== 'string' || !raw.cardId) return;
      if (typeof raw.noteId !== 'string' || !raw.noteId) return;
      if (seen[raw.cardId]) return;
      seen[raw.cardId] = true;
      out.push({ cardId: raw.cardId, noteId: raw.noteId });
    });
    return out;
  }

  function cleanDraft(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var body = typeof raw.body === 'string' ? raw.body.slice(0, BODY_MAX) : '';
    var title = cleanText(raw.title).slice(0, TITLE_MAX);
    if (!title && !body.trim()) return null;
    var at = Number(raw.updatedAt);
    return {
      noteId: typeof raw.noteId === 'string' && raw.noteId ? raw.noteId : null,
      title: title,
      subject: cleanText(raw.subject).slice(0, SUBJECT_MAX),
      tags: cleanTags(raw.tags),
      body: body,
      updatedAt: isFinite(at) && at > 0 ? at : 0
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    return {
      notes: cleanNotes(raw.notes),
      savedFilters: cleanSavedFilters(raw.savedFilters),
      mistakes: cleanMistakes(raw.mistakes),
      cardSources: cleanCardSources(raw.cardSources),
      draft: cleanDraft(raw.draft)
    };
  }

  /* ---------- Tìm kiếm & lọc (không dấu) ---------- */

  function noteSearchText(note) {
    return foldText((note.title || '') + ' ' + (note.subject || '') + ' ' +
      (note.tags || []).join(' ') + ' ' + (note.body || ''));
  }

  function searchNotes(notes, query) {
    var q = foldText(query).trim();
    var list = Array.isArray(notes) ? notes : [];
    if (!q) return list.slice();
    return list.filter(function (n) { return noteSearchText(n).indexOf(q) !== -1; });
  }

  function filterNotes(notes, filter) {
    filter = filter || {};
    var out = searchNotes(notes, filter.query || '');
    if (filter.subject) {
      out = out.filter(function (n) { return n.subject === filter.subject; });
    }
    if (filter.tag) {
      var tagKey = foldText(filter.tag);
      out = out.filter(function (n) {
        return (n.tags || []).some(function (t) { return foldText(t) === tagKey; });
      });
    }
    return out;
  }

  function subjectsOf(notes) {
    var seen = {};
    var out = [];
    (Array.isArray(notes) ? notes : []).forEach(function (n) {
      var s = n.subject || '';
      if (!s || seen[s]) return;
      seen[s] = true;
      out.push(s);
    });
    out.sort(function (a, b) { return a.localeCompare(b, 'vi'); });
    return out;
  }

  /* ---------- Liên kết hai chiều [[id]] ---------- */

  function extractLinks(body) {
    var out = [];
    var seen = {};
    var re = /\[\[([A-Za-z0-9_-]+)(?:\|[^\]]*)?\]\]/g;
    var m;
    var text = typeof body === 'string' ? body : '';
    while ((m = re.exec(text)) !== null) {
      if (!seen[m[1]]) {
        seen[m[1]] = true;
        out.push(m[1]);
      }
    }
    return out;
  }

  function backlinks(notes, noteId) {
    return (Array.isArray(notes) ? notes : []).filter(function (n) {
      return n.id !== noteId && extractLinks(n.body).indexOf(noteId) !== -1;
    });
  }

  /* ---------- Markdown tập con an toàn ---------- */

  function formatInline(escaped) {
    var codeSpans = [];
    var text = escaped.replace(/`([^`]+)`/g, function (match, code) {
      codeSpans.push('<code>' + code + '</code>');
      return ' ' + (codeSpans.length - 1) + ' ';
    });
    text = text.replace(/\[\[([A-Za-z0-9_-]+)(?:\|([^\]]+))?\]\]/g, function (match, id, label) {
      return '<a href="#note-' + id + '" data-note-link="' + id + '">' + (label || id) + '</a>';
    });
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (match, label, url) {
      var href = String(url).trim();
      if (/^https?:\/\//i.test(href) || href.indexOf('#note-') === 0 || href.charAt(0) === '#') {
        return '<a href="' + href.replace(/"/g, '&quot;') + '" rel="noopener noreferrer">' + label + '</a>';
      }
      return match;
    });
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    text = text.replace(/ (\d+) /g, function (match, idx) {
      return codeSpans[Number(idx)] || match;
    });
    return text;
  }

  function isBlockStart(line) {
    return /^```/.test(line) || /^#{1,3}\s+/.test(line) || /^---+\s*$/.test(line) ||
      /^>\s?/.test(line) || /^\s*[-*]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line);
  }

  /** Dựng HTML từ Markdown thuộc tập con; HTML người dùng luôn bị thoát ký tự. */
  function renderMarkdownSafe(body) {
    var lines = String(body === undefined || body === null ? '' : body).split(/\r\n|\r|\n/);
    var html = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (/^```/.test(line)) {
        var code = [];
        i += 1;
        while (i < lines.length && !/^```/.test(lines[i])) {
          code.push(lines[i]);
          i += 1;
        }
        i += 1;
        html.push('<pre><code>' + escapeHtml(code.join('\n')) + '</code></pre>');
        continue;
      }
      if (!line.trim()) {
        i += 1;
        continue;
      }
      var heading = /^(#{1,3})\s+(.+)$/.exec(line);
      if (heading) {
        var level = heading[1].length;
        html.push('<h' + level + '>' + formatInline(escapeHtml(heading[2])) + '</h' + level + '>');
        i += 1;
        continue;
      }
      if (/^---+\s*$/.test(line)) {
        html.push('<hr>');
        i += 1;
        continue;
      }
      if (/^>\s?/.test(line)) {
        var quote = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^>\s?/, ''));
          i += 1;
        }
        html.push('<blockquote>' + formatInline(escapeHtml(quote.join(' '))) + '</blockquote>');
        continue;
      }
      if (/^\s*[-*]\s+/.test(line)) {
        var items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          items.push('<li>' + formatInline(escapeHtml(lines[i].replace(/^\s*[-*]\s+/, ''))) + '</li>');
          i += 1;
        }
        html.push('<ul>' + items.join('') + '</ul>');
        continue;
      }
      if (/^\s*\d+[.)]\s+/.test(line)) {
        var ordered = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          ordered.push('<li>' + formatInline(escapeHtml(lines[i].replace(/^\s*\d+[.)]\s+/, ''))) + '</li>');
          i += 1;
        }
        html.push('<ol>' + ordered.join('') + '</ol>');
        continue;
      }
      var para = [];
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
        para.push(lines[i].trim());
        i += 1;
      }
      html.push('<p>' + formatInline(escapeHtml(para.join(' '))) + '</p>');
    }
    return html.join('\n');
  }

  /* ---------- Thẻ điền khuyết ---------- */

  function parseCloze(text) {
    var source = typeof text === 'string' ? text : '';
    var answers = [];
    var re = /\{\{(.+?)\}\}/g;
    var m;
    while ((m = re.exec(source)) !== null) {
      var answer = m[1].trim();
      if (answer) answers.push(answer);
    }
    if (!answers.length) return null;
    return {
      front: source.replace(/\{\{.+?\}\}/g, '…'),
      answers: answers,
      back: answers.join(' / ')
    };
  }

  function clozeToHtml(text) {
    var parsed = parseCloze(text);
    var front = parsed ? parsed.front : String(text || '');
    return escapeHtml(front).replace(/…/g, '<mark>…</mark>');
  }

  /* ---------- CSV nhập thẻ ---------- */

  function parseCsv(text) {
    var source = String(text === undefined || text === null ? '' : text);
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    for (var i = 0; i < source.length; i++) {
      var ch = source.charAt(i);
      if (inQuotes) {
        if (ch === '"') {
          if (source.charAt(i + 1) === '"') {
            field += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"' && field === '') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        field = '';
        rows.push(row);
        row = [];
      } else if (ch === '\r') {
        if (source.charAt(i + 1) !== '\n') {
          row.push(field);
          field = '';
          rows.push(row);
          row = [];
        }
      } else {
        field += ch;
      }
    }
    if (inQuotes) return { ok: false, error: 'CSV có dấu ngoặc kép chưa đóng.', rows: [] };
    if (field !== '' || row.length) {
      row.push(field);
      rows.push(row);
    }
    return { ok: true, error: null, rows: rows };
  }

  var CSV_FRONT_HEADERS = ['front', 'mat truoc', 'cau hoi', 'question'];
  var CSV_BACK_HEADERS = ['back', 'mat sau', 'dap an', 'answer'];
  var CSV_DECK_HEADERS = ['deck', 'bo the'];

  function csvToCardInputs(rows) {
    var list = Array.isArray(rows) ? rows : [];
    var start = 0;
    var frontIdx = 0;
    var backIdx = 1;
    var deckIdx = 2;
    if (list.length) {
      var head = list[0].map(function (c) { return foldText(c).trim(); });
      var hf = -1;
      var hb = -1;
      var hd = -1;
      head.forEach(function (h, idx) {
        if (CSV_FRONT_HEADERS.indexOf(h) !== -1) hf = idx;
        if (CSV_BACK_HEADERS.indexOf(h) !== -1) hb = idx;
        if (CSV_DECK_HEADERS.indexOf(h) !== -1) hd = idx;
      });
      if (hf !== -1 && hb !== -1) {
        frontIdx = hf;
        backIdx = hb;
        deckIdx = hd;
        start = 1;
      }
    }
    var inputs = [];
    var errors = [];
    for (var i = start; i < list.length; i++) {
      var r = list[i] || [];
      var blank = r.every(function (c) { return String(c || '').trim() === ''; });
      if (blank) continue;
      var front = String(r[frontIdx] || '').trim();
      var back = String(r[backIdx] || '').trim();
      var deck = deckIdx >= 0 ? String(r[deckIdx] || '').trim() : '';
      if (!front || !back) {
        errors.push({ row: i + 1, message: 'Thiếu mặt trước hoặc mặt sau.' });
        continue;
      }
      inputs.push({ front: front, back: back, deck: deck || 'Chung' });
    }
    return { inputs: inputs, errors: errors };
  }

  function findDuplicates(inputs, existingFronts) {
    var seen = {};
    (existingFronts || []).forEach(function (f) {
      var key = foldText(String(f || '')).trim();
      if (key) seen[key] = 'đã có trong Thẻ Nhớ';
    });
    var fresh = [];
    var duplicates = [];
    (inputs || []).forEach(function (input) {
      var key = foldText(input.front || '').trim();
      if (seen[key]) {
        duplicates.push({
          front: input.front, back: input.back, deck: input.deck, reason: seen[key]
        });
      } else {
        seen[key] = 'trùng trong tệp nhập';
        fresh.push(input);
      }
    });
    return { fresh: fresh, duplicates: duplicates };
  }

  /* ---------- Thi thử & câu hay sai ---------- */

  function scoreQuiz(results) {
    var list = Array.isArray(results) ? results : [];
    var correct = list.filter(function (r) { return r && r.correct === true; }).length;
    return {
      total: list.length,
      correct: correct,
      pct: list.length ? Math.round((correct / list.length) * 100) : 0
    };
  }

  function applyQuizResults(mistakes, results, at) {
    var map = {};
    var order = [];
    cleanMistakes(mistakes).forEach(function (m) {
      map[m.cardId] = { cardId: m.cardId, count: m.count, at: m.at };
      order.push(m.cardId);
    });
    (Array.isArray(results) ? results : []).forEach(function (r) {
      if (!r || typeof r.cardId !== 'string' || !r.cardId) return;
      if (r.correct === true) {
        delete map[r.cardId];
      } else if (map[r.cardId]) {
        map[r.cardId].count += 1;
        map[r.cardId].at = isFinite(Number(at)) ? Number(at) : 0;
      } else {
        map[r.cardId] = {
          cardId: r.cardId,
          count: 1,
          at: isFinite(Number(at)) ? Number(at) : 0
        };
        order.push(r.cardId);
      }
    });
    return order.filter(function (id) { return !!map[id]; }).map(function (id) { return map[id]; });
  }

  return {
    VERSION: '1.0.0',
    TITLE_MAX: TITLE_MAX,
    BODY_MAX: BODY_MAX,
    SUBJECT_MAX: SUBJECT_MAX,
    TAG_MAX: TAG_MAX,
    foldText: foldText,
    escapeHtml: escapeHtml,
    todayString: todayString,
    cleanTags: cleanTags,
    cleanNote: cleanNote,
    cleanNotes: cleanNotes,
    validateNoteInput: validateNoteInput,
    makeVersion: makeVersion,
    cleanSavedFilters: cleanSavedFilters,
    validateSavedFilter: validateSavedFilter,
    cleanMistakes: cleanMistakes,
    cleanCardSources: cleanCardSources,
    cleanDraft: cleanDraft,
    normalizeState: normalizeState,
    searchNotes: searchNotes,
    filterNotes: filterNotes,
    subjectsOf: subjectsOf,
    extractLinks: extractLinks,
    backlinks: backlinks,
    renderMarkdownSafe: renderMarkdownSafe,
    parseCloze: parseCloze,
    clozeToHtml: clozeToHtml,
    parseCsv: parseCsv,
    csvToCardInputs: csvToCardInputs,
    findDuplicates: findDuplicates,
    scoreQuiz: scoreQuiz,
    applyQuizResults: applyQuizResults,
    wordCount: function (text) {
      var t = String(text == null ? '' : text);
      var trimmed = t.trim();
      return {
        words: trimmed ? trimmed.split(/\s+/u).length : 0,
        chars: Array.from(t).length
      };
    }
  };
});

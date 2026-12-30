/*
 * Ghi Chú — app.js
 * Sổ ghi chú theo môn: soạn Markdown tập con an toàn, tự lưu bản nháp,
 * lịch sử phiên bản, liên kết hai chiều bằng ID, tạo thẻ vào Thẻ Nhớ
 * (dùng TheNhoCore cho validateCard/createCard), nhập CSV có xem trước,
 * thi thử tự chấm — thi thử không sửa lịch ôn ở Thẻ Nhớ.
 */
(function () {
  'use strict';

  var core = window.GhiChuCore;
  var theCore = window.TheNhoCore;
  if (!core) return;

  var STORAGE_KEY = 'ghi-chu/v1';
  var THE_NHO_KEY = 'the-nho/v1';
  var idSeq = 0;
  var announceTimer = null;
  var autosaveTimer = null;
  var csvPending = null;
  var quiz = null;

  var state = null;
  var ui = {};
  var currentId = null;

  function byId(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeId() {
    idSeq += 1;
    return 'g' + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function announce(message) {
    if (!ui.srStatus) return;
    window.clearTimeout(announceTimer);
    ui.srStatus.textContent = '';
    announceTimer = window.setTimeout(function () { ui.srStatus.textContent = message; }, 30);
  }

  function fmtTime(ts) {
    var d = new Date(ts || Date.now());
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + ' ' +
      p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  /* ---------- Trạng thái & lưu trữ ---------- */

  function sampleState() {
    var now = Date.now();
    return {
      notes: [
        {
          id: 'note-toan', title: 'Nguyên hàm cơ bản', subject: 'Toán',
          body: '# Nguyên hàm\n\nNguyên hàm của $1/x$ là $\\ln|x|$. Xem thêm [[note-ly]] để so sánh dao động.\n\n- Công thức: ∫x^n dx = x^(n+1)/(n+1)\n- Kiểm tra bằng cách đạo hàm lại',
          tags: ['ôn thi'], createdAt: now, updatedAt: now, versions: []
        },
        {
          id: 'note-ly', title: 'Dao động con lắc', subject: 'Vật lý',
          body: 'Chu kỳ con lắc đơn: **T = 2π√(l/g)**.\n\nGhi chú nguồn xem [[note-toan|Toán]].',
          tags: ['lý thuyết'], createdAt: now, updatedAt: now, versions: []
        }
      ],
      savedFilters: [],
      mistakes: [],
      cardSources: [],
      draft: null,
      isSample: true
    };
  }

  function emptyState() {
    return {
      notes: [], savedFilters: [], mistakes: [], cardSources: [], draft: null, isSample: false
    };
  }

  function assignIds(items, fields) {
    var used = {};
    return items.map(function (item) {
      var copy = {};
      Object.keys(item).forEach(function (k) { copy[k] = item[k]; });
      if (typeof copy.id !== 'string' || !copy.id || used[copy.id]) copy.id = makeId();
      used[copy.id] = true;
      if (fields) fields.forEach(function (f) { if (copy[f] === undefined) copy[f] = f === 'body' ? '' : null; });
      return copy;
    });
  }

  function loadInitialState() {
    var raw = null;
    try { raw = window.localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    if (raw) {
      var parsed = null;
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
      var norm = parsed ? core.normalizeState(parsed) : null;
      if (norm) {
        return {
          notes: assignIds(norm.notes),
          savedFilters: assignIds(norm.savedFilters),
          mistakes: norm.mistakes,
          cardSources: norm.cardSources,
          draft: norm.draft,
          isSample: parsed.isSample === true
        };
      }
    }
    return sampleState();
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        notes: state.notes,
        savedFilters: state.savedFilters || [],
        mistakes: state.mistakes || [],
        cardSources: state.cardSources || [],
        draft: state.draft || null,
        isSample: state.isSample === true
      }));
      if (ui.storageWarning) ui.storageWarning.hidden = true;
    } catch (e) {
      if (ui.storageWarning) ui.storageWarning.hidden = false;
    }
  }

  function markEdited() {
    state.isSample = false;
    saveState();
  }

  function findNote(id) {
    for (var i = 0; i < state.notes.length; i++) {
      if (state.notes[i].id === id) return state.notes[i];
    }
    return null;
  }

  /* ---------- Bộ lọc & danh sách ---------- */

  function currentFilter() {
    return {
      query: ui.noteSearch.value,
      subject: ui.filterSubject.value,
      tag: ui.filterTag.value
    };
  }

  function fillFilterOptions() {
    var subjects = core.subjectsOf(state.notes);
    var prevSubject = ui.filterSubject.value;
    ui.filterSubject.textContent = '';
    var allS = el('option', '', 'Tất cả môn');
    allS.value = '';
    ui.filterSubject.appendChild(allS);
    subjects.forEach(function (s) {
      var o = el('option', '', s);
      o.value = s;
      ui.filterSubject.appendChild(o);
    });
    ui.filterSubject.value = subjects.indexOf(prevSubject) !== -1 ? prevSubject : '';

    var tagSeen = {};
    var tags = [];
    state.notes.forEach(function (n) {
      (n.tags || []).forEach(function (t) {
        var key = core.foldText(t);
        if (!tagSeen[key]) {
          tagSeen[key] = true;
          tags.push(t);
        }
      });
    });
    tags.sort(function (a, b) { return a.localeCompare(b, 'vi'); });
    var prevTag = ui.filterTag.value;
    ui.filterTag.textContent = '';
    var allT = el('option', '', 'Mọi nhãn');
    allT.value = '';
    ui.filterTag.appendChild(allT);
    tags.forEach(function (t) {
      var o = el('option', '', t);
      o.value = t;
      ui.filterTag.appendChild(o);
    });
    ui.filterTag.value = tags.indexOf(prevTag) !== -1 ? prevTag : '';

    var prevSaved = ui.savedFilterSelect.value;
    ui.savedFilterSelect.textContent = '';
    var noneOpt = el('option', '', 'Chọn bộ lọc…');
    noneOpt.value = '';
    ui.savedFilterSelect.appendChild(noneOpt);
    (state.savedFilters || []).forEach(function (f) {
      var o = el('option', '', f.name);
      o.value = f.id;
      ui.savedFilterSelect.appendChild(o);
    });
    var stillSaved = (state.savedFilters || []).some(function (f) { return f.id === prevSaved; });
    if (stillSaved) ui.savedFilterSelect.value = prevSaved;

    ui.subjectOptions.textContent = '';
    subjects.forEach(function (s) {
      var opt = document.createElement('option');
      opt.value = s;
      ui.subjectOptions.appendChild(opt);
    });
  }

  function renderNoteList() {
    fillFilterOptions();
    var filtered = core.filterNotes(state.notes, currentFilter());
    ui.noteList.textContent = '';
    var groups = {};
    var order = [];
    filtered.forEach(function (n) {
      var key = n.subject || '';
      if (!groups[key]) {
        groups[key] = [];
        order.push(key);
      }
      groups[key].push(n);
    });
    order.sort(function (a, b) {
      if (a === '') return 1;
      if (b === '') return -1;
      return a.localeCompare(b, 'vi');
    });
    order.forEach(function (key) {
      ui.noteList.appendChild(el('li', 'subject-head', key ? 'Môn ' + key : 'Chưa phân môn'));
      groups[key].forEach(function (n) {
        var li = el('li', '');
        var btn = el('button', 'note-item' + (n.id === currentId ? ' is-active' : ''));
        btn.type = 'button';
        btn.dataset.noteId = n.id;
        btn.appendChild(el('span', 'note-item__title', n.title));
        var meta = [];
        if (n.tags && n.tags.length) meta.push(n.tags.join(', '));
        if (n.updatedAt) meta.push('Cập nhật ' + fmtTime(n.updatedAt));
        btn.appendChild(el('span', 'note-item__meta', meta.join(' · ') || 'Chưa có nhãn'));
        btn.addEventListener('click', function () { selectNote(n.id, true); });
        li.appendChild(btn);
        ui.noteList.appendChild(li);
      });
    });
    ui.noteEmpty.hidden = filtered.length > 0;
    ui.noteEmpty.textContent = state.notes.length
      ? 'Không có ghi chú nào khớp bộ lọc hiện tại.'
      : 'Chưa có ghi chú nào. Viết ghi chú đầu tiên ở khung bên phải.';
  }

  /* ---------- Soạn thảo, bản nháp, phiên bản ---------- */

  function editorValues() {
    return {
      noteId: currentId,
      title: ui.noteTitle.value,
      subject: ui.noteSubject.value,
      tags: ui.noteTags.value,
      body: ui.noteBody.value,
      updatedAt: Date.now()
    };
  }

  function sameAsNote(note, values) {
    if (!note) return false;
    return note.title === values.title.trim() || (!values.title.trim() && note.title === 'Ghi chú chưa đặt tên') &&
      note.subject === values.subject.trim() &&
      note.body === values.body &&
      (note.tags || []).join(',') === core.cleanTags(values.tags).join(',');
  }

  function flushDraft() {
    var values = editorValues();
    var note = currentId ? findNote(currentId) : null;
    var hasContent = values.title.trim() || values.body.trim();
    if (!hasContent) {
      if (state.draft && state.draft.noteId === currentId) {
        state.draft = null;
        saveState();
      }
      return;
    }
    if (note && sameAsNote(note, values)) return;
    state.draft = values;
    saveState();
    ui.autosaveStatus.textContent = 'Đã lưu bản nháp lúc ' + fmtTime(values.updatedAt) + '.';
  }

  function scheduleAutosave() {
    updateWordCount();
    window.clearTimeout(autosaveTimer);
    autosaveTimer = window.setTimeout(flushDraft, 600);
  }

  function updateWordCount() {
    if (!ui.noteWordcount || !ui.noteBody) return;
    var wc = core.wordCount(ui.noteBody.value);
    ui.noteWordcount.textContent = wc.words + ' từ · ' + wc.chars + ' ký tự';
  }

  function setTab(preview) {
    ui.tabEdit.classList.toggle('is-active', !preview);
    ui.tabPreview.classList.toggle('is-active', preview);
    ui.tabEdit.setAttribute('aria-selected', preview ? 'false' : 'true');
    ui.tabPreview.setAttribute('aria-selected', preview ? 'true' : 'false');
    ui.panelEdit.hidden = preview;
    ui.notePreview.hidden = !preview;
    if (preview) {
      ui.notePreview.innerHTML = core.renderMarkdownSafe(ui.noteBody.value) ||
        '<p class="list-empty">Nội dung còn trống.</p>';
    }
  }

  function renderLinksPanel() {
    var linksList = ui.noteLinks;
    var backList = ui.noteBacklinks;
    linksList.textContent = '';
    backList.textContent = '';
    var ids = core.extractLinks(ui.noteBody.value);
    if (!ids.length) {
      linksList.appendChild(el('li', 'list-empty', 'Chưa có liên kết [[mã]] nào.'));
    }
    ids.forEach(function (id) {
      var target = findNote(id);
      var li = el('li', '');
      var btn = el('button', 'btn btn--small btn--ghost',
        target ? target.title : 'Ghi chú đã xóa (' + id + ')');
      btn.type = 'button';
      btn.addEventListener('click', function () { selectNote(id, true); });
      li.appendChild(btn);
      linksList.appendChild(li);
    });
    var backs = currentId ? core.backlinks(state.notes, currentId) : [];
    if (!backs.length) {
      backList.appendChild(el('li', 'list-empty', 'Chưa có ghi chú nào trỏ tới đây.'));
    }
    backs.forEach(function (n) {
      var li = el('li', '');
      var btn = el('button', 'btn btn--small btn--ghost', n.title);
      btn.type = 'button';
      btn.addEventListener('click', function () { selectNote(n.id, true); });
      li.appendChild(btn);
      backList.appendChild(li);
    });
  }

  function renderVersions() {
    var list = ui.versionList;
    list.textContent = '';
    var note = currentId ? findNote(currentId) : null;
    var versions = note ? note.versions || [] : [];
    versions.slice().reverse().forEach(function (v, revIdx) {
      var idx = versions.length - 1 - revIdx;
      var li = el('li', '');
      li.appendChild(el('span', '', 'Bản lúc ' + (v.at ? fmtTime(v.at) : 'không rõ thời gian') +
        ' · ' + v.body.length + ' ký tự'));
      var btn = el('button', 'btn btn--small btn--ghost', 'Khôi phục');
      btn.type = 'button';
      btn.dataset.action = 'restore-version';
      btn.dataset.index = String(idx);
      btn.setAttribute('aria-label', 'Nạp phiên bản lúc ' + (v.at ? fmtTime(v.at) : '') + ' vào ô soạn');
      li.appendChild(btn);
      list.appendChild(li);
    });
    ui.versionEmpty.hidden = versions.length > 0;
  }

  function renderLinkedCards() {
    var list = ui.linkedCards;
    list.textContent = '';
    if (!currentId) {
      list.appendChild(el('li', 'list-empty', 'Chọn một ghi chú đã lưu để xem các thẻ gắn với nó.'));
      return;
    }
    var sources = (state.cardSources || []).filter(function (s) { return s.noteId === currentId; });
    if (!sources.length) {
      list.appendChild(el('li', 'list-empty', 'Chưa tạo thẻ nào từ ghi chú này.'));
      return;
    }
    var read = readTheNho();
    var byIdCards = {};
    if (read.state) {
      read.state.cards.forEach(function (c) { byIdCards[c.id] = c; });
    }
    sources.forEach(function (s) {
      var card = byIdCards[s.cardId];
      var li = el('li', '');
      li.appendChild(el('span', '', card ? card.front : 'Thẻ đã bị xóa bên Thẻ Nhớ'));
      list.appendChild(li);
    });
  }

  function renderEditorPanels() {
    renderLinksPanel();
    renderVersions();
    renderLinkedCards();
  }

  function fillEditor(note) {
    ui.noteTitle.value = note ? note.title : '';
    ui.noteSubject.value = note ? note.subject || '' : '';
    ui.noteTags.value = note ? (note.tags || []).join(', ') : '';
    ui.noteBody.value = note ? note.body : '';
    ui.btnDeleteNote.disabled = !note;
  }

  function updateDraftBanner() {
    var d = state.draft;
    var show = !!d && (d.body.trim() || d.title.trim());
    ui.draftBanner.hidden = !show;
    if (show) {
      ui.autosaveStatus.textContent = 'Có bản nháp chưa lưu lúc ' + fmtTime(d.updatedAt) + '.';
    }
  }

  function selectNote(id, focusTitle) {
    flushDraft();
    var note = id ? findNote(id) : null;
    currentId = note ? note.id : null;
    fillEditor(note);
    ui.noteError.textContent = '';
    ui.autosaveStatus.textContent = note && note.updatedAt ? 'Đã lưu lúc ' + fmtTime(note.updatedAt) + '.' : '';
    updateWordCount();
    setTab(false);
    renderNoteList();
    renderEditorPanels();
    updateDraftBanner();
    if (note) {
      try { window.history.replaceState(null, '', '#note-' + note.id); } catch (e) { /* bỏ qua */ }
    }
    if (focusTitle) ui.noteTitle.focus();
  }

  function blankEditor(focusTitle) {
    flushDraft();
    currentId = null;
    fillEditor(null);
    ui.noteError.textContent = '';
    ui.autosaveStatus.textContent = '';
    setTab(false);
    renderNoteList();
    renderEditorPanels();
    updateDraftBanner();
    try { window.history.replaceState(null, '', window.location.pathname); } catch (e) { /* bỏ qua */ }
    if (focusTitle) ui.noteTitle.focus();
  }

  function handleSaveNote() {
    var values = editorValues();
    var res = core.validateNoteInput({
      title: values.title, body: values.body, subject: values.subject, tags: values.tags
    });
    if (!res.ok) {
      ui.noteError.textContent = [res.errors.title, res.errors.body, res.errors.subject]
        .filter(Boolean).join(' ');
      ui.noteTitle.focus();
      return;
    }
    ui.noteError.textContent = '';
    var now = Date.now();
    var note = currentId ? findNote(currentId) : null;
    if (note) {
      note.versions = core.makeVersion(note, now);
      note.title = res.value.title;
      note.subject = res.value.subject;
      note.tags = res.value.tags;
      note.body = res.value.body;
      note.updatedAt = now;
    } else {
      note = {
        id: makeId(),
        title: res.value.title,
        subject: res.value.subject,
        tags: res.value.tags,
        body: res.value.body,
        createdAt: now,
        updatedAt: now,
        versions: []
      };
      state.notes.push(note);
      currentId = note.id;
    }
    state.draft = null;
    markEdited();
    try { window.history.replaceState(null, '', '#note-' + note.id); } catch (e) { /* bỏ qua */ }
    ui.btnDeleteNote.disabled = false;
    ui.autosaveStatus.textContent = 'Đã lưu lúc ' + fmtTime(now) + '.';
    updateDraftBanner();
    renderNoteList();
    renderEditorPanels();
    announce('Đã lưu ghi chú: ' + note.title + '.');
  }

  function handleDeleteNote() {
    if (!currentId) return;
    var note = findNote(currentId);
    if (!note) return;
    if (window.confirm && !window.confirm('Xóa ghi chú "' + note.title + '"? Các thẻ đã tạo vẫn còn trong Thẻ Nhớ.')) return;
    if (window.GocNhoSharedTrash) {
      window.GocNhoSharedTrash.push('ghi-chu', note.id, note.title, JSON.parse(JSON.stringify(note)));
    }
    state.notes = state.notes.filter(function (n) { return n.id !== note.id; });
    state.cardSources = (state.cardSources || []).filter(function (s) { return s.noteId !== note.id; });
    if (state.draft && state.draft.noteId === note.id) state.draft = null;
    markEdited();
    var next = state.notes[0] || null;
    selectNote(next ? next.id : null, false);
    announce('Đã xóa ghi chú: ' + note.title + '.');
  }

  /* ---------- Tương tác với Thẻ Nhớ ---------- */

  function readTheNho() {
    if (!theCore) return { error: 'Thiếu công cụ Thẻ Nhớ nên chưa thao tác được với thẻ.' };
    var raw = null;
    try { raw = window.localStorage.getItem(THE_NHO_KEY); } catch (e) {
      return { error: 'Không đọc được dữ liệu Thẻ Nhớ.' };
    }
    if (!raw) {
      return { state: theCore.normalizeState({ cards: [], counts: {} }), isSample: false };
    }
    var parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) {
      return { error: 'Dữ liệu Thẻ Nhớ đang hỏng, không ghi đè. Hãy mở Thẻ Nhớ kiểm tra trước.' };
    }
    var norm = theCore.normalizeState(parsed);
    if (!norm) return { error: 'Dữ liệu Thẻ Nhớ không hợp lệ, không ghi đè.' };
    return { state: norm, isSample: parsed.isSample === true };
  }

  function appendCards(inputs, noteId) {
    var read = readTheNho();
    if (read.error) return { ok: false, error: read.error };
    var created = [];
    var skipped = 0;
    (inputs || []).forEach(function (input) {
      var v = theCore.validateCard(input);
      if (!v.ok) {
        skipped += 1;
        return;
      }
      var made = theCore.createCard(v.value, core.todayString(), makeId());
      if (!made.ok) {
        skipped += 1;
        return;
      }
      created.push(made.value);
    });
    if (!created.length) {
      return { ok: false, error: 'Chưa tạo được thẻ nào. Hãy kiểm tra mặt trước/mặt sau và giới hạn ký tự của Thẻ Nhớ.', skipped: skipped };
    }
    var newState = read.state;
    newState.cards = newState.cards.concat(created);
    try {
      window.localStorage.setItem(THE_NHO_KEY, JSON.stringify({
        version: 1,
        cards: newState.cards,
        counts: newState.counts,
        isSample: read.isSample
      }));
    } catch (e) {
      return { ok: false, error: 'Không lưu được vào Thẻ Nhớ (trình duyệt chặn lưu trữ).' };
    }
    if (noteId) {
      if (!Array.isArray(state.cardSources)) state.cardSources = [];
      created.forEach(function (card) {
        var exists = state.cardSources.some(function (s) { return s.cardId === card.id; });
        if (!exists) state.cardSources.push({ cardId: card.id, noteId: noteId });
      });
      saveState();
    }
    return { ok: true, count: created.length, skipped: skipped, cards: created };
  }

  function handleCardFromSelection() {
    var start = ui.noteBody.selectionStart;
    var end = ui.noteBody.selectionEnd;
    var selected = typeof start === 'number' && typeof end === 'number' && end > start
      ? ui.noteBody.value.slice(start, end).trim() : '';
    if (!selected) {
      ui.cardStatus.textContent = 'Hãy chọn một đoạn văn bản trong ô soạn trước rồi mới tạo thẻ.';
      ui.noteBody.focus();
      return;
    }
    var result = appendCards([{
      front: selected.replace(/\s+/g, ' '),
      back: ui.quickBack.value.trim(),
      deck: 'Chung'
    }], currentId);
    if (!result.ok) {
      ui.cardStatus.textContent = result.error;
      return;
    }
    ui.cardStatus.textContent = 'Đã tạo ' + result.count + ' thẻ trong Thẻ Nhớ' +
      (currentId ? ' và gắn với ghi chú này.' : '.');
    announce(ui.cardStatus.textContent);
    renderLinkedCards();
  }

  function handleClozeCreate() {
    var parsed = core.parseCloze(ui.clozeText.value);
    if (!parsed) {
      ui.cardStatus.textContent = 'Câu điền khuyết cần ít nhất một chỗ {{đáp án}}.';
      ui.clozeText.focus();
      return;
    }
    var result = appendCards([{
      front: parsed.front,
      back: parsed.back,
      deck: ui.clozeDeck.value.trim() || 'Chung'
    }], currentId);
    if (!result.ok) {
      ui.cardStatus.textContent = result.error;
      return;
    }
    ui.cardStatus.textContent = 'Đã tạo thẻ điền khuyết vào Thẻ Nhớ.';
    announce(ui.cardStatus.textContent);
    renderLinkedCards();
  }

  /* ---------- Nhập CSV ---------- */

  function renderCsvPreview() {
    var wrap = ui.csvPreview;
    wrap.textContent = '';
    csvPending = null;
    ui.btnCsvImport.disabled = true;
    var parsed = core.parseCsv(ui.csvText.value);
    if (!parsed.ok) {
      ui.csvStatus.textContent = parsed.error;
      return;
    }
    var mapped = core.csvToCardInputs(parsed.rows);
    var read = readTheNho();
    if (read.error) {
      ui.csvStatus.textContent = read.error;
      return;
    }
    var dup = core.findDuplicates(mapped.inputs, read.state.cards.map(function (c) { return c.front; }));
    csvPending = { fresh: dup.fresh, duplicates: dup.duplicates, errors: mapped.errors };
    ui.csvStatus.textContent = 'Hợp lệ mới: ' + dup.fresh.length + ' thẻ · Trùng: ' + dup.duplicates.length +
      ' thẻ · Lỗi: ' + mapped.errors.length + ' dòng.';
    if (mapped.errors.length) {
      var errList = el('ul', 'mini-list');
      mapped.errors.forEach(function (e) {
        errList.appendChild(el('li', '', 'Dòng ' + e.row + ': ' + e.message));
      });
      wrap.appendChild(errList);
    }
    var show = dup.fresh.concat(dup.duplicates).slice(0, 20);
    if (show.length) {
      var table = document.createElement('table');
      var thead = document.createElement('thead');
      var headRow = document.createElement('tr');
      ['Mặt trước', 'Mặt sau', 'Bộ thẻ', 'Trạng thái'].forEach(function (h) {
        var th = document.createElement('th');
        th.textContent = h;
        headRow.appendChild(th);
      });
      thead.appendChild(headRow);
      table.appendChild(thead);
      var tbody = document.createElement('tbody');
      show.forEach(function (input) {
        var tr = document.createElement('tr');
        [input.front, input.back, input.deck, input.reason || 'Mới'].forEach(function (v) {
          var td = document.createElement('td');
          td.textContent = v;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
    }
    ui.btnCsvImport.disabled = !(dup.fresh.length ||
      (ui.csvIncludeDup.checked && dup.duplicates.length));
  }

  function handleCsvImport() {
    if (!csvPending) return;
    var inputs = csvPending.fresh.slice();
    if (ui.csvIncludeDup.checked) {
      csvPending.duplicates.forEach(function (d) {
        inputs.push({ front: d.front, back: d.back, deck: d.deck });
      });
    }
    var result = appendCards(inputs, currentId);
    if (!result.ok) {
      ui.csvStatus.textContent = result.error;
      return;
    }
    ui.csvStatus.textContent = 'Đã nhập ' + result.count + ' thẻ vào Thẻ Nhớ' +
      (result.skipped ? ' (bỏ ' + result.skipped + ' dòng vượt giới hạn của Thẻ Nhớ)' : '') + '.';
    announce(ui.csvStatus.textContent);
    csvPending = null;
    ui.btnCsvImport.disabled = true;
    renderLinkedCards();
  }

  function handleCsvFile() {
    var file = ui.csvFile.files && ui.csvFile.files[0];
    if (!file) return;
    function done(text) {
      ui.csvText.value = text;
      renderCsvPreview();
    }
    if (typeof file.text === 'function') {
      file.text().then(done).catch(function () {
        ui.csvStatus.textContent = 'Không đọc được tệp CSV đã chọn.';
      });
    } else {
      var reader = new FileReader();
      reader.onload = function () { done(String(reader.result || '')); };
      reader.onerror = function () { ui.csvStatus.textContent = 'Không đọc được tệp CSV đã chọn.'; };
      reader.readAsText(file);
    }
  }

  /* ---------- Thi thử & câu hay sai ---------- */

  function renderMistakes() {
    var list = ui.mistakeList;
    list.textContent = '';
    var mistakes = state.mistakes || [];
    var read = readTheNho();
    var byIdCards = {};
    if (read.state) {
      read.state.cards.forEach(function (c) { byIdCards[c.id] = c; });
    }
    var sourceByCard = {};
    (state.cardSources || []).forEach(function (s) { sourceByCard[s.cardId] = s.noteId; });
    mistakes.forEach(function (m) {
      var card = byIdCards[m.cardId];
      var li = el('li', '');
      li.appendChild(el('span', '', (card ? card.front : 'Thẻ đã bị xóa') + ' · sai ' + m.count + ' lần'));
      if (sourceByCard[m.cardId]) {
        var srcBtn = el('button', 'btn btn--small btn--ghost', 'Mở nguồn');
        srcBtn.type = 'button';
        srcBtn.dataset.action = 'open-source';
        srcBtn.dataset.noteId = sourceByCard[m.cardId];
        srcBtn.setAttribute('aria-label', 'Mở ghi chú nguồn của câu hay sai');
        li.appendChild(srcBtn);
      }
      list.appendChild(li);
    });
    ui.mistakeEmpty.hidden = mistakes.length > 0;
  }

  function renderQuizStep() {
    if (!quiz) return;
    var item = quiz.items[quiz.idx];
    ui.quizProgress.textContent = 'Câu ' + (quiz.idx + 1) + '/' + quiz.items.length;
    if (/\{\{/.test(item.q)) {
      ui.quizQuestion.innerHTML = core.clozeToHtml(item.q);
    } else {
      ui.quizQuestion.textContent = item.q;
    }
    ui.quizAnswer.hidden = true;
    ui.quizAfter.hidden = true;
    ui.btnQuizReveal.hidden = false;
    ui.btnQuizReveal.focus();
  }

  function finishQuiz() {
    var score = core.scoreQuiz(quiz.results);
    state.mistakes = core.applyQuizResults(state.mistakes || [], quiz.results, Date.now());
    saveState();
    ui.quizQuestion.textContent = 'Thi thử xong.';
    ui.btnQuizReveal.hidden = true;
    ui.quizAnswer.hidden = true;
    ui.quizAfter.hidden = true;
    ui.quizScore.textContent = 'Đúng ' + score.correct + '/' + score.total + ' (' + score.pct +
      '%). Thi thử không đổi lịch ôn ở Thẻ Nhớ.';
    announce(ui.quizScore.textContent);
    renderMistakes();
    quiz = null;
  }

  function answerQuiz(correct) {
    if (!quiz || ui.quizAfter.hidden) return;
    var item = quiz.items[quiz.idx];
    quiz.results.push({ cardId: item.cardId, correct: correct });
    quiz.idx += 1;
    if (quiz.idx >= quiz.items.length) finishQuiz();
    else renderQuizStep();
  }

  function showQuizMessage(text) {
    ui.quizArea.hidden = false;
    ui.quizProgress.textContent = '';
    ui.quizQuestion.textContent = '';
    ui.btnQuizReveal.hidden = true;
    ui.quizAnswer.hidden = true;
    ui.quizAfter.hidden = true;
    ui.quizScore.textContent = text;
    announce(text);
  }

  function startQuiz(mode) {
    var read = readTheNho();
    if (read.error) {
      showQuizMessage(read.error);
      return;
    }
    var cards = read.state.cards || [];
    var pool = cards;
    if (mode === 'mistakes') {
      var ids = {};
      (state.mistakes || []).forEach(function (m) { ids[m.cardId] = true; });
      pool = cards.filter(function (c) { return ids[c.id]; });
      if (!pool.length) {
        showQuizMessage('Chưa có câu hay sai nào trong Thẻ Nhớ. Hãy làm thi thử trước.');
        return;
      }
    }
    if (!pool.length) {
      showQuizMessage('Chưa có thẻ nào trong Thẻ Nhớ để thi thử.');
      return;
    }
    var reverse = mode === 'reverse';
    quiz = {
      items: pool.map(function (c) {
        return { cardId: c.id, q: reverse ? c.back : c.front, a: reverse ? c.front : c.back };
      }),
      idx: 0,
      results: []
    };
    ui.quizArea.hidden = false;
    ui.quizScore.textContent = '';
    announce('Đã bắt đầu thi thử với ' + quiz.items.length + ' câu.');
    renderQuizStep();
  }

  /* ---------- Gắn sự kiện & khởi tạo ---------- */

  function cacheUI() {
    ui = {
      storageWarning: byId('storage-warning'),
      noteSearch: byId('note-search'),
      filterSubject: byId('filter-subject'),
      filterTag: byId('filter-tag'),
      savedFilterSelect: byId('saved-filter-select'),
      filterName: byId('filter-name'),
      btnSaveFilter: byId('btn-save-filter'),
      filterError: byId('filter-error'),
      noteList: byId('note-list'),
      noteEmpty: byId('note-empty'),
      btnNewNote: byId('btn-new-note'),
      draftBanner: byId('draft-banner'),
      btnDraftRestore: byId('btn-draft-restore'),
      btnDraftDiscard: byId('btn-draft-discard'),
      noteTitle: byId('note-title'),
      noteSubject: byId('note-subject'),
      subjectOptions: byId('subject-options'),
      noteTags: byId('note-tags'),
      tabEdit: byId('tab-edit'),
      tabPreview: byId('tab-preview'),
      panelEdit: byId('panel-edit'),
      noteBody: byId('note-body'),
      notePreview: byId('note-preview'),
      autosaveStatus: byId('autosave-status'),
      noteWordcount: byId('note-wordcount'),
      noteError: byId('note-error'),
      btnSaveNote: byId('btn-save-note'),
      btnDeleteNote: byId('btn-delete-note'),
      noteLinks: byId('note-links'),
      noteBacklinks: byId('note-backlinks'),
      versionList: byId('version-list'),
      versionEmpty: byId('version-empty'),
      quickBack: byId('quick-back'),
      btnCardFromSelection: byId('btn-card-from-selection'),
      clozeText: byId('cloze-text'),
      clozeDeck: byId('cloze-deck'),
      btnClozeCreate: byId('btn-cloze-create'),
      cardStatus: byId('card-status'),
      linkedCards: byId('linked-cards'),
      csvText: byId('csv-text'),
      csvFile: byId('csv-file'),
      btnCsvPreview: byId('btn-csv-preview'),
      csvIncludeDup: byId('csv-include-dup'),
      btnCsvImport: byId('btn-csv-import'),
      csvStatus: byId('csv-status'),
      csvPreview: byId('csv-preview'),
      quizMode: byId('quiz-mode'),
      btnQuizStart: byId('btn-quiz-start'),
      btnPracticeMistakes: byId('btn-practice-mistakes'),
      quizArea: byId('quiz-area'),
      quizProgress: byId('quiz-progress'),
      quizQuestion: byId('quiz-question'),
      btnQuizReveal: byId('btn-quiz-reveal'),
      quizAnswer: byId('quiz-answer'),
      quizAfter: byId('quiz-after'),
      btnQuizCorrect: byId('btn-quiz-correct'),
      btnQuizWrong: byId('btn-quiz-wrong'),
      quizScore: byId('quiz-score'),
      mistakeList: byId('mistake-list'),
      mistakeEmpty: byId('mistake-empty'),
      srStatus: byId('sr-status')
    };
  }

  function wireEvents() {
    [ui.noteSearch].forEach(function (input) {
      input.addEventListener('input', renderNoteList);
    });
    ui.filterSubject.addEventListener('change', renderNoteList);
    ui.filterTag.addEventListener('change', renderNoteList);
    ui.savedFilterSelect.addEventListener('change', function () {
      var f = null;
      (state.savedFilters || []).forEach(function (x) { if (x.id === ui.savedFilterSelect.value) f = x; });
      if (!f) return;
      ui.noteSearch.value = f.query || '';
      ui.filterSubject.value = f.subject || '';
      ui.filterTag.value = f.tag || '';
      renderNoteList();
      announce('Đã áp dụng bộ lọc: ' + f.name + '.');
    });
    ui.btnSaveFilter.addEventListener('click', function () {
      var res = core.validateSavedFilter({
        name: ui.filterName.value,
        query: ui.noteSearch.value,
        subject: ui.filterSubject.value,
        tag: ui.filterTag.value
      });
      if (!res.ok) {
        ui.filterError.textContent = res.errors.name;
        ui.filterName.focus();
        return;
      }
      ui.filterError.textContent = '';
      if (!Array.isArray(state.savedFilters)) state.savedFilters = [];
      state.savedFilters.push({
        id: makeId(), name: res.value.name, query: res.value.query,
        subject: res.value.subject, tag: res.value.tag
      });
      markEdited();
      fillFilterOptions();
      ui.filterName.value = '';
      announce('Đã lưu bộ lọc: ' + res.value.name + '.');
    });

    ui.btnNewNote.addEventListener('click', function () { blankEditor(true); });
    ui.btnSaveNote.addEventListener('click', handleSaveNote);
    ui.btnDeleteNote.addEventListener('click', handleDeleteNote);
    ui.tabEdit.addEventListener('click', function () { setTab(false); });
    ui.tabPreview.addEventListener('click', function () { setTab(true); });

    [ui.noteTitle, ui.noteSubject, ui.noteTags, ui.noteBody].forEach(function (input) {
      input.addEventListener('input', function () {
        scheduleAutosave();
        renderLinksPanel();
      });
    });

    ui.notePreview.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[data-note-link]') : null;
      if (!a) return;
      e.preventDefault();
      selectNote(a.dataset.noteLink, true);
    });

    ui.versionList.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[data-action="restore-version"]') : null;
      if (!btn) return;
      var note = currentId ? findNote(currentId) : null;
      if (!note) return;
      var version = (note.versions || [])[Number(btn.dataset.index)];
      if (!version) return;
      ui.noteBody.value = version.body;
      scheduleAutosave();
      renderLinksPanel();
      ui.autosaveStatus.textContent = 'Đã nạp phiên bản lúc ' + fmtTime(version.at) +
        ' vào ô soạn. Bấm “Lưu ghi chú” để áp dụng.';
      announce('Đã nạp phiên bản cũ vào ô soạn. Hãy bấm Lưu ghi chú để áp dụng.');
      ui.noteBody.focus();
    });

    ui.btnDraftRestore.addEventListener('click', function () {
      var d = state.draft;
      if (!d) return;
      if (d.noteId && findNote(d.noteId) && d.noteId !== currentId) {
        currentId = d.noteId;
        fillEditor(findNote(d.noteId));
      }
      ui.noteTitle.value = d.title || '';
      ui.noteSubject.value = d.subject || '';
      ui.noteTags.value = (d.tags || []).join(', ');
      ui.noteBody.value = d.body || '';
      setTab(false);
      renderLinksPanel();
      ui.autosaveStatus.textContent = 'Đang xem bản nháp chưa lưu lúc ' + fmtTime(d.updatedAt) + '.';
      ui.noteBody.focus();
    });
    ui.btnDraftDiscard.addEventListener('click', function () {
      state.draft = null;
      saveState();
      updateDraftBanner();
      ui.autosaveStatus.textContent = '';
      announce('Đã bỏ bản nháp chưa lưu.');
    });

    ui.btnCardFromSelection.addEventListener('click', handleCardFromSelection);
    ui.btnClozeCreate.addEventListener('click', handleClozeCreate);

    ui.btnCsvPreview.addEventListener('click', renderCsvPreview);
    ui.btnCsvImport.addEventListener('click', handleCsvImport);
    ui.csvFile.addEventListener('change', handleCsvFile);
    ui.csvIncludeDup.addEventListener('change', function () {
      if (csvPending) {
        ui.btnCsvImport.disabled = !(csvPending.fresh.length ||
          (ui.csvIncludeDup.checked && csvPending.duplicates.length));
      }
    });

    ui.btnQuizStart.addEventListener('click', function () { startQuiz(ui.quizMode.value); });
    ui.btnPracticeMistakes.addEventListener('click', function () {
      ui.quizMode.value = 'mistakes';
      startQuiz('mistakes');
    });
    ui.btnQuizReveal.addEventListener('click', function () {
      if (!quiz) return;
      ui.quizAnswer.textContent = quiz.items[quiz.idx].a;
      ui.quizAnswer.hidden = false;
      ui.btnQuizReveal.hidden = true;
      ui.quizAfter.hidden = false;
      ui.btnQuizCorrect.focus();
    });
    ui.btnQuizCorrect.addEventListener('click', function () { answerQuiz(true); });
    ui.btnQuizWrong.addEventListener('click', function () { answerQuiz(false); });
    ui.mistakeList.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[data-action="open-source"]') : null;
      if (!btn) return;
      selectNote(btn.dataset.noteId, true);
    });

    window.addEventListener('hashchange', function () {
      var m = /^#note-(.+)$/.exec(window.location.hash || '');
      if (m) selectNote(decodeURIComponent(m[1]), false);
    });
    window.addEventListener('beforeunload', flushDraft);
  }

  function init() {
    cacheUI();
    state = loadInitialState();
    /* Lưu dữ liệu mẫu ngay lần mở đầu để trang chủ và Văn Phòng Hôm Nay đọc được cùng một nguồn. */
    if (state.isSample) {
      try { if (window.localStorage.getItem(STORAGE_KEY) === null) saveState(); } catch (e) { /* bỏ qua khi trình duyệt chặn lưu trữ */ }
    }
    wireEvents();
    var hashMatch = /^#note-(.+)$/.exec(window.location.hash || '');
    var initialId = null;
    if (hashMatch && findNote(decodeURIComponent(hashMatch[1]))) {
      initialId = decodeURIComponent(hashMatch[1]);
    } else if (state.draft && state.draft.noteId && findNote(state.draft.noteId)) {
      initialId = state.draft.noteId;
    } else if (state.notes.length) {
      initialId = state.notes[0].id;
    }
    if (initialId) selectNote(initialId, false);
    else blankEditor(false);
    renderMistakes();
    updateDraftBanner();
    if (hashMatch && !findNote(decodeURIComponent(hashMatch[1]))) {
      announce('Không tìm thấy ghi chú này (có thể đã bị xóa).');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

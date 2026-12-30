/*
 * Thẻ Nhớ — app.js
 * Giao diện, phiên ôn tập, lưu trữ. Logic xếp lịch nằm ở core.js (window.TheNhoCore).
 */
(function () {
  'use strict';

  var core = window.TheNhoCore;
  if (!core) return;

  var STORAGE_KEY = 'the-nho/v1';

  var TRASH_SVG =
    '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">' +
    '<path d="M4 6h12M8 6V4.5h4V6m-6.5 0 .7 9.5h7.6l.7-9.5M8.5 9v4M11.5 9v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

  var NF = new Intl.NumberFormat('vi-VN');

  var state = null;
  var ui = {};
  var editingId = null;
  var idSeq = 0;
  var announceTimer = null;
  var pendingFocus = null;

  var session = {
    ids: [],
    pos: 0,
    flipped: false,
    results: { again: 0, hard: 0, good: 0, easy: 0 },
    finished: false,
    counted: false
  };

  /* ---------- Tiện ích ---------- */

  function byId(id) { return document.getElementById(id); }
  function todayNow() { return core.todayString(); }
  function fmt(n) { return NF.format(n); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeId() {
    idSeq += 1;
    return 'c' + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function findCard(id) {
    for (var i = 0; i < state.cards.length; i++) if (state.cards[i].id === id) return state.cards[i];
    return null;
  }

  function announce(message) {
    if (!ui.srStatus) return;
    window.clearTimeout(announceTimer);
    ui.srStatus.textContent = '';
    announceTimer = window.setTimeout(function () { ui.srStatus.textContent = message; }, 30);
  }

  function statusLabel(card, today) {
    var st = core.statusOf(card, today);
    if (st === 'new') return { text: 'Thẻ mới', tone: 'new', status: st };
    if (st === 'overdue') {
      var od = core.diffDays(today, card.due);
      return { text: od === 1 ? 'Quá hạn 1 ngày' : 'Quá hạn ' + od + ' ngày', tone: 'overdue', status: st };
    }
    if (st === 'today') return { text: 'Hạn hôm nay', tone: 'today', status: st };
    var up = core.diffDays(card.due, today);
    return { text: (up === 1 ? 'Còn 1 ngày' : 'Còn ' + up + ' ngày') + ' · ' + core.displayDay(card.due), tone: 'upcoming', status: st };
  }

  function scheduleText(card) {
    if (!card || card.due === null || card.due === undefined) return 'chưa xếp lịch';
    if (!card.intervalDays) return 'hẹn ôn hôm nay';
    return 'cách ' + card.intervalDays + ' ngày';
  }

  function previewText(card, gradeId, today) {
    var rev = core.reviewCard(card, gradeId, today);
    if (gradeId === 'again') return 'Ôn lại hôm nay';
    var d = core.diffDays(rev.due, today);
    if (d <= 1) return 'Ngày mai · ' + core.displayDay(rev.due);
    return '+' + d + ' ngày · ' + core.displayDay(rev.due);
  }

  function resultsTotal(r) { return r.again + r.hard + r.good + r.easy; }

  /* ---------- Trạng thái & lưu trữ ---------- */

  function sampleCard(today, base, extra) {
    var card = {
      id: makeId(),
      front: base.front,
      back: base.back,
      deck: base.deck,
      due: null,
      intervalDays: 0,
      reviews: 0,
      lapses: 0,
      lastGrade: null,
      lastReviewed: null
    };
    if (extra) Object.keys(extra).forEach(function (k) { card[k] = extra[k]; });
    return card;
  }

  function sampleState(today) {
    return {
      cards: [
        sampleCard(today, { front: '“Go” ở thì quá khứ là gì?', back: 'went', deck: 'Tiếng Anh' }),
        sampleCard(today, { front: 'Đạo hàm của x^n (n ≠ −1) bằng bao nhiêu?', back: 'n · x^(n−1)', deck: 'Toán' },
          { due: today, intervalDays: 1, reviews: 1, lastGrade: 'good', lastReviewed: core.addDays(today, -1) }),
        sampleCard(today, { front: 'Nguyên hàm của 1/x là gì?', back: 'ln|x| + C', deck: 'Toán' },
          { due: core.addDays(today, -1), intervalDays: 3, reviews: 3, lastGrade: 'good', lastReviewed: core.addDays(today, -4) }),
        sampleCard(today, { front: '“Serendipity” có nghĩa là gì?', back: 'Sự tình cờ may mắn tìm thấy điều mình không ngờ tới', deck: 'Tiếng Anh' },
          { due: core.addDays(today, 2), intervalDays: 6, reviews: 4, lastGrade: 'easy', lastReviewed: core.addDays(today, -4) }),
        sampleCard(today, { front: 'sin²x + cos²x bằng mấy?', back: '1', deck: 'Toán' },
          { due: core.addDays(today, 10), intervalDays: 21, reviews: 6, lastGrade: 'good', lastReviewed: core.addDays(today, -11) })
      ],
      counts: { again: 1, hard: 2, good: 9, easy: 3, sessions: 2 },
      isSample: true
    };
  }

  function emptyState() {
    return { cards: [], counts: { again: 0, hard: 0, good: 0, easy: 0, sessions: 0 }, isSample: false };
  }

  function normalizeLoaded(cards) {
    var used = {};
    return cards.map(function (c) {
      var id = c.id;
      if (typeof id !== 'string' || !id || used[id]) id = makeId();
      used[id] = true;
      c.id = id;
      return c;
    });
  }

  function loadInitialState() {
    var raw = null;
    try { raw = window.localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    if (raw) {
      var parsed = null;
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
      var norm = core.normalizeState(parsed);
      if (norm) {
        return {
          cards: normalizeLoaded(norm.cards),
          counts: norm.counts,
          isSample: parsed.isSample === true
        };
      }
    }
    return sampleState(todayNow());
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        cards: state.cards,
        counts: state.counts,
        isSample: state.isSample
      }));
      if (ui.storageWarning) ui.storageWarning.hidden = true;
    } catch (e) {
      if (ui.storageWarning) ui.storageWarning.hidden = false;
    }
  }

  /* ---------- Phiên ôn tập ---------- */

  function rebuildSession() {
    var today = todayNow();
    session.ids = core.queueFor(state.cards, today).map(function (c) { return c.id; });
    session.pos = 0;
    session.flipped = false;
    session.results = { again: 0, hard: 0, good: 0, easy: 0 };
    session.finished = false;
    session.counted = false;
  }

  function currentCard() {
    if (session.pos >= session.ids.length) return null;
    return findCard(session.ids[session.pos]);
  }

  function markEdited() {
    state.isSample = false;
    saveState();
    renderSampleBanner();
  }

  function gradeCurrent(gradeId) {
    var card = currentCard();
    if (!card || !session.flipped) return;
    var today = todayNow();
    var reviewed = core.reviewCard(card, gradeId, today);
    for (var i = 0; i < state.cards.length; i++) {
      if (state.cards[i].id === card.id) { state.cards[i] = reviewed; break; }
    }
    state.counts[gradeId] += 1;
    session.results[gradeId] += 1;
    markEdited();

    var gradeLabel = '';
    core.GRADES.forEach(function (g) { if (g.id === gradeId) gradeLabel = g.label; });

    if (gradeId === 'again') {
      session.ids.splice(session.pos, 1);
      session.ids.push(card.id);
    } else {
      session.pos += 1;
    }
    session.flipped = false;

    if (session.pos >= session.ids.length) {
      session.finished = true;
      if (!session.counted) {
        state.counts.sessions += 1;
        session.counted = true;
        saveState();
      }
      announce('Hoàn thành buổi ôn. Đã ôn ' + resultsTotal(session.results) + ' lượt. ' +
        'Quên ' + session.results.again + ', Khó ' + session.results.hard +
        ', Nhớ ' + session.results.good + ', Dễ ' + session.results.easy + '.');
    } else {
      announce('Đã chấm ' + gradeLabel + '. ' +
        (gradeId === 'again' ? 'Thẻ sẽ quay lại ở cuối buổi ôn hôm nay.' : 'Hẹn gặp lại vào ' + core.displayDay(reviewed.due) + '.'));
    }

    renderAll();
    pendingFocus = session.finished ? '#btn-restart-session' : (session.flipped ? null : '#btn-flip');
    applyPendingFocus();
  }

  function applyPendingFocus() {
    if (!pendingFocus) return;
    var target = ui.studyBody ? ui.studyBody.querySelector(pendingFocus) : null;
    pendingFocus = null;
    if (target) target.focus();
  }

  /* ---------- Dựng giao diện ôn tập ---------- */

  function buildBadge(card, today) {
    var s = statusLabel(card, today);
    var badge = el('span', 'badge badge--' + s.tone, s.text);
    return badge;
  }

  function renderStudy() {
    var body = ui.studyBody;
    body.textContent = '';
    var today = todayNow();
    var stats = core.computeStats(state.cards, today);
    var total = session.ids.length;
    var pct = session.finished ? 100 : (total ? Math.round((session.pos / total) * 100) : 0);

    ui.progressFill.style.width = pct + '%';
    ui.progressWrap.setAttribute('aria-valuenow', String(pct));
    ui.studyMeta.textContent = state.cards.length === 0
      ? 'Chưa có thẻ'
      : stats.dueNow === 0 ? 'Không có thẻ đến hạn' : stats.dueNow + ' thẻ đến hạn';

    if (state.cards.length === 0) {
      ui.sessionCount.textContent = '';
      var empty = el('div', 'study-empty');
      empty.appendChild(el('h3', 'study-empty__title', 'Chưa có thẻ nào để ôn.'));
      empty.appendChild(el('p', 'study-empty__text', 'Thêm thẻ đầu tiên ở khung bên cạnh — một mặt câu hỏi, một mặt đáp án. Thẻ sẽ hiện ở đây ngay để ôn thử.'));
      var btnAdd = el('button', 'btn btn--primary', 'Thêm thẻ đầu tiên');
      btnAdd.type = 'button';
      btnAdd.id = 'btn-add-first';
      btnAdd.addEventListener('click', function () { ui.cardFront.focus(); ui.cardFront.scrollIntoView({ block: 'center' }); });
      empty.appendChild(btnAdd);
      body.appendChild(empty);
      return;
    }

    if (session.finished) {
      ui.sessionCount.textContent = 'Buổi ôn đã xong';
      var done = el('div', 'study-done');
      done.appendChild(el('h3', 'study-done__title', 'Hết thẻ đến hạn hôm nay rồi!'));
      var r = session.results;
      done.appendChild(el('p', 'study-done__text',
        'Buổi này bạn đã ôn ' + resultsTotal(r) + ' lượt: Quên ' + r.again + ' · Khó ' + r.hard +
        ' · Nhớ ' + r.good + ' · Dễ ' + r.easy + '. ' +
        (r.again > 0
          ? 'Thẻ Quên đã quay lại ngay trong buổi này cho tới khi bạn nhớ được; các thẻ còn lại đã hẹn theo nhịp giãn cách.'
          : 'Các thẻ còn lại đã hẹn theo nhịp giãn cách cho các buổi tới.')));
      var btnAgain = el('button', 'btn btn--primary', 'Ôn tiếp các thẻ mới đến hạn');
      btnAgain.type = 'button';
      btnAgain.id = 'btn-restart-session';
      btnAgain.addEventListener('click', function () {
        rebuildSession();
        renderAll();
        var target = ui.studyBody.querySelector('#btn-flip') || ui.studyBody.querySelector('#btn-add-first');
        if (target) target.focus();
        else if (ui.studyTitle) ui.studyTitle.focus();
      });
      done.appendChild(btnAgain);
      body.appendChild(done);
      return;
    }

    var card = currentCard();
    if (!card) {
      ui.sessionCount.textContent = '';
      var noneDue = el('div', 'study-empty');
      noneDue.appendChild(el('p', 'study-empty__text', 'Không có thẻ nào đang chờ ôn.'));
      var btnAddDue = el('button', 'btn btn--primary', 'Thêm thẻ mới');
      btnAddDue.type = 'button';
      btnAddDue.id = 'btn-add-first';
      btnAddDue.addEventListener('click', function () { ui.cardFront.focus(); ui.cardFront.scrollIntoView({ block: 'center' }); });
      noneDue.appendChild(btnAddDue);
      body.appendChild(noneDue);
      return;
    }

    var extraDue = stats.dueNow - (total - session.pos);
    ui.sessionCount.textContent = 'Thẻ ' + (session.pos + 1) + ' / ' + total +
      (resultsTotal(session.results) ? ' · đã ôn ' + resultsTotal(session.results) + ' lượt buổi này' : '') +
      (extraDue > 0 ? ' · +' + extraDue + ' thẻ mới thêm sẽ vào buổi ôn tiếp theo' : '');

    var wrap = el('div', 'flashcard-wrap');

    var head = el('div', 'flashcard__head');
    head.appendChild(el('span', 'chip chip--deck', card.deck));
    head.appendChild(buildBadge(card, today));
    wrap.appendChild(head);

    var flash = el('div', 'flashcard' + (session.flipped ? ' is-flipped' : ''));
    var front = el('p', 'flashcard__front', card.front);
    flash.appendChild(front);

    if (!session.flipped) {
      flash.appendChild(el('p', 'flashcard__hint', 'Tự trả lời trong đầu trước, rồi lật thẻ để đối chiếu.'));
      var flipBtn = el('button', 'btn btn--primary btn--flip', 'Lật thẻ xem đáp án');
      flipBtn.type = 'button';
      flipBtn.id = 'btn-flip';
      flipBtn.addEventListener('click', function () {
        session.flipped = true;
        renderStudy();
        pendingFocus = '[data-grade="good"]';
        applyPendingFocus();
      });
      var flipRow = el('div', 'flip-row');
      flipRow.appendChild(flipBtn);
      flash.appendChild(flipRow);
    } else {
      var backBlock = el('div', 'flashcard__back');
      backBlock.appendChild(el('p', 'flashcard__back-label', 'Đáp án'));
      backBlock.appendChild(el('p', 'flashcard__back-text', card.back));
      flash.appendChild(backBlock);

      var gradeRow = el('div', 'grade-row');
      gradeRow.setAttribute('role', 'group');
      gradeRow.setAttribute('aria-label', 'Chấm mức nhớ của thẻ');
      core.GRADES.forEach(function (g) {
        var b = el('button', 'grade-btn grade-btn--' + g.id);
        b.type = 'button';
        b.dataset.grade = g.id;
        b.setAttribute('aria-label', 'Chấm ' + g.label + ': ' + previewText(card, g.id, today));
        b.appendChild(el('span', 'grade-btn__label', g.label));
        b.appendChild(el('span', 'grade-btn__preview', previewText(card, g.id, today)));
        b.addEventListener('click', function () { gradeCurrent(g.id); });
        gradeRow.appendChild(b);
      });
      flash.appendChild(gradeRow);
    }

    wrap.appendChild(flash);

    var meta = el('p', 'flashcard__meta',
      'Đã ôn ' + card.reviews + ' lần' +
      (card.intervalDays > 0
        ? ' · khoảng cách hiện tại ' + card.intervalDays + ' ngày'
        : (card.due === null || card.due === undefined ? ' · chưa xếp lịch' : ' · hẹn ôn hôm nay')) +
      (card.lapses > 0 ? ' · quên ' + card.lapses + ' lần' : ''));
    wrap.appendChild(meta);

    if (extraDue > 0) {
      wrap.appendChild(el('p', 'study-note',
        extraDue + ' thẻ mới thêm sẽ vào hàng đợi khi bấm Ôn tiếp — buổi đang chạy không tự thêm thẻ giữa chừng.'));
    }

    body.appendChild(wrap);
  }

  /* ---------- Thống kê & danh sách ---------- */

  function renderStats() {
    var today = todayNow();
    var s = core.computeStats(state.cards, today);
    ui.statTotal.textContent = fmt(s.total);
    ui.statDue.textContent = fmt(s.dueNow);
    ui.statNew.textContent = fmt(s.newCount);
    ui.statMastered.textContent = fmt(s.masteredCount);

    var totalReviews = state.counts.again + state.counts.hard + state.counts.good + state.counts.easy;
    ui.countsLine.textContent = totalReviews > 0
      ? 'Lịch sử đã chấm: Quên ' + state.counts.again + ' · Khó ' + state.counts.hard +
        ' · Nhớ ' + state.counts.good + ' · Dễ ' + state.counts.easy +
        ' · ' + state.counts.sessions + ' buổi ôn.'
      : 'Chưa chấm lần nào — buổi ôn đầu tiên sẽ bắt đầu ngay khi bạn lật thẻ.';
  }

  function currentFilter() {
    return {
      q: (ui.filterSearch.value || '').trim().toLowerCase(),
      deck: ui.filterDeck.value || ''
    };
  }

  function filteredCards() {
    var f = currentFilter();
    return state.cards.filter(function (c) {
      if (f.deck && c.deck !== f.deck) return false;
      if (f.q) {
        var hay = (c.front + ' ' + c.back + ' ' + c.deck).toLowerCase();
        if (hay.indexOf(f.q) === -1) return false;
      }
      return true;
    });
  }

  function renderDeckOptions() {
    var decks = core.decksOf(state.cards);
    var prevDeck = ui.filterDeck.value;
    ui.filterDeck.textContent = '';
    var all = el('option', '', 'Tất cả bộ thẻ');
    all.value = '';
    ui.filterDeck.appendChild(all);
    decks.forEach(function (d) {
      var o = el('option', '', d);
      o.value = d;
      ui.filterDeck.appendChild(o);
    });
    ui.filterDeck.value = decks.indexOf(prevDeck) !== -1 ? prevDeck : '';

    ui.deckList.textContent = '';
    decks.forEach(function (d) {
      var o = document.createElement('option');
      o.value = d;
      ui.deckList.appendChild(o);
    });
  }

  function renderList() {
    var today = todayNow();
    var list = filteredCards();
    ui.cardList.textContent = '';

    list.forEach(function (card) {
      var li = el('li', 'item');
      li.id = 'card-' + card.id;
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__front', card.front));

      var metaLine = el('span', 'item__meta');
      metaLine.appendChild(document.createTextNode(card.deck + ' · '));
      metaLine.appendChild(buildBadge(card, today));
      metaLine.appendChild(document.createTextNode(
        ' · ' + scheduleText(card) +
        ' · ôn ' + card.reviews + ' lần'));
      main.appendChild(metaLine);
      main.appendChild(el('span', 'item__back', card.back));
      li.appendChild(main);

      var actions = el('div', 'item__actions');
      var editBtn = el('button', 'btn btn--mini btn--ghost', 'Sửa');
      editBtn.type = 'button';
      editBtn.dataset.action = 'edit';
      editBtn.dataset.id = card.id;
      editBtn.setAttribute('aria-label', 'Sửa thẻ: ' + card.front);
      editBtn.addEventListener('click', function () { startEdit(card.id); });

      var delBtn = el('button', 'btn btn--mini btn--ghost btn--mini-danger', 'Xóa');
      delBtn.type = 'button';
      delBtn.dataset.action = 'delete';
      delBtn.dataset.id = card.id;
      delBtn.setAttribute('aria-label', 'Xóa thẻ: ' + card.front);
      delBtn.innerHTML = TRASH_SVG + '<span>Xóa</span>';
      delBtn.addEventListener('click', function () { removeCard(card.id); });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      li.appendChild(actions);
      ui.cardList.appendChild(li);
    });

    ui.listEmpty.hidden = list.length > 0;
    ui.cardList.hidden = list.length === 0;
    ui.listSummary.textContent = state.cards.length
      ? list.length + ' / ' + state.cards.length + ' thẻ đang hiển thị.'
      : '';
  }

  function renderSampleBanner() {
    ui.sampleBanner.hidden = !state.isSample;
  }

  function renderAll() {
    renderSampleBanner();
    renderStudy();
    renderStats();
    renderDeckOptions();
    renderList();
  }

  /* ---------- Thêm / sửa / xóa thẻ ---------- */

  function clearFormError() {
    ui.formError.textContent = '';
    [ui.cardDeck, ui.cardFront, ui.cardBack].forEach(function (f) { f.removeAttribute('aria-invalid'); });
  }

  function showFormError(errors) {
    var fields = { deck: ui.cardDeck, front: ui.cardFront, back: ui.cardBack };
    var order = ['front', 'back', 'deck'];
    var msgs = [];
    var first = null;
    order.forEach(function (key) {
      if (errors[key]) {
        msgs.push(errors[key]);
        fields[key].setAttribute('aria-invalid', 'true');
        if (!first) first = fields[key];
      }
    });
    ui.formError.textContent = msgs.join(' ');
    if (first) first.focus();
  }

  function setFormMode(editing) {
    ui.addTitle.textContent = editing ? 'Sửa thẻ' : 'Thêm thẻ mới';
    ui.btnSubmitCard.textContent = editing ? 'Lưu thay đổi' : 'Thêm thẻ';
    ui.btnCancelEdit.hidden = !editing;
  }

  function resetForm() {
    editingId = null;
    ui.cardForm.reset();
    clearFormError();
    setFormMode(false);
  }

  function startEdit(id) {
    var card = findCard(id);
    if (!card) return;
    editingId = id;
    ui.cardDeck.value = card.deck === core.DEFAULT_DECK ? '' : card.deck;
    ui.cardFront.value = card.front;
    ui.cardBack.value = card.back;
    clearFormError();
    setFormMode(true);
    ui.cardFront.scrollIntoView({ block: 'center' });
    ui.cardFront.focus();
    announce('Đang sửa thẻ: ' + card.front);
  }

  function handleSubmit(e) {
    e.preventDefault();
    clearFormError();
    var input = { deck: ui.cardDeck.value, front: ui.cardFront.value, back: ui.cardBack.value };
    var res = core.validateCard(input);
    if (!res.ok) { showFormError(res.errors); return; }

    if (editingId) {
      var card = findCard(editingId);
      if (card) {
        card.front = res.value.front;
        card.back = res.value.back;
        card.deck = res.value.deck;
        markEdited();
        var label = card.front;
        resetForm();
        renderAll();
        announce('Đã lưu thay đổi thẻ: ' + label);
        ui.cardFront.focus();
        return;
      }
      editingId = null;
    }

    var created = core.createCard(res.value, todayNow(), makeId());
    if (!created.ok) { showFormError(created.errors); return; }
    state.cards.push(created.value);
    markEdited();
    resetForm();
    if (session.ids.length === 0 && !session.finished) rebuildSession();
    renderAll();
    announce('Đã thêm thẻ vào bộ ' + created.value.deck + '. Thẻ mới sẽ xuất hiện trong buổi ôn khi đến hạn.');
    ui.cardFront.focus();
  }

  function removeCard(id) {
    var card = findCard(id);
    if (!card) return;
    var wasCurrent = session.ids[session.pos] === id;
    var wasEditing = editingId === id;
    var renderedBefore = filteredCards();
    var preIdx = -1;
    for (var r = 0; r < renderedBefore.length; r++) if (renderedBefore[r].id === id) preIdx = r;
    if (window.GocNhoSharedTrash) {
      window.GocNhoSharedTrash.push('the-nho', card.id, card.front, JSON.parse(JSON.stringify(card)));
    }
    state.cards = state.cards.filter(function (c) { return c.id !== id; });

    var idx = session.ids.indexOf(id);
    if (idx !== -1) {
      session.ids.splice(idx, 1);
      if (idx < session.pos) session.pos -= 1;
      if (idx === session.pos) session.flipped = false;
      if (session.pos >= session.ids.length) session.pos = Math.max(0, session.ids.length - 1);
      if (session.ids.length === 0) { session.finished = false; session.results = { again: 0, hard: 0, good: 0, easy: 0 }; session.pos = 0; }
    }
    if (editingId === id) resetForm();
    markEdited();
    renderAll();
    announce('Đã xóa thẻ: ' + card.front);

    // Focus không bao giờ rơi về body: luôn có đích thay thế nhìn thấy được.
    if (wasCurrent && !wasEditing) {
      var flip = ui.studyBody.querySelector('#btn-flip');
      if (flip) { flip.focus(); return; }
    }
    if (wasEditing) {
      ui.cardFront.focus();
      return;
    }
    var editBtns = ui.cardList.querySelectorAll('button[data-action="edit"]');
    if (editBtns.length) {
      var at = preIdx < 0 ? 0 : Math.min(preIdx, editBtns.length - 1);
      editBtns[at].focus();
    } else {
      ui.filterSearch.focus();
    }
  }

  /* ---------- Làm lại & xuất file ---------- */

  function resetToEmpty(message) {
    state = emptyState();
    editingId = null;
    rebuildSession();
    saveState();
    resetForm();
    renderAll();
    ui.cardFront.focus();
    announce(message);
  }

  function openResetDialog() {
    if (ui.confirmDialog && typeof ui.confirmDialog.showModal === 'function') {
      if (!ui.confirmDialog.open) ui.confirmDialog.showModal();
    } else if (window.confirm('Xóa toàn bộ thẻ và lịch sử ôn tập?')) {
      resetToEmpty('Đã xóa toàn bộ thẻ. Bạn có thể bắt đầu tạo bộ thẻ mới.');
    }
  }

  function buildExportText() {
    var today = todayNow();
    var s = core.computeStats(state.cards, today);
    var lines = [];
    lines.push('THẺ NHỚ — BỘ THẺ ÔN TẬP');
    lines.push('Xuất lúc: ' + formatNow());
    lines.push('');
    lines.push('TỔNG QUAN');
    lines.push('- Tổng số thẻ: ' + s.total + ' (mới ' + s.newCount + ', quá hạn ' + s.overdueCount +
      ', hạn hôm nay ' + s.todayCount + ', sắp tới ' + s.upcomingCount + ', thuộc lòng ' + s.masteredCount + ')');
    lines.push('- Lịch sử chấm: Quên ' + state.counts.again + ' · Khó ' + state.counts.hard +
      ' · Nhớ ' + state.counts.good + ' · Dễ ' + state.counts.easy + ' · ' + state.counts.sessions + ' buổi ôn');
    lines.push('');
    lines.push('DANH SÁCH THẺ');
    if (!state.cards.length) lines.push('- (trống)');
    state.cards.forEach(function (c, i) {
      var st = statusLabel(c, today);
      lines.push((i + 1) + '. [' + c.deck + '] ' + c.front);
      lines.push('   Đáp án: ' + c.back);
      lines.push('   Trạng thái: ' + st.text +
        ' · khoảng cách ' + c.intervalDays + ' ngày · đã ôn ' + c.reviews + ' lần' +
        (c.lapses ? ' · quên ' + c.lapses + ' lần' : '') +
        (c.due ? ' · hạn ' + core.displayDay(c.due) : ''));
    });
    lines.push('');
    lines.push('Ghi chú: lịch ôn được xếp theo mức Quên/Khó/Nhớ/Dễ bạn tự chấm (xem mục Cách xếp lịch ôn trong ứng dụng).');
    return lines.join('\r\n');
  }

  function formatNow() {
    var d = new Date();
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  function handleExport() {
    try {
      var blob = new Blob(['\uFEFF' + buildExportText()], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'bo-the-nho.txt';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      announce('Đã tạo tệp bo-the-nho.txt trong thư mục Tải về.');
    } catch (e) {
      announce('Trình duyệt không cho tạo tệp tải về.');
    }
  }

  /* ---------- Gắn sự kiện & khởi động ---------- */

  function cacheUI() {
    ui = {
      studyTitle: byId('study-title'),
      studyMeta: byId('study-meta'),
      progressWrap: byId('progress-wrap'),
      progressFill: byId('progress-fill'),
      sessionCount: byId('session-count'),
      studyBody: byId('study-body'),
      sampleBanner: byId('sample-banner'),
      btnClearSample: byId('btn-clear-sample'),
      statTotal: byId('stat-total'),
      statDue: byId('stat-due'),
      statNew: byId('stat-new'),
      statMastered: byId('stat-mastered'),
      countsLine: byId('counts-line'),
      addTitle: byId('add-title'),
      cardForm: byId('card-form'),
      cardDeck: byId('card-deck'),
      cardFront: byId('card-front'),
      cardBack: byId('card-back'),
      deckList: byId('deck-list'),
      formError: byId('form-error'),
      btnSubmitCard: byId('btn-submit-card'),
      btnCancelEdit: byId('btn-cancel-edit'),
      filterSearch: byId('filter-search'),
      filterDeck: byId('filter-deck'),
      cardList: byId('card-list'),
      listEmpty: byId('list-empty'),
      btnClearFilter: byId('btn-clear-filter'),
      listSummary: byId('list-summary'),
      btnExport: byId('btn-export'),
      btnReset: byId('btn-reset'),
      storageWarning: byId('storage-warning'),
      confirmDialog: byId('confirm-dialog'),
      confirmCancel: byId('confirm-cancel'),
      confirmOk: byId('confirm-ok'),
      srStatus: byId('sr-status')
    };
  }

  function wireEvents() {
    ui.cardForm.addEventListener('submit', handleSubmit);
    ui.btnCancelEdit.addEventListener('click', function () {
      resetForm();
      announce('Đã hủy sửa thẻ.');
      ui.cardFront.focus();
    });
    ui.cardForm.addEventListener('input', function () {
      if (ui.formError.textContent) clearFormError();
    });
    ui.filterSearch.addEventListener('input', renderList);
    ui.filterDeck.addEventListener('change', renderList);
    if (ui.btnClearFilter) {
      ui.btnClearFilter.addEventListener('click', function () {
        ui.filterSearch.value = '';
        ui.filterDeck.value = '';
        renderList();
        announce('Đã xóa điều kiện lọc.');
        ui.filterSearch.focus();
      });
    }

    ui.btnClearSample.addEventListener('click', function () {
      resetToEmpty('Đã xóa bộ thẻ mẫu. Bạn có thể tạo bộ thẻ của riêng mình.');
    });

    ui.btnReset.addEventListener('click', openResetDialog);
    ui.confirmCancel.addEventListener('click', function () { ui.confirmDialog.close(); });
    ui.confirmOk.addEventListener('click', function () {
      ui.confirmDialog.close();
      resetToEmpty('Đã xóa toàn bộ thẻ. Bạn có thể bắt đầu tạo bộ thẻ mới.');
    });
    ui.confirmDialog.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var focusables = [ui.confirmCancel, ui.confirmOk].filter(function (b) { return b && !b.disabled; });
      if (!focusables.length) return;
      var index = focusables.indexOf(document.activeElement);
      e.preventDefault();
      if (e.shiftKey) {
        focusables[index <= 0 ? focusables.length - 1 : index - 1].focus();
      } else {
        focusables[index === focusables.length - 1 || index === -1 ? 0 : index + 1].focus();
      }
    });
    ui.confirmDialog.addEventListener('click', function (e) {
      if (e.target !== ui.confirmDialog) return;
      var r = ui.confirmDialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        ui.confirmDialog.close();
      }
    });

    ui.btnExport.addEventListener('click', handleExport);
  }

  function init() {
    cacheUI();
    state = loadInitialState();
    /* Lưu dữ liệu mẫu ngay lần mở đầu để trang chủ và Văn Phòng Hôm Nay đọc được cùng một nguồn. */
    if (state.isSample) {
      try { if (window.localStorage.getItem(STORAGE_KEY) === null) saveState(); } catch (e) { /* bỏ qua khi trình duyệt chặn lưu trữ */ }
    }
    rebuildSession();
    wireEvents();
    resetForm();
    var hashCard = /^#card-(.+)$/.exec(window.location.hash || '');
    var hashCardId = hashCard ? decodeURIComponent(hashCard[1]) : null;
    if (hashCardId && state.cards.some(function (c) { return c.id === hashCardId; })) {
      if (ui.filterSearch) ui.filterSearch.value = '';
      if (ui.filterDeck) ui.filterDeck.value = '';
    }
    renderAll();
    if (hashCardId) {
      var cardEl = byId('card-' + hashCardId);
      if (cardEl) {
        cardEl.scrollIntoView({ block: 'center' });
      } else if (typeof announce === 'function') {
        announce('Không tìm thấy thẻ này (có thể đã bị xóa).');
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

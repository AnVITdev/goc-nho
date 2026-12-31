/*
 * Thói Quen — app.js
 * Theo dõi thói quen theo ngày tùy chọn (sửa được ngày cũ), chuỗi có
 * ngày nghỉ, bản đồ nhiệt theo tháng, đếm nghỉ mắt, nhật ký ngày riêng
 * tư, mục tiêu dài hạn, tổng kết tuần và kế hoạch tuần sau.
 * Mọi phép tính thuần nằm ở core.js (window.ThoiQuenCore).
 */
(function () {
  'use strict';

  var core = window.ThoiQuenCore;
  if (!core) return;

  var STORAGE_KEY = 'thoi-quen/v1';
  var NHIP_KEY = 'nhip-hoc/v1';
  var idSeq = 0;
  var announceTimer = null;

  var state = null;
  var ui = {};
  var openHabits = {};
  var selectedDay = null;
  var monthCursor = null;
  var journalMood = null;
  var journalDirty = false;
  var eye = {
    phase: 'work',
    running: false,
    endAt: 0,
    remainingMs: 0,
    totalMs: 0,
    tickId: null
  };

  function byId(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeId() {
    idSeq += 1;
    return 'h' + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function announce(message) {
    if (!ui.srStatus) return;
    window.clearTimeout(announceTimer);
    ui.srStatus.textContent = '';
    announceTimer = window.setTimeout(function () { ui.srStatus.textContent = message; }, 30);
  }

  function fmtDay(day) {
    return day ? day.slice(8, 10) + '/' + day.slice(5, 7) + '/' + day.slice(0, 4) : '';
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function fmtTime(ts) {
    var d = new Date(ts || Date.now());
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()) + ' ' +
      pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  function today() { return core.todayString(); }

  function shiftMonth(dayStr, delta) {
    var y = Number(dayStr.slice(0, 4));
    var m = Number(dayStr.slice(5, 7)) + delta;
    while (m < 1) { m += 12; y -= 1; }
    while (m > 12) { m -= 12; y += 1; }
    return y + '-' + pad2(m) + '-01';
  }

  /* ---------- Trạng thái & lưu trữ ---------- */

  function sampleState() {
    var t = today();
    var habits = [
      { id: 'habit-stretch', name: 'Giãn cơ buổi sáng', group: 'morning', kind: 'check', unit: '', targetAmount: 1, days: [], weeklyTarget: 0, active: true, createdDay: t },
      { id: 'habit-read', name: 'Đọc sách buổi tối', group: 'evening', kind: 'check', unit: '', targetAmount: 1, days: [1, 3, 5], weeklyTarget: 0, active: true, createdDay: t },
      { id: 'habit-water', name: 'Uống nước', group: 'any', kind: 'count', unit: 'ly', targetAmount: 8, days: [], weeklyTarget: 0, active: true, createdDay: t }
    ];
    var entries = {};
    entries['habit-stretch'] = {};
    entries['habit-stretch'][t] = { status: 'done', value: null, at: Date.now() };
    var journal = {};
    journal[t] = { answers: { nho: 'Một ngày khá yên tĩnh.' }, mood: 'tot', updatedAt: Date.now() };
    return {
      habits: habits,
      entries: entries,
      journal: journal,
      goals: [{
        id: 'goal-sample', title: 'Đọc 12 cuốn sách trong năm', deadlineDay: null,
        milestones: [
          { id: 'ms1', text: 'Đọc xong 3 cuốn đầu', dueDay: null, done: true },
          { id: 'ms2', text: 'Đọc xong 6 cuốn', dueDay: null, done: false }
        ]
      }],
      nextWeekPlan: [],
      eye: { workMin: 20, restSec: 20, cycles: 0, day: t },
      isSample: true
    };
  }

  function emptyState() {
    return {
      habits: [], entries: {}, journal: {}, goals: [], nextWeekPlan: [],
      eye: { workMin: 20, restSec: 20, cycles: 0, day: null },
      isSample: false
    };
  }

  function assignIds(items) {
    var used = {};
    return items.map(function (item) {
      var copy = {};
      Object.keys(item).forEach(function (k) { copy[k] = item[k]; });
      if (typeof copy.id !== 'string' || !copy.id || used[copy.id]) copy.id = makeId();
      used[copy.id] = true;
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
        norm.habits = assignIds(norm.habits);
        norm.goals = assignIds(norm.goals);
        norm.goals.forEach(function (g) { g.milestones = assignIds(g.milestones || []); });
        norm.nextWeekPlan = assignIds(norm.nextWeekPlan);
        norm.isSample = parsed.isSample === true;
        return norm;
      }
    }
    return sampleState();
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        habits: state.habits,
        entries: state.entries,
        journal: state.journal,
        goals: state.goals,
        nextWeekPlan: state.nextWeekPlan,
        eye: state.eye,
        eyeSession: state.eyeSession || null,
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

  function findHabit(id) {
    for (var i = 0; i < state.habits.length; i++) {
      if (state.habits[i].id === id) return state.habits[i];
    }
    return null;
  }

  /* ---------- Thói quen theo ngày ---------- */

  function scheduleText(habit) {
    if (!habit.days || !habit.days.length) return 'Hằng ngày';
    return habit.days.map(function (d) { return core.WEEKDAY_LABELS[d - 1]; }).join(', ');
  }

  function setEntry(habit, status, value) {
    if (!state.entries[habit.id]) state.entries[habit.id] = {};
    if (status === null) {
      delete state.entries[habit.id][selectedDay];
    } else {
      state.entries[habit.id][selectedDay] = {
        status: status,
        value: status === 'skip' ? null : value,
        at: Date.now()
      };
    }
    if (!Object.keys(state.entries[habit.id]).length) delete state.entries[habit.id];
    markEdited();
    renderHabits();
    renderHeatmap();
    renderSummary();
  }

  function buildWeekStrip(habit) {
    var days = core.weekDays(selectedDay);
    var labels = [];
    var strip = el('span', 'habit-week');
    days.forEach(function (day, idx) {
      var occ = core.occurrenceStatus(habit, state.entries, day);
      var cls = 'week-dot';
      var stateText = 'chưa tới';
      if (!occ.scheduled) {
        cls += ' is-off';
        stateText = 'không đặt lịch';
      } else if (occ.satisfied) {
        cls += ' is-done';
        stateText = 'xong';
      } else if (occ.skipped) {
        cls += ' is-skip';
        stateText = 'nghỉ';
      } else if (day < today()) {
        cls += ' is-missed';
        stateText = 'chưa làm';
      }
      if (day === selectedDay) cls += ' is-today';
      var dot = el('span', cls);
      strip.appendChild(dot);
      labels.push(core.WEEKDAY_LABELS[idx] + ' ' + stateText);
    });
    strip.setAttribute('role', 'img');
    strip.setAttribute('aria-label', 'Tuần này: ' + labels.join(', ') + '.');
    strip.title = 'Tuần này: ' + labels.join(' · ');
    return strip;
  }

  function buildHabitRow(habit) {
    var li = el('li', 'habit-row');
    li.id = 'habit-' + habit.id;
    var occ = core.occurrenceStatus(habit, state.entries, selectedDay);
    if (occ.satisfied) li.classList.add('is-done');
    if (occ.skipped) li.classList.add('is-skip');
    var isOpen = openHabits[habit.id] === true;
    if (isOpen) li.classList.add('is-open');

    var detailId = 'habit-detail-' + habit.id;
    var details = null;
    var moreBtn = null;

    var head = el('div', 'habit-head');
    var title = el('div', 'habit-title');
    title.appendChild(el('span', 'habit-name', habit.name));
    title.appendChild(buildWeekStrip(habit));
    head.appendChild(title);
    if (occ.skipped) {
      head.appendChild(el('span', 'habit-mark', 'Nghỉ'));
    } else if (occ.satisfied) {
      head.appendChild(el('span', 'habit-mark', 'Đã xong'));
    }

    if (occ.scheduled) {
      var doneBtn = el('button', 'habit-quick', occ.satisfied ? '✓ Xong' : 'Xong');
      doneBtn.type = 'button';
      doneBtn.setAttribute('aria-pressed', occ.satisfied ? 'true' : 'false');
      doneBtn.setAttribute('aria-label', (occ.satisfied ? 'Bỏ đánh dấu xong ' : 'Đánh dấu xong ') + habit.name);
      doneBtn.addEventListener('click', function () {
        if (occ.satisfied) setEntry(habit, null, null);
        else setEntry(habit, 'done', habit.kind === 'count' ? habit.targetAmount : null);
      });
      head.appendChild(doneBtn);
    }

    moreBtn = el('button', 'habit-more');
    moreBtn.type = 'button';
    moreBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    moreBtn.setAttribute('aria-controls', detailId);
    moreBtn.setAttribute('aria-label', 'Chi tiết thói quen ' + habit.name);
    moreBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6"/></svg>';
    moreBtn.addEventListener('click', function () {
      var open = li.classList.toggle('is-open');
      details.hidden = !open;
      moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) openHabits[habit.id] = true;
      else delete openHabits[habit.id];
    });
    head.appendChild(moreBtn);
    li.appendChild(head);

    details = el('div', 'habit-details');
    details.id = detailId;
    details.hidden = !isOpen;

    var actions = el('div', 'habit-detail-actions');
    if (occ.scheduled) {
      var skipBtn = el('button', 'btn btn--ghost btn--small',
        occ.skipped ? 'Hủy nghỉ' : 'Báo nghỉ');
      skipBtn.type = 'button';
      skipBtn.addEventListener('click', function () {
        if (occ.skipped) setEntry(habit, null, null);
        else setEntry(habit, 'skip', null);
        announce(occ.skipped
          ? 'Đã hủy báo nghỉ của ' + habit.name + '.'
          : 'Đã báo nghỉ ' + habit.name + ' ngày ' + fmtDay(selectedDay) + '. Ngày nghỉ không phá chuỗi.');
      });
      actions.appendChild(skipBtn);
    }

    var pauseBtn = el('button', 'btn btn--ghost btn--small', 'Tạm dừng');
    pauseBtn.type = 'button';
    pauseBtn.addEventListener('click', function () {
      habit.active = false;
      delete openHabits[habit.id];
      markEdited();
      renderHabits();
      renderHeatmap();
      renderSummary();
      announce('Đã tạm dừng thói quen: ' + habit.name + '.');
    });
    actions.appendChild(pauseBtn);

    var delBtn = el('button', 'icon-btn', '×');
    delBtn.type = 'button';
    delBtn.setAttribute('aria-label', 'Xóa thói quen ' + habit.name);
    delBtn.addEventListener('click', function () {
      if (window.confirm && !window.confirm('Xóa thói quen "' + habit.name + '" và toàn bộ lịch sử của nó?')) return;
      if (window.GocNhoSharedTrash) {
        window.GocNhoSharedTrash.push('thoi-quen', habit.id, habit.name, {
          habit: JSON.parse(JSON.stringify(habit)),
          entries: JSON.parse(JSON.stringify(state.entries[habit.id] || {}))
        });
      }
      state.habits = state.habits.filter(function (h) { return h.id !== habit.id; });
      delete state.entries[habit.id];
      delete openHabits[habit.id];
      state.nextWeekPlan = (state.nextWeekPlan || []).filter(function (p) { return p.sourceId !== habit.id; });
      markEdited();
      renderHabits();
      renderHeatmap();
      renderSummary();
      renderPlan();
      announce('Đã xóa thói quen: ' + habit.name + '.');
    });
    actions.appendChild(delBtn);
    details.appendChild(actions);
    li.appendChild(details);
    return li;
  }

  function renderHabits() {
    if (!ui.selectedDayLabel) return;
    var isToday = selectedDay === today();
    ui.selectedDayLabel.textContent = (isToday ? 'Hôm nay — ' : '') + fmtDay(selectedDay) +
      ' (' + core.WEEKDAY_LABELS[core.weekdayOf(selectedDay) - 1] + ')';
    var groups = { morning: ui.routineMorning, evening: ui.routineEvening, any: ui.routineAny };
    Object.keys(groups).forEach(function (k) { groups[k].textContent = ''; });
    ui.pausedList.textContent = '';
    var activeCount = 0;
    var groupCount = { morning: 0, evening: 0, any: 0 };
    var pausedCount = 0;
    state.habits.forEach(function (habit) {
      if (habit.active === false) {
        var li = el('li', 'habit-row');
        var main = el('div', 'habit-main');
        main.appendChild(el('span', 'habit-name', habit.name));
        main.appendChild(el('span', 'habit-meta', scheduleText(habit) + ' · đang tạm dừng'));
        li.appendChild(main);
        var resume = el('button', 'btn btn--small', 'Mở lại');
        resume.type = 'button';
        resume.addEventListener('click', function () {
          habit.active = true;
          markEdited();
          renderHabits();
          renderHeatmap();
          renderSummary();
        });
        li.appendChild(resume);
        ui.pausedList.appendChild(li);
        pausedCount += 1;
        return;
      }
      activeCount += 1;
      groupCount[habit.group] += 1;
      groups[habit.group].appendChild(buildHabitRow(habit));
    });
    ui.habitEmpty.hidden = activeCount > 0;
    if (ui.todayProgress) {
      var schedToday = 0;
      var doneToday = 0;
      state.habits.forEach(function (h) {
        if (h.active === false) return;
        var o = core.occurrenceStatus(h, state.entries, selectedDay);
        if (!o.scheduled) return;
        schedToday += 1;
        if (o.satisfied) doneToday += 1;
      });
      ui.todayProgress.hidden = schedToday === 0;
      ui.todayProgress.textContent = doneToday + '/' + schedToday + ' xong';
    }
    if (ui.morningTitle) ui.morningTitle.hidden = groupCount.morning === 0;
    if (ui.eveningTitle) ui.eveningTitle.hidden = groupCount.evening === 0;
    if (ui.anyTitle) ui.anyTitle.hidden = groupCount.any === 0;
    ui.pausedEmpty.hidden = pausedCount > 0;
  }

  function handleAddHabit(e) {
    e.preventDefault();
    ui.habitError.textContent = '';
    var days = [];
    ui.habitDays.querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) {
      days.push(Number(cb.value));
    });
    var res = core.validateHabit({
      name: ui.habitName.value,
      group: ui.habitGroup.value,
      kind: ui.habitKind.value,
      unit: ui.habitUnit.value,
      targetAmount: ui.habitTarget.value,
      days: days,
      weeklyTarget: ui.habitWeekly.value
    });
    if (!res.ok) {
      ui.habitError.textContent = [res.errors.name, res.errors.targetAmount, res.errors.weeklyTarget, res.errors.unit]
        .filter(Boolean).join(' ');
      ui.habitName.focus();
      return;
    }
    var habit = {
      id: makeId(),
      name: res.value.name,
      group: res.value.group,
      kind: res.value.kind,
      unit: res.value.unit,
      targetAmount: res.value.targetAmount,
      days: res.value.days,
      weeklyTarget: res.value.weeklyTarget,
      active: true,
      createdDay: today()
    };
    state.habits.push(habit);
    markEdited();
    renderHabits();
    renderHeatmap();
    renderSummary();
    ui.habitForm.reset();
    ui.habitKind.value = 'check';
    ui.habitCountRow.hidden = true;
    announce('Đã thêm thói quen: ' + habit.name + '.');
    closeLayer();
  }

  /* ---------- Bản đồ nhiệt ---------- */

  function renderHeatmap() {
    var grid = ui.heatmapGrid;
    if (!grid) return;
    grid.textContent = '';
    if (!monthCursor) monthCursor = selectedDay;
    ui.heatmapLabel.textContent = 'Tháng ' + monthCursor.slice(5, 7) + '/' + monthCursor.slice(0, 4);
    core.WEEKDAY_LABELS.forEach(function (label) {
      grid.appendChild(el('span', 'heat-head', label));
    });
    var cells = core.heatmapMonth(state.habits, state.entries, monthCursor);
    cells.forEach(function (cell) {
      var btn = el('button', 'heat-cell level-' + cell.level +
        (cell.inMonth ? '' : ' is-outside') +
        (cell.day === today() ? ' is-today' : '') +
        (cell.day === selectedDay ? ' is-selected' : ''), String(Number(cell.day.slice(8, 10))));
      btn.type = 'button';
      btn.dataset.day = cell.day;
      btn.title = fmtDay(cell.day) + ': ' + cell.done + '/' + cell.scheduled + ' thói quen đạt';
      btn.setAttribute('aria-label', 'Ngày ' + fmtDay(cell.day) + ', đạt ' + cell.done + '/' + cell.scheduled);
      btn.addEventListener('click', function () { selectDay(cell.day); closeLayer(); });
      grid.appendChild(btn);
    });
  }

  /* ---------- Nghỉ mắt 20–20–20 ---------- */

  function eyeConfig() {
    var work = Number(ui.eyeWork.value);
    var rest = Number(ui.eyeRest.value);
    return {
      workMin: isFinite(work) && Math.floor(work) === work && work >= 1 && work <= 180 ? work : 20,
      restSec: isFinite(rest) && Math.floor(rest) === rest && rest >= 5 && rest <= 600 ? rest : 20,
      valid: isFinite(work) && Math.floor(work) === work && work >= 1 && work <= 180 &&
        isFinite(rest) && Math.floor(rest) === rest && rest >= 5 && rest <= 600
    };
  }

  function eyeTotalFor(phase, cfg) {
    return phase === 'rest' ? cfg.restSec * 1000 : cfg.workMin * 60000;
  }

  function eyeRemainingMs() {
    if (eye.running && eye.endAt) return Math.max(0, eye.endAt - Date.now());
    return Math.max(0, eye.remainingMs);
  }

  function fmtClock(ms) {
    var totalSec = Math.ceil(ms / 1000);
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    return pad2(m) + ':' + pad2(s);
  }

  function eyeCyclesToday() {
    return state.eye && state.eye.day === today() ? state.eye.cycles : 0;
  }

  function renderEye() {
    var remain = eyeRemainingMs();
    if (!remain && !eye.totalMs) {
      var cfg = eyeConfig();
      remain = eyeTotalFor(eye.phase, cfg);
      eye.totalMs = remain;
      eye.remainingMs = remain;
    }
    ui.eyeDisplay.textContent = fmtClock(remain);
    ui.eyePhase.textContent = eye.running
      ? (eye.phase === 'rest' ? 'Đang nghỉ mắt — nhìn xa khoảng 6 mét' : 'Đang làm việc — tới giờ nghỉ mắt sẽ tự chuyển')
      : 'Sẵn sàng';
    ui.btnEyeToggle.textContent = eye.running ? 'Tạm dừng' : (eye.remainingMs < eye.totalMs && eye.remainingMs > 0 ? 'Tiếp tục' : 'Bắt đầu');
    ui.eyeCycles.textContent = String(eyeCyclesToday());
  }

  function stopEyeTick() {
    if (eye.tickId !== null) {
      window.clearInterval(eye.tickId);
      eye.tickId = null;
    }
  }

  function completeEyePhase() {
    var cfg = eyeConfig();
    if (eye.phase === 'work') {
      eye.phase = 'rest';
      eye.totalMs = eyeTotalFor('rest', cfg);
      eye.remainingMs = eye.totalMs;
      eye.endAt = Date.now() + eye.remainingMs;
      saveEyeSession();
      announce('Đã tới giờ nghỉ mắt. Hãy nhìn xa khoảng 6 mét.');
    } else {
      var t = today();
      if (!state.eye || state.eye.day !== t) {
        state.eye = { workMin: cfg.workMin, restSec: cfg.restSec, cycles: 0, day: t };
      }
      state.eye.cycles += 1;
      state.eye.workMin = cfg.workMin;
      state.eye.restSec = cfg.restSec;
      state.eye.day = t;
      eye.phase = 'work';
      eye.totalMs = eyeTotalFor('work', cfg);
      eye.remainingMs = eye.totalMs;
      eye.endAt = Date.now() + eye.remainingMs;
      saveEyeSession();
      announce('Đã hoàn thành một chu kỳ nghỉ mắt hôm nay: ' + state.eye.cycles + '.');
    }
    renderEye();
  }

  function tickEye() {
    if (!eye.running) return;
    if (Date.now() >= eye.endAt) completeEyePhase();
    else renderEye();
  }

  function toggleEye() {
    var cfg = eyeConfig();
    if (!cfg.valid) {
      ui.eyeError.textContent = 'Phút làm việc phải là số nguyên 1–180, giây nghỉ mắt 5–600.';
      return;
    }
    ui.eyeError.textContent = '';
    if (eye.running) {
      eye.remainingMs = eyeRemainingMs();
      eye.running = false;
      eye.endAt = 0;
      stopEyeTick();
      saveEyeSession();
      renderEye();
      announce('Đã tạm dừng bộ đếm nghỉ mắt.');
      return;
    }
    if (!eye.totalMs || eye.remainingMs <= 0 || eye.remainingMs >= eye.totalMs) {
      eye.phase = 'work';
      eye.totalMs = eyeTotalFor('work', cfg);
      eye.remainingMs = eye.totalMs;
    }
    eye.endAt = Date.now() + eye.remainingMs;
    eye.running = true;
    stopEyeTick();
    eye.tickId = window.setInterval(tickEye, 200);
    saveEyeSession();
    renderEye();
    announce('Đã bắt đầu: ' + cfg.workMin + ' phút làm việc, ' + cfg.restSec + ' giây nghỉ mắt.');
  }

  function resetEye() {
    stopEyeTick();
    var cfg = eyeConfig();
    eye.running = false;
    eye.phase = 'work';
    eye.endAt = 0;
    eye.totalMs = eyeTotalFor('work', cfg);
    eye.remainingMs = eye.totalMs;
    state.eyeSession = null;
    saveState();
    renderEye();
    announce('Đã đặt lại bộ đếm nghỉ mắt.');
  }

  function saveEyeSession() {
    var cfg = eyeConfig();
    if (!state.eye || typeof state.eye !== 'object') {
      state.eye = { workMin: cfg.workMin, restSec: cfg.restSec, cycles: 0, day: today() };
    }
    state.eye.workMin = cfg.workMin;
    state.eye.restSec = cfg.restSec;
    state.eyeSession = {
      phase: eye.phase,
      running: eye.running,
      endAt: eye.running ? eye.endAt : null,
      remainingMs: eye.running ? eyeRemainingMs() : Math.max(0, eye.remainingMs),
      totalMs: eye.totalMs
    };
    saveState();
  }

  function restoreEyeSession() {
    var sess = state.eyeSession;
    if (!sess || typeof sess !== 'object') return;
    var cfg = {
      workMin: state.eye && state.eye.workMin ? state.eye.workMin : 20,
      restSec: state.eye && state.eye.restSec ? state.eye.restSec : 20
    };
    if (sess.running && sess.endAt && typeof core.advanceEyeSession !== 'function') {
      eye.phase = sess.phase === 'rest' ? 'rest' : 'work';
      eye.totalMs = sess.totalMs || eyeTotalFor(eye.phase, cfg);
      eye.remainingMs = Math.min(Math.max(0, sess.remainingMs || 0), eye.totalMs);
      eye.running = false;
      eye.endAt = 0;
      return;
    }
    if (sess.running && sess.endAt) {
      var adv = core.advanceEyeSession(sess, Date.now(), cfg);
      if (!adv.session) return;
      if (adv.cyclesEarned > 0) {
        var t = today();
        if (!state.eye || state.eye.day !== t) {
          state.eye = { workMin: cfg.workMin, restSec: cfg.restSec, cycles: 0, day: t };
        }
        state.eye.cycles = (state.eye.cycles || 0) + adv.cyclesEarned;
      }
      eye.phase = adv.session.phase;
      eye.totalMs = adv.session.totalMs || eyeTotalFor(adv.session.phase, cfg);
      eye.endAt = adv.session.endAt;
      eye.remainingMs = adv.session.remainingMs;
      eye.running = true;
      stopEyeTick();
      eye.tickId = window.setInterval(tickEye, 200);
      saveEyeSession();
    } else {
      eye.phase = sess.phase === 'rest' ? 'rest' : 'work';
      eye.totalMs = sess.totalMs || eyeTotalFor(eye.phase, cfg);
      eye.remainingMs = Math.min(Math.max(0, sess.remainingMs || 0), eye.totalMs);
      eye.running = false;
      eye.endAt = 0;
    }
  }

  /* ---------- Nhật ký ngày ---------- */

  function buildMoodRow() {
    ui.moodRow.textContent = '';
    core.MOODS.forEach(function (mood) {
      var btn = el('button', 'btn btn--small mood-btn', core.MOOD_LABEL[mood]);
      btn.type = 'button';
      btn.dataset.mood = mood;
      btn.setAttribute('aria-pressed', journalMood === mood ? 'true' : 'false');
      btn.addEventListener('click', function () {
        journalMood = journalMood === mood ? null : mood;
        journalDirty = true;
        buildMoodRow();
      });
      ui.moodRow.appendChild(btn);
    });
  }

  function renderJournal() {
    var item = state.journal[selectedDay] || { answers: {}, mood: null };
    journalMood = item.mood || null;
    journalDirty = false;
    buildMoodRow();
    ui.journalAnswers.textContent = '';
    core.JOURNAL_QUESTIONS.forEach(function (q) {
      var field = el('div', 'field');
      var label = el('label', '', q.text);
      label.htmlFor = 'journal-' + q.id;
      var area = document.createElement('textarea');
      area.id = 'journal-' + q.id;
      area.rows = 3;
      area.maxLength = core.ANSWER_MAX;
      area.value = item.answers[q.id] || '';
      area.dataset.questionId = q.id;
      area.addEventListener('input', function () { journalDirty = true; });
      field.appendChild(label);
      field.appendChild(area);
      ui.journalAnswers.appendChild(field);
    });
    ui.journalStatus.textContent = item.updatedAt
      ? 'Nhật ký ngày ' + fmtDay(selectedDay) + ' đã lưu lúc ' + fmtTime(item.updatedAt) + '.'
      : '';
  }

  function collectJournal() {
    var answers = {};
    ui.journalAnswers.querySelectorAll('textarea[data-question-id]').forEach(function (area) {
      answers[area.dataset.questionId] = area.value;
    });
    return { answers: answers, mood: journalMood };
  }

  function saveJournal(announceIt) {
    var res = core.validateJournal(collectJournal());
    if (!res.ok) {
      ui.journalStatus.textContent = 'Nhật ký chưa hợp lệ: hãy kiểm tra lại các câu trả lời và tâm trạng.';
      return false;
    }
    var hasContent = Object.keys(res.value.answers).length > 0 || res.value.mood;
    if (hasContent) {
      state.journal[selectedDay] = {
        answers: res.value.answers,
        mood: res.value.mood,
        updatedAt: Date.now()
      };
    } else {
      delete state.journal[selectedDay];
    }
    markEdited();
    journalDirty = false;
    if (announceIt) {
      ui.journalStatus.textContent = hasContent
        ? 'Đã lưu nhật ký ngày ' + fmtDay(selectedDay) + '.'
        : 'Đã xóa nội dung nhật ký của ngày ' + fmtDay(selectedDay) + '.';
      announce(ui.journalStatus.textContent);
    }
    renderSummary();
    return true;
  }

  /* ---------- Tổng kết tuần & kế hoạch tuần sau ---------- */

  function readNhip() {
    var nhipCore = window.NhipHocCore;
    if (!nhipCore) return null;
    var raw = null;
    try { raw = window.localStorage.getItem(NHIP_KEY); } catch (e) { return null; }
    if (!raw) return { tasks: [], sessions: [] };
    try { return nhipCore.normalizeState(JSON.parse(raw)); } catch (e) { return null; }
  }

  function renderSummary() {
    if (!ui.summaryList) return;
    var monday = core.mondayOf(selectedDay);
    var summary = core.weeklySummary(state.habits, state.entries, state.journal, monday);
    ui.summaryLabel.textContent = 'Tuần ' + fmtDay(summary.monday) + ' – ' + fmtDay(summary.sunday);
    ui.summaryTotal.textContent = 'Thói quen: đạt ' + summary.done + '/' + summary.scheduled +
      ' lần đặt lịch (' + summary.pct + '%) · Nhật ký ' + summary.journalDays + '/7 ngày' +
      (Object.keys(summary.moodCounts).length
        ? ' · Tâm trạng: ' + Object.keys(summary.moodCounts).map(function (m) {
          return core.MOOD_LABEL[m] + ' ×' + summary.moodCounts[m];
        }).join(', ')
        : '');
    var nhipState = readNhip();
    if (nhipState) {
      var minutes = 0;
      core.weekDays(monday).forEach(function (d) {
        minutes += window.NhipHocCore.summarizeDay(nhipState.sessions, d).minutes;
      });
      var dueThisWeek = (nhipState.tasks || []).filter(function (t) {
        return !t.parentId && t.status !== 'done' && t.dueDay >= summary.monday && t.dueDay <= summary.sunday;
      }).length;
      ui.summaryStudy.textContent = 'Nhịp Học tuần này: ' + minutes + ' phút tập trung · ' +
        dueThisWeek + ' việc mở có hạn trong tuần.';
    } else {
      ui.summaryStudy.textContent = 'Chưa đọc được dữ liệu Nhịp Học để cộng phút học của tuần.';
    }
    ui.summaryList.textContent = '';
    summary.perHabit.forEach(function (row) {
      var li = el('li', 'habit-row');
      var main = el('div', 'habit-main');
      main.appendChild(el('span', 'habit-name', row.name));
      main.appendChild(el('span', 'habit-meta',
        'Đạt ' + row.done + '/' + row.scheduled + ' lần (' + row.pct + '%) · Chuỗi hiện tại ' + row.streak + ' lần đạt'));
      li.appendChild(main);
      ui.summaryList.appendChild(li);
    });
    if (!summary.perHabit.length) {
      ui.summaryList.appendChild(el('li', 'list-empty', 'Chưa có thói quen nào để tổng kết.'));
    }
  }

  function renderPlan() {
    var list = ui.nextPlanList;
    list.textContent = '';
    var items = (state.nextWeekPlan || []).slice().sort(function (a, b) {
      if (a.day !== b.day) return a.day < b.day ? -1 : 1;
      return a.title.localeCompare(b.title, 'vi');
    });
    items.forEach(function (item) {
      var li = el('li', 'habit-row');
      var check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = item.done === true;
      check.setAttribute('aria-label', 'Đánh dấu xong mục kế hoạch: ' + item.title);
      check.addEventListener('change', function () {
        item.done = check.checked;
        markEdited();
      });
      li.appendChild(check);
      var main = el('div', 'habit-main');
      main.appendChild(el('span', 'habit-name', item.title));
      main.appendChild(el('span', 'habit-meta',
        fmtDay(item.day) + ' · ' + (item.source === 'nhip' ? 'từ Nhịp Học' : 'từ thói quen')));
      li.appendChild(main);
      var del = el('button', 'icon-btn', '×');
      del.type = 'button';
      del.setAttribute('aria-label', 'Xóa mục kế hoạch: ' + item.title);
      del.addEventListener('click', function () {
        state.nextWeekPlan = (state.nextWeekPlan || []).filter(function (p) { return p.id !== item.id; });
        markEdited();
        renderPlan();
      });
      li.appendChild(del);
      list.appendChild(li);
    });
    ui.nextPlanEmpty.hidden = items.length > 0;
  }

  function handleGeneratePlan() {
    var nhipState = readNhip();
    if (!nhipState) {
      ui.planStatus.textContent = 'Chưa đọc được dữ liệu Nhịp Học nên chưa tạo được kế hoạch tuần sau.';
      return;
    }
    var generated = core.generateNextWeekPlan({
      habits: state.habits,
      entries: state.entries,
      nhipTasks: nhipState.tasks || [],
      fromDay: today()
    });
    var existingKeys = {};
    (state.nextWeekPlan || []).forEach(function (p) { existingKeys[core.planItemKey(p)] = true; });
    var added = 0;
    generated.forEach(function (item) {
      var key = core.planItemKey(item);
      if (existingKeys[key]) return;
      existingKeys[key] = true;
      state.nextWeekPlan.push({
        id: makeId(),
        source: item.source,
        sourceId: item.sourceId,
        title: item.title,
        day: item.day,
        dueDay: item.dueDay,
        done: false
      });
      added += 1;
    });
    markEdited();
    renderPlan();
    ui.planStatus.textContent = added > 0
      ? 'Đã thêm ' + added + ' mục vào kế hoạch tuần sau.'
      : 'Không thêm mục mới: các việc dang dở đã có trong kế hoạch tuần sau.';
    announce(ui.planStatus.textContent);
  }

  /* ---------- Mục tiêu dài hạn ---------- */

  function renderGoals() {
    var list = ui.goalList;
    list.textContent = '';
    (state.goals || []).forEach(function (goal) {
      var progress = core.goalProgress(goal);
      var li = el('li', 'habit-row');
      var main = el('div', 'habit-main');
      main.appendChild(el('span', 'habit-name', goal.title));
      var meta = 'Cột mốc: ' + progress.done + '/' + progress.total + ' (' + progress.pct + '%)';
      if (goal.deadlineDay) meta += ' · Hạn ' + fmtDay(goal.deadlineDay);
      main.appendChild(el('span', 'habit-meta', meta));
      var bar = el('div', 'goal-bar');
      var fill = el('div', 'goal-bar__fill');
      fill.style.width = progress.pct + '%';
      bar.appendChild(fill);
      main.appendChild(bar);
      li.appendChild(main);

      var del = el('button', 'icon-btn', '×');
      del.type = 'button';
      del.setAttribute('aria-label', 'Xóa mục tiêu: ' + goal.title);
      del.addEventListener('click', function () {
        if (window.confirm && !window.confirm('Xóa mục tiêu "' + goal.title + '" và các cột mốc của nó?')) return;
        state.goals = state.goals.filter(function (g) { return g.id !== goal.id; });
        markEdited();
        renderGoals();
      });
      li.appendChild(del);

      var msList = el('ul', 'mini-list');
      (goal.milestones || []).forEach(function (ms) {
        var mli = el('li', '');
        var check = document.createElement('input');
        check.type = 'checkbox';
        check.checked = ms.done === true;
        check.dataset.milestoneGoal = goal.id;
        check.dataset.milestoneId = ms.id;
        check.setAttribute('aria-label', 'Đánh dấu xong cột mốc: ' + ms.text);
        mli.appendChild(check);
        mli.appendChild(el('span', '', ms.text + (ms.dueDay ? ' · hạn ' + fmtDay(ms.dueDay) : '')));
        msList.appendChild(mli);
      });
      li.appendChild(msList);

      var form = el('form', 'milestone-form');
      form.dataset.goalId = goal.id;
      var textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.name = 'milestoneText';
      textInput.maxLength = 120;
      textInput.placeholder = 'Cột mốc mới…';
      textInput.setAttribute('aria-label', 'Tên cột mốc cho mục tiêu ' + goal.title);
      form.appendChild(textInput);
      var dueInput = document.createElement('input');
      dueInput.type = 'date';
      dueInput.name = 'milestoneDue';
      dueInput.setAttribute('aria-label', 'Hạn cột mốc (tùy chọn)');
      form.appendChild(dueInput);
      var addBtn = el('button', 'btn btn--small', 'Thêm cột mốc');
      addBtn.type = 'submit';
      form.appendChild(addBtn);
      li.appendChild(form);

      list.appendChild(li);
    });
    ui.goalEmpty.hidden = (state.goals || []).length > 0;
  }

  function handleGoalSubmit(e) {
    e.preventDefault();
    var res = core.validateGoal({ title: ui.goalTitle.value, deadlineDay: ui.goalDeadline.value || null });
    if (!res.ok) {
      ui.goalError.textContent = [res.errors.title, res.errors.deadlineDay].filter(Boolean).join(' ');
      ui.goalTitle.focus();
      return;
    }
    ui.goalError.textContent = '';
    if (!Array.isArray(state.goals)) state.goals = [];
    state.goals.push({
      id: makeId(), title: res.value.title, deadlineDay: res.value.deadlineDay, milestones: []
    });
    markEdited();
    renderGoals();
    ui.goalTitle.value = '';
    ui.goalDeadline.value = '';
    announce('Đã thêm mục tiêu: ' + res.value.title + '.');
    ui.goalTitle.focus();
  }

  function handleGoalListSubmit(e) {
    var form = e.target && e.target.closest ? e.target.closest('form.milestone-form') : null;
    if (!form) return;
    e.preventDefault();
    var goal = null;
    (state.goals || []).forEach(function (g) { if (g.id === form.dataset.goalId) goal = g; });
    if (!goal) return;
    var text = String(form.elements.milestoneText.value || '').trim();
    if (!text || text.length > 120) {
      announce('Hãy nhập tên cột mốc tối đa 120 ký tự.');
      form.elements.milestoneText.focus();
      return;
    }
    var due = form.elements.milestoneDue.value || null;
    if (due && !core.isValidDay(due)) {
      announce('Hạn cột mốc không hợp lệ.');
      form.elements.milestoneDue.focus();
      return;
    }
    if (!Array.isArray(goal.milestones)) goal.milestones = [];
    goal.milestones.push({ id: makeId(), text: text, dueDay: due, done: false });
    markEdited();
    renderGoals();
    announce('Đã thêm cột mốc cho mục tiêu: ' + goal.title + '.');
  }

  function handleGoalListChange(e) {
    var check = e.target && e.target.closest ? e.target.closest('input[data-milestone-goal]') : null;
    if (!check) return;
    var goal = null;
    (state.goals || []).forEach(function (g) { if (g.id === check.dataset.milestoneGoal) goal = g; });
    if (!goal) return;
    (goal.milestones || []).forEach(function (ms) {
      if (ms.id === check.dataset.milestoneId) ms.done = check.checked;
    });
    markEdited();
    renderGoals();
  }

  /* ---------- Ngày đang chọn ---------- */

  function selectDay(day) {
    if (!core.isValidDay(day)) return;
    if (journalDirty) saveJournal(false);
    selectedDay = day;
    monthCursor = day;
    ui.selectedDay.value = day;
    renderHabits();
    renderHeatmap();
    renderJournal();
    renderSummary();
  }

  /* ---------- Gắn sự kiện & khởi tạo ---------- */

  /* ---------- Lớp menu "Mục khác" ---------- */

  function showMenu() {
    if (!ui.moreLayer) return;
    ui.moreMenu.hidden = false;
    ui.moreView.hidden = true;
    ui.moreBack.hidden = true;
    ui.moreTitle.textContent = 'Mục khác';
    ui.morePanel.scrollTop = 0;
  }

  function showPanel(name) {
    if (!ui.moreLayer) return;
    var target = null;
    ui.moreView.querySelectorAll('[data-panel]').forEach(function (sec) {
      var match = sec.getAttribute('data-panel') === name;
      sec.hidden = !match;
      if (match) target = sec;
    });
    if (!target) return;
    ui.moreMenu.hidden = true;
    ui.moreView.hidden = false;
    ui.moreBack.hidden = false;
    ui.moreTitle.textContent = target.getAttribute('data-title') || 'Mục khác';
    ui.morePanel.scrollTop = 0;
    if (name === 'heatmap') renderHeatmap();
    if (name === 'eye') renderEye();
    if (name === 'journal') renderJournal();
    if (name === 'goals') renderGoals();
    if (name === 'summary') { renderSummary(); renderPlan(); }
    if (name === 'add') ui.habitName.focus();
  }

  function openLayer(panel) {
    if (!ui.moreLayer) return;
    ui.moreLayer.hidden = false;
    document.body.classList.add('layer-open');
    if (panel) showPanel(panel);
    else showMenu();
  }

  function closeLayer() {
    if (!ui.moreLayer || ui.moreLayer.hidden) return;
    ui.moreLayer.hidden = true;
    document.body.classList.remove('layer-open');
  }

  function cacheUI() {
    ui = {
      btnMore: byId('btn-more'),
      fabAdd: byId('fab-add'),
      moreLayer: byId('more-layer'),
      moreMenu: byId('more-menu'),
      moreView: byId('more-view'),
      moreBack: byId('more-back'),
      moreTitle: byId('more-title'),
      morePanel: document.querySelector('#more-layer .layer__panel'),
      storageWarning: byId('storage-warning'),
      selectedDay: byId('selected-day'),
      selectedDayLabel: byId('selected-day-label'),
      todayProgress: byId('today-progress'),
      routineMorning: byId('routine-morning'),
      routineEvening: byId('routine-evening'),
      routineAny: byId('routine-any'),
      morningTitle: byId('routine-morning-title'),
      eveningTitle: byId('routine-evening-title'),
      anyTitle: byId('routine-any-title'),
      habitEmpty: byId('habit-empty'),
      pausedList: byId('paused-list'),
      pausedTitle: byId('paused-title'),
      pausedEmpty: byId('paused-empty'),
      habitForm: byId('habit-form'),
      habitName: byId('habit-name'),
      habitGroup: byId('habit-group'),
      habitKind: byId('habit-kind'),
      habitCountRow: byId('habit-count-row'),
      habitUnit: byId('habit-unit'),
      habitTarget: byId('habit-target'),
      habitDays: byId('habit-days'),
      habitWeekly: byId('habit-weekly'),
      habitError: byId('habit-error'),
      heatmapGrid: byId('heatmap-grid'),
      heatmapLabel: byId('heatmap-label'),
      heatmapPrev: byId('heatmap-prev'),
      heatmapNext: byId('heatmap-next'),
      eyeWork: byId('eye-work'),
      eyeRest: byId('eye-rest'),
      eyeDisplay: byId('eye-display'),
      eyePhase: byId('eye-phase'),
      eyeCycles: byId('eye-cycles'),
      btnEyeToggle: byId('btn-eye-toggle'),
      btnEyeReset: byId('btn-eye-reset'),
      eyeError: byId('eye-error'),
      moodRow: byId('mood-row'),
      journalAnswers: byId('journal-answers'),
      btnJournalSave: byId('btn-journal-save'),
      journalStatus: byId('journal-status'),
      summaryLabel: byId('summary-label'),
      summaryTotal: byId('summary-total'),
      summaryStudy: byId('summary-study'),
      summaryList: byId('summary-list'),
      btnGeneratePlan: byId('btn-generate-plan'),
      planStatus: byId('plan-status'),
      nextPlanList: byId('next-plan-list'),
      nextPlanEmpty: byByIdSafe('next-plan-empty'),
      goalForm: byId('goal-form'),
      goalTitle: byId('goal-title'),
      goalDeadline: byId('goal-deadline'),
      goalError: byId('goal-error'),
      goalList: byId('goal-list'),
      goalEmpty: byId('goal-empty'),
      srStatus: byId('sr-status')
    };
    function byByIdSafe(id) { return document.getElementById(id); }
  }

  function buildWeekdayChecks() {
    ui.habitDays.textContent = '';
    core.WEEKDAY_LABELS.forEach(function (label, idx) {
      var wrap = el('label', '');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = String(idx + 1);
      wrap.appendChild(cb);
      wrap.appendChild(document.createTextNode(' ' + label));
      ui.habitDays.appendChild(wrap);
    });
  }

  function wireEvents() {
    ui.btnMore.addEventListener('click', function () { openLayer(); });
    ui.fabAdd.addEventListener('click', function () { openLayer('add'); });
    ui.moreLayer.querySelectorAll('[data-layer-close]').forEach(function (btn) {
      btn.addEventListener('click', closeLayer);
    });
    ui.moreBack.addEventListener('click', showMenu);
    ui.moreMenu.querySelectorAll('.menu-item').forEach(function (btn) {
      btn.addEventListener('click', function () { showPanel(btn.getAttribute('data-panel')); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeLayer();
    });
    ui.habitForm.addEventListener('submit', handleAddHabit);
    ui.habitKind.addEventListener('change', function () {
      ui.habitCountRow.hidden = ui.habitKind.value !== 'count';
    });
    ui.selectedDay.addEventListener('change', function () {
      if (core.isValidDay(ui.selectedDay.value)) selectDay(ui.selectedDay.value);
    });
    ui.heatmapPrev.addEventListener('click', function () {
      monthCursor = shiftMonth(monthCursor || selectedDay, -1);
      renderHeatmap();
    });
    ui.heatmapNext.addEventListener('click', function () {
      monthCursor = shiftMonth(monthCursor || selectedDay, 1);
      renderHeatmap();
    });
    ui.btnEyeToggle.addEventListener('click', toggleEye);
    ui.btnEyeReset.addEventListener('click', resetEye);
    ui.btnJournalSave.addEventListener('click', function () { saveJournal(true); });
    ui.btnGeneratePlan.addEventListener('click', handleGeneratePlan);
    ui.goalForm.addEventListener('submit', handleGoalSubmit);
    ui.goalList.addEventListener('submit', handleGoalListSubmit);
    ui.goalList.addEventListener('change', handleGoalListChange);
  }

  function init() {
    cacheUI();
    state = loadInitialState();
    /* Lưu dữ liệu mẫu ngay lần mở đầu để trang chủ và Văn Phòng Hôm Nay đọc được cùng một nguồn. */
    if (state.isSample) {
      try { if (window.localStorage.getItem(STORAGE_KEY) === null) saveState(); } catch (e) { /* bỏ qua khi trình duyệt chặn lưu trữ */ }
    }
    buildWeekdayChecks();
    selectedDay = today();
    monthCursor = selectedDay;
    ui.selectedDay.value = selectedDay;
    if (state.eye) {
      ui.eyeWork.value = String(state.eye.workMin || 20);
      ui.eyeRest.value = String(state.eye.restSec || 20);
    }
    wireEvents();
    renderHabits();
    renderHeatmap();
    renderJournal();
    renderSummary();
    renderPlan();
    renderGoals();
    restoreEyeSession();
    renderEye();
    var hashHabit = /^#habit-(.+)$/.exec(window.location.hash || '');
    if (hashHabit && !byId('habit-' + hashHabit[1])) {
      announce('Không tìm thấy thói quen này (có thể đã bị xóa).');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

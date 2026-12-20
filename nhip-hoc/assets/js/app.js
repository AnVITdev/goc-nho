/*
 * Nhịp Học — app.js
 * Đồng hồ Pomodoro theo mốc kết thúc (Date.now + thời lượng), việc cần làm
 * và thống kê. Logic thuần nằm ở core.js (window.NhipHocCore).
 */
(function () {
  'use strict';

  var core = window.NhipHocCore;
  if (!core) return;

  var STORAGE_KEY = 'nhip-hoc/v1';
  var DEFAULT_TITLE = 'Nhịp Học — Đồng hồ Pomodoro cho việc học mỗi ngày';
  var CIRC = 2 * Math.PI * 84;

  var TRASH_SVG =
    '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">' +
    '<path d="M4 6h12M8 6V4.5h4V6m-6.5 0 .7 9.5h7.6l.7-9.5M8.5 9v4M11.5 9v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

  var state = null;
  var ui = {};
  var idSeq = 0;
  var announceTimer = null;

  var timer = {
    mode: 'focus',
    running: false,
    endAt: null,
    remainingMs: 0,
    totalMs: 0,
    tickId: null
  };

  /* ---------- Tiện ích ---------- */

  function byId(id) { return document.getElementById(id); }
  function todayNow() { return core.todayString(); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeId() {
    idSeq += 1;
    return 'n' + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function announce(message) {
    if (!ui.srStatus) return;
    window.clearTimeout(announceTimer);
    ui.srStatus.textContent = '';
    announceTimer = window.setTimeout(function () { ui.srStatus.textContent = message; }, 30);
  }

  function findTask(id) {
    for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].id === id) return state.tasks[i];
    return null;
  }

  function daysAgoStr(n) {
    return core.addDays(todayNow(), -n);
  }

  /* ---------- Trạng thái & lưu trữ ---------- */

  function sampleState() {
    var today = todayNow();
    var t1 = { id: makeId(), text: 'Ôn Giải tích chương 3', estimate: 4, done: false, focusedCount: 3, createdDay: daysAgoStr(3) };
    var t2 = { id: makeId(), text: 'Đọc bài tiếng Anh Unit 5', estimate: 2, done: false, focusedCount: 1, createdDay: daysAgoStr(1) };
    var t3 = { id: makeId(), text: 'Sửa bài thuyết trình', estimate: 3, done: true, focusedCount: 3, createdDay: daysAgoStr(4) };
    function sess(day, minutes, task) {
      return { id: makeId(), day: day, minutes: minutes, taskId: task ? task.id : null, taskText: task ? task.text : null };
    }
    return {
      tasks: [t1, t2, t3],
      sessions: [
        sess(daysAgoStr(3), 25, t3),
        sess(daysAgoStr(3), 25, t3),
        sess(daysAgoStr(1), 25, t3),
        sess(daysAgoStr(1), 25, t1),
        sess(daysAgoStr(1), 25, t2),
        sess(today, 25, t1),
        sess(today, 25, t1)
      ],
      settings: { focusMin: 25, shortMin: 5, longMin: 15 },
      isSample: true
    };
  }

  function emptyState() {
    return {
      tasks: [],
      sessions: [],
      settings: { focusMin: 25, shortMin: 5, longMin: 15 },
      isSample: false
    };
  }

  function normalizeIds(items) {
    var used = {};
    return items.map(function (it) {
      var id = it.id;
      if (typeof id !== 'string' || !id || used[id]) id = makeId();
      used[id] = true;
      it.id = id;
      return it;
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
          tasks: normalizeIds(norm.tasks),
          sessions: normalizeIds(norm.sessions),
          settings: norm.settings,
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
        tasks: state.tasks,
        sessions: state.sessions,
        settings: state.settings,
        isSample: state.isSample
      }));
      if (ui.storageWarning) ui.storageWarning.hidden = true;
    } catch (e) {
      if (ui.storageWarning) ui.storageWarning.hidden = false;
    }
  }

  function markEdited() {
    state.isSample = false;
    saveState();
    renderSampleBanner();
  }

  /* ---------- Đồng hồ ---------- */

  function durationFor(mode) {
    return core.durationMs(mode, state.settings);
  }

  function stopTick() {
    if (timer.tickId !== null) {
      window.clearInterval(timer.tickId);
      timer.tickId = null;
    }
  }

  function currentRemainingMs() {
    if (timer.running && timer.endAt !== null) return Math.max(0, timer.endAt - Date.now());
    return Math.max(0, timer.remainingMs);
  }

  function renderTimer() {
    var remainMs = currentRemainingMs();
    var remainSec = Math.ceil(remainMs / 1000);
    var total = timer.totalMs > 0 ? timer.totalMs : 1;
    var frac = remainMs / total;

    ui.timerTime.textContent = core.formatClock(remainSec);
    ui.timerModeLabel.textContent = core.MODE_LABEL[timer.mode];
    ui.timerRing.style.strokeDashoffset = String(CIRC * (1 - clamp01(frac)));
    ui.timerRing.setAttribute('stroke-dashoffset', String(CIRC * (1 - clamp01(frac))));
    ui.timerRing.dataset.mode = timer.mode;

    var tabs = ui.modeTabs.querySelectorAll('[data-mode]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].setAttribute('aria-pressed', tabs[i].dataset.mode === timer.mode ? 'true' : 'false');
      tabs[i].classList.toggle('is-active', tabs[i].dataset.mode === timer.mode);
    }

    if (timer.running) {
      ui.timerStatusChip.textContent = 'Đang chạy';
      ui.timerStatusChip.dataset.tone = 'running';
      ui.btnStartToggle.textContent = 'Tạm dừng';
    } else if (remainMs < total - 1) {
      ui.timerStatusChip.textContent = 'Đã tạm dừng';
      ui.timerStatusChip.dataset.tone = 'paused';
      ui.btnStartToggle.textContent = 'Tiếp tục';
    } else {
      ui.timerStatusChip.textContent = 'Sẵn sàng';
      ui.timerStatusChip.dataset.tone = 'neutral';
      ui.btnStartToggle.textContent = 'Bắt đầu';
    }

    var todaySessions = core.summarizeDay(state.sessions, todayNow()).sessions;
    ui.cycleCount.textContent = 'Đã tập trung hôm nay: ' + todaySessions + ' phiên' +
      (todaySessions > 0 && todaySessions % 4 === 0 ? ' · phiên tiếp theo sẽ được nghỉ dài' : '');

    if (timer.running || remainMs < total - 1) {
      document.title = '(' + core.formatClock(remainSec) + ') Nhịp Học — ' + core.MODE_LABEL[timer.mode];
    } else {
      document.title = DEFAULT_TITLE;
    }
  }

  function clamp01(x) {
    if (!isFinite(x)) return 0;
    return Math.min(1, Math.max(0, x));
  }

  function setMode(mode, message) {
    stopTick();
    timer.mode = mode;
    timer.running = false;
    timer.endAt = null;
    timer.totalMs = durationFor(mode);
    timer.remainingMs = timer.totalMs;
    renderTimer();
    if (message) announce(message);
  }

  function tick() {
    if (!timer.running) return;
    if (Date.now() >= timer.endAt) {
      completePhase(false);
    } else {
      renderTimer();
    }
  }

  function toggleStart() {
    if (timer.running) {
      timer.remainingMs = currentRemainingMs();
      timer.running = false;
      timer.endAt = null;
      stopTick();
      renderTimer();
      announce('Đã tạm dừng phiên ' + core.MODE_LABEL[timer.mode].toLowerCase() + '. Còn lại ' + core.formatClock(Math.ceil(timer.remainingMs / 1000)) + '.');
      return;
    }
    if (timer.remainingMs <= 0) timer.remainingMs = timer.totalMs;
    timer.endAt = Date.now() + timer.remainingMs;
    timer.running = true;
    stopTick();
    timer.tickId = window.setInterval(tick, 200);
    renderTimer();
    var taskMsg = '';
    if (timer.mode === 'focus') {
      var t = findTask(ui.timerTask.value);
      taskMsg = t ? ' cho việc: ' + t.text : '';
    }
    announce('Đã bắt đầu phiên ' + core.MODE_LABEL[timer.mode].toLowerCase() + taskMsg + '.');
    ui.btnStartToggle.focus();
  }

  function completePhase(skipped) {
    var finishedMode = timer.mode;
    stopTick();
    timer.running = false;
    timer.endAt = null;

    var message;
    if (finishedMode === 'focus' && !skipped) {
      var taskId = ui.timerTask.value || null;
      var task = findTask(taskId);
      state.sessions.push({
        id: makeId(),
        day: todayNow(),
        minutes: state.settings.focusMin,
        taskId: task ? task.id : null,
        taskText: task ? task.text : null
      });
      var reached = false;
      if (task) {
        task.focusedCount += 1;
        reached = task.focusedCount >= task.estimate;
      }
      markEdited();
      var countToday = core.summarizeDay(state.sessions, todayNow()).sessions;
      var next = core.nextMode('focus', countToday);
      message = 'Hoàn thành phiên tập trung' + (task ? ' cho việc: ' + task.text : '') +
        (reached ? '. Việc này đã đủ số phiên ước lượng, hãy xem lại rồi đánh dấu xong khi sẵn sàng.' : '.') +
        (next === 'long' ? ' Đã đủ 4 phiên, mời bạn nghỉ dài.' : ' Mời bạn nghỉ ngắn.');
      setMode(next, message);
      renderAll();
      return;
    }

    var nextMode2 = skipped
      ? (finishedMode === 'focus' ? 'short' : 'focus')
      : core.nextMode(finishedMode, core.summarizeDay(state.sessions, todayNow()).sessions);
    message = skipped
      ? 'Đã bỏ qua phần ' + core.MODE_LABEL[finishedMode].toLowerCase() + ', không ghi phiên. Phần tiếp theo: ' + core.MODE_LABEL[nextMode2].toLowerCase() + '.'
      : 'Kết thúc phần ' + core.MODE_LABEL[finishedMode].toLowerCase() + '. Phần tiếp theo: ' + core.MODE_LABEL[nextMode2].toLowerCase() + '.';
    setMode(nextMode2, message);
  }

  function resetTimer() {
    stopTick();
    timer.running = false;
    timer.endAt = null;
    timer.totalMs = durationFor(timer.mode);
    timer.remainingMs = timer.totalMs;
    renderTimer();
    announce('Đã đặt lại phiên ' + core.MODE_LABEL[timer.mode].toLowerCase() + ' về ' + core.formatClock(Math.ceil(timer.remainingMs / 1000)) + '.');
  }

  /* ---------- Cài đặt thời lượng ---------- */

  function fillSettingsInputs() {
    ui.settingsFocus.value = String(state.settings.focusMin);
    ui.settingsShort.value = String(state.settings.shortMin);
    ui.settingsLong.value = String(state.settings.longMin);
  }

  function clearSettingsError() {
    ui.settingsError.textContent = '';
    [ui.settingsFocus, ui.settingsShort, ui.settingsLong].forEach(function (f) { f.removeAttribute('aria-invalid'); });
  }

  function handleSettingsSubmit(e) {
    e.preventDefault();
    clearSettingsError();
    var res = core.validateSettings({
      focusMin: ui.settingsFocus.value,
      shortMin: ui.settingsShort.value,
      longMin: ui.settingsLong.value
    });
    if (!res.ok) {
      var fields = { focusMin: ui.settingsFocus, shortMin: ui.settingsShort, longMin: ui.settingsLong };
      var msgs = [];
      var first = null;
      ['focusMin', 'shortMin', 'longMin'].forEach(function (key) {
        if (res.errors[key]) {
          msgs.push(res.errors[key]);
          fields[key].setAttribute('aria-invalid', 'true');
          if (!first) first = fields[key];
        }
      });
      ui.settingsError.textContent = msgs.join(' ');
      if (first) first.focus();
      return;
    }
    state.settings = res.value;
    markEdited();
    if (!timer.running) {
      timer.totalMs = durationFor(timer.mode);
      timer.remainingMs = timer.totalMs;
    }
    fillSettingsInputs();
    renderTimer();
    announce('Đã lưu thời lượng: tập trung ' + res.value.focusMin + ' phút, nghỉ ngắn ' + res.value.shortMin + ' phút, nghỉ dài ' + res.value.longMin + ' phút.');
  }

  /* ---------- Việc cần làm ---------- */

  function renderTimerTaskOptions() {
    var prev = ui.timerTask.value;
    var open = state.tasks.filter(function (t) { return !t.done; });
    ui.timerTask.textContent = '';
    var none = el('option', '', 'Không gắn việc');
    none.value = '';
    ui.timerTask.appendChild(none);
    open.forEach(function (t) {
      var p = core.taskProgress(t);
      var o = el('option', '', t.text + ' (' + p.focused + '/' + p.estimate + ' phiên)');
      o.value = t.id;
      ui.timerTask.appendChild(o);
    });
    var stillThere = open.some(function (t) { return t.id === prev; });
    ui.timerTask.value = stillThere ? prev : '';
  }

  function renderTasks() {
    renderTimerTaskOptions();
    ui.taskList.textContent = '';
    state.tasks.forEach(function (task) {
      var p = core.taskProgress(task);
      var li = el('li', 'item' + (task.done ? ' is-done' : ''));

      var check = document.createElement('input');
      check.type = 'checkbox';
      check.className = 'task-check';
      check.checked = task.done;
      check.dataset.action = 'toggle-done';
      check.dataset.id = task.id;
      check.setAttribute('aria-label', 'Đánh dấu đã xong: ' + task.text);
      check.addEventListener('change', function () {
        task.done = check.checked;
        markEdited();
        renderTasks();
        renderStats();
        announce(check.checked ? 'Đã đánh dấu xong việc: ' + task.text + '.' : 'Đã mở lại việc: ' + task.text + '.');
        var again = ui.taskList.querySelector('input[data-id="' + task.id + '"]');
        if (again) again.focus();
      });
      li.appendChild(check);

      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__text', task.text));
      var meta = el('span', 'item__meta',
        (task.done ? 'Đã xong · ' : '') + p.focused + '/' + p.estimate + ' phiên' +
        (p.remaining > 0 && !task.done ? ' · còn ' + p.remaining : ''));
      main.appendChild(meta);
      var track = el('div', 'task-bar-track');
      track.setAttribute('aria-hidden', 'true');
      var fill = el('div', 'task-bar-fill');
      fill.style.width = p.pct + '%';
      track.appendChild(fill);
      main.appendChild(track);
      li.appendChild(main);

      var delBtn = el('button', 'btn btn--mini btn--ghost btn--mini-danger', 'Xóa');
      delBtn.type = 'button';
      delBtn.dataset.action = 'delete-task';
      delBtn.dataset.id = task.id;
      delBtn.setAttribute('aria-label', 'Xóa việc: ' + task.text);
      delBtn.innerHTML = TRASH_SVG + '<span>Xóa</span>';
      delBtn.addEventListener('click', function () { removeTask(task.id); });
      li.appendChild(delBtn);

      ui.taskList.appendChild(li);
    });

    ui.taskEmpty.hidden = state.tasks.length > 0;
    ui.taskList.hidden = state.tasks.length === 0;
    var openCount = state.tasks.filter(function (t) { return !t.done; }).length;
    ui.taskSummary.textContent = state.tasks.length
      ? state.tasks.length + ' việc · ' + openCount + ' đang mở · ' + (state.tasks.length - openCount) + ' đã xong.'
      : '';
  }

  function removeTask(id) {
    var task = findTask(id);
    if (!task) return;
    var preIdx = -1;
    state.tasks.forEach(function (t, i) { if (t.id === id) preIdx = i; });
    state.tasks = state.tasks.filter(function (t) { return t.id !== id; });
    markEdited();
    renderTasks();
    renderStats();
    announce('Đã xóa việc: ' + task.text);
    var btns = ui.taskList.querySelectorAll('button[data-action="delete-task"]');
    if (btns.length) {
      btns[Math.min(Math.max(preIdx, 0), btns.length - 1)].focus();
    } else {
      ui.taskText.focus();
    }
  }

  function clearTaskError() {
    ui.taskError.textContent = '';
    [ui.taskText, ui.taskEstimate].forEach(function (f) { f.removeAttribute('aria-invalid'); });
  }

  function handleTaskSubmit(e) {
    e.preventDefault();
    clearTaskError();
    var res = core.validateTask({ text: ui.taskText.value, estimate: ui.taskEstimate.value });
    if (!res.ok) {
      var fields = { text: ui.taskText, estimate: ui.taskEstimate };
      var msgs = [];
      var first = null;
      ['text', 'estimate'].forEach(function (key) {
        if (res.errors[key]) {
          msgs.push(res.errors[key]);
          fields[key].setAttribute('aria-invalid', 'true');
          if (!first) first = fields[key];
        }
      });
      ui.taskError.textContent = msgs.join(' ');
      if (first) first.focus();
      return;
    }
    state.tasks.push({
      id: makeId(),
      text: res.value.text,
      estimate: res.value.estimate,
      done: false,
      focusedCount: 0,
      createdDay: todayNow()
    });
    markEdited();
    renderTasks();
    renderStats();
    ui.taskText.value = '';
    announce('Đã thêm việc: ' + res.value.text + ' (ước lượng ' + res.value.estimate + ' phiên).');
    ui.taskText.focus();
  }

  /* ---------- Thống kê & lịch sử ---------- */

  function renderStats() {
    var today = todayNow();
    var sum = core.summarizeDay(state.sessions, today);
    ui.statFocusMin.textContent = String(sum.minutes);
    ui.statSessions.textContent = String(sum.sessions);
    var doneCount = state.tasks.filter(function (t) { return t.done; }).length;
    ui.statTasksDone.textContent = doneCount + '/' + state.tasks.length;
    renderTimer();
  }

  function renderWeek() {
    var wrap = ui.weekBars;
    wrap.textContent = '';
    var week = core.weekStats(state.sessions, todayNow());
    var max = 0;
    week.forEach(function (w) { if (w.minutes > max) max = w.minutes; });
    var denom = Math.max(max, 25);
    week.forEach(function (w) {
      var col = el('div', 'week-col');
      col.setAttribute('role', 'img');
      col.setAttribute('aria-label', 'Ngày ' + core.displayDay(w.day) + ': ' + w.minutes + ' phút, ' + w.sessions + ' phiên');
      col.title = core.displayDay(w.day) + ': ' + w.minutes + ' phút';
      col.appendChild(el('span', 'week-val', w.minutes > 0 ? String(w.minutes) : ''));
      var track = el('div', 'week-track');
      var bar = el('div', 'week-bar');
      bar.style.height = Math.max(3, Math.round((w.minutes / denom) * 100)) + '%';
      track.appendChild(bar);
      col.appendChild(track);
      col.appendChild(el('span', 'week-label', core.displayDay(w.day)));
      wrap.appendChild(col);
    });
  }

  function renderHistory() {
    ui.historyList.textContent = '';
    var recent = state.sessions.slice(-8).reverse();
    recent.forEach(function (s) {
      var li = el('li', 'history-item');
      li.appendChild(el('span', 'history-item__when', core.displayDay(s.day)));
      li.appendChild(el('span', 'history-item__what',
        s.minutes + ' phút' + (s.taskText ? ' · ' + s.taskText : ' · Không gắn việc')));
      ui.historyList.appendChild(li);
    });
    ui.historyEmpty.hidden = state.sessions.length > 0;
    ui.historyList.hidden = state.sessions.length === 0;
  }

  function renderSampleBanner() {
    ui.sampleBanner.hidden = !state.isSample;
  }

  function renderAll() {
    renderSampleBanner();
    renderTasks();
    renderStats();
    renderWeek();
    renderHistory();
    renderTimer();
  }

  /* ---------- Làm lại ---------- */

  function resetToEmpty(message) {
    stopTick();
    state = emptyState();
    fillSettingsInputs();
    setMode('focus');
    saveState();
    ui.taskText.value = '';
    clearTaskError();
    clearSettingsError();
    renderAll();
    ui.taskText.focus();
    announce(message);
  }

  function openResetDialog() {
    if (ui.confirmDialog && typeof ui.confirmDialog.showModal === 'function') {
      if (!ui.confirmDialog.open) ui.confirmDialog.showModal();
    } else if (window.confirm('Xóa toàn bộ việc, phiên đã ghi và cài đặt thời lượng?')) {
      resetToEmpty('Đã xóa toàn bộ dữ liệu. Bạn có thể bắt đầu tạo việc mới.');
    }
  }

  /* ---------- Gắn sự kiện & khởi động ---------- */

  function cacheUI() {
    ui = {
      timerStatusChip: byId('timer-status-chip'),
      modeTabs: byId('mode-tabs'),
      timerRing: byId('timer-ring'),
      timerTime: byId('timer-time'),
      timerModeLabel: byId('timer-mode-label'),
      cycleCount: byId('cycle-count'),
      timerTask: byId('timer-task'),
      btnStartToggle: byId('btn-start-toggle'),
      btnResetTimer: byId('btn-reset-timer'),
      btnSkipPhase: byId('btn-skip-phase'),
      settingsForm: byId('settings-form'),
      settingsFocus: byId('settings-focus'),
      settingsShort: byId('settings-short'),
      settingsLong: byId('settings-long'),
      settingsError: byId('settings-error'),
      sampleBanner: byId('sample-banner'),
      btnClearSample: byId('btn-clear-sample'),
      statFocusMin: byId('stat-focus-min'),
      statSessions: byId('stat-sessions'),
      statTasksDone: byId('stat-tasks-done'),
      weekBars: byId('week-bars'),
      taskForm: byId('task-form'),
      taskText: byId('task-text'),
      taskEstimate: byId('task-estimate'),
      taskError: byId('task-error'),
      taskList: byId('task-list'),
      taskEmpty: byId('task-empty'),
      taskSummary: byId('task-summary'),
      historyList: byId('history-list'),
      historyEmpty: byId('history-empty'),
      btnResetAll: byId('btn-reset-all'),
      storageWarning: byId('storage-warning'),
      confirmDialog: byId('confirm-dialog'),
      confirmCancel: byId('confirm-cancel'),
      confirmOk: byId('confirm-ok'),
      srStatus: byId('sr-status')
    };
  }

  function buildEstimateOptions() {
    ui.taskEstimate.textContent = '';
    for (var i = 1; i <= 8; i++) {
      var o = el('option', '', String(i));
      o.value = String(i);
      ui.taskEstimate.appendChild(o);
    }
    ui.taskEstimate.value = '2';
  }

  function wireEvents() {
    ui.modeTabs.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[data-mode]') : null;
      if (!btn) return;
      if (btn.dataset.mode === timer.mode && !timer.running && timer.remainingMs === timer.totalMs) return;
      setMode(btn.dataset.mode, 'Đã chuyển sang phần ' + core.MODE_LABEL[btn.dataset.mode].toLowerCase() + '.');
      ui.btnStartToggle.focus();
    });

    ui.btnStartToggle.addEventListener('click', toggleStart);
    ui.btnResetTimer.addEventListener('click', function () {
      resetTimer();
      ui.btnStartToggle.focus();
    });
    ui.btnSkipPhase.addEventListener('click', function () {
      completePhase(true);
      ui.btnStartToggle.focus();
    });

    ui.settingsForm.addEventListener('submit', handleSettingsSubmit);
    ui.settingsForm.addEventListener('input', function () {
      if (ui.settingsError.textContent) clearSettingsError();
    });

    ui.taskForm.addEventListener('submit', handleTaskSubmit);
    ui.taskForm.addEventListener('input', function () {
      if (ui.taskError.textContent) clearTaskError();
    });

    ui.btnClearSample.addEventListener('click', function () {
      resetToEmpty('Đã xóa dữ liệu mẫu. Bạn có thể tạo việc của riêng mình.');
    });

    ui.btnResetAll.addEventListener('click', openResetDialog);
    ui.confirmCancel.addEventListener('click', function () { ui.confirmDialog.close(); });
    ui.confirmOk.addEventListener('click', function () {
      ui.confirmDialog.close();
      resetToEmpty('Đã xóa toàn bộ dữ liệu. Bạn có thể bắt đầu tạo việc mới.');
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
      if (e.clientX < r.left || e.clientX > r.left + r.width || e.clientY < r.top || e.clientY > r.top + r.height) {
        ui.confirmDialog.close();
      }
    });
  }

  function init() {
    cacheUI();
    state = loadInitialState();
    ui.timerRing.setAttribute('stroke-dasharray', String(CIRC));
    ui.timerRing.style.strokeDasharray = String(CIRC);
    buildEstimateOptions();
    fillSettingsInputs();
    wireEvents();
    timer.totalMs = durationFor('focus');
    timer.remainingMs = timer.totalMs;
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

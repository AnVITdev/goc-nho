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
    kind: 'pomodoro',
    customMinutes: null,
    sessionId: null,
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

  function withPlannerDefaults(task) {
    if (!task.projectId) task.projectId = null;
    if (!task.parentId) task.parentId = null;
    if (core.PRIORITIES.indexOf(task.priority) === -1) task.priority = 'medium';
    if (core.STATUSES.indexOf(task.status) === -1) task.status = task.done ? 'done' : 'todo';
    task.done = task.status === 'done';
    if (!task.dueDay) task.dueDay = null;
    if (!task.scheduledDay) task.scheduledDay = null;
    if (!task.scheduledStart) task.scheduledStart = null;
    if (!task.scheduledEnd) task.scheduledEnd = null;
    if (!task.recurrence) task.recurrence = null;
    if (!Array.isArray(task.exceptions)) task.exceptions = [];
    return task;
  }

  function sampleState() {
    var today = todayNow();
    var t1 = { id: makeId(), text: 'Ôn Giải tích chương 3', estimate: 4, done: false, focusedCount: 3, createdDay: daysAgoStr(3) };
    var t2 = { id: makeId(), text: 'Đọc bài tiếng Anh Unit 5', estimate: 2, done: false, focusedCount: 1, createdDay: daysAgoStr(1) };
    var t3 = { id: makeId(), text: 'Sửa bài thuyết trình', estimate: 3, done: true, focusedCount: 3, createdDay: daysAgoStr(4) };
    function sess(day, minutes, task) {
      return { id: makeId(), day: day, minutes: minutes, taskId: task ? task.id : null, taskText: task ? task.text : null };
    }
    return {
      tasks: [t1, t2, t3].map(withPlannerDefaults),
      projects: [],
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
      pomodoroPresets: [],
      timerSession: null,
      isSample: true
    };
  }

  function emptyState() {
    return {
      tasks: [],
      projects: [],
      sessions: [],
      settings: { focusMin: 25, shortMin: 5, longMin: 15 },
      pomodoroPresets: [],
      timerSession: null,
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
          tasks: normalizeIds(norm.tasks).map(withPlannerDefaults),
          sessions: normalizeIds(norm.sessions),
          settings: norm.settings,
          projects: normalizeIds(norm.projects || []),
          pomodoroPresets: normalizeIds(norm.pomodoroPresets || []),
          timerSession: norm.timerSession || null,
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
        projects: state.projects || [],
        sessions: state.sessions,
        settings: state.settings,
        pomodoroPresets: state.pomodoroPresets || [],
        timerSession: state.timerSession || null,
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

  function activeModeLabel() {
    return timer.kind === 'countdown' ? 'Đếm xuôi' : core.MODE_LABEL[timer.mode];
  }

  function persistTimer() {
    if (!state) return;
    if (timer.running && timer.endAt) {
      if (!timer.sessionId) timer.sessionId = makeId();
      state.timerSession = {
        sessionId: timer.sessionId,
        kind: timer.kind,
        mode: timer.mode,
        customMinutes: timer.customMinutes,
        taskId: ui.timerTask && ui.timerTask.value ? ui.timerTask.value : null,
        endAt: timer.endAt,
        startedAt: Date.now(),
        remainingMs: timer.remainingMs,
        totalMs: timer.totalMs,
        running: true
      };
    } else if (timer.sessionId && timer.remainingMs > 0 && timer.remainingMs < timer.totalMs) {
      state.timerSession = {
        sessionId: timer.sessionId,
        kind: timer.kind,
        mode: timer.mode,
        customMinutes: timer.customMinutes,
        taskId: ui.timerTask && ui.timerTask.value ? ui.timerTask.value : null,
        endAt: null,
        startedAt: Date.now(),
        remainingMs: timer.remainingMs,
        totalMs: timer.totalMs,
        running: false
      };
    } else {
      state.timerSession = null;
    }
    saveState();
  }

  function storedSessionId() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      var ts = parsed && parsed.timerSession;
      return ts && typeof ts.sessionId === 'string' ? ts.sessionId : null;
    } catch (e) {
      return null;
    }
  }

  function restoreTimerSession() {
    var ts = state.timerSession;
    if (!ts) return;
    timer.kind = ts.kind === 'countdown' && ts.customMinutes ? 'countdown' : 'pomodoro';
    timer.customMinutes = timer.kind === 'countdown' ? ts.customMinutes : null;
    timer.mode = core.MODE_LABEL[ts.mode] ? ts.mode : 'focus';
    timer.totalMs = ts.totalMs > 0 ? ts.totalMs
      : (timer.kind === 'countdown' ? timer.customMinutes * 60000 : durationFor(timer.mode));
    timer.sessionId = ts.sessionId || null;
    if (ts.taskId) {
      var task = findTask(ts.taskId);
      if (task && !task.done) ui.timerTask.value = ts.taskId;
    }
    if (ts.running && ts.endAt) {
      if (ts.endAt > Date.now()) {
        timer.endAt = ts.endAt;
        timer.remainingMs = ts.endAt - Date.now();
        timer.running = true;
        stopTick();
        timer.tickId = window.setInterval(tick, 200);
        renderTimer();
        announce('Đã khôi phục phiên đang chạy sau khi tải lại trang. Còn ' +
          core.formatClock(Math.ceil(timer.remainingMs / 1000)) + '.');
      } else {
        timer.endAt = ts.endAt;
        timer.remainingMs = 0;
        timer.running = true;
        completePhase(false);
      }
      return;
    }
    if (ts.remainingMs > 0 && ts.remainingMs < timer.totalMs) {
      timer.remainingMs = ts.remainingMs;
      timer.running = false;
      renderTimer();
      announce('Đã khôi phục phiên đã tạm dừng sau khi tải lại trang.');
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
    ui.timerModeLabel.textContent = activeModeLabel();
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
      document.title = '(' + core.formatClock(remainSec) + ') Nhịp Học — ' + activeModeLabel();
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
    timer.kind = 'pomodoro';
    timer.customMinutes = null;
    timer.sessionId = null;
    timer.running = false;
    timer.endAt = null;
    timer.totalMs = durationFor(mode);
    timer.remainingMs = timer.totalMs;
    persistTimer();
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
      persistTimer();
      renderTimer();
      announce('Đã tạm dừng phiên ' + activeModeLabel().toLowerCase() + '. Còn lại ' + core.formatClock(Math.ceil(timer.remainingMs / 1000)) + '.');
      return;
    }
    if (timer.remainingMs <= 0) timer.remainingMs = timer.totalMs;
    if (timer.remainingMs >= timer.totalMs) timer.sessionId = makeId();
    if (!timer.sessionId) timer.sessionId = makeId();
    timer.endAt = Date.now() + timer.remainingMs;
    timer.running = true;
    stopTick();
    timer.tickId = window.setInterval(tick, 200);
    persistTimer();
    renderTimer();
    var taskMsg = '';
    if (timer.mode === 'focus') {
      var t = findTask(ui.timerTask.value);
      taskMsg = t ? ' cho việc: ' + t.text : '';
    }
    announce('Đã bắt đầu phiên ' + activeModeLabel().toLowerCase() + taskMsg + '.');
    ui.btnStartToggle.focus();
  }

  function completePhase(skipped) {
    var finishedMode = timer.mode;
    stopTick();
    timer.running = false;
    timer.endAt = null;

    var message;
    if (finishedMode === 'focus' && !skipped) {
      var storedId = storedSessionId();
      if (timer.sessionId && storedId && storedId !== timer.sessionId) {
        timer.sessionId = null;
        setMode(core.nextMode('focus', core.summarizeDay(state.sessions, todayNow()).sessions),
          'Phiên này đã được ghi ở một tab khác nên không ghi trùng tại đây.');
        renderAll();
        return;
      }
      var taskId = ui.timerTask.value || null;
      var task = findTask(taskId);
      state.sessions.push({
        id: makeId(),
        day: todayNow(),
        minutes: timer.kind === 'countdown' && timer.customMinutes ? timer.customMinutes : state.settings.focusMin,
        taskId: task ? task.id : null,
        taskText: task ? task.text : null
      });
      var reached = false;
      if (task) {
        task.focusedCount += 1;
        reached = task.focusedCount >= task.estimate;
      }
      state.timerSession = null;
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
    timer.sessionId = null;
    timer.totalMs = timer.kind === 'countdown' && timer.customMinutes
      ? timer.customMinutes * 60000
      : durationFor(timer.mode);
    timer.remainingMs = timer.totalMs;
    persistTimer();
    renderTimer();
    announce('Đã đặt lại phiên ' + activeModeLabel().toLowerCase() + ' về ' + core.formatClock(Math.ceil(timer.remainingMs / 1000)) + '.');
  }

  /* ---------- Đếm xuôi & mẫu Pomodoro theo môn ---------- */

  function startCountdown() {
    var minutes = Number(ui.countdownMinutes.value);
    if (!isFinite(minutes) || Math.floor(minutes) !== minutes || minutes < 1 || minutes > 480) {
      ui.countdownError.textContent = 'Nhập số phút đếm xuôi từ 1 đến 480.';
      ui.countdownMinutes.focus();
      return;
    }
    ui.countdownError.textContent = '';
    stopTick();
    timer.kind = 'countdown';
    timer.mode = 'focus';
    timer.customMinutes = minutes;
    timer.totalMs = minutes * 60000;
    timer.remainingMs = timer.totalMs;
    timer.sessionId = makeId();
    timer.endAt = Date.now() + timer.remainingMs;
    timer.running = true;
    timer.tickId = window.setInterval(tick, 200);
    persistTimer();
    renderTimer();
    var task = findTask(ui.timerTask.value);
    announce('Đã bắt đầu đếm xuôi ' + minutes + ' phút' + (task ? ' cho việc: ' + task.text : '') +
      '. Hoàn thành sẽ ghi ' + minutes + ' phút thực học.');
    ui.btnStartToggle.focus();
  }

  function presetForSubject(subjectName) {
    if (!subjectName) return null;
    var key = String(subjectName).trim().toLowerCase();
    var list = state.pomodoroPresets || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].subjectName.toLowerCase() === key) return list[i];
    }
    return null;
  }

  function applyPreset(preset, silent) {
    if (!preset) return false;
    state.settings = {
      focusMin: preset.focusMin,
      shortMin: preset.shortMin,
      longMin: preset.longMin
    };
    if (!Array.isArray(state.pomodoroPresets)) state.pomodoroPresets = [];
    markEdited();
    fillSettingsInputs();
    if (!timer.running) setMode(timer.mode);
    else renderTimer();
    if (!silent) {
      announce('Đã áp dụng mẫu Pomodoro cho môn ' + preset.subjectName + ': ' +
        preset.focusMin + '/' + preset.shortMin + '/' + preset.longMin + ' phút.');
    }
    return true;
  }

  function renderPresets() {
    if (!ui.presetSelect) return;
    var prev = ui.presetSelect.value;
    ui.presetSelect.textContent = '';
    var none = el('option', '', 'Chọn mẫu theo môn…');
    none.value = '';
    ui.presetSelect.appendChild(none);
    (state.pomodoroPresets || []).forEach(function (p) {
      var o = el('option', '', p.subjectName + ' · ' + p.focusMin + '/' + p.shortMin + '/' + p.longMin + ' phút');
      o.value = p.id;
      ui.presetSelect.appendChild(o);
    });
    var still = (state.pomodoroPresets || []).some(function (p) { return p.id === prev; });
    if (still) ui.presetSelect.value = prev;

    if (ui.presetSubjects) {
      ui.presetSubjects.textContent = '';
      var seen = {};
      function addName(name) {
        if (!name || seen[name]) return;
        seen[name] = true;
        var opt = document.createElement('option');
        opt.value = name;
        ui.presetSubjects.appendChild(opt);
      }
      state.tasks.forEach(function (t) { if (t.subjectName) addName(t.subjectName); });
      (state.pomodoroPresets || []).forEach(function (p) { addName(p.subjectName); });
    }
  }

  function handleSavePreset() {
    var res = core.validatePreset({
      subjectName: ui.presetSubject.value,
      focusMin: ui.presetFocus.value,
      shortMin: ui.presetShort.value,
      longMin: ui.presetLong.value
    });
    if (!res.ok) {
      var firstMsg = res.errors.subjectName || res.errors.focusMin || res.errors.shortMin || res.errors.longMin || '';
      ui.presetStatus.textContent = firstMsg;
      ui.presetSubject.focus();
      return;
    }
    if (!Array.isArray(state.pomodoroPresets)) state.pomodoroPresets = [];
    var key = res.value.subjectName.toLowerCase();
    var existing = null;
    state.pomodoroPresets.forEach(function (p) {
      if (p.subjectName.toLowerCase() === key) existing = p;
    });
    if (existing) {
      existing.focusMin = res.value.focusMin;
      existing.shortMin = res.value.shortMin;
      existing.longMin = res.value.longMin;
    } else {
      state.pomodoroPresets.push({
        id: makeId(),
        subjectName: res.value.subjectName,
        focusMin: res.value.focusMin,
        shortMin: res.value.shortMin,
        longMin: res.value.longMin
      });
    }
    markEdited();
    renderPresets();
    ui.presetStatus.textContent = 'Đã lưu mẫu Pomodoro cho môn ' + res.value.subjectName + '.';
    announce('Đã lưu mẫu Pomodoro cho môn ' + res.value.subjectName + ': ' +
      res.value.focusMin + '/' + res.value.shortMin + '/' + res.value.longMin + ' phút.');
  }

  function handleApplyPreset() {
    var id = ui.presetSelect.value;
    var preset = null;
    (state.pomodoroPresets || []).forEach(function (p) { if (p.id === id) preset = p; });
    if (!preset) {
      ui.presetStatus.textContent = 'Hãy chọn một mẫu Pomodoro theo môn trước khi áp dụng.';
      ui.presetSelect.focus();
      return;
    }
    applyPreset(preset, false);
    ui.presetStatus.textContent = 'Đang áp dụng mẫu cho môn ' + preset.subjectName + '.';
    renderPresets();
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
    var open = state.tasks.filter(function (t) { return !t.done && !t.parentId; });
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
    var visibleTasks = state.tasks.filter(function (t) { return !t.parentId; });
    visibleTasks.forEach(function (task) {
      var p = core.taskProgress(task);
      var li = el('li', 'item' + (task.done ? ' is-done' : ''));
      li.id = 'task-' + task.id;

      var check = document.createElement('input');
      check.type = 'checkbox';
      check.className = 'task-check';
      check.checked = task.done;
      check.dataset.action = 'toggle-done';
      check.dataset.id = task.id;
      check.setAttribute('aria-label', 'Đánh dấu đã xong: ' + task.text);
      check.addEventListener('change', function () {
        task.done = check.checked;
        task.status = check.checked ? 'done' : 'todo';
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

    ui.taskEmpty.hidden = visibleTasks.length > 0;
    ui.taskList.hidden = visibleTasks.length === 0;
    var openCount = visibleTasks.filter(function (t) { return !t.done; }).length;
    ui.taskSummary.textContent = visibleTasks.length
      ? visibleTasks.length + ' việc · ' + openCount + ' đang mở · ' + (visibleTasks.length - openCount) + ' đã xong.'
      : '';
  }

  function removeTask(id) {
    var task = findTask(id);
    if (!task) return;
    var preIdx = -1;
    state.tasks.filter(function (t) { return !t.parentId; })
      .forEach(function (t, i) { if (t.id === id) preIdx = i; });
    if (window.GocNhoSharedTrash) {
      var subtasks = state.tasks.filter(function (t) { return t.parentId === id; });
      window.GocNhoSharedTrash.push('nhip-hoc', task.id, task.text, {
        task: JSON.parse(JSON.stringify(task)),
        subtasks: JSON.parse(JSON.stringify(subtasks))
      });
    }
    state.tasks = state.tasks.filter(function (t) { return t.id !== id && t.parentId !== id; });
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
    state.tasks.push(withPlannerDefaults({
      id: makeId(),
      text: res.value.text,
      estimate: res.value.estimate,
      done: false,
      focusedCount: 0,
      createdDay: todayNow()
    }));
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
    var topTasks = state.tasks.filter(function (t) { return !t.parentId; });
    var doneCount = topTasks.filter(function (t) { return t.done; }).length;
    ui.statTasksDone.textContent = doneCount + '/' + topTasks.length;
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
    renderPresets();
    renderPlanner();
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

  /* ---------- Kế hoạch & lịch ---------- */

  var plannerView = { selectedDay: null, monthDay: null, weekMonday: null };
  var dragTaskId = null;

  function taskStatusOf(task) {
    return core.STATUSES.indexOf(task.status) !== -1 ? task.status : (task.done ? 'done' : 'todo');
  }

  function projectById(id) {
    var list = state.projects || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function fmtDay(day) {
    return day ? core.displayDay(day) + '/' + day.slice(0, 4) : '';
  }

  function hmToMinutes(t) {
    if (!t || t.length !== 5) return null;
    return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  }

  function plannerError(message) {
    if (ui.plannerError) ui.plannerError.textContent = message || '';
  }

  function replaceTask(updated) {
    for (var i = 0; i < state.tasks.length; i++) {
      if (state.tasks[i].id === updated.id) { state.tasks[i] = updated; return true; }
    }
    return false;
  }

  function learnedText(task, day) {
    var m = day
      ? core.minutesForTaskDay(state.sessions, task.id, day)
      : core.taskMinutes(state.sessions, task.id);
    return 'Đã học ' + m + ' phút';
  }

  function chip(text, cls) {
    var s = el('span', 'chip planner-chip' + (cls ? ' ' + cls : ''), text);
    return s;
  }

  function taskChips(task) {
    var wrap = el('span', 'planner-chips');
    wrap.appendChild(chip(core.PRIORITY_LABEL[task.priority] || 'Trung bình', ''));
    var project = task.projectId ? projectById(task.projectId) : null;
    if (project) {
      var pc = chip(project.name, '');
      pc.style.borderLeft = '6px solid ' + project.color;
      wrap.appendChild(pc);
    }
    if (task.dueDay) {
      var overdue = task.dueDay < todayNow() && taskStatusOf(task) !== 'done';
      wrap.appendChild(chip((overdue ? 'Quá hạn ' : 'Hạn ') + fmtDay(task.dueDay), overdue ? 'chip--danger' : ''));
    }
    if (task.recurrence) {
      wrap.appendChild(chip(task.recurrence.freq === 'daily' ? 'Lặp hằng ngày' : 'Lặp hằng tuần', ''));
    }
    return wrap;
  }

  function field(labelText, input) {
    var label = el('label', '', labelText + ' ');
    label.appendChild(input);
    return label;
  }

  function buildScheduleForm(task) {
    var form = el('form', 'planner-form');
    form.dataset.kind = 'schedule';
    form.dataset.taskId = task.id;
    form.setAttribute('aria-label', 'Xếp lịch cho việc: ' + task.text);

    var dayInput = document.createElement('input');
    dayInput.type = 'date';
    dayInput.name = 'scheduledDay';
    dayInput.value = task.scheduledDay || '';
    form.appendChild(field('Ngày học', dayInput));

    var startInput = document.createElement('input');
    startInput.type = 'time';
    startInput.name = 'scheduledStart';
    startInput.value = task.scheduledStart || '';
    form.appendChild(field('Từ', startInput));

    var endInput = document.createElement('input');
    endInput.type = 'time';
    endInput.name = 'scheduledEnd';
    endInput.value = task.scheduledEnd || '';
    form.appendChild(field('Đến', endInput));

    var dueInput = document.createElement('input');
    dueInput.type = 'date';
    dueInput.name = 'dueDay';
    dueInput.value = task.dueDay || '';
    form.appendChild(field('Hạn chót', dueInput));

    var priority = document.createElement('select');
    priority.name = 'priority';
    core.PRIORITIES.forEach(function (p) {
      var o = el('option', '', core.PRIORITY_LABEL[p]);
      o.value = p;
      if (p === task.priority) o.selected = true;
      priority.appendChild(o);
    });
    form.appendChild(field('Ưu tiên', priority));

    var project = document.createElement('select');
    project.name = 'projectId';
    var none = el('option', '', 'Không dự án');
    none.value = '';
    project.appendChild(none);
    (state.projects || []).forEach(function (pr) {
      var o = el('option', '', pr.name);
      o.value = pr.id;
      if (pr.id === task.projectId) o.selected = true;
      project.appendChild(o);
    });
    form.appendChild(field('Dự án', project));

    var submit = el('button', 'btn btn--primary btn--small', 'Lưu lịch');
    submit.type = 'submit';
    form.appendChild(submit);

    if (task.scheduledDay) {
      var clear = el('button', 'btn btn--ghost btn--small', 'Bỏ lịch');
      clear.type = 'button';
      clear.dataset.action = 'clear-schedule';
      clear.dataset.id = task.id;
      clear.setAttribute('aria-label', 'Bỏ lịch của việc: ' + task.text);
      form.appendChild(clear);
    }
    return form;
  }

  function buildSubtaskArea(task) {
    var wrap = el('div', 'planner-subtasks');
    var progress = core.subtaskProgress(state.tasks, task.id);
    if (progress.total > 0) {
      wrap.appendChild(el('p', 'item__meta',
        'Việc con: ' + progress.done + '/' + progress.total + ' (' + progress.pct + '%)'));
    }
    state.tasks.filter(function (t) { return t.parentId === task.id; }).forEach(function (sub) {
      var row = el('div', 'planner-subtask');
      var check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = sub.done === true;
      check.dataset.subtaskId = sub.id;
      check.setAttribute('aria-label', 'Đánh dấu đã xong việc con: ' + sub.text);
      row.appendChild(check);
      row.appendChild(el('span', sub.done ? 'is-done-text' : '', sub.text));
      wrap.appendChild(row);
    });
    var form = el('form', 'planner-form planner-form--sub');
    form.dataset.kind = 'subtask';
    form.dataset.taskId = task.id;
    var input = document.createElement('input');
    input.type = 'text';
    input.name = 'subText';
    input.maxLength = 120;
    input.placeholder = 'Việc con mới…';
    input.setAttribute('aria-label', 'Tên việc con cho: ' + task.text);
    input.dataset.parentAdd = task.id;
    form.appendChild(input);
    var btn = el('button', 'btn btn--small', 'Thêm việc con');
    btn.type = 'submit';
    form.appendChild(btn);
    wrap.appendChild(form);
    return wrap;
  }

  function studyButton(task) {
    var btn = el('button', 'btn btn--primary btn--small', 'Học ngay');
    btn.type = 'button';
    btn.dataset.action = 'study';
    btn.dataset.id = task.id;
    btn.setAttribute('aria-label', 'Gắn việc ' + task.text + ' vào đồng hồ tập trung');
    if (task.done) btn.disabled = true;
    return btn;
  }

  function studyNow(id) {
    var task = findTask(id);
    if (!task) return;
    if (task.done) {
      announce('Việc này đã xong, hãy mở lại việc trước khi học.');
      return;
    }
    renderTimerTaskOptions();
    ui.timerTask.value = id;
    var preset = presetForSubject(task.subjectName);
    var presetMsg = '';
    if (preset) {
      applyPreset(preset, true);
      presetMsg = ' Đã áp dụng mẫu Pomodoro của môn ' + preset.subjectName + '.';
    }
    var title = byId('timer-title');
    if (title && title.scrollIntoView) title.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (ui.btnStartToggle) ui.btnStartToggle.focus({ preventScroll: true });
    announce('Đã gắn việc "' + task.text + '" vào đồng hồ.' + presetMsg + ' Bấm Bắt đầu để học; phút thực học sẽ được cộng vào lịch.');
  }

  function renderPlannerTaskList(listEl, tasks) {
    listEl.textContent = '';
    tasks.forEach(function (task) {
      var li = el('li', 'item planner-row' + (task.done ? ' is-done' : ''));
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__text', task.text));
      main.appendChild(taskChips(task));
      var meta = learnedText(task) + ' · ' + task.focusedCount + '/' + task.estimate + ' phiên';
      if (task.scheduledDay) {
        meta += ' · ' + fmtDay(task.scheduledDay);
        if (task.scheduledStart) meta += ' ' + task.scheduledStart + (task.scheduledEnd ? '–' + task.scheduledEnd : '');
      }
      main.appendChild(el('span', 'item__meta', meta));
      li.appendChild(main);
      li.appendChild(buildScheduleForm(task));
      li.appendChild(buildSubtaskArea(task));
      var actions = el('div', 'planner-row__actions');
      actions.appendChild(studyButton(task));
      li.appendChild(actions);
      listEl.appendChild(li);
    });
  }

  function renderProjects() {
    var list = ui.projectList;
    if (!list) return;
    list.textContent = '';
    (state.projects || []).forEach(function (project) {
      var open = state.tasks.filter(function (t) {
        return t.projectId === project.id && !t.parentId && !t.done;
      }).length;
      var li = el('li', 'item planner-row');
      var swatch = el('span', 'planner-swatch', '');
      swatch.style.background = project.color;
      swatch.setAttribute('aria-hidden', 'true');
      li.appendChild(swatch);
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__text', project.name));
      main.appendChild(el('span', 'item__meta', open + ' việc đang mở'));
      li.appendChild(main);
      var del = el('button', 'btn btn--ghost btn--small', 'Xóa dự án');
      del.type = 'button';
      del.dataset.action = 'delete-project';
      del.dataset.id = project.id;
      del.setAttribute('aria-label', 'Xóa dự án: ' + project.name);
      li.appendChild(del);
      list.appendChild(li);
    });
    if (ui.projectEmpty) ui.projectEmpty.hidden = (state.projects || []).length > 0;
  }

  function weekdayLabel(day) {
    var parts = day.split('-');
    var dow = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))).getUTCDay();
    return ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][dow];
  }

  function renderSemesterList() {
    var list = ui.semesterList;
    if (!list) return;
    list.textContent = '';
    state.tasks.filter(function (t) { return t.recurrence && t.recurrence.freq === 'weekly' && !t.parentId; })
      .forEach(function (task) {
        var li = el('li', 'item planner-row');
        var text = weekdayLabel(task.scheduledDay) + ' ' + (task.scheduledStart || '') +
          (task.scheduledEnd ? '–' + task.scheduledEnd : '') +
          (task.recurrence.untilDay ? ' · đến ' + fmtDay(task.recurrence.untilDay) : '');
        var main = el('div', 'item__main');
        main.appendChild(el('span', 'item__text', task.text));
        main.appendChild(el('span', 'item__meta', text));
        li.appendChild(main);
        li.appendChild(studyButton(task));
        list.appendChild(li);
      });
    if (!list.children.length) {
      list.appendChild(el('li', 'list-empty', 'Chưa tạo môn định kỳ nào.'));
    }
  }

  function kanbanCard(task) {
    var li = el('li', 'item planner-row kanban-card');
    li.draggable = true;
    li.dataset.taskId = task.id;
    li.addEventListener('dragstart', function (e) {
      dragTaskId = task.id;
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', task.id); } catch (err) { /* bỏ qua */ }
      }
    });
    var main = el('div', 'item__main');
    main.appendChild(el('span', 'item__text', task.text));
    main.appendChild(taskChips(task));
    var meta = learnedText(task);
    if (task.scheduledDay) meta += ' · ' + fmtDay(task.scheduledDay);
    if (task.scheduledStart) meta += ' ' + task.scheduledStart;
    main.appendChild(el('span', 'item__meta', meta));
    li.appendChild(main);
    var actions = el('div', 'planner-row__actions');
    core.STATUSES.forEach(function (st) {
      if (st === taskStatusOf(task)) return;
      var b = el('button', 'btn btn--ghost btn--small', core.STATUS_LABEL[st]);
      b.type = 'button';
      b.dataset.action = 'status';
      b.dataset.id = task.id;
      b.dataset.to = st;
      b.setAttribute('aria-label', 'Chuyển việc ' + task.text + ' sang ' + core.STATUS_LABEL[st]);
      actions.appendChild(b);
    });
    actions.appendChild(studyButton(task));
    li.appendChild(actions);
    return li;
  }

  function renderKanban() {
    var cols = { todo: ui.kanbanTodo, doing: ui.kanbanDoing, done: ui.kanbanDone };
    Object.keys(cols).forEach(function (k) { if (cols[k]) cols[k].textContent = ''; });
    var weight = { high: 0, medium: 1, low: 2 };
    var tops = state.tasks.filter(function (t) { return !t.parentId; });
    tops.sort(function (a, b) {
      if (weight[a.priority] !== weight[b.priority]) return weight[a.priority] - weight[b.priority];
      var da = a.dueDay || '9999-12-31';
      var db = b.dueDay || '9999-12-31';
      if (da !== db) return da < db ? -1 : 1;
      return a.text.localeCompare(b.text, 'vi');
    });
    tops.forEach(function (task) {
      var col = cols[taskStatusOf(task)];
      if (col) col.appendChild(kanbanCard(task));
    });
    ['todo', 'doing', 'done'].forEach(function (k) {
      if (cols[k] && !cols[k].children.length) {
        cols[k].appendChild(el('li', 'list-empty', 'Chưa có việc ở cột này.'));
      }
    });
  }

  function shiftMonth(dayStr, delta) {
    var y = Number(dayStr.slice(0, 4));
    var m = Number(dayStr.slice(5, 7)) + delta;
    while (m < 1) { m += 12; y -= 1; }
    while (m > 12) { m -= 12; y += 1; }
    var mm = m < 10 ? '0' + m : String(m);
    return y + '-' + mm + '-01';
  }

  function occurrencesByDay(rangeStart, rangeEnd) {
    var map = {};
    state.tasks.filter(function (t) { return !t.parentId; }).forEach(function (task) {
      core.expandOccurrences(task, rangeStart, rangeEnd).forEach(function (occ) {
        if (!map[occ.day]) map[occ.day] = [];
        map[occ.day].push({ task: task, occ: occ });
      });
    });
    return map;
  }

  function renderMonth() {
    var grid = ui.calGrid;
    if (!grid) return;
    grid.textContent = '';
    var monthDay = plannerView.monthDay || todayNow();
    if (ui.calLabel) ui.calLabel.textContent = 'Tháng ' + monthDay.slice(5, 7) + '/' + monthDay.slice(0, 4);
    ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'].forEach(function (label) {
      grid.appendChild(el('span', 'cal-cell cal-cell--head', label));
    });
    var first = monthDay.slice(0, 8) + '01';
    var start = core.mondayOf(first);
    var days = [];
    for (var i = 0; i < 42; i++) days.push(core.addDays(start, i));
    var byDay = occurrencesByDay(days[0], days[41]);
    var today = todayNow();
    days.forEach(function (day) {
      var btn = el('button', 'cal-cell' +
        (day.slice(0, 7) !== monthDay.slice(0, 7) ? ' is-outside' : '') +
        (day === today ? ' is-today' : '') +
        (day === plannerView.selectedDay ? ' is-selected' : ''));
      btn.type = 'button';
      btn.dataset.day = day;
      btn.setAttribute('aria-label', 'Ngày ' + fmtDay(day));
      btn.appendChild(el('span', 'cal-num', String(Number(day.slice(8, 10)))));
      var occs = byDay[day] || [];
      occs.slice(0, 3).forEach(function (entry) {
        var label = (entry.occ.start ? entry.occ.start + ' ' : '') + entry.task.text;
        btn.appendChild(el('span', 'cal-chip', label));
      });
      if (occs.length > 3) btn.appendChild(el('span', 'cal-chip cal-chip--more', '+' + (occs.length - 3) + ' nữa'));
      grid.appendChild(btn);
    });
  }

  function renderDayDetail() {
    var list = ui.dayDetailList;
    if (!list) return;
    var day = plannerView.selectedDay || todayNow();
    if (ui.dayDetailTitle) ui.dayDetailTitle.textContent = 'Ngày ' + fmtDay(day);
    list.textContent = '';
    var tops = state.tasks.filter(function (t) { return !t.parentId; });
    var entries = occurrencesByDay(day, day)[day] || [];
    entries.sort(function (a, b) {
      return (a.occ.start || '') < (b.occ.start || '') ? -1 : (a.occ.start || '') > (b.occ.start || '') ? 1 : 0;
    });

    entries.forEach(function (entry) {
      var task = entry.task;
      var occ = entry.occ;
      var li = el('li', 'item planner-row');
      var main = el('div', 'item__main');
      var timeText = occ.start ? occ.start + (occ.end ? '–' + occ.end : '') + ' · ' : 'Cả ngày · ';
      main.appendChild(el('span', 'item__text', timeText + task.text));
      var meta = learnedText(task, day);
      if (occ.exception && occ.exception.action === 'done') meta += ' · lần này đã xong';
      if (occ.exception && occ.exception.action === 'moved') meta += ' · dời từ ' + fmtDay(occ.exception.day);
      main.appendChild(el('span', 'item__meta', meta));
      if (occ.start) {
        var conflicts = core.occurrenceConflicts(tops, { day: day, start: occ.start, end: occ.end, taskId: task.id });
        if (conflicts.length) {
          main.appendChild(chip('Trùng lịch với: ' + conflicts.map(function (c) { return c.text; }).join(', '), 'chip--danger'));
        }
      }
      li.appendChild(main);
      var actions = el('div', 'planner-row__actions');
      actions.appendChild(studyButton(task));
      if (core.isSeriesDate(task, occ.exception && occ.exception.action === 'moved' ? occ.exception.day : day)) {
        var originDay = occ.exception && occ.exception.action === 'moved' ? occ.exception.day : day;
        if (!occ.exception || occ.exception.action !== 'done') {
          var skip = el('button', 'btn btn--ghost btn--small', 'Bỏ qua lần này');
          skip.type = 'button';
          skip.dataset.action = 'skip-occ';
          skip.dataset.id = task.id;
          skip.dataset.day = originDay;
          actions.appendChild(skip);
        }
        if (occ.exception && occ.exception.action === 'done') {
          var undo = el('button', 'btn btn--ghost btn--small', 'Hoàn tác đã xong');
          undo.type = 'button';
          undo.dataset.action = 'undo-exception';
          undo.dataset.id = task.id;
          undo.dataset.day = originDay;
          actions.appendChild(undo);
        }
        var moveForm = el('form', 'planner-form');
        moveForm.dataset.kind = 'move-occ';
        moveForm.dataset.taskId = task.id;
        moveForm.dataset.from = originDay;
        var dateInput = document.createElement('input');
        dateInput.type = 'date';
        dateInput.name = 'movedTo';
        dateInput.setAttribute('aria-label', 'Ngày mới cho lần đã chọn');
        moveForm.appendChild(dateInput);
        var moveBtn = el('button', 'btn btn--small', 'Dời lần này');
        moveBtn.type = 'submit';
        moveForm.appendChild(moveBtn);
        actions.appendChild(moveForm);
      }
      li.appendChild(actions);
      list.appendChild(li);
    });

    tops.forEach(function (task) {
      (task.exceptions || []).forEach(function (ex) {
        if (ex.day !== day || (ex.action !== 'skipped' && ex.action !== 'moved')) return;
        var li = el('li', 'item planner-row');
        var main = el('div', 'item__main');
        main.appendChild(el('span', 'item__text', task.text));
        main.appendChild(el('span', 'item__meta',
          ex.action === 'skipped' ? 'Lần này đã bỏ qua' : 'Lần này đã dời sang ' + fmtDay(ex.movedTo)));
        li.appendChild(main);
        var undo = el('button', 'btn btn--ghost btn--small', 'Hoàn tác');
        undo.type = 'button';
        undo.dataset.action = 'undo-exception';
        undo.dataset.id = task.id;
        undo.dataset.day = ex.day;
        undo.setAttribute('aria-label', 'Hoàn tác ngoại lệ của việc: ' + task.text);
        li.appendChild(undo);
        list.appendChild(li);
      });
    });

    if (ui.dayDetailEmpty) ui.dayDetailEmpty.hidden = list.children.length > 0;
  }

  function layoutTimedDay(occs) {
    var maxConc = 1;
    var lanesEnd = [];
    occs.forEach(function (entry) {
      var start = hmToMinutes(entry.occ.start);
      var end = hmToMinutes(entry.occ.end);
      if (end === null || end <= start) end = start + 60;
      entry.startMin = start;
      entry.endMin = end;
      var concurrent = 1;
      occs.forEach(function (other) {
        if (other === entry) return;
        var os = hmToMinutes(other.occ.start);
        var oe = hmToMinutes(other.occ.end);
        if (oe === null || oe <= os) oe = os + 60;
        if (os <= start && start < oe) concurrent += 1;
      });
      if (concurrent > maxConc) maxConc = concurrent;
      var lane = -1;
      for (var i = 0; i < lanesEnd.length; i++) {
        if (lanesEnd[i] <= start) { lane = i; break; }
      }
      if (lane === -1) { lane = lanesEnd.length; lanesEnd.push(end); }
      else lanesEnd[lane] = end;
      entry.lane = lane;
    });
    occs.forEach(function (entry) { entry.lanes = maxConc; });
  }

  function renderWeek() {
    var grid = ui.weekGrid;
    if (!grid) return;
    grid.textContent = '';
    var monday = plannerView.weekMonday || core.mondayOf(todayNow());
    var days = core.weekDays(monday);
    if (ui.weekLabel) ui.weekLabel.textContent = fmtDay(days[0]) + ' – ' + fmtDay(days[6]);
    var byDay = occurrencesByDay(days[0], days[6]);
    var tops = state.tasks.filter(function (t) { return !t.parentId; });
    var dayNames = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

    var headRow = el('div', 'week-row week-row--head');
    headRow.appendChild(el('span', 'week-hour-label', ''));
    days.forEach(function (day, i) {
      headRow.appendChild(el('span', 'week-day-head' + (day === todayNow() ? ' is-today' : ''),
        dayNames[i] + ' ' + day.slice(8, 10) + '/' + day.slice(5, 7)));
    });
    grid.appendChild(headRow);

    var allDayRow = el('div', 'week-row week-row--allday');
    allDayRow.appendChild(el('span', 'week-hour-label', 'Cả ngày'));
    days.forEach(function (day) {
      var cell = el('div', 'week-allday-cell');
      (byDay[day] || []).filter(function (e) { return !e.occ.start; }).forEach(function (e) {
        cell.appendChild(el('span', 'cal-chip', e.task.text));
      });
      allDayRow.appendChild(cell);
    });
    grid.appendChild(allDayRow);

    var body = el('div', 'week-body');
    var hours = el('div', 'week-hours');
    for (var h = 7; h <= 21; h++) {
      var hl = el('span', 'week-hour', (h < 10 ? '0' : '') + h + ':00');
      hl.style.top = ((h - 7) * 44) + 'px';
      hours.appendChild(hl);
    }
    body.appendChild(hours);
    days.forEach(function (day) {
      var col = el('div', 'week-daycol');
      var timed = (byDay[day] || []).filter(function (e) { return !!e.occ.start; });
      timed.sort(function (a, b) { return a.occ.start < b.occ.start ? -1 : 1; });
      layoutTimedDay(timed);
      timed.forEach(function (entry) {
        var block = el('button', 'week-block', entry.task.text);
        block.type = 'button';
        var top = Math.max(0, (entry.startMin - 420) * 44 / 60);
        var height = Math.max(22, (entry.endMin - entry.startMin) * 44 / 60);
        block.style.top = top + 'px';
        block.style.height = height + 'px';
        block.style.left = (entry.lane * 100 / entry.lanes) + '%';
        block.style.width = (100 / entry.lanes) + '%';
        var conflicts = core.occurrenceConflicts(tops, {
          day: day, start: entry.occ.start, end: entry.occ.end, taskId: entry.task.id
        });
        if (conflicts.length) block.classList.add('is-conflict');
        block.setAttribute('aria-label', entry.task.text + ' ' + entry.occ.start + (entry.occ.end ? '–' + entry.occ.end : '') +
          (conflicts.length ? ' (trùng lịch)' : ''));
        block.addEventListener('click', function () {
          plannerView.selectedDay = day;
          plannerView.monthDay = day;
          renderMonth();
          renderDayDetail();
        });
        col.appendChild(block);
      });
      body.appendChild(col);
    });
    grid.appendChild(body);
  }

  function renderPlanner() {
    if (!ui.plannerInbox) return;
    if (!Array.isArray(state.projects)) state.projects = [];
    if (!plannerView.selectedDay) plannerView.selectedDay = todayNow();
    if (!plannerView.monthDay) plannerView.monthDay = plannerView.selectedDay;
    if (!plannerView.weekMonday) plannerView.weekMonday = core.mondayOf(plannerView.selectedDay);

    renderProjects();
    renderSemesterList();
    var tops = state.tasks.filter(function (t) { return !t.parentId; });
    var inbox = core.inboxTasks(tops);
    var scheduled = tops.filter(function (t) { return t.scheduledDay && taskStatusOf(t) !== 'done'; });
    renderPlannerTaskList(ui.plannerInbox, inbox);
    renderPlannerTaskList(ui.plannerScheduled, scheduled);
    if (ui.plannerInboxEmpty) ui.plannerInboxEmpty.hidden = inbox.length > 0;
    if (ui.plannerScheduledEmpty) ui.plannerScheduledEmpty.hidden = scheduled.length > 0;
    renderKanban();
    renderMonth();
    renderDayDetail();
    renderWeek();
  }

  function formValue(form, name) {
    var fieldEl = form.elements && form.elements[name];
    return fieldEl ? String(fieldEl.value || '') : '';
  }

  function handleScheduleSubmit(form) {
    var task = findTask(form.dataset.taskId);
    if (!task) return;
    plannerError('');
    var scheduledDay = formValue(form, 'scheduledDay');
    var start = formValue(form, 'scheduledStart');
    var end = formValue(form, 'scheduledEnd');
    var dueDay = formValue(form, 'dueDay');
    var priority = formValue(form, 'priority');
    var projectId = formValue(form, 'projectId');

    if (scheduledDay && !core.isValidDay(scheduledDay)) { plannerError('Ngày học không hợp lệ.'); return; }
    if (dueDay && !core.isValidDay(dueDay)) { plannerError('Hạn chót không hợp lệ.'); return; }
    if (start && hmToMinutes(start) === null) { plannerError('Giờ bắt đầu không hợp lệ.'); return; }
    if (end && hmToMinutes(end) === null) { plannerError('Giờ kết thúc không hợp lệ.'); return; }
    if (start && end && hmToMinutes(end) <= hmToMinutes(start)) {
      plannerError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    if (core.PRIORITIES.indexOf(priority) === -1) priority = 'medium';
    if (projectId && !projectById(projectId)) projectId = '';

    var warning = '';
    if (scheduledDay && start) {
      var conflicts = core.occurrenceConflicts(
        state.tasks.filter(function (t) { return !t.parentId; }),
        { day: scheduledDay, start: start, end: end || null, taskId: task.id }
      );
      if (conflicts.length) {
        warning = 'Lưu ý: trùng lịch với ' + conflicts.map(function (c) { return c.text; }).join(', ') + '.';
      }
    }

    task.scheduledDay = scheduledDay || null;
    task.scheduledStart = start || null;
    task.scheduledEnd = end || null;
    task.dueDay = dueDay || null;
    task.priority = priority;
    task.projectId = projectId || null;
    if (!task.scheduledDay) { task.recurrence = null; task.exceptions = []; }
    markEdited();
    if (warning) plannerError(warning);
    renderPlanner();
    announce('Đã lưu lịch cho việc: ' + task.text + '.' + (warning ? ' ' + warning : ''));
  }

  function handleSubtaskSubmit(form) {
    var parent = findTask(form.dataset.taskId);
    if (!parent) return;
    var text = formValue(form, 'subText').trim();
    var res = core.validateTask({ text: text, estimate: '1' });
    if (!res.ok) {
      plannerError(res.errors.text || 'Tên việc con không hợp lệ.');
      return;
    }
    plannerError('');
    state.tasks.push(withPlannerDefaults({
      id: makeId(),
      text: res.value.text,
      estimate: 1,
      done: false,
      focusedCount: 0,
      createdDay: todayNow(),
      parentId: parent.id,
      projectId: parent.projectId || null,
      priority: parent.priority || 'medium'
    }));
    markEdited();
    renderPlanner();
    announce('Đã thêm việc con cho: ' + parent.text + '.');
    var again = document.querySelector('input[data-parent-add="' + parent.id + '"]');
    if (again) again.focus();
  }

  function handleMoveOccurrenceSubmit(form) {
    var task = findTask(form.dataset.taskId);
    var movedTo = formValue(form, 'movedTo');
    if (!task) return;
    var updated = core.withOccurrenceException(task, form.dataset.from, 'moved', movedTo);
    if (!updated) {
      plannerError('Không dời được lần này. Hãy chọn ngày mới hợp lệ khác ngày cũ.');
      return;
    }
    plannerError('');
    replaceTask(withPlannerDefaults(updated));
    markEdited();
    renderPlanner();
    announce('Đã dời lần học ngày ' + fmtDay(form.dataset.from) + ' sang ' + fmtDay(movedTo) + '.');
  }

  function wirePlannerEvents() {
    if (!ui.plannerInbox) return;

    if (ui.projectForm) {
      ui.projectForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var res = core.validateProject({ name: ui.projectName.value, color: ui.projectColor.value });
        if (!res.ok) {
          plannerError(res.errors.name || res.errors.color || 'Dự án chưa hợp lệ.');
          ui.projectName.focus();
          return;
        }
        plannerError('');
        state.projects.push({ id: makeId(), name: res.value.name, color: res.value.color });
        markEdited();
        renderPlanner();
        ui.projectName.value = '';
        ui.projectColor.value = '#2563eb';
        announce('Đã tạo dự án: ' + res.value.name + '.');
        ui.projectName.focus();
      });
    }

    if (ui.semesterForm) {
      ui.semesterForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (ui.semesterError) ui.semesterError.textContent = '';
        var res = core.validateTask({ text: ui.semesterName.value, estimate: ui.semesterEstimate.value });
        if (!res.ok) {
          if (ui.semesterError) ui.semesterError.textContent = res.errors.text || res.errors.estimate || '';
          ui.semesterName.focus();
          return;
        }
        var weekday = Number(ui.semesterWeekday.value);
        var start = ui.semesterStart.value || null;
        var end = ui.semesterEnd.value || null;
        var until = ui.semesterUntil.value || null;
        if (start && end && hmToMinutes(end) <= hmToMinutes(start)) {
          if (ui.semesterError) ui.semesterError.textContent = 'Giờ kết thúc phải sau giờ bắt đầu.';
          return;
        }
        if (until && !core.isValidDay(until)) {
          if (ui.semesterError) ui.semesterError.textContent = 'Ngày kết thúc học kỳ không hợp lệ.';
          return;
        }
        var today = todayNow();
        var candidate = core.addDays(core.mondayOf(today), weekday - 1);
        if (candidate < today) candidate = core.addDays(candidate, 7);
        if (until && until < candidate) {
          if (ui.semesterError) ui.semesterError.textContent = 'Ngày kết thúc phải từ buổi học đầu tiên (' + fmtDay(candidate) + ') trở đi.';
          return;
        }
        var task = withPlannerDefaults({
          id: makeId(),
          text: res.value.text,
          estimate: res.value.estimate,
          done: false,
          focusedCount: 0,
          createdDay: today,
          scheduledDay: candidate,
          scheduledStart: start,
          scheduledEnd: end,
          recurrence: { freq: 'weekly', untilDay: until }
        });
        state.tasks.push(task);
        markEdited();
        plannerView.selectedDay = candidate;
        plannerView.monthDay = candidate;
        plannerView.weekMonday = core.mondayOf(candidate);
        renderPlanner();
        renderTasks();
        announce('Đã tạo môn định kỳ: ' + task.text + ', bắt đầu ' + fmtDay(candidate) + '.');
        ui.semesterName.value = '';
        ui.semesterName.focus();
      });
    }

    if (ui.plannerSection) {
      ui.plannerSection.addEventListener('submit', function (e) {
        var form = e.target;
        if (!form || !form.dataset || !form.dataset.kind) return;
        e.preventDefault();
        if (form.dataset.kind === 'schedule') handleScheduleSubmit(form);
        else if (form.dataset.kind === 'subtask') handleSubtaskSubmit(form);
        else if (form.dataset.kind === 'move-occ') handleMoveOccurrenceSubmit(form);
      });

      ui.plannerSection.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
        if (!btn) return;
        var action = btn.dataset.action;
        var id = btn.dataset.id;
        if (action === 'study') { studyNow(id); return; }
        var task = findTask(id);
        if (action === 'clear-schedule' && task) {
          task.scheduledDay = null;
          task.scheduledStart = null;
          task.scheduledEnd = null;
          task.recurrence = null;
          task.exceptions = [];
          markEdited();
          renderPlanner();
          announce('Đã bỏ lịch của việc: ' + task.text + '.');
        } else if (action === 'delete-project') {
          var project = projectById(id);
          state.projects = (state.projects || []).filter(function (p) { return p.id !== id; });
          state.tasks.forEach(function (t) { if (t.projectId === id) t.projectId = null; });
          markEdited();
          renderPlanner();
          announce('Đã xóa dự án: ' + (project ? project.name : '') + '.');
        } else if (action === 'status' && task) {
          task.status = btn.dataset.to;
          task.done = btn.dataset.to === 'done';
          markEdited();
          renderPlanner();
          renderTasks();
          renderStats();
          announce('Đã chuyển việc "' + task.text + '" sang ' + core.STATUS_LABEL[btn.dataset.to] + '.');
        } else if (action === 'skip-occ' && task) {
          var skipped = core.withOccurrenceException(task, btn.dataset.day, 'skipped', null);
          if (skipped) {
            replaceTask(withPlannerDefaults(skipped));
            markEdited();
            renderPlanner();
            announce('Đã bỏ qua lần học ngày ' + fmtDay(btn.dataset.day) + ' của việc: ' + task.text + '.');
          }
        } else if (action === 'undo-exception' && task) {
          var restored = core.removeOccurrenceException(task, btn.dataset.day);
          if (restored) {
            replaceTask(withPlannerDefaults(restored));
            markEdited();
            renderPlanner();
            announce('Đã hoàn tác ngoại lệ ngày ' + fmtDay(btn.dataset.day) + ' của việc: ' + task.text + '.');
          }
        }
      });

      ui.plannerSection.addEventListener('change', function (e) {
        var input = e.target;
        if (!input || !input.dataset || !input.dataset.subtaskId) return;
        var sub = findTask(input.dataset.subtaskId);
        if (!sub) return;
        sub.done = input.checked;
        sub.status = input.checked ? 'done' : 'todo';
        markEdited();
        renderPlanner();
        announce((input.checked ? 'Đã xong việc con: ' : 'Đã mở lại việc con: ') + sub.text + '.');
      });
    }

    if (ui.calGrid) {
      ui.calGrid.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-day]') : null;
        if (!btn) return;
        plannerView.selectedDay = btn.dataset.day;
        plannerView.monthDay = btn.dataset.day;
        renderMonth();
        renderDayDetail();
      });
    }
    if (ui.calPrev) ui.calPrev.addEventListener('click', function () {
      plannerView.monthDay = shiftMonth(plannerView.monthDay || todayNow(), -1);
      renderMonth();
    });
    if (ui.calNext) ui.calNext.addEventListener('click', function () {
      plannerView.monthDay = shiftMonth(plannerView.monthDay || todayNow(), 1);
      renderMonth();
    });
    if (ui.calToday) {
      ui.calToday.addEventListener('click', function () {
        var today = todayNow();
        plannerView.selectedDay = today;
        plannerView.monthDay = today;
        plannerView.weekMonday = core.mondayOf(today);
        renderMonth();
        renderDayDetail();
        renderWeek();
      });
    }
    if (ui.weekPrev) ui.weekPrev.addEventListener('click', function () {
      plannerView.weekMonday = core.addDays(plannerView.weekMonday || core.mondayOf(todayNow()), -7);
      renderWeek();
    });
    if (ui.weekNext) ui.weekNext.addEventListener('click', function () {
      plannerView.weekMonday = core.addDays(plannerView.weekMonday || core.mondayOf(todayNow()), 7);
      renderWeek();
    });
    if (ui.weekToday) {
      ui.weekToday.addEventListener('click', function () {
        plannerView.weekMonday = core.mondayOf(todayNow());
        renderWeek();
      });
    }

    document.querySelectorAll('.kanban__col').forEach(function (col) {
      col.addEventListener('dragover', function (e) { e.preventDefault(); });
      col.addEventListener('drop', function (e) {
        e.preventDefault();
        var id = dragTaskId;
        if (!id && e.dataTransfer) {
          try { id = e.dataTransfer.getData('text/plain'); } catch (err) { id = null; }
        }
        var task = id ? findTask(id) : null;
        if (!task) return;
        task.status = col.dataset.status;
        task.done = col.dataset.status === 'done';
        dragTaskId = null;
        markEdited();
        renderPlanner();
        renderTasks();
        renderStats();
        announce('Đã chuyển việc "' + task.text + '" sang ' + core.STATUS_LABEL[col.dataset.status] + '.');
      });
    });

    if (ui.btnExportIcs) {
      ui.btnExportIcs.addEventListener('click', function () {
        var ics = core.toICS(state.tasks, { fromDay: todayNow() });
        var count = (ics.match(/BEGIN:VEVENT/g) || []).length;
        var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'goc-nho-lich.ics';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        if (ui.icsStatus) {
          ui.icsStatus.textContent = count > 0
            ? 'Đã xuất ' + count + ' sự kiện vào tệp goc-nho-lich.ics.'
            : 'Chưa có sự kiện nào từ hôm nay để xuất.';
        }
        announce(count > 0 ? 'Đã xuất ' + count + ' sự kiện lịch ICS.' : 'Chưa có sự kiện nào để xuất ICS.');
      });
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
      plannerSection: document.querySelector('[aria-labelledby="planner-title"]'),
      plannerError: byId('planner-error'),
      projectForm: byId('project-form'),
      projectName: byId('project-name'),
      projectColor: byId('project-color'),
      projectList: byId('project-list'),
      projectEmpty: byId('project-empty'),
      semesterForm: byId('semester-form'),
      semesterName: byId('semester-name'),
      semesterWeekday: byId('semester-weekday'),
      semesterStart: byId('semester-start'),
      semesterEnd: byId('semester-end'),
      semesterUntil: byId('semester-until'),
      semesterEstimate: byId('semester-estimate'),
      semesterError: byId('semester-error'),
      semesterList: byId('semester-list'),
      plannerInbox: byId('planner-inbox'),
      plannerInboxEmpty: byId('planner-inbox-empty'),
      plannerScheduled: byId('planner-scheduled'),
      plannerScheduledEmpty: byId('planner-scheduled-empty'),
      kanbanTodo: byId('kanban-todo'),
      kanbanDoing: byId('kanban-doing'),
      kanbanDone: byId('kanban-done'),
      calPrev: byId('cal-prev'),
      calNext: byId('cal-next'),
      calToday: byId('cal-today'),
      calLabel: byId('cal-label'),
      calGrid: byId('cal-grid'),
      dayDetailTitle: byId('day-detail-title'),
      dayDetailEmpty: byId('day-detail-empty'),
      dayDetailList: byId('day-detail-list'),
      weekPrev: byId('week-prev'),
      weekNext: byId('week-next'),
      weekToday: byId('week-today'),
      weekLabel: byId('week-label'),
      weekGrid: byId('week-grid'),
      btnExportIcs: byId('btn-export-ics'),
      icsStatus: byId('ics-status'),
      countdownMinutes: byId('countdown-minutes'),
      btnCountdownStart: byId('btn-countdown-start'),
      countdownError: byId('countdown-error'),
      presetSubject: byId('preset-subject'),
      presetSubjects: byId('preset-subjects'),
      presetFocus: byId('preset-focus'),
      presetShort: byId('preset-short'),
      presetLong: byId('preset-long'),
      btnPresetSave: byId('btn-preset-save'),
      presetSelect: byId('preset-select'),
      btnPresetApply: byId('btn-preset-apply'),
      presetStatus: byId('preset-status'),
      btnFocusMode: byId('btn-focus-mode'),
      focusPanel: byId('focus-panel'),
      focusNoteSelect: byId('focus-note-select'),
      focusNotePreview: byId('focus-note-preview'),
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

  function renderFocusNotes() {
    var select = ui.focusNoteSelect;
    if (!select) return;
    var prev = select.value;
    select.textContent = '';
    var none = el('option', '', '— Chọn ghi chú —');
    none.value = '';
    select.appendChild(none);
    var notes = [];
    try {
      var raw = window.localStorage.getItem('ghi-chu/v1');
      var parsed = raw ? JSON.parse(raw) : null;
      if (window.GhiChuCore && parsed) {
        var norm = window.GhiChuCore.normalizeState(parsed);
        notes = norm ? norm.notes : [];
      } else if (parsed && Array.isArray(parsed.notes)) {
        notes = parsed.notes;
      }
    } catch (e) { notes = []; }
    notes.forEach(function (note) {
      var o = el('option', '', note.title || 'Ghi chú chưa đặt tên');
      o.value = note.id;
      select.appendChild(o);
    });
    if (notes.some(function (n) { return n.id === prev; })) select.value = prev;
    if (!notes.length) {
      ui.focusNotePreview.textContent = 'Chưa có ghi chú nào trong Ghi chú.';
    }
  }

  function renderFocusPreview() {
    var preview = ui.focusNotePreview;
    if (!preview) return;
    var id = ui.focusNoteSelect.value;
    if (!id) {
      preview.textContent = 'Chọn một ghi chú để xem cạnh đồng hồ khi học.';
      return;
    }
    var note = null;
    try {
      var raw = window.localStorage.getItem('ghi-chu/v1');
      var parsed = raw ? JSON.parse(raw) : null;
      var list = parsed && Array.isArray(parsed.notes) ? parsed.notes : [];
      list.forEach(function (n) { if (n.id === id) note = n; });
    } catch (e) { note = null; }
    if (!note) {
      preview.textContent = 'Ghi chú này không còn tồn tại.';
      return;
    }
    if (window.GhiChuCore) {
      preview.innerHTML = window.GhiChuCore.renderMarkdownSafe(note.body || '');
    } else {
      preview.textContent = note.body || '';
    }
  }

  function wireFocusMode() {
    if (!ui.btnFocusMode) return;
    ui.btnFocusMode.addEventListener('click', function () {
      var on = !document.body.classList.contains('focus-mode');
      document.body.classList.toggle('focus-mode', on);
      ui.btnFocusMode.setAttribute('aria-pressed', on ? 'true' : 'false');
      ui.focusPanel.hidden = !on;
      if (on) {
        renderFocusNotes();
        renderFocusPreview();
        announce('Đã bật chế độ tập trung: chỉ còn đồng hồ và ghi chú bên cạnh.');
      } else {
        announce('Đã tắt chế độ tập trung.');
      }
    });
    if (ui.focusNoteSelect) {
      ui.focusNoteSelect.addEventListener('change', renderFocusPreview);
    }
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
    if (ui.btnCountdownStart) {
      ui.btnCountdownStart.addEventListener('click', startCountdown);
    }
    if (ui.btnPresetSave) ui.btnPresetSave.addEventListener('click', handleSavePreset);
    if (ui.btnPresetApply) ui.btnPresetApply.addEventListener('click', handleApplyPreset);
    if (ui.timerTask) {
      ui.timerTask.addEventListener('change', function () {
        var task = findTask(ui.timerTask.value);
        if (!task) return;
        var preset = presetForSubject(task.subjectName);
        if (preset) applyPreset(preset, false);
      });
    }
    window.addEventListener('storage', function (e) {
      if (e.key !== null && e.key !== STORAGE_KEY) return;
      if (!timer.sessionId) return;
      var incoming = null;
      try {
        var raw = e.key === null ? null : window.localStorage.getItem(STORAGE_KEY);
        incoming = raw ? core.cleanTimerSession(JSON.parse(raw).timerSession) : null;
      } catch (err) {
        incoming = null;
      }
      var incomingId = incoming ? incoming.sessionId : null;
      var takenOver = incomingId !== timer.sessionId ||
        (incomingId === timer.sessionId && timer.running && incoming && !incoming.running);
      if (!takenOver) return;
      stopTick();
      timer.kind = 'pomodoro';
      timer.customMinutes = null;
      timer.sessionId = null;
      setMode(timer.mode, 'Phiên đồng hồ này đã được xử lý ở một tab khác nên đã dừng tại tab này để không ghi trùng.');
    });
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
    /* Lưu dữ liệu mẫu ngay lần mở đầu để trang chủ và Văn Phòng Hôm Nay đọc được cùng một nguồn. */
    if (state.isSample) {
      try { if (window.localStorage.getItem(STORAGE_KEY) === null) saveState(); } catch (e) { /* bỏ qua khi trình duyệt chặn lưu trữ */ }
    }
    if (!Array.isArray(state.projects)) state.projects = [];
    plannerView.selectedDay = todayNow();
    plannerView.monthDay = plannerView.selectedDay;
    plannerView.weekMonday = core.mondayOf(plannerView.selectedDay);
    ui.timerRing.setAttribute('stroke-dasharray', String(CIRC));
    ui.timerRing.style.strokeDasharray = String(CIRC);
    buildEstimateOptions();
    fillSettingsInputs();
    wireEvents();
    wirePlannerEvents();
    wireFocusMode();
    timer.totalMs = durationFor('focus');
    timer.remainingMs = timer.totalMs;
    renderAll();
    restoreTimerSession();
    var hashTask = /^#task-(.+)$/.exec(window.location.hash || '');
    if (hashTask && !byId('task-' + hashTask[1])) {
      announce('Không tìm thấy việc này (có thể đã bị xóa).');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

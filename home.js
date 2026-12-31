/*
 * Góc nhỏ — home.js
 * Giao diện trang chủ: widget tổng hợp 5 ứng dụng, kho ứng dụng, ghim,
 * lịch sử vừa mở, bảng lệnh Ctrl/Cmd+K, điều hướng, chủ đề/bố cục,
 * chế độ riêng tư. Chỉ đọc dữ liệu của 5 app qua GocNhoDashboard;
 * phần ghi duy nhất là khóa tùy chọn goc-nho-home/v1 của trang chủ.
 */
(function () {
  'use strict';

  var dash = window.GocNhoDashboard;
  var timeEl = document.getElementById('hub-date');
  if (timeEl) timeEl.textContent = new Date().toLocaleDateString('vi-VN', { dateStyle: 'full' });
  if (!dash) return;

  var TOOLS = dash.TOOLS;
  var PREFS_KEY = dash.HOME_PREFS_KEY;
  var APP_KEYS = Object.keys(dash.STORAGE_KEYS).map(function (k) { return dash.STORAGE_KEYS[k]; });
  var BACKUP_META_KEY = 'goc-nho-sao-luu/v1';
  var setupOpen = false;
  var setupReopen = false;
  var setupStep = 1;
  var setupRole = '';
  var setupNeeds = [];
  var setupPriority = '';
  var setupAppsDraft = [];

  function $(id) { return document.getElementById(id); }
  var ui = {
    widgetGrid: $('widget-grid'),
    widgetsEmpty: $('widgets-empty'),
    widgetsHint: $('widgets-hint'),
    storageWarning: $('storage-warning'),
    appGrid: $('app-grid'),
    appPicker: $('app-picker'),
    appPickerStatus: $('app-picker-status'),
    setup: $('setup'),
    setupProgress: $('setup-progress'),
    setupStep: $('setup-step'),
    setupStatus: $('setup-status'),
    setupSkip: $('setup-skip'),
    navApps: $('hub-nav-apps'),
    navMore: $('hub-nav-more'),
    moreDetails: $('them'),
    personaCurrent: $('persona-current'),
    settingPersona: $('setting-persona'),
    recentList: $('recent-list'),
    recentEmpty: $('recent-empty'),
    btnClearRecent: $('btn-clear-recent'),
    btnPrivacy: $('btn-privacy'),
    settingPrivacy: $('setting-privacy'),
    settingShowMoney: $('setting-showmoney'),
    widgetVisibility: $('widget-visibility'),
    palette: $('palette'),
    paletteInput: $('palette-input'),
    paletteList: $('palette-list'),
    todayHeadline: $('homnay-title'),
    todaySub: $('today-sub'),
    todayEmpty: $('today-empty'),
    todayActions: $('today-actions'),
    todayStatus: $('today-status'),
    backupReminder: $('backup-reminder'),
    backupReminderText: $('backup-reminder-text'),
    btnSample: $('btn-sample'),
    btnBackupNow: $('btn-backup-now'),
    linkBackupMore: $('link-backup-more'),
    btnToggleLibrary: null
  };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /* Biểu tượng SVG nét mảnh, vẽ trực tiếp để không phụ thuộc mạng hay font glyph. */
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var STAR_PATH = 'M12 3.6l2.5 5.1 5.6.8-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6L3.9 9.5l5.6-.8z';
  var ICONS = {
    star: [['path', { d: STAR_PATH }]],
    starFill: [['path', { d: STAR_PATH, fill: 'currentColor' }]],
    up: [['path', { d: 'M12 19V5M6 11l6-6 6 6' }]],
    down: [['path', { d: 'M12 5v14M6 13l6 6 6-6' }]],
    eyeOff: [['path', { d: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22' }]],
    bolt: [['path', { d: 'M13 2 4 14h7l-1 8 9-12h-7z', fill: 'currentColor', stroke: 'none' }]],
    close: [['path', { d: 'M6 6l12 12M18 6 6 18' }]]
  };

  function svgIcon(name, size, cls) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size || 18));
    svg.setAttribute('height', String(size || 18));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    if (cls) svg.setAttribute('class', cls);
    (ICONS[name] || []).forEach(function (def) {
      var node = document.createElementNS(SVG_NS, def[0]);
      Object.keys(def[1]).forEach(function (k) { node.setAttribute(k, String(def[1][k])); });
      svg.appendChild(node);
    });
    return svg;
  }

  function getStorage() {
    try { return window.localStorage || null; } catch (e) { return null; }
  }

  function loadPrefs() {
    var storage = getStorage();
    if (!storage) return dash.normalizeHomePrefs(null);
    try {
      var raw = storage.getItem(PREFS_KEY);
      return dash.normalizeHomePrefs(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return dash.normalizeHomePrefs(null);
    }
  }

  var prefs = loadPrefs();

  function savePrefs() {
    var storage = getStorage();
    try {
      if (!storage) throw new Error('no storage');
      storage.setItem(PREFS_KEY, JSON.stringify(prefs));
      if (ui.storageWarning) ui.storageWarning.hidden = true;
    } catch (e) {
      if (ui.storageWarning) ui.storageWarning.hidden = false;
    }
  }

  function toolById(id) {
    for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i].id === id) return TOOLS[i];
    return null;
  }

  function fold(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  }

  function formatGpa(n) { return Number(n).toFixed(2).replace('.', ','); }

  function formatMoney(n) {
    var core = window.SoThuChiCore;
    if (core && typeof core.formatVND === 'function') return core.formatVND(n);
    try {
      return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n);
    } catch (e) {
      return String(Math.round(Number(n) || 0)) + ' ₫';
    }
  }

  function monthLabel(yyyyMm) {
    if (!yyyyMm || yyyyMm.length !== 7) return '';
    return yyyyMm.slice(5, 7) + '/' + yyyyMm.slice(0, 4);
  }

  function effectiveShowMoney() { return prefs.showMoney && !prefs.privacy; }

  /* ---------- Khối "Hôm nay" và nhắc sao lưu ---------- */

  function readBackupMeta() {
    var read = readJsonKey(BACKUP_META_KEY);
    return read.value && typeof read.value === 'object' ? read.value : {};
  }

  function writeBackupMeta() {
    var storage = getStorage();
    if (!storage) return;
    try { storage.setItem(BACKUP_META_KEY, JSON.stringify({ lastExportAt: Date.now() })); } catch (e) { /* bỏ qua */ }
  }

  function daysAgo(n) {
    var d = new Date();
    d.setDate(d.getDate() - n);
    return dash.todayString(d);
  }

  function readNhipTasks() {
    var read = readJsonKey('nhip-hoc/v1');
    if (read.error || !read.value) return [];
    var core = window.NhipHocCore;
    var state = read.value;
    if (core && typeof core.normalizeState === 'function') {
      try { state = core.normalizeState(read.value); } catch (e) { state = read.value; }
    }
    return state && Array.isArray(state.tasks) ? state.tasks : [];
  }

  function dueTasksToday() {
    var today = dash.todayString();
    return readNhipTasks().filter(function (t) {
      if (!t || t.done || t.parentId) return false;
      var byDue = t.dueDay && t.dueDay <= today;
      var bySchedule = t.scheduledDay && t.scheduledDay <= today;
      return !!(byDue || bySchedule);
    });
  }

  function maxHabitStreak() {
    var core = window.ThoiQuenCore;
    if (!core || typeof core.streak !== 'function') return 0;
    var read = readJsonKey('thoi-quen/v1');
    if (read.error || !read.value) return 0;
    var state = read.value;
    if (typeof core.normalizeState === 'function') {
      try { state = core.normalizeState(read.value); } catch (e) { state = read.value; }
    }
    if (!state || !Array.isArray(state.habits)) return 0;
    var today = dash.todayString();
    var best = 0;
    state.habits.forEach(function (h) {
      if (!h || h.active === false) return;
      try {
        var st = core.streak(h, state.entries || {}, today);
        var n = st && (typeof st === 'number' ? st : st.count);
        if (typeof n === 'number' && n > best) best = n;
      } catch (e) { /* bỏ qua thói quen lỗi */ }
    });
    return best;
  }

  function renderBackupReminder(hasData) {
    if (!ui.backupReminder) return;
    if (!hasData) {
      ui.backupReminder.hidden = true;
      return;
    }
    var meta = readBackupMeta();
    var last = typeof meta.lastExportAt === 'number' && isFinite(meta.lastExportAt) ? meta.lastExportAt : 0;
    var text = '';
    if (!last) {
      text = 'Bạn chưa sao lưu lần nào. Dữ liệu chỉ nằm trong trình duyệt này — xóa cache là mất sạch.';
    } else {
      var days = Math.floor((Date.now() - last) / 86400000);
      if (days >= 7) text = 'Đã ' + days + ' ngày chưa sao lưu. Dữ liệu chỉ nằm trong trình duyệt này — nên sao lưu lại.';
    }
    if (!text) {
      ui.backupReminder.hidden = true;
      return;
    }
    if (ui.backupReminderText) ui.backupReminderText.textContent = text;
    ui.backupReminder.hidden = false;
  }

  function todayActionLink(label, href, toolId, primary) {
    var a = el('a', 'hub-btn hub-btn--lg' + (primary ? ' hub-btn--primary' : ''), label);
    a.href = href;
    if (toolId) a.dataset.tool = toolId;
    return a;
  }

  function renderToday(summary) {
    if (!ui.todayHeadline) return;
    var keys = ['nhipHoc', 'theNho', 'gpa', 'soThuChi', 'thucDon', 'ghiChu', 'thoiQuen', 'tienIch', 'ungTuyen', 'bienBan', 'okr', 'vanPhong'];
    var hasData = keys.some(function (k) { return summary[k] && summary[k].status === 'ok'; });
    if (ui.todayActions) ui.todayActions.textContent = '';
    if (!hasData) {
      ui.todayHeadline.textContent = 'Hôm nay';
      if (ui.todaySub) ui.todaySub.textContent = 'Chưa có dữ liệu nào trên trang này.';
      if (ui.todayEmpty) ui.todayEmpty.hidden = false;
      renderBackupReminder(false);
      return;
    }
    if (ui.todayEmpty) ui.todayEmpty.hidden = true;
    if (prefs.privacy) {
      ui.todayHeadline.textContent = 'Hôm nay';
      if (ui.todaySub) ui.todaySub.textContent = 'Đang ở chế độ riêng tư — số liệu cá nhân bị ẩn.';
      if (ui.todayActions) ui.todayActions.appendChild(todayActionLink('Mở Nhịp Học', 'nhip-hoc/index.html', 'nhip-hoc', true));
      renderBackupReminder(true);
      return;
    }
    var tasksDue = dueTasksToday().length;
    var cardsDue = summary.theNho && summary.theNho.status === 'ok' ? summary.theNho.value : 0;
    var habitsTodo = 0;
    if (summary.thoiQuen && summary.thoiQuen.status === 'ok') {
      habitsTodo = Math.max(0, (summary.thoiQuen.scheduledToday || 0) - (summary.thoiQuen.doneToday || 0));
    }
    var total = tasksDue + cardsDue + habitsTodo;
    var parts = [];
    if (tasksDue > 0) parts.push(tasksDue + ' việc cần làm');
    if (cardsDue > 0) parts.push(cardsDue + ' thẻ cần ôn');
    if (habitsTodo > 0) parts.push(habitsTodo + ' thói quen chưa xong');
    ui.todayHeadline.textContent = total > 0
      ? 'Hôm nay bạn có ' + total + ' việc đến hạn'
      : 'Hôm nay bạn đã xong hết việc';
    if (ui.todaySub) {
      ui.todaySub.textContent = total > 0
        ? parts.join(' · ') + '.'
        : 'Không có việc nào đến hạn. Bạn có thể học trước vài thẻ hoặc ghi việc mới.';
    }
    if (ui.todayActions) {
      if (cardsDue > 0) {
        ui.todayActions.appendChild(todayActionLink('Ôn ' + cardsDue + ' thẻ ngay', 'the-nho/index.html', 'the-nho', true));
      } else if (tasksDue > 0) {
        ui.todayActions.appendChild(todayActionLink('Mở Nhịp Học', 'nhip-hoc/index.html', 'nhip-hoc', true));
      }
      if (tasksDue > 0 && cardsDue > 0) {
        ui.todayActions.appendChild(todayActionLink('Mở Nhịp Học', 'nhip-hoc/index.html', 'nhip-hoc', false));
      }
      if (habitsTodo > 0) {
        ui.todayActions.appendChild(todayActionLink('Điểm danh thói quen', 'thoi-quen/index.html', 'thoi-quen', false));
      }
    }
    renderBackupReminder(true);
  }

  /* ---------- Dữ liệu mẫu cho người mới ---------- */

  function seedSampleData() {
    var storage = getStorage();
    var today = dash.todayString();
    if (!storage || !today) return false;
    function isEmpty(key) {
      try { return !storage.getItem(key); } catch (e) { return false; }
    }
    function put(key, obj) {
      try { storage.setItem(key, JSON.stringify(obj)); return true; } catch (e) { return false; }
    }
    var seeded = [];

    if (isEmpty('nhip-hoc/v1') && window.NhipHocCore) {
      var t1 = homeMakeId(), t2 = homeMakeId(), t3 = homeMakeId();
      function task(o) {
        return Object.assign({
          estimate: 2, done: false, focusedCount: 0, createdDay: today, scheduledDay: null,
          scheduledStart: null, scheduledEnd: null, dueDay: null, priority: 'medium', status: 'todo',
          projectId: null, parentId: null, recurrence: null, exceptions: [], subjectId: null, subjectName: null
        }, o);
      }
      var nhip = {
        version: 1,
        tasks: [
          task({ id: t1, text: 'Ôn Giải tích chương 3', estimate: 4, focusedCount: 3, createdDay: daysAgo(3), dueDay: today }),
          task({ id: t2, text: 'Đọc bài tiếng Anh Unit 5', estimate: 2, focusedCount: 1, createdDay: daysAgo(1), scheduledDay: today }),
          task({ id: t3, text: 'Sửa bài thuyết trình', estimate: 3, done: true, status: 'done', focusedCount: 3, createdDay: daysAgo(4) })
        ],
        projects: [],
        sessions: [
          { id: homeMakeId(), day: today, minutes: 25, taskId: t1, taskText: 'Ôn Giải tích chương 3' },
          { id: homeMakeId(), day: today, minutes: 25, taskId: t1, taskText: 'Ôn Giải tích chương 3' },
          { id: homeMakeId(), day: daysAgo(1), minutes: 25, taskId: t2, taskText: 'Đọc bài tiếng Anh Unit 5' }
        ],
        settings: { focusMin: 25, shortMin: 5, longMin: 15 },
        pomodoroPresets: [],
        timerSession: null,
        isSample: true
      };
      if (window.NhipHocCore.normalizeState) nhip = window.NhipHocCore.normalizeState(nhip) || nhip;
      nhip.isSample = true;
      if (put('nhip-hoc/v1', nhip)) seeded.push('Nhịp Học');
    }

    if (isEmpty('the-nho/v1') && window.TheNhoCore) {
      function card(base, extra) {
        var c = { id: homeMakeId(), front: base.front, back: base.back, deck: base.deck, due: null, intervalDays: 0, reviews: 0, lapses: 0, lastGrade: null, lastReviewed: null };
        if (extra) Object.keys(extra).forEach(function (k) { c[k] = extra[k]; });
        return c;
      }
      var addDays = typeof window.TheNhoCore.addDays === 'function'
        ? function (d, n) { return window.TheNhoCore.addDays(d, n); }
        : function (d, n) { return daysAgo(-n); };
      var theNho = {
        version: 1,
        cards: [
          card({ front: '“Go” ở thì quá khứ là gì?', back: 'went', deck: 'Tiếng Anh' }, { due: today, intervalDays: 0, reviews: 0, lastGrade: null, lastReviewed: null }),
          card({ front: 'Đạo hàm của x^n (n ≠ −1) bằng bao nhiêu?', back: 'n · x^(n−1)', deck: 'Toán' }, { due: today, intervalDays: 1, reviews: 1, lastGrade: 'good', lastReviewed: addDays(today, -1) }),
          card({ front: 'Nguyên hàm của 1/x là gì?', back: 'ln|x| + C', deck: 'Toán' }, { due: addDays(today, -1), intervalDays: 3, reviews: 3, lastGrade: 'good', lastReviewed: addDays(today, -4) }),
          card({ front: '“Serendipity” có nghĩa là gì?', back: 'Sự tình cờ may mắn tìm thấy điều mình không ngờ tới', deck: 'Tiếng Anh' }, { due: addDays(today, 2), intervalDays: 6, reviews: 4, lastGrade: 'easy', lastReviewed: addDays(today, -4) }),
          card({ front: 'sin²x + cos²x bằng mấy?', back: '1', deck: 'Toán' }, { due: addDays(today, 10), intervalDays: 21, reviews: 6, lastGrade: 'good', lastReviewed: addDays(today, -11) })
        ],
        counts: { again: 1, hard: 2, good: 9, easy: 3, sessions: 2 },
        isSample: true
      };
      if (window.TheNhoCore.normalizeState) theNho = window.TheNhoCore.normalizeState(theNho) || theNho;
      theNho.isSample = true;
      if (put('the-nho/v1', theNho)) seeded.push('Thẻ Nhớ');
    }

    if (isEmpty('thoi-quen/v1') && window.ThoiQuenCore) {
      var entries = {};
      entries['habit-stretch'] = {};
      entries['habit-stretch'][today] = { status: 'done', value: null, at: Date.now() };
      var journal = {};
      journal[today] = { answers: { nho: 'Một ngày khá yên tĩnh.' }, mood: 'tot', updatedAt: Date.now() };
      var thoiQuen = {
        version: 1,
        habits: [
          { id: 'habit-stretch', name: 'Giãn cơ buổi sáng', group: 'morning', kind: 'check', unit: '', targetAmount: 1, days: [], weeklyTarget: 0, active: true, createdDay: today },
          { id: 'habit-read', name: 'Đọc sách buổi tối', group: 'evening', kind: 'check', unit: '', targetAmount: 1, days: [1, 3, 5], weeklyTarget: 0, active: true, createdDay: today },
          { id: 'habit-water', name: 'Uống nước', group: 'any', kind: 'count', unit: 'ly', targetAmount: 8, days: [], weeklyTarget: 0, active: true, createdDay: today }
        ],
        entries: entries,
        journal: journal,
        goals: [{ id: 'goal-sample', title: 'Đọc 12 cuốn sách trong năm', deadlineDay: null, milestones: [
          { id: 'ms1', text: 'Đọc xong 3 cuốn đầu', dueDay: null, done: true },
          { id: 'ms2', text: 'Đọc xong 6 cuốn', dueDay: null, done: false }
        ] }],
        nextWeekPlan: [],
        eye: { workMin: 20, restSec: 20, cycles: 0, day: today },
        isSample: true
      };
      if (window.ThoiQuenCore.normalizeState) thoiQuen = window.ThoiQuenCore.normalizeState(thoiQuen) || thoiQuen;
      thoiQuen.isSample = true;
      if (put('thoi-quen/v1', thoiQuen)) seeded.push('Thói Quen');
    }

    if (!seeded.length) return false;
    renderWidgets();
    if (ui.todayStatus) {
      ui.todayStatus.textContent = 'Đã thêm dữ liệu mẫu cho ' + seeded.join(', ') +
        '. Mở ứng dụng để xem, hoặc bấm “Xóa dữ liệu mẫu” khi muốn dùng dữ liệu của bạn.';
    }
    return true;
  }

  function applyPrefsToDocument() {
    var h = document.documentElement;
    if (prefs.theme === 'system') delete h.dataset.theme;
    else h.dataset.theme = prefs.theme;
    h.dataset.layout = prefs.layout;
    if (prefs.privacy) h.dataset.privacy = 'true';
    else delete h.dataset.privacy;
    if (ui.btnPrivacy) ui.btnPrivacy.setAttribute('aria-pressed', prefs.privacy ? 'true' : 'false');
  }

  function syncSettingButtons() {
    ['system', 'light', 'dark'].forEach(function (t) {
      var b = document.querySelector('[data-theme-choice="' + t + '"]');
      if (b) b.setAttribute('aria-pressed', prefs.theme === t ? 'true' : 'false');
    });
    ['wide', 'compact'].forEach(function (t) {
      var b = document.querySelector('[data-layout-choice="' + t + '"]');
      if (b) b.setAttribute('aria-pressed', prefs.layout === t ? 'true' : 'false');
    });
    if (ui.settingPrivacy) {
      ui.settingPrivacy.setAttribute('aria-pressed', prefs.privacy ? 'true' : 'false');
      ui.settingPrivacy.textContent = prefs.privacy ? 'Đang bật' : 'Đang tắt';
    }
    if (ui.settingShowMoney) {
      ui.settingShowMoney.setAttribute('aria-pressed', prefs.showMoney ? 'true' : 'false');
      ui.settingShowMoney.textContent = prefs.showMoney ? 'Đang hiện' : 'Đang ẩn';
    }
  }

  /* ---------- Widget hôm nay ---------- */

  function widgetTexts(tool, r) {
    if (prefs.privacy) return { metric: '••••••', sub: 'Đang ở chế độ riêng tư' };
    if (!r || r.status === 'empty') return { metric: 'Chưa có dữ liệu', sub: 'Mở ứng dụng để xem dữ liệu mẫu.' };
    if (r.status === 'error') return { metric: 'Chưa đọc được dữ liệu', sub: r.error || 'Dữ liệu đã lưu đang gặp lỗi.' };

    if (tool.id === 'nhip-hoc') {
      return {
        metric: r.value + ' phút tập trung hôm nay',
        sub: r.value > 0 ? 'Đã ghi nhận phiên tập trung hôm nay.' : 'Chưa có phiên nào hôm nay.'
      };
    }
    if (tool.id === 'the-nho') {
      return {
        metric: r.value + ' thẻ cần ôn hôm nay',
        sub: r.value > 0 ? 'Các thẻ đến hạn đang chờ bạn ôn.' : 'Không có thẻ nào đến hạn hôm nay.'
      };
    }
    if (tool.id === 'gpa-la-ban') {
      if (!r.hasCurrent) return { metric: 'Chưa có GPA hiện tại', sub: 'Thêm môn đã học để GPA La Bàn tính điểm.' };
      return {
        metric: 'GPA ' + formatGpa(r.currentGpa),
        sub: 'Mục tiêu ' + formatGpa(r.target)
      };
    }
    if (tool.id === 'so-thu-chi') {
      if (r.masked) {
        return {
          metric: '••••••',
          sub: r.transactionCount > 0
            ? r.transactionCount + ' giao dịch tháng ' + monthLabel(r.month) + ' · số tiền đang ẩn'
            : 'Số tiền đang ẩn trên trang chủ.'
        };
      }
      return {
        metric: formatMoney(r.balance),
        sub: 'Tháng ' + monthLabel(r.month) + ': thu ' + formatMoney(r.income) + ' · chi ' + formatMoney(r.expense)
      };
    }
    if (tool.id === 'ghi-chu') {
      return {
        metric: r.value + ' ghi chú',
        sub: r.value > 0
          ? (r.subjects > 0 ? r.subjects + ' môn đang có ghi chú.' : 'Sổ ghi chú của bạn.')
          : 'Chưa có ghi chú nào — viết ghi chú đầu tiên.'
      };
    }
    if (tool.id === 'thoi-quen') {
      var bestStreak = maxHabitStreak();
      var streakNote = bestStreak > 0 ? ' · Chuỗi ' + bestStreak + ' ngày liên tiếp.' : '';
      return {
        metric: r.doneToday + '/' + r.scheduledToday + ' thói quen hôm nay',
        sub: (r.scheduledToday > 0
          ? 'Đã đạt ' + r.doneToday + ' thói quen đặt lịch hôm nay.'
          : 'Hôm nay không có thói quen nào đặt lịch.') + streakNote
      };
    }
    if (tool.id === 'tien-ich') {
      return {
        metric: r.value + ' bộ đếm ngược đang chạy',
        sub: 'Máy tính, chuyển đổi, hẹn giờ và công cụ văn bản chạy cục bộ.'
      };
    }
    if (tool.id === 'van-phong') {
      var parts = [];
      if (r.meetingsToday) parts.push(r.meetingsToday + ' họp hôm nay');
      if (r.interviewsSoon || r.interviewsOverdue) parts.push(((r.interviewsSoon || 0) + (r.interviewsOverdue || 0)) + ' phỏng vấn sắp tới');
      if (r.okrObjectives) parts.push('OKR quý này ' + Math.round((r.okrProgress || 0) * 100) + '%');
      return {
        metric: r.value + ' việc cần xử lý hôm nay',
        sub: parts.length ? parts.join(' · ') + '.' : 'Mở Văn phòng để xem tổng hợp ngày làm việc.'
      };
    }
    if (tool.id === 'ung-tuyen') {
      return {
        metric: r.interviewing + ' hồ sơ đang phỏng vấn',
        sub: (r.interviewsSoon || 0) + (r.interviewsOverdue || 0) > 0
          ? (r.interviewsSoon || 0) + ' buổi sắp tới trong 7 ngày' + (r.interviewsOverdue ? ' · ' + r.interviewsOverdue + ' buổi quá hạn ngày' : '') + '.'
          : r.total + ' hồ sơ · ' + r.offers + ' offer.'
      };
    }
    if (tool.id === 'bien-ban') {
      return {
        metric: r.meetingsToday + ' biên bản họp hôm nay',
        sub: r.meetingsToday > 0 ? 'Xem quyết định và đầu việc đã chốt.' : 'Hôm nay không có họp nào được ghi biên bản.'
      };
    }
    if (tool.id === 'okr') {
      return {
        metric: 'OKR quý này ' + Math.round((r.value || 0) * 100) + '%',
        sub: r.objectives + ' mục tiêu · ' + r.doneKeyResults + '/' + r.keyResults + ' kết quả then chốt hoàn thành.'
      };
    }
    if (tool.id === 'thuc-don-tuan') {
      if (r.recipes === 0) return { metric: 'Chưa có món nào', sub: 'Thêm món đầu tiên vào kho công thức.' };
      return {
        metric: r.value + ' món lên kế hoạch tuần này',
        sub: r.shoppingCount > 0 ? r.shoppingCount + ' nguyên liệu chưa mua' : 'Danh sách đi chợ đã mua hết.'
      };
    }
    return { metric: '', sub: '' };
  }

  function visibleOrder() {
    return prefs.widgetOrder.filter(function (id) { return prefs.hiddenWidgets.indexOf(id) === -1; });
  }

  function renderWidgets() {
    var summary = dash.summarizeDashboard({ storage: getStorage(), showMoney: effectiveShowMoney() });
    var grid = ui.widgetGrid;
    grid.textContent = '';
    var vis = visibleOrder();
    var visibleCount = 0;
    var emptyCount = 0;

    prefs.widgetOrder.forEach(function (id) {
      var tool = toolById(id);
      if (!tool || prefs.hiddenWidgets.indexOf(id) !== -1) return;
      if (!isAppSelected(id)) return;
      if (prefs.widgetOrder.indexOf(id) === -1) return;
      visibleCount += 1;
      var r = summary[tool.widget];
      if (!r || r.status === 'empty') emptyCount += 1;
      var texts = widgetTexts(tool, r);

      var card = el('article', 'widget');
      card.dataset.tool = id;
      card.style.setProperty('--accent', tool.accent || '');

      var head = el('div', 'widget__head');
      var title = el('a', 'widget__title', tool.name);
      title.href = tool.href;
      title.dataset.tool = id;
      head.appendChild(title);
      card.appendChild(head);

      card.appendChild(el('p', 'widget__metric is-personal', texts.metric));
      card.appendChild(el('p', 'widget__sub is-personal', texts.sub));

      var footer = el('div', 'widget__footer');
      var actions = el('div', 'widget__actions');
      if (tool.id === 'so-thu-chi' && r && r.status === 'ok' && !prefs.privacy) {
        var moneyBtn = el('button', 'hub-btn', prefs.showMoney ? 'Ẩn số tiền' : 'Hiện số tiền');
        moneyBtn.type = 'button';
        moneyBtn.dataset.action = 'money';
        actions.appendChild(moneyBtn);
      }
      var open = el('a', 'hub-btn hub-btn--primary', 'Mở ứng dụng');
      open.href = tool.href;
      open.dataset.tool = id;
      var quick = el('a', 'hub-btn');
      quick.href = tool.quickHref;
      quick.dataset.tool = id;
      quick.appendChild(svgIcon('bolt', 15));
      quick.appendChild(document.createTextNode(tool.quickLabel));
      actions.appendChild(open);
      actions.appendChild(quick);
      footer.appendChild(actions);
      card.appendChild(footer);

      grid.appendChild(card);
    });

    if (ui.widgetsEmpty) ui.widgetsEmpty.hidden = visibleCount !== 0;
    if (ui.widgetsHint) ui.widgetsHint.hidden = !(visibleCount > 0 && emptyCount === visibleCount);
    renderToday(summary);
  }

  function setHidden(id, hidden) {
    var i = prefs.hiddenWidgets.indexOf(id);
    if (hidden && i === -1) prefs.hiddenWidgets.push(id);
    if (!hidden && i !== -1) prefs.hiddenWidgets.splice(i, 1);
    savePrefs();
    renderWidgets();
    renderVisibility();
  }

  function setShowMoney(v) {
    prefs.showMoney = v === true;
    savePrefs();
    syncSettingButtons();
    renderWidgets();
  }

  function setPrivacy(v) {
    prefs.privacy = v === true;
    savePrefs();
    applyPrefsToDocument();
    syncSettingButtons();
    renderWidgets();
    renderRecent();
    renderGlobalSearch();
  }

  /* ---------- Ứng dụng của bạn, bộ chọn ứng dụng và nhóm dùng ---------- */

  var PERSONA_LABELS = { student: 'Sinh viên', worker: 'Người đi làm', all: 'Vừa học vừa làm' };

  /* Khảo sát chào lần đầu: 3 câu hỏi ngắn rồi tới trang gợi ý. */
  var SETUP_MAX_NEEDS = 4;
  var SETUP_ROLES = [
    { id: 'student', name: 'Sinh viên', desc: 'Lịch học, ôn thi, ghi chú và tiền sinh hoạt.' },
    { id: 'worker', name: 'Người đi làm', desc: 'Việc văn phòng, họp hành, mục tiêu và tìm việc.' },
    { id: 'both', name: 'Vừa học vừa làm', desc: 'Cần cả việc học lẫn việc làm.' }
  ];
  var SETUP_NEEDS = [
    { id: 'study', label: 'Sắp lịch học và ôn thi', hint: 'Lịch học, thẻ ghi nhớ, điểm GPA.', roles: ['student', 'both'], apps: ['nhip-hoc', 'the-nho', 'gpa-la-ban'] },
    { id: 'notes', label: 'Ghi chú bài học, tài liệu', hint: 'Sổ ghi chú theo môn, tìm lại nhanh.', roles: ['student', 'worker', 'both'], apps: ['ghi-chu'] },
    { id: 'money', label: 'Quản lý tiền hằng ngày', hint: 'Ghi thu chi, xem số dư tháng.', roles: ['student', 'worker', 'both'], apps: ['so-thu-chi'] },
    { id: 'habits', label: 'Duy trì thói quen tốt', hint: 'Đánh dấu mỗi ngày và giữ chuỗi.', roles: ['student', 'worker', 'both'], apps: ['thoi-quen'] },
    { id: 'office', label: 'Việc văn phòng và họp hành', hint: 'Việc trong ngày, biên bản cuộc họp.', roles: ['worker', 'both'], apps: ['van-phong', 'bien-ban'] },
    { id: 'okr', label: 'Đặt mục tiêu quý', hint: 'Mục tiêu và kết quả đo được.', roles: ['worker', 'both'], apps: ['okr'] },
    { id: 'job', label: 'Tìm việc và theo dõi ứng tuyển', hint: 'Hồ sơ ứng tuyển, lịch phỏng vấn.', roles: ['worker', 'both'], apps: ['ung-tuyen'] },
    { id: 'meals', label: 'Lên thực đơn và đi chợ', hint: 'Xếp món cả tuần, danh sách đi chợ.', roles: ['student', 'worker', 'both'], apps: ['thuc-don-tuan'] },
    { id: 'tools', label: 'Bộ tiện ích nhanh', hint: 'Máy tính, đổi đơn vị, hẹn giờ.', roles: ['student', 'worker', 'both'], apps: ['tien-ich'] }
  ];

  function selectedApps() {
    return Array.isArray(prefs.apps) && prefs.apps.length ? prefs.apps : TOOLS.map(function (t) { return t.id; });
  }

  function isAppSelected(id) { return selectedApps().indexOf(id) !== -1; }

  function renderNavApps() {
    var box = ui.navApps;
    if (!box) return;
    box.textContent = '';
    selectedApps().forEach(function (id) {
      var tool = toolById(id);
      if (!tool) return;
      var a = el('a', '', tool.name);
      a.href = tool.href;
      a.dataset.tool = id;
      var dot = el('span', 'hub-nav__dot');
      dot.style.setProperty('--dot', tool.accent || '');
      a.insertBefore(dot, a.firstChild);
      box.appendChild(a);
    });
  }

  function setupNeedsForRole(role) {
    return SETUP_NEEDS.filter(function (n) { return n.roles.indexOf(role) !== -1; });
  }

  function setupNeedById(id) {
    for (var i = 0; i < SETUP_NEEDS.length; i++) {
      if (SETUP_NEEDS[i].id === id) return SETUP_NEEDS[i];
    }
    return null;
  }

  /* Ứng dụng gợi ý: việc ưu tiên đứng trước, kèm lý do vì sao được gợi ý. */
  function setupRecommendations() {
    var order = [];
    if (setupPriority && setupNeeds.indexOf(setupPriority) !== -1) order.push(setupPriority);
    setupNeeds.forEach(function (id) { if (order.indexOf(id) === -1) order.push(id); });
    var items = [];
    order.forEach(function (nid) {
      var need = setupNeedById(nid);
      if (!need) return;
      need.apps.forEach(function (aid) {
        for (var i = 0; i < items.length; i++) {
          if (items[i].id === aid) {
            if (items[i].reasons.indexOf(need.label) === -1) items[i].reasons.push(need.label);
            return;
          }
        }
        items.push({ id: aid, reasons: [need.label] });
      });
    });
    return items;
  }

  function setupRecommendedIds() {
    return setupRecommendations().map(function (r) { return r.id; });
  }

  function setSetupStatus(text) {
    if (ui.setupStatus) ui.setupStatus.textContent = text || '';
  }

  function resetSetupState() {
    setupStep = 1;
    setupRole = '';
    setupNeeds = [];
    setupPriority = '';
    setupAppsDraft = [];
    setSetupStatus('');
  }

  function syncSetupVisibility() {
    var open = !prefs.setup || setupOpen;
    if (ui.setup) ui.setup.hidden = !open;
    document.body.classList.toggle('setup-open', open);
  }

  function setupButton(label, action, primary) {
    var btn = el('button', 'hub-btn' + (primary ? ' hub-btn--primary' : ''), label);
    btn.type = 'button';
    btn.dataset.setupAction = action;
    return btn;
  }

  function updateSetupProgress() {
    if (ui.setupProgress) ui.setupProgress.textContent = 'Bước ' + setupStep + ' / 4';
  }

  function updateNeedsUi() {
    var count = ui.setupStep ? ui.setupStep.querySelector('#setup-count') : null;
    if (count) count.textContent = 'Đã chọn ' + setupNeeds.length + ' / ' + SETUP_MAX_NEEDS + ' việc.';
    var next = ui.setupStep ? ui.setupStep.querySelector('[data-setup-action="next"]') : null;
    if (next) next.disabled = setupNeeds.length === 0;
  }

  function renderSetup() {
    var box = ui.setupStep;
    if (!box) return;
    updateSetupProgress();
    box.textContent = '';
    var actions = null;

    function head(title, lead) {
      var h2 = el('h2', '', title);
      h2.id = 'setup-title';
      box.appendChild(h2);
      if (lead) box.appendChild(el('p', 'setup__lead', lead));
    }

    function finishActions() {
      actions = el('div', 'setup__actions');
      box.appendChild(actions);
    }

    if (setupStep === 1) {
      head('Bạn là ai?', 'Góc nhỏ hỏi 3 câu ngắn để chọn đúng ứng dụng cho bạn. Không mất quá một phút.');
      var grid = el('div', 'setup__grid');
      SETUP_ROLES.forEach(function (role) {
        var btn = el('button', 'setup-card');
        btn.type = 'button';
        btn.dataset.setupRole = role.id;
        btn.appendChild(el('strong', '', role.name));
        btn.appendChild(el('span', '', role.desc));
        grid.appendChild(btn);
      });
      box.appendChild(grid);
      finishActions();
      actions.appendChild(setupButton('Bỏ qua, hiện đủ 12 ứng dụng', 'skip'));
    } else if (setupStep === 2) {
      head('Bạn muốn Góc nhỏ giúp việc gì?', 'Chọn tối đa ' + SETUP_MAX_NEEDS + ' việc. Gợi ý ở bước sau dựa vào lựa chọn này.');
      var list = el('div', 'setup__apps');
      setupNeedsForRole(setupRole).forEach(function (need) {
        var label = el('label', 'setup-app');
        var input = document.createElement('input');
        input.type = 'checkbox';
        input.value = need.id;
        input.checked = setupNeeds.indexOf(need.id) !== -1;
        input.dataset.setupNeed = need.id;
        label.appendChild(input);
        var text = el('span', 'setup-app__text');
        text.appendChild(el('strong', '', need.label));
        text.appendChild(el('small', '', need.hint));
        label.appendChild(text);
        list.appendChild(label);
      });
      box.appendChild(list);
      var countLine = el('p', 'setup__count', '');
      countLine.id = 'setup-count';
      box.appendChild(countLine);
      finishActions();
      actions.appendChild(setupButton('← Quay lại', 'back'));
      var next = setupButton('Tiếp tục →', 'next', true);
      next.disabled = setupNeeds.length === 0;
      actions.appendChild(next);
      updateNeedsUi();
    } else if (setupStep === 3) {
      head('Việc nào cần làm trước?', 'Góc nhỏ xếp ứng dụng cho việc này lên đầu trang chủ.');
      var picks = el('div', 'setup__grid');
      setupNeeds.forEach(function (id) {
        var need = setupNeedById(id);
        if (!need) return;
        var btn = el('button', 'setup-card');
        btn.type = 'button';
        btn.dataset.setupPriority = need.id;
        btn.appendChild(el('strong', '', need.label));
        btn.appendChild(el('span', '', need.hint));
        picks.appendChild(btn);
      });
      box.appendChild(picks);
      finishActions();
      actions.appendChild(setupButton('← Quay lại', 'back'));
    } else {
      head('Gợi ý cho bạn', 'Chỉ những ứng dụng bạn giữ lại mới hiện trên trang chủ. Muốn thêm sau, mở “＋ Thêm ứng dụng”.');
      var recs = setupRecommendations();
      var chosen = setupAppsDraft.filter(function (id) { return setupRecommendedIds().indexOf(id) !== -1; });
      var list4 = el('div', 'setup__apps');
      recs.forEach(function (rec, index) {
        var tool = toolById(rec.id);
        if (!tool) return;
        var row = el('label', 'setup-app setup-app--rec');
        var input = document.createElement('input');
        input.type = 'checkbox';
        input.value = rec.id;
        input.checked = chosen.indexOf(rec.id) !== -1;
        input.dataset.setupApp = rec.id;
        row.appendChild(input);
        var text = el('span', 'setup-app__text');
        text.appendChild(el('strong', '', tool.name));
        if (index === 0) text.appendChild(el('span', 'setup-app__badge', 'Bắt đầu tại đây'));
        text.appendChild(el('small', '', 'Vì bạn chọn: ' + rec.reasons.join(' · ')));
        row.appendChild(text);
        list4.appendChild(row);
      });
      box.appendChild(list4);
      finishActions();
      actions.appendChild(setupButton('← Quay lại', 'back'));
      actions.appendChild(setupButton('Vào Góc nhỏ', 'finish', true));
    }
  }

  function showSetupStep(step) {
    setupStep = step;
    setSetupStatus('');
    renderSetup();
    var first = ui.setupStep ? ui.setupStep.querySelector('button, input') : null;
    if (first && typeof first.focus === 'function') first.focus();
  }

  function openSetup() {
    setupOpen = true;
    setupReopen = prefs.setup === true;
    resetSetupState();
    if (ui.setupSkip) {
      ui.setupSkip.textContent = setupReopen ? 'Đóng' : 'Bỏ qua, hiện đủ 12 ứng dụng';
    }
    syncSetupVisibility();
    showSetupStep(1);
  }

  function closeSetup() {
    resetSetupState();
    setupOpen = false;
    setupReopen = false;
    syncSetupVisibility();
  }

  function finishSetup() {
    var all = setupRecommendedIds();
    var apps = all.filter(function (id) { return setupAppsDraft.indexOf(id) !== -1; });
    if (!apps.length) {
      setSetupStatus('Chọn ít nhất một ứng dụng để vào nhà nhé.');
      return;
    }
    var rest = TOOLS.map(function (t) { return t.id; }).filter(function (id) { return apps.indexOf(id) === -1; });
    prefs.apps = apps;
    prefs.widgetOrder = apps.concat(rest);
    prefs.persona = setupRole === 'both' ? 'all' : (setupRole || 'all');
    prefs.setup = true;
    resetSetupState();
    setupOpen = false;
    setupReopen = false;
    syncSetupVisibility();
    savePrefs();
    refreshAppsViews();
  }

  function chooseRole(role) {
    var ok = SETUP_ROLES.some(function (r) { return r.id === role; });
    if (!ok) return;
    if (role !== setupRole) {
      setupRole = role;
      setupNeeds = [];
      setupPriority = '';
    }
    showSetupStep(2);
  }

  function choosePriority(id) {
    if (setupNeeds.indexOf(id) === -1) return;
    setupPriority = id;
    setupAppsDraft = setupRecommendedIds();
    showSetupStep(4);
  }

  function toggleSetupNeed(input) {
    var id = input.dataset.setupNeed;
    if (!setupNeedById(id)) return;
    var i = setupNeeds.indexOf(id);
    if (input.checked) {
      if (i === -1) {
        if (setupNeeds.length >= SETUP_MAX_NEEDS) {
          input.checked = false;
          setSetupStatus('Bạn chọn tối đa ' + SETUP_MAX_NEEDS + ' việc thôi nhé. Bỏ bớt một việc để chọn việc này.');
          return;
        }
        setupNeeds.push(id);
      }
    } else if (i !== -1) {
      setupNeeds.splice(i, 1);
      if (setupPriority === id) setupPriority = '';
    }
    setSetupStatus('');
    updateNeedsUi();
  }

  function toggleSetupApp(input) {
    var id = input.dataset.setupApp;
    if (!toolById(id)) return;
    var i = setupAppsDraft.indexOf(id);
    if (input.checked && i === -1) setupAppsDraft.push(id);
    if (!input.checked && i !== -1) setupAppsDraft.splice(i, 1);
    setSetupStatus('');
  }

  function skipSetup() {
    if (setupReopen) {
      closeSetup();
      return;
    }
    var all = TOOLS.map(function (t) { return t.id; });
    prefs.apps = all;
    prefs.widgetOrder = all.slice();
    prefs.persona = 'all';
    prefs.setup = true;
    resetSetupState();
    setupOpen = false;
    setupReopen = false;
    syncSetupVisibility();
    savePrefs();
    refreshAppsViews();
  }

  function updatePersonaLabel() {
    syncSetupVisibility();
    if (!ui.personaCurrent) return;
    var count = selectedApps().length;
    var label = count === TOOLS.length ? 'đủ 12 ứng dụng' : (prefs.persona ? PERSONA_LABELS[prefs.persona] : 'tự chọn');
    ui.personaCurrent.textContent = 'Đang hiện ' + count + ' ứng dụng (' + label + ').';
  }

  function renderApps() {
    var grid = ui.appGrid;
    if (grid) {
      grid.textContent = '';
      selectedApps().forEach(function (id) {
        var tool = toolById(id);
        if (!tool) return;
        var a = el('a', 'app-card');
        a.href = tool.href;
        a.dataset.tool = id;
        a.style.setProperty('--accent', tool.accent || '');
        a.appendChild(el('span', 'app-card__dot'));
        a.appendChild(el('strong', 'app-card__name', tool.name));
        a.appendChild(el('span', 'app-card__desc', tool.description));
        a.appendChild(el('span', 'app-card__go', 'Mở →'));
        grid.appendChild(a);
      });
    }
    renderNavApps();
    updatePersonaLabel();
  }

  function renderPicker() {
    var box = ui.appPicker;
    if (!box) return;
    box.textContent = '';
    if (ui.appPickerStatus) ui.appPickerStatus.textContent = '';
    ['Học tập', 'Đời sống', 'Tài chính', 'Công việc', 'Tiện ích'].forEach(function (group) {
      var items = TOOLS.filter(function (t) { return t.group === group; });
      if (!items.length) return;
      box.appendChild(el('h4', '', group));
      items.forEach(function (tool) {
        var on = isAppSelected(tool.id);
        var row = el('div', 'app-row' + (on ? ' app-row--on' : ''));
        row.style.setProperty('--accent', tool.accent || '');
        var name = el('a', 'app-row__name', tool.name);
        name.href = tool.href;
        name.dataset.tool = tool.id;
        row.appendChild(name);
        row.appendChild(el('p', 'app-row__desc', tool.description));
        var btn = el('button', 'hub-btn' + (on ? '' : ' hub-btn--primary'), on ? '− Bớt' : '＋ Thêm');
        btn.type = 'button';
        btn.dataset.action = 'toggle-app';
        btn.dataset.tool = tool.id;
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.setAttribute('aria-label', (on ? 'Bớt ' : 'Thêm ') + tool.name);
        row.appendChild(btn);
        box.appendChild(row);
      });
    });
  }

  function refreshAppsViews() {
    renderApps();
    renderPicker();
    renderWidgets();
    renderVisibility();
  }

  function setAppSelected(id, on) {
    if (!toolById(id)) return;
    var apps = selectedApps().slice();
    var i = apps.indexOf(id);
    if (on && i === -1) apps.push(id);
    if (!on && i !== -1) apps.splice(i, 1);
    if (!apps.length) {
      if (ui.appPickerStatus) ui.appPickerStatus.textContent = 'Cần giữ lại ít nhất một ứng dụng.';
      return;
    }
    prefs.apps = TOOLS.map(function (t) { return t.id; }).filter(function (x) { return apps.indexOf(x) !== -1; });
    prefs.setup = true;
    setupOpen = false;
    savePrefs();
    refreshAppsViews();
  }

  function renderRecent() {
    var list = ui.recentList;
    list.textContent = '';
    if (prefs.privacy) {
      if (ui.recentEmpty) {
        ui.recentEmpty.hidden = false;
        ui.recentEmpty.textContent = 'Lịch sử vừa mở đang bị ẩn ở chế độ riêng tư.';
      }
      if (ui.btnClearRecent) ui.btnClearRecent.disabled = true;
      return;
    }
    if (ui.recentEmpty) {
      ui.recentEmpty.hidden = prefs.recent.length !== 0;
      ui.recentEmpty.textContent = 'Chưa mở ứng dụng nào từ trang này.';
    }
    if (ui.btnClearRecent) ui.btnClearRecent.disabled = prefs.recent.length === 0;
    prefs.recent.forEach(function (r) {
      var tool = toolById(r.id);
      if (!tool) return;
      var li = el('li', '');
      var a = el('a', 'hub-btn', tool.name);
      a.href = tool.href;
      a.dataset.tool = tool.id;
      var remove = el('button', 'icon-btn');
      remove.type = 'button';
      remove.appendChild(svgIcon('close', 16));
      remove.dataset.removeRecent = tool.id;
      remove.title = 'Xóa khỏi lịch sử';
      remove.setAttribute('aria-label', 'Xóa ' + tool.name + ' khỏi lịch sử vừa mở');
      li.appendChild(a);
      li.appendChild(remove);
      list.appendChild(li);
    });
  }

  function recordRecent(id) {
    if (!toolById(id)) return;
    prefs.recent = prefs.recent.filter(function (r) { return r.id !== id; });
    prefs.recent.unshift({ id: id, at: Date.now() });
    prefs.recent = prefs.recent.slice(0, 8);
    savePrefs();
    renderRecent();
  }

  function renderVisibility() {
    var ul = ui.widgetVisibility;
    ul.textContent = '';
    TOOLS.forEach(function (tool) {
      if (!isAppSelected(tool.id)) return;
      var li = el('li', '');
      var label = el('label', '');
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = prefs.hiddenWidgets.indexOf(tool.id) === -1;
      input.dataset.widgetVisible = tool.id;
      label.appendChild(input);
      label.appendChild(document.createTextNode(' ' + tool.name));
      li.appendChild(label);
      ul.appendChild(li);
    });
  }

  /* ---------- Bảng lệnh Ctrl/Cmd+K ---------- */

  var paletteFiltered = [];
  var paletteActive = 0;

  function buildPaletteItems() {
    var items = [];
    TOOLS.forEach(function (tool) {
      items.push({ label: tool.name, hint: 'Mở ứng dụng', href: tool.href, toolId: tool.id });
      items.push({ label: tool.quickLabel + ' — ' + tool.name, hint: 'Tạo nhanh', href: tool.quickHref, toolId: tool.id });
    });
    items.push({ label: prefs.privacy ? 'Tắt chế độ riêng tư' : 'Bật chế độ riêng tư', hint: 'Lệnh', action: 'privacy' });
    items.push({ label: prefs.showMoney ? 'Ẩn số tiền Sổ Thu Chi' : 'Hiện số tiền Sổ Thu Chi', hint: 'Lệnh', action: 'money' });
    items.push({ label: prefs.layout === 'compact' ? 'Đổi bố cục sang rộng' : 'Đổi bố cục sang gọn', hint: 'Lệnh', action: 'layout' });
    items.push({ label: 'Mở Cài đặt giao diện', hint: 'Trang chủ', href: '#caidat' });
    items.push({ label: 'Tới Kho ứng dụng', hint: 'Trang chủ', href: '#kho' });
    items.push({ label: 'Tới Hôm nay', hint: 'Trang chủ', href: '#homnay' });
    return items;
  }

  function renderPalette() {
    var q = fold(ui.paletteInput.value);
    paletteFiltered = buildPaletteItems().filter(function (item) {
      return !q || fold(item.label + ' ' + item.hint).indexOf(q) !== -1;
    });
    if (paletteActive >= paletteFiltered.length) paletteActive = Math.max(0, paletteFiltered.length - 1);
    ui.paletteList.textContent = '';
    if (!paletteFiltered.length) {
      ui.paletteList.appendChild(el('li', 'empty-note', 'Không tìm thấy lệnh phù hợp.'));
      return;
    }
    paletteFiltered.forEach(function (item, idx) {
      var li = el('li', '');
      var btn = el('button', 'palette__item' + (idx === paletteActive ? ' palette__item--active' : ''));
      btn.type = 'button';
      btn.dataset.index = String(idx);
      btn.appendChild(el('span', '', item.label));
      btn.appendChild(el('small', '', item.hint));
      btn.addEventListener('click', function () { runPaletteItem(item); });
      li.appendChild(btn);
      ui.paletteList.appendChild(li);
    });
  }

  function runPaletteItem(item) {
    closePalette();
    if (item.href) {
      if (item.toolId) recordRecent(item.toolId);
      window.location.href = item.href;
      return;
    }
    if (item.action === 'privacy') setPrivacy(!prefs.privacy);
    else if (item.action === 'money') setShowMoney(!prefs.showMoney);
    else if (item.action === 'layout') {
      prefs.layout = prefs.layout === 'compact' ? 'wide' : 'compact';
      savePrefs();
      applyPrefsToDocument();
      syncSettingButtons();
    }
  }

  function openPalette() {
    paletteActive = 0;
    ui.paletteInput.value = '';
    renderPalette();
    if (typeof ui.palette.showModal === 'function') {
      if (!ui.palette.open) ui.palette.showModal();
    } else {
      ui.palette.setAttribute('open', '');
    }
    ui.paletteInput.focus();
  }

  function closePalette() {
    if (typeof ui.palette.close === 'function') {
      if (ui.palette.open) ui.palette.close();
    } else {
      ui.palette.removeAttribute('open');
    }
  }

  /* Hộp thoại xác nhận dùng chung thay cho window.confirm. */
  var confirmDialog = $('confirm-dialog');
  function askConfirm(opts, onConfirm) {
    if (!confirmDialog || typeof confirmDialog.showModal !== 'function') {
      onConfirm();
      return;
    }
    $('confirm-title').textContent = opts.title || 'Xác nhận';
    $('confirm-desc').textContent = opts.message || '';
    $('confirm-ok').textContent = opts.confirmLabel || 'Đồng ý';
    $('confirm-cancel').textContent = opts.cancelLabel || 'Hủy';
    confirmDialog.returnValue = '';
    function onClose() {
      confirmDialog.removeEventListener('close', onClose);
      if (confirmDialog.returnValue === 'ok') onConfirm();
    }
    confirmDialog.addEventListener('close', onClose);
    confirmDialog.showModal();
    if ($('confirm-cancel')) $('confirm-cancel').focus();
  }

  /* ---------- Gắn sự kiện ---------- */

  function closestAction(e) {
    return e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-action]') : null;
  }

  document.addEventListener('click', function (e) {
    var a = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[data-tool]') : null;
    if (a) recordRecent(a.dataset.tool);
  });

  if (ui.widgetGrid) {
    ui.widgetGrid.addEventListener('click', function (e) {
      var btn = closestAction(e);
      if (!btn) return;
      var card = e.target.closest('.widget');
      var id = card ? card.dataset.tool : null;
      if (!id) return;
      if (btn.dataset.action === 'money') setShowMoney(!prefs.showMoney);
    });
  }

  if (ui.appPicker) {
    ui.appPicker.addEventListener('click', function (e) {
      var btn = closestAction(e);
      if (!btn || btn.dataset.action !== 'toggle-app') return;
      setAppSelected(btn.dataset.tool, btn.getAttribute('aria-pressed') !== 'true');
    });
  }

  if (ui.setup) {
    ui.setup.addEventListener('click', function (e) {
      var target = e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-setup-role],[data-setup-action],[data-setup-priority]') : null;
      if (!target) return;
      if (target.dataset.setupRole) { chooseRole(target.dataset.setupRole); return; }
      if (target.dataset.setupPriority) { choosePriority(target.dataset.setupPriority); return; }
      var action = target.dataset.setupAction;
      if (action === 'back') {
        if (setupStep > 1) showSetupStep(setupStep - 1);
      } else if (action === 'next') {
        if (setupNeeds.length) showSetupStep(3);
      } else if (action === 'finish') {
        finishSetup();
      } else if (action === 'skip') {
        skipSetup();
      }
    });
    ui.setup.addEventListener('change', function (e) {
      var input = e.target;
      if (!input || !input.dataset) return;
      if (input.dataset.setupNeed) toggleSetupNeed(input);
      else if (input.dataset.setupApp) toggleSetupApp(input);
    });
  }
  if (ui.setupSkip) ui.setupSkip.addEventListener('click', skipSetup);

  if (ui.settingPersona) {
    ui.settingPersona.addEventListener('click', openSetup);
  }

  if (ui.navMore) {
    ui.navMore.addEventListener('click', function () {
      if (ui.moreDetails) ui.moreDetails.open = true;
    });
  }

  if (ui.recentList) {
    ui.recentList.addEventListener('click', function (e) {
      var btn = e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-remove-recent]') : null;
      if (!btn) return;
      prefs.recent = prefs.recent.filter(function (r) { return r.id !== btn.dataset.removeRecent; });
      savePrefs();
      renderRecent();
    });
  }

  if (ui.btnClearRecent) {
    ui.btnClearRecent.addEventListener('click', function () {
      prefs.recent = [];
      savePrefs();
      renderRecent();
    });
  }

  if (ui.btnPrivacy) ui.btnPrivacy.addEventListener('click', function () { setPrivacy(!prefs.privacy); });
  if (ui.settingPrivacy) ui.settingPrivacy.addEventListener('click', function () { setPrivacy(!prefs.privacy); });
  if (ui.settingShowMoney) ui.settingShowMoney.addEventListener('click', function () { setShowMoney(!prefs.showMoney); });

  ['system', 'light', 'dark'].forEach(function (t) {
    var b = document.querySelector('[data-theme-choice="' + t + '"]');
    if (b) b.addEventListener('click', function () {
      prefs.theme = t;
      savePrefs();
      applyPrefsToDocument();
      syncSettingButtons();
    });
  });
  ['wide', 'compact'].forEach(function (t) {
    var b = document.querySelector('[data-layout-choice="' + t + '"]');
    if (b) b.addEventListener('click', function () {
      prefs.layout = t;
      savePrefs();
      applyPrefsToDocument();
      syncSettingButtons();
    });
  });

  if (ui.widgetVisibility) {
    ui.widgetVisibility.addEventListener('change', function (e) {
      var input = e.target;
      if (!input || !input.dataset || !input.dataset.widgetVisible) return;
      setHidden(input.dataset.widgetVisible, !input.checked);
    });
  }

  var resetBtn = $('btn-reset-prefs');
  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      askConfirm({
        title: 'Đặt lại tùy chọn trang chủ?',
        message: 'Chủ đề, bố cục, widget đã ẩn hoặc ghim và lịch sử vừa mở sẽ trở về mặc định. Dữ liệu trong 12 ứng dụng không bị ảnh hưởng.',
        confirmLabel: 'Đặt lại tùy chọn',
        cancelLabel: 'Giữ nguyên'
      }, function () {
        prefs = dash.defaultHomePrefs();
        savePrefs();
        applyPrefsToDocument();
        syncSettingButtons();
        setupOpen = false;
        renderWidgets();
        renderApps();
        renderPicker();
        renderRecent();
        renderVisibility();
      });
    });
  }

  var btnCommand = $('btn-command');
  var btnCommandNav = $('btn-command-nav');
  if (btnCommand) btnCommand.addEventListener('click', openPalette);
  if (btnCommandNav) btnCommandNav.addEventListener('click', openPalette);

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
      e.preventDefault();
      if (ui.palette.open) closePalette();
      else openPalette();
    }
  });

  if (ui.paletteInput) {
    ui.paletteInput.addEventListener('input', function () {
      paletteActive = 0;
      renderPalette();
    });
    ui.paletteInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!paletteFiltered.length) return;
        paletteActive = e.key === 'ArrowDown'
          ? Math.min(paletteActive + 1, paletteFiltered.length - 1)
          : Math.max(paletteActive - 1, 0);
        renderPalette();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (paletteFiltered[paletteActive]) runPaletteItem(paletteFiltered[paletteActive]);
      }
    });
  }

  if (ui.palette) {
    ui.palette.addEventListener('click', function (e) {
      if (e.target === ui.palette) closePalette();
    });
  }

  window.addEventListener('storage', function (e) {
    if (e.key === PREFS_KEY || e.key === null) {
      prefs = loadPrefs();
      applyPrefsToDocument();
      syncSettingButtons();
      renderWidgets();
      renderApps();
      renderPicker();
      renderRecent();
      renderVisibility();
    } else if (APP_KEYS.indexOf(e.key) !== -1 || e.key === dash.TRAY_KEY ||
      e.key === dash.FLOWS_KEY || e.key === dash.SHARED_TRASH_KEY) {
      renderWidgets();
      renderStorageStats();
      renderSharedTrash();
      renderDiagnostics();
    }
  });

  /* ---------- Kết nối liên ứng dụng (đợt 09) ---------- */

  function homeMakeId() {
    return 'x' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function readJsonKey(key) {
    var storage = getStorage();
    if (!storage) return { value: null, error: 'Không có bộ lưu trữ.' };
    try {
      var raw = storage.getItem(key);
      if (!raw) return { value: null };
      return { value: JSON.parse(raw) };
    } catch (e) {
      return { value: null, error: 'Dữ liệu đang hỏng.' };
    }
  }

  function writeJsonKey(key, obj) {
    var storage = getStorage();
    if (!storage) return false;
    try {
      storage.setItem(key, JSON.stringify(obj));
      return true;
    } catch (e) {
      return false;
    }
  }

  function summaryTitle(text) {
    var line = String(text || '').split(/\n/).map(function (s) { return s.trim(); })
      .filter(Boolean)[0] || '';
    return line.length > 60 ? line.slice(0, 60) + '…' : line;
  }

  function freshAppState(key, coreObj) {
    if (!coreObj || typeof coreObj.normalizeState !== 'function') {
      return { error: 'Thiếu công cụ nền tảng để kết nối.' };
    }
    var read = readJsonKey(key);
    if (read.error) return { error: 'Dữ liệu đang hỏng nên không ghi đè.' };
    if (read.value === null) {
      return { state: coreObj.normalizeState({}), isSample: false, parsed: null };
    }
    var norm = coreObj.normalizeState(read.value);
    if (!norm) return { error: 'Dữ liệu không hợp lệ nên không ghi đè.' };
    return { state: norm, isSample: read.value.isSample === true, parsed: read.value };
  }

  /* Tìm kiếm liên ứng dụng */
  var GLOBAL_KIND_LABEL = {
    task: 'Việc', card: 'Thẻ', course: 'Môn', transaction: 'Giao dịch',
    recipe: 'Món', note: 'Ghi chú', habit: 'Thói quen',
    job: 'Ứng tuyển', meeting: 'Biên bản', okr: 'Mục tiêu quý'
  };

  function renderGlobalSearch() {
    var input = $('global-search');
    var list = $('global-results');
    var empty = $('global-empty');
    if (!input || !list) return;
    list.textContent = '';
    var q = input.value.trim();
    if (!q) {
      empty.hidden = false;
      empty.textContent = 'Nhập từ khóa để tìm. Nhật ký riêng tư không nằm trong tìm kiếm này; ở chế độ riêng tư, giao dịch cũng bị ẩn.';
      return;
    }
    var entries = dash.searchAll({
      storage: getStorage(),
      query: q,
      kind: $('global-kind').value,
      privacy: prefs.privacy
    });
    entries.forEach(function (entry) {
      var li = el('li', '');
      var a = el('a', 'hub-btn', (GLOBAL_KIND_LABEL[entry.kind] || entry.kind) + ' — ' + entry.title);
      a.href = entry.href;
      a.dataset.tool = entry.href.split('/')[0];
      li.appendChild(a);
      if (entry.subtitle) li.appendChild(el('span', 'empty-note', ' ' + entry.subtitle));
      list.appendChild(li);
    });
    empty.hidden = entries.length > 0;
    empty.textContent = 'Không tìm thấy kết quả phù hợp.';
  }

  /* Ghi nhanh */
  var trayItems = [];
  (function loadTray() {
    var read = readJsonKey(dash.TRAY_KEY);
    trayItems = dash.cleanTrayItems(read.value && read.value.items);
  })();

  function saveTray() {
    return writeJsonKey(dash.TRAY_KEY, { items: trayItems });
  }

  function renderTray() {
    var list = $('tray-list');
    list.textContent = '';
    trayItems.slice().reverse().forEach(function (item) {
      var li = el('li', '');
      var label = item.kind === 'url' ? item.url : item.text;
      li.appendChild(el('span', 'empty-note',
        (item.kind === 'url' ? 'Liên kết: ' : '') + (label.length > 80 ? label.slice(0, 80) + '…' : label) + ' '));

      if (item.convertedNoteId) {
        var noteLink = el('a', 'hub-btn', 'Đã tạo ghi chú — Mở');
        noteLink.href = 'ghi-chu/index.html#note-' + item.convertedNoteId;
        noteLink.dataset.tool = 'ghi-chu';
        li.appendChild(noteLink);
      } else {
        var toNote = el('button', 'hub-btn', 'Tạo ghi chú');
        toNote.type = 'button';
        toNote.addEventListener('click', function () { convertTrayToNote(item); });
        li.appendChild(toNote);
      }

      if (item.convertedTaskId) {
        var taskLink = el('a', 'hub-btn', 'Đã tạo nhiệm vụ — Mở');
        taskLink.href = 'nhip-hoc/index.html#task-' + item.convertedTaskId;
        taskLink.dataset.tool = 'nhip-hoc';
        li.appendChild(taskLink);
      } else {
        var toTask = el('button', 'hub-btn', 'Tạo nhiệm vụ');
        toTask.type = 'button';
        toTask.addEventListener('click', function () { convertTrayToTask(item); });
        li.appendChild(toTask);
      }

      var del = el('button', 'icon-btn');
      del.type = 'button';
      del.appendChild(svgIcon('close', 16));
      del.setAttribute('aria-label', 'Xóa mục ghi nhanh');
      del.addEventListener('click', function () {
        trayItems = trayItems.filter(function (x) { return x.id !== item.id; });
        saveTray();
        renderTray();
      });
      li.appendChild(del);
      list.appendChild(li);
    });
    $('tray-empty').hidden = trayItems.length > 0;
  }

  function convertTrayToNote(item) {
    var ghiCore = window.GhiChuCore;
    var fresh = freshAppState('ghi-chu/v1', ghiCore);
    if (fresh.error) {
      $('tray-status').textContent = fresh.error;
      return;
    }
    var note = {
      id: homeMakeId(),
      title: summaryTitle(item.kind === 'url' ? item.url : item.text) || 'Mục lưu nhanh',
      subject: 'Ghi nhanh',
      body: item.kind === 'url' ? item.url + '\n\n' + item.text : item.text,
      tags: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      versions: []
    };
    fresh.state.notes.push(note);
    var ok = writeJsonKey('ghi-chu/v1', {
      version: 1,
      notes: fresh.state.notes,
      savedFilters: fresh.state.savedFilters,
      mistakes: fresh.state.mistakes,
      cardSources: fresh.state.cardSources,
      draft: fresh.state.draft,
      isSample: fresh.isSample
    });
    if (!ok) {
      $('tray-status').textContent = 'Không lưu được ghi chú vì trình duyệt chặn lưu trữ.';
      return;
    }
    item.convertedNoteId = note.id;
    saveTray();
    renderTray();
    $('tray-status').textContent = 'Đã tạo ghi chú từ mục ghi nhanh.';
  }

  function appendNhipTask(input) {
    var fresh = freshAppState('nhip-hoc/v1', window.NhipHocCore);
    if (fresh.error) return { ok: false, error: fresh.error };
    if (input.scheduledDay) {
      var existing = null;
      fresh.state.tasks.forEach(function (t) {
        if (!t.parentId && !t.done && t.text === input.text && t.scheduledDay === input.scheduledDay) existing = t;
      });
      if (existing) return { ok: true, deduped: true, id: existing.id };
    }
    var task = {
      id: homeMakeId(),
      text: input.text,
      estimate: input.estimate || 2,
      done: false,
      focusedCount: 0,
      createdDay: dash.todayString(),
      scheduledDay: input.scheduledDay || null,
      scheduledStart: null,
      scheduledEnd: null,
      dueDay: input.dueDay || null,
      priority: input.priority || 'medium',
      status: 'todo',
      projectId: null,
      parentId: null,
      recurrence: null,
      exceptions: [],
      subjectId: input.subjectId || null,
      subjectName: input.subjectName || null
    };
    fresh.state.tasks.push(task);
    var ok = writeJsonKey('nhip-hoc/v1', {
      version: 1,
      tasks: fresh.state.tasks,
      projects: fresh.state.projects || [],
      sessions: fresh.state.sessions,
      settings: fresh.state.settings,
      pomodoroPresets: fresh.state.pomodoroPresets || [],
      timerSession: fresh.state.timerSession || null,
      isSample: fresh.isSample
    });
    if (!ok) return { ok: false, error: 'Không lưu được nhiệm vụ vì trình duyệt chặn lưu trữ.' };
    return { ok: true, id: task.id };
  }

  function convertTrayToTask(item) {
    var result = appendNhipTask({
      text: summaryTitle(item.kind === 'url' ? item.url : item.text).slice(0, 120) || 'Việc từ Ghi nhanh',
      estimate: 2
    });
    if (!result.ok) {
      $('tray-status').textContent = result.error;
      return;
    }
    item.convertedTaskId = result.id;
    saveTray();
    renderTray();
    $('tray-status').textContent = result.deduped
      ? 'Việc này đã có trong Nhịp Học hôm nay nên không tạo trùng.'
      : 'Đã tạo nhiệm vụ trong Nhịp Học.';
  }

  /* Nhắc tự động & việc học */
  var flows = (function loadFlows() {
    var read = readJsonKey(dash.FLOWS_KEY);
    return dash.cleanFlows(read.value);
  })();

  function saveFlows() {
    return writeJsonKey(dash.FLOWS_KEY, flows);
  }

  function renderRules() {
    var list = $('rule-list');
    list.textContent = '';
    flows.rules.forEach(function (rule) {
      var li = el('li', '');
      var check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = rule.enabled;
      check.setAttribute('aria-label', 'Bật nhắc: ' + rule.name);
      check.addEventListener('change', function () {
        rule.enabled = check.checked;
        saveFlows();
        renderFlowLog();
      });
      li.appendChild(check);
      li.appendChild(el('span', 'empty-note',
        ' ' + rule.name + ': thẻ đến hạn ≥ ' + rule.minDueCards + ' → tạo việc “' + rule.titleTemplate + '” (' + rule.estimate + ' buổi) '));
      var del = el('button', 'icon-btn');
      del.type = 'button';
      del.appendChild(svgIcon('close', 16));
      del.setAttribute('aria-label', 'Xóa nhắc: ' + rule.name);
      del.addEventListener('click', function () {
        flows.rules = flows.rules.filter(function (r) { return r.id !== rule.id; });
        saveFlows();
        renderRules();
      });
      li.appendChild(del);
      list.appendChild(li);
    });
    $('rule-empty').hidden = flows.rules.length > 0;
  }

  function renderFlowLog() {
    var list = $('flow-log-list');
    list.textContent = '';
    flows.log.slice().reverse().slice(0, 8).forEach(function (entry) {
      var when = entry.at ? new Date(entry.at).toLocaleString('vi-VN') : '';
      list.appendChild(el('li', 'empty-note',
        when + ' · ' + (entry.ruleName || 'Nhắc') + ' — ' + (entry.message || entry.status)));
    });
    $('flow-log-empty').hidden = flows.log.length > 0;
  }

  function buildCardsDueEvent() {
    var fresh = freshAppState('the-nho/v1', window.TheNhoCore);
    if (fresh.error) return { error: fresh.error };
    var due = window.TheNhoCore.computeStats(fresh.state.cards, dash.todayString()).dueNow;
    return {
      event: {
        key: 'cards-due:' + dash.todayString() + ':' + due,
        type: 'cards-due',
        dueCount: due,
        day: dash.todayString()
      }
    };
  }

  function runFlows(previewOnly) {
    var statusEl = $('flows-status');
    var built = buildCardsDueEvent();
    if (built.error) {
      statusEl.textContent = built.error;
      return;
    }
    var event = built.event;
    var evaluated = dash.evaluateRules(flows, event);
    if (previewOnly) {
      statusEl.textContent = evaluated.alreadyProcessed
        ? 'Xem trước: sự kiện thẻ đến hạn hôm nay (' + event.dueCount + ' thẻ) đã được xử lý rồi.'
        : evaluated.actions.length
          ? 'Xem trước: sẽ tạo ' + evaluated.actions.length + ' việc — ' +
            evaluated.actions.map(function (a) { return a.taskInput.text; }).join('; ') + '.'
          : 'Xem trước: chưa có nhắc nào khớp với ' + event.dueCount + ' thẻ đến hạn hiện tại.';
      return;
    }
    if (evaluated.alreadyProcessed) {
      statusEl.textContent = 'Sự kiện thẻ đến hạn này đã được xử lý rồi nên không tạo thêm việc.';
      return;
    }
    var results = evaluated.actions.map(function (action) {
      var appended = appendNhipTask(action.taskInput);
      return {
        id: homeMakeId(),
        ruleId: action.ruleId,
        ruleName: action.ruleName,
        status: appended.ok ? 'done' : 'skipped',
        message: appended.ok
          ? (appended.deduped ? 'Việc đã có sẵn nên không tạo trùng: ' : 'Đã tạo việc: ') + action.taskInput.text
          : appended.error
      };
    });
    flows = dash.applyFlowResults(flows, event.key, results, Date.now());
    saveFlows();
    renderRules();
    renderFlowLog();
    statusEl.textContent = results.length
      ? 'Đã kiểm tra với ' + event.dueCount + ' thẻ đến hạn: ' +
        results.filter(function (r) { return r.status === 'done'; }).length + ' việc được tạo hoặc đã có sẵn.'
      : 'Không có nhắc nào đang bật khớp với ' + event.dueCount + ' thẻ đến hạn hiện tại.';
  }

  function readTheNhoFresh() {
    return freshAppState('the-nho/v1', window.TheNhoCore);
  }

  function handleStudyFlow() {
    var fresh = readTheNhoFresh();
    if (fresh.error) {
      $('flows-status').textContent = fresh.error;
      return;
    }
    var due = window.TheNhoCore.computeStats(fresh.state.cards, dash.todayString()).dueNow;
    var flow = dash.buildStudyFlow({ dueCount: due, today: dash.todayString() });
    var created = 0;
    var skipped = 0;
    flow.tasks.forEach(function (taskInput) {
      var appended = appendNhipTask(taskInput);
      if (appended.ok && !appended.deduped) created += 1;
      else if (appended.ok) skipped += 1;
    });

    var ghiFresh = freshAppState('ghi-chu/v1', window.GhiChuCore);
    var noteMsg = '';
    if (!ghiFresh.error) {
      var note = {
        id: homeMakeId(),
        title: flow.noteTitle,
        subject: 'Học tập',
        body: flow.noteBody,
        tags: ['quy trình học'],
        createdAt: Date.now(),
        updatedAt: Date.now(),
        versions: []
      };
      ghiFresh.state.notes.push(note);
      var ok = writeJsonKey('ghi-chu/v1', {
        version: 1,
        notes: ghiFresh.state.notes,
        savedFilters: ghiFresh.state.savedFilters,
        mistakes: ghiFresh.state.mistakes,
        cardSources: ghiFresh.state.cardSources,
        draft: ghiFresh.state.draft,
        isSample: ghiFresh.isSample
      });
      noteMsg = ok ? ' và ghi chú “' + flow.noteTitle + '”' : '';
    }
    $('flows-status').textContent = 'Đã tạo quy trình học hôm nay: ' + created + ' việc mới trong Nhịp Học' +
      (skipped ? ' (' + skipped + ' việc đã có sẵn)' : '') + noteMsg + '.';
  }

  function handleDueTask() {
    var fresh = readTheNhoFresh();
    if (fresh.error) {
      $('flows-status').textContent = fresh.error;
      return;
    }
    var input = dash.dueReviewTaskInput(fresh.state, dash.todayString());
    if (!input) {
      $('flows-status').textContent = 'Hôm nay không có thẻ nào đến hạn.';
      return;
    }
    var appended = appendNhipTask(input);
    $('flows-status').textContent = appended.ok
      ? (appended.deduped ? 'Việc ôn thẻ hôm nay đã có trong Nhịp Học nên không tạo trùng.' : 'Đã tạo việc: ' + input.text + '.')
      : appended.error;
  }

  function buildWeeklyReportText(includeMoney, includeJournal) {
    var report = dash.buildWeeklyReport({
      storage: getStorage(),
      includeMoney: includeMoney
    });
    var lines = [];
    lines.push('BÁO CÁO TUẦN LIÊN ỨNG DỤNG — Tuần ' + report.monday + ' đến ' + report.sunday);
    lines.push('');
    lines.push('Thói quen: đạt ' + report.habits.done + '/' + report.habits.scheduled +
      ' lần đặt lịch (' + report.habits.pct + '%).');
    lines.push('Nhịp Học: ' + report.study.minutes + ' phút tập trung trong ' + report.study.sessions +
      ' phiên; ' + report.study.openDueThisWeek + ' việc mở có hạn trong tuần.');
    lines.push('Thẻ Nhớ: ' + report.cards.total + ' thẻ, đến hạn hôm nay ' + report.cards.dueNow + ' thẻ.');
    lines.push('Ghi chú: ' + report.notes.total + ' ghi chú (' + report.notes.createdThisWeek + ' ghi chú mới trong tuần).');
    if (includeJournal) lines.push('Nhật ký: đã viết ' + report.journalDays + '/7 ngày trong tuần (chỉ đếm ngày, không hiện nội dung).');
    lines.push('Thực Đơn: ' + report.shopping.planEntries + ' món trong tuần, cần mua ' +
      report.shopping.items + ' nguyên liệu, đã mua ' + report.shopping.bought + '.');
    if (report.money) {
      lines.push('Sổ Thu Chi (tuần này): thu ' + report.money.income + ' đồng, chi ' +
        report.money.expense + ' đồng, chênh lệch ' + report.money.balance + ' đồng.');
    }
    return lines.join('\n');
  }

  function wireFlowEvents() {
    var globalSearch = $('global-search');
    if (globalSearch) {
      globalSearch.addEventListener('input', renderGlobalSearch);
      $('global-kind').addEventListener('change', renderGlobalSearch);
    }

    var trayAdd = $('btn-tray-add');
    if (trayAdd) {
      trayAdd.addEventListener('click', function () {
        var res = dash.validateTrayInput($('tray-text').value);
        if (!res.ok) {
          $('tray-status').textContent = res.error;
          $('tray-text').focus();
          return;
        }
        trayItems.push({
          id: homeMakeId(),
          kind: res.value.kind,
          text: res.value.text,
          url: res.value.url,
          createdAt: Date.now(),
          convertedNoteId: null,
          convertedTaskId: null
        });
        if (!saveTray()) {
          $('tray-status').textContent = 'Không lưu được vì trình duyệt chặn lưu trữ.';
          return;
        }
        $('tray-text').value = '';
        $('tray-status').textContent = 'Đã lưu vào Ghi nhanh.';
        renderTray();
      });
    }

    var ruleForm = $('rule-form');
    if (ruleForm) {
      ruleForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var res = dash.validateRule({
          name: $('rule-name').value,
          minDueCards: $('rule-min').value,
          titleTemplate: $('rule-title').value,
          estimate: $('rule-estimate').value
        });
        if (!res.ok) {
          $('rule-error').textContent = [res.errors.name, res.errors.minDueCards, res.errors.titleTemplate, res.errors.estimate]
            .filter(Boolean).join(' ');
          return;
        }
        $('rule-error').textContent = '';
        flows.rules.push(Object.assign({ id: homeMakeId() }, res.value));
        saveFlows();
        renderRules();
        $('rule-name').value = '';
        $('rule-title').value = '';
        $('flows-status').textContent = 'Đã thêm nhắc: ' + res.value.name + '.';
      });
    }

    var btnStudyFlow = $('btn-study-flow');
    if (btnStudyFlow) btnStudyFlow.addEventListener('click', handleStudyFlow);
    var btnDueTask = $('btn-due-task');
    if (btnDueTask) btnDueTask.addEventListener('click', handleDueTask);
    var btnFlowsCheck = $('btn-flows-check');
    if (btnFlowsCheck) btnFlowsCheck.addEventListener('click', function () { runFlows(false); });
    var btnFlowsPreview = $('btn-flows-preview');
    if (btnFlowsPreview) btnFlowsPreview.addEventListener('click', function () { runFlows(true); });
    var flowsAuto = $('flows-auto');
    if (flowsAuto) {
      flowsAuto.checked = flows.autoCheck === true;
      flowsAuto.addEventListener('change', function () {
        flows.autoCheck = flowsAuto.checked;
        saveFlows();
        $('flows-status').textContent = flowsAuto.checked
          ? 'Sẽ tự kiểm tra khi mở trang chủ (mỗi nhắc chỉ tạo việc, không kích hoạt nhắc khác).'
          : 'Đã tắt tự kiểm tra khi mở trang chủ.';
      });
    }

    var btnBuildReport = $('btn-build-report');
    if (btnBuildReport) {
      btnBuildReport.addEventListener('click', function () {
        $('weekly-report').textContent = buildWeeklyReportText(
          $('report-include-money').checked,
          $('report-include-journal').checked
        );
        $('btn-print-report').disabled = false;
      });
    }
    var btnPrintReport = $('btn-print-report');
    if (btnPrintReport) btnPrintReport.addEventListener('click', function () { window.print(); });
  }

  /* ---------- Trung tâm dữ liệu: sao lưu, dung lượng, thùng rác, chẩn đoán ---------- */

  var pendingBackupText = null;
  var pendingBackupPreview = null;

  function fmtBytes(n) {
    var value = Number(n);
    if (!isFinite(value) || value < 0) value = 0;
    var units = ['B', 'KB', 'MB', 'GB'];
    var unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit += 1;
    }
    var digits = unit === 0 ? 0 : (value >= 100 ? 0 : (value >= 10 ? 1 : 2));
    return value.toFixed(digits).replace('.', ',') + ' ' + units[unit];
  }

  function renderBackupModules() {
    var wrap = $('backup-modules');
    if (!wrap) return;
    wrap.textContent = '';
    dash.BACKUP_MODULES.forEach(function (mod) {
      var label = el('label', 'check-label');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.dataset.backupModule = mod.id;
      label.appendChild(cb);
      label.appendChild(document.createTextNode(' ' + mod.label));
      wrap.appendChild(label);
    });
  }

  function renderStorageStats() {
    var list = $('storage-stats');
    if (!list) return;
    var stats = dash.storageStats({ storage: getStorage() });
    list.textContent = '';
    stats.rows.forEach(function (row) {
      var li = el('li', '');
      li.appendChild(el('span', 'empty-note',
        row.label + ': ' + (row.present ? fmtBytes(row.bytes) + ' · ' + row.records + ' bản ghi' : 'chưa có dữ liệu')));
      list.appendChild(li);
    });
    var totalEl = $('storage-total');
    totalEl.textContent = 'Tổng dữ liệu Góc nhỏ trên thiết bị này: ' + fmtBytes(stats.totalBytes) + '.';
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      navigator.storage.estimate().then(function (est) {
        if (est && typeof est.usage === 'number') {
          totalEl.textContent += ' Trình duyệt báo tổng mức dùng của trang: ' + fmtBytes(est.usage) +
            (est.quota ? ' / hạn mức tham khảo ' + fmtBytes(est.quota) : '') + '.';
        }
      }).catch(function () { /* bỏ qua */ });
    }
  }

  function handleBackupExport() {
    var ids = [];
    $('backup-modules').querySelectorAll('input[data-backup-module]:checked').forEach(function (cb) {
      ids.push(cb.dataset.backupModule);
    });
    if (!ids.length) {
      $('backup-status').textContent = 'Hãy chọn ít nhất một ứng dụng để xuất.';
      return;
    }
    var backup = dash.buildBackup({ storage: getStorage(), modules: ids });
    var blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var today = dash.todayString();
    a.href = url;
    a.download = 'goc-nho-sao-luu-' + today + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    $('backup-status').textContent = 'Đã xuất sao lưu ' + ids.length + ' ứng dụng vào tệp tải về.';
    writeBackupMeta();
    if (ui.backupReminder) ui.backupReminder.hidden = true;
  }

  function renderBackupPreview(preview) {
    var wrap = $('backup-preview');
    wrap.textContent = '';
    if (!preview.ok) {
      wrap.textContent = 'Tệp sao lưu không hợp lệ: ' + (preview.errors || []).join(' ');
      return;
    }
    var head = el('p', 'list-summary',
      'Phiên bản sao lưu ' + preview.version + (preview.exportedAt ? ' · xuất lúc ' + preview.exportedAt : '') +
      '. Nhập sẽ ghi vào các ứng dụng hợp lệ bên dưới.');
    wrap.appendChild(head);
    var statusText = {
      ok: 'Hợp lệ', missing: 'Không có trong tệp', corrupt: 'Hỏng trong tệp — sẽ bỏ qua', invalid: 'Sai cấu trúc — sẽ bỏ qua'
    };
    preview.modules.forEach(function (row) {
      var line = el('div', 'empty-note',
        row.label + ': ' + (statusText[row.status] || row.status) +
        (row.status === 'ok'
          ? ' · ' + row.records + ' bản ghi · Mới ' + row.conflicts.new + ' · Trùng ID ' + row.conflicts.overlap
          : (row.error ? ' · ' + row.error : '')));
      wrap.appendChild(line);
    });
  }

  function handleBackupFile() {
    var file = $('backup-file').files && $('backup-file').files[0];
    pendingBackupText = null;
    pendingBackupPreview = null;
    $('btn-backup-import').disabled = true;
    if (!file) return;
    function done(text) {
      pendingBackupText = text;
      pendingBackupPreview = dash.previewBackup({ storage: getStorage(), backupText: text });
      renderBackupPreview(pendingBackupPreview);
      $('btn-backup-import').disabled = !pendingBackupPreview.ok;
      $('backup-import-status').textContent = pendingBackupPreview.ok
        ? 'Xem trước xong. Chọn cách nhập rồi bấm Nhập sao lưu.'
        : 'Tệp sao lưu không hợp lệ, chưa nhập gì cả.';
    }
    if (typeof file.text === 'function') {
      file.text().then(done).catch(function () {
        $('backup-import-status').textContent = 'Không đọc được tệp đã chọn.';
      });
    } else {
      var reader = new FileReader();
      reader.onload = function () { done(String(reader.result || '')); };
      reader.onerror = function () { $('backup-import-status').textContent = 'Không đọc được tệp đã chọn.'; };
      reader.readAsText(file);
    }
  }

  function handleBackupImport() {
    var statusEl = $('backup-import-status');
    if (!pendingBackupText || !pendingBackupPreview || !pendingBackupPreview.ok) {
      statusEl.textContent = 'Hãy xem trước một tệp sao lưu hợp lệ trước khi nhập.';
      return;
    }
    var parsed = dash.parseBackup(pendingBackupText);
    if (!parsed.ok) {
      statusEl.textContent = parsed.error;
      return;
    }
    var mode = $('backup-mode').value;
    var storage = getStorage();
    if (!storage) {
      statusEl.textContent = 'Trình duyệt không cho lưu trữ nên không nhập được.';
      return;
    }
    var okModules = pendingBackupPreview.modules.filter(function (m) { return m.status === 'ok'; });
    var snapshots = {};
    okModules.forEach(function (row) {
      try { snapshots[row.key] = storage.getItem(row.key); } catch (e) { snapshots[row.key] = null; }
    });
    try {
      okModules.forEach(function (row) {
        var incoming = parsed.backup.modules[row.id];
        var normalizedIncoming = dash.normalizeModuleData({ storage: storage }, row.id, incoming.data);
        if (!normalizedIncoming) throw new Error('Dữ liệu ' + row.label + ' không hợp lệ.');
        var currentData = null;
        var currentRaw = snapshots[row.key];
        if (currentRaw !== null && currentRaw !== undefined) {
          try { currentData = JSON.parse(currentRaw); } catch (e) { currentData = null; }
        }
        var merged = dash.mergeModuleData(currentData, normalizedIncoming, row.id, mode);
        storage.setItem(row.key, JSON.stringify(merged));
      });
    } catch (e) {
      var rollbackOk = true;
      Object.keys(snapshots).forEach(function (key) {
        try {
          if (snapshots[key] === null || snapshots[key] === undefined) storage.removeItem(key);
          else storage.setItem(key, snapshots[key]);
        } catch (err) {
          rollbackOk = false;
        }
      });
      statusEl.textContent = rollbackOk
        ? 'Nhập thất bại giữa chừng (' + e.message + ') và đã khôi phục nguyên trạng toàn bộ dữ liệu cũ.'
        : 'Nhập thất bại và KHÔI PHỤC CŨNG LỖI (' + e.message + ') — hãy kiểm tra mục Kiểm tra dữ liệu bên dưới.';
      renderStorageStats();
      renderDiagnostics();
      return;
    }
    statusEl.textContent = 'Đã nhập xong ' + okModules.length + ' ứng dụng theo cách “' +
      (mode === 'replace' ? 'Thay thế toàn bộ' : 'Gộp: giữ bản mới hơn') + '”.';
    pendingBackupText = null;
    pendingBackupPreview = null;
    $('btn-backup-import').disabled = true;
    renderStorageStats();
    renderDiagnostics();
    renderSharedTrash();
    renderWidgets();
  }

  function loadSharedTrash() {
    var read = readJsonKey(dash.SHARED_TRASH_KEY);
    return dash.cleanSharedTrash(read.value);
  }

  function saveSharedTrash(items) {
    return writeJsonKey(dash.SHARED_TRASH_KEY, items);
  }

  function removeTrashEntry(id) {
    var items = loadSharedTrash().filter(function (x) { return x.id !== id; });
    saveSharedTrash(items);
    renderSharedTrash();
  }

  function writeModuleState(storageKey, obj) {
    return writeJsonKey(storageKey, obj);
  }

  function restoreSharedTrash(item) {
    var statusEl = $('backup-status');
    var snap = item.snapshot || {};
    var done = false;
    var message = '';

    if (item.module === 'nhip-hoc') {
      var freshNhip = freshAppState('nhip-hoc/v1', window.NhipHocCore);
      if (freshNhip.error) { message = freshNhip.error; }
      else {
        var toAdd = snap.task ? [snap.task].concat(snap.subtasks || []) : [snap];
        toAdd.forEach(function (t) {
          if (t && !freshNhip.state.tasks.some(function (x) { return x.id === t.id; })) {
            freshNhip.state.tasks.push(t);
          }
        });
        done = writeModuleState('nhip-hoc/v1', {
          version: 1, tasks: freshNhip.state.tasks, projects: freshNhip.state.projects,
          sessions: freshNhip.state.sessions, settings: freshNhip.state.settings,
          pomodoroPresets: freshNhip.state.pomodoroPresets, timerSession: freshNhip.state.timerSession,
          isSample: freshNhip.isSample
        });
      }
    } else if (item.module === 'the-nho') {
      var freshThe = freshAppState('the-nho/v1', window.TheNhoCore);
      if (freshThe.error) { message = freshThe.error; }
      else {
        if (!freshThe.state.cards.some(function (c) { return c.id === snap.id; })) freshThe.state.cards.push(snap);
        done = writeModuleState('the-nho/v1', {
          version: 1, cards: freshThe.state.cards, counts: freshThe.state.counts, isSample: freshThe.isSample
        });
      }
    } else if (item.module === 'gpa-la-ban') {
      var freshGpa = freshAppState('gpa-la-ban/v1', window.GpaCore);
      if (freshGpa.error) { message = freshGpa.error; }
      else {
        if (!freshGpa.state.courses.some(function (c) { return c.id === snap.id; })) freshGpa.state.courses.push(snap);
        done = writeModuleState('gpa-la-ban/v1', {
          version: 1, courses: freshGpa.state.courses, planned: freshGpa.state.planned,
          target: freshGpa.state.target, scenarios: freshGpa.state.scenarios,
          studyGoals: freshGpa.state.studyGoals, isSample: freshGpa.isSample
        });
      }
    } else if (item.module === 'so-thu-chi') {
      var freshSo = freshAppState('so-thu-chi/v1', window.SoThuChiCore);
      if (freshSo.error) { message = freshSo.error; }
      else {
        if (!freshSo.state.transactions.some(function (t) { return t.id === snap.id; })) freshSo.state.transactions.push(snap);
        done = writeModuleState('so-thu-chi/v1', {
          version: 1, transactions: freshSo.state.transactions, budgets: freshSo.state.budgets,
          viewedMonth: freshSo.state.viewedMonth, wallets: freshSo.state.wallets,
          transfers: freshSo.state.transfers, recurring: freshSo.state.recurring,
          savingsGoals: freshSo.state.savingsGoals, groupExpenses: freshSo.state.groupExpenses,
          trash: freshSo.state.trash, isSample: freshSo.isSample
        });
      }
    } else if (item.module === 'thuc-don-tuan') {
      var freshThuc = freshAppState('thuc-don-tuan/v1', window.ThucDonCore);
      if (freshThuc.error) { message = freshThuc.error; }
      else {
        if (!freshThuc.state.recipes.some(function (r) { return r.id === snap.id; })) freshThuc.state.recipes.push(snap);
        done = writeModuleState('thuc-don-tuan/v1', {
          version: 1, recipes: freshThuc.state.recipes, plan: freshThuc.state.plan,
          bought: freshThuc.state.bought, viewedMonday: freshThuc.state.viewedMonday,
          pantry: freshThuc.state.pantry, priceBook: freshThuc.state.priceBook,
          menuTemplates: freshThuc.state.menuTemplates, storeAreas: freshThuc.state.storeAreas,
          checkouts: freshThuc.state.checkouts, expenseDrafts: freshThuc.state.expenseDrafts,
          isSample: freshThuc.isSample
        });
      }
    } else if (item.module === 'ghi-chu') {
      var freshGhi = freshAppState('ghi-chu/v1', window.GhiChuCore);
      if (freshGhi.error) { message = freshGhi.error; }
      else {
        if (!freshGhi.state.notes.some(function (n) { return n.id === snap.id; })) freshGhi.state.notes.push(snap);
        done = writeModuleState('ghi-chu/v1', {
          version: 1, notes: freshGhi.state.notes, savedFilters: freshGhi.state.savedFilters,
          mistakes: freshGhi.state.mistakes, cardSources: freshGhi.state.cardSources,
          draft: freshGhi.state.draft, isSample: freshGhi.isSample
        });
      }
    } else if (item.module === 'thoi-quen') {
      var freshThoi = freshAppState('thoi-quen/v1', window.ThoiQuenCore);
      if (freshThoi.error) { message = freshThoi.error; }
      else {
        var habit = snap.habit || snap;
        if (habit && !freshThoi.state.habits.some(function (h) { return h.id === habit.id; })) {
          freshThoi.state.habits.push(habit);
        }
        if (habit && snap.entries && !freshThoi.state.entries[habit.id]) {
          freshThoi.state.entries[habit.id] = snap.entries;
        }
        done = writeModuleState('thoi-quen/v1', {
          version: 1, habits: freshThoi.state.habits, entries: freshThoi.state.entries,
          journal: freshThoi.state.journal, goals: freshThoi.state.goals,
          nextWeekPlan: freshThoi.state.nextWeekPlan, eye: freshThoi.state.eye,
          eyeSession: freshThoi.state.eyeSession || null,
          isSample: freshThoi.isSample
        });
      }
    } else if (item.module === 'ung-tuyen') {
      var freshUng = freshAppState('ung-tuyen/v1', window.UngTuyenCore);
      if (freshUng.error) { message = freshUng.error; }
      else {
        if (!freshUng.state.applications.some(function (x) { return x.id === snap.id; })) freshUng.state.applications.push(snap);
        done = writeModuleState('ung-tuyen/v1', {
          version: 1, applications: freshUng.state.applications, isSample: freshUng.isSample
        });
      }
    } else if (item.module === 'bien-ban') {
      var freshBien = freshAppState('bien-ban/v1', window.BienBanCore);
      if (freshBien.error) { message = freshBien.error; }
      else {
        if (!freshBien.state.meetings.some(function (x) { return x.id === snap.id; })) freshBien.state.meetings.push(snap);
        done = writeModuleState('bien-ban/v1', {
          version: 1, meetings: freshBien.state.meetings, isSample: freshBien.isSample
        });
      }
    } else if (item.module === 'okr') {
      var freshOkr = freshAppState('okr/v1', window.OkrCore);
      if (freshOkr.error) { message = freshOkr.error; }
      else {
        if (!freshOkr.state.objectives.some(function (x) { return x.id === snap.id; })) freshOkr.state.objectives.push(snap);
        done = writeModuleState('okr/v1', {
          version: 1, objectives: freshOkr.state.objectives, isSample: freshOkr.isSample
        });
      }
    } else {
      message = 'Ứng dụng này chưa hỗ trợ khôi phục từ thùng rác.';
    }

    if (done) {
      removeTrashEntry(item.id);
      renderStorageStats();
      renderWidgets();
      statusEl.textContent = 'Đã khôi phục bản ghi "' + item.title + '" vào ứng dụng gốc.';
    } else {
      statusEl.textContent = message || 'Chưa khôi phục được bản ghi này.';
    }
  }

  function renderSharedTrash() {
    var list = $('shared-trash-list');
    if (!list) return;
    list.textContent = '';
    var items = loadSharedTrash();
    var labelById = {};
    dash.BACKUP_MODULES.forEach(function (m) { labelById[m.id] = m.label; });
    items.slice().reverse().forEach(function (item) {
      var li = el('li', '');
      var when = item.deletedAt ? new Date(item.deletedAt).toLocaleString('vi-VN') : '';
      li.appendChild(el('span', 'empty-note',
        (labelById[item.module] || item.module) + ' — ' + item.title + (when ? ' (' + when + ')' : '') + ' '));
      var restoreBtn = el('button', 'hub-btn', 'Khôi phục');
      restoreBtn.type = 'button';
      restoreBtn.addEventListener('click', function () { restoreSharedTrash(item); });
      li.appendChild(restoreBtn);
      var delBtn = el('button', 'hub-btn', 'Xóa hẳn');
      delBtn.type = 'button';
      delBtn.addEventListener('click', function () {
        askConfirm({
          title: 'Xóa vĩnh viễn bản ghi?',
          message: 'Bản ghi “' + item.title + '” sẽ bị xóa khỏi thùng rác và không thể khôi phục.',
          confirmLabel: 'Xóa vĩnh viễn'
        }, function () { removeTrashEntry(item.id); });
      });
      li.appendChild(delBtn);
      list.appendChild(li);
    });
    $('shared-trash-empty').hidden = items.length > 0;
  }

  function renderDiagnostics() {
    var list = $('diagnostics-list');
    if (!list) return;
    list.textContent = '';
    var rows = dash.diagnoseStorage({ storage: getStorage() });
    var bad = 0;
    var statusText = {
      ok: 'Hợp lệ', missing: 'Chưa có dữ liệu', corrupt: 'Hỏng: không đọc được JSON',
      invalid: 'Hỏng: sai cấu trúc', error: 'Không đọc được bộ lưu trữ'
    };
    rows.forEach(function (row) {
      if (row.status === 'corrupt' || row.status === 'invalid' || row.status === 'error') bad += 1;
      var li = el('li', '');
      li.appendChild(el('span', 'empty-note',
        row.label + ': ' + (statusText[row.status] || row.status) +
        (row.present !== false && row.bytes ? ' · ' + fmtBytes(row.bytes) : '') +
        (row.records ? ' · ' + row.records + ' bản ghi' : '') + ' '));
      if (row.raw && (row.status === 'corrupt' || row.status === 'invalid')) {
        var btn = el('button', 'hub-btn', 'Tải bản gốc');
        btn.type = 'button';
        btn.addEventListener('click', function () {
          var blob = new Blob([row.raw], { type: 'text/plain;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'goc-nho-hong-' + row.id + '.txt';
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        });
        li.appendChild(btn);
      }
      list.appendChild(li);
    });
    $('diagnostics-empty').hidden = bad === 0;
    $('diagnostics-empty').textContent = bad
      ? 'Phát hiện ' + bad + ' ứng dụng có dữ liệu hỏng — hãy tải bản gốc để giữ lại trước khi ghi đè.'
      : '';
  }

  function wireBackupEvents() {
    var exportBtn = $('btn-backup-export');
    if (exportBtn) exportBtn.addEventListener('click', handleBackupExport);
    var fileInput = $('backup-file');
    if (fileInput) fileInput.addEventListener('change', handleBackupFile);
    var importBtn = $('btn-backup-import');
    if (importBtn) importBtn.addEventListener('click', handleBackupImport);
  }

  /* ---------- Mở mục gấp và các nút ở đầu trang ---------- */

  function openDetailsForHash() {
    var id = (window.location.hash || '').slice(1);
    if (!id) return;
    var target = document.getElementById(id);
    if (!target) return;
    var node = target;
    while (node && node !== document.body) {
      if (node.tagName === 'DETAILS') node.open = true;
      node = node.parentElement;
    }
  }

  function wireHomeActions() {
    if (ui.btnSample) {
      ui.btnSample.addEventListener('click', function () {
        if (!seedSampleData() && ui.todayStatus) {
          ui.todayStatus.textContent = 'Không thêm được dữ liệu mẫu. Hãy mở ứng dụng để xem mẫu có sẵn.';
        }
      });
    }
    if (ui.btnBackupNow) {
      ui.btnBackupNow.addEventListener('click', function () { handleBackupExport(); });
    }
    if (ui.linkBackupMore) {
      ui.linkBackupMore.addEventListener('click', function () {
        var target = document.getElementById('du-lieu');
        if (target && target.tagName === 'DETAILS') target.open = true;
        if (target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }
    window.addEventListener('hashchange', openDetailsForHash);
    openDetailsForHash();
  }

  /* ---------- Khởi tạo ---------- */

  applyPrefsToDocument();
  syncSettingButtons();
  wireFlowEvents();
  wireHomeActions();
  prefs.setup = prefs.setup === true;
  if (!prefs.setup) { resetSetupState(); showSetupStep(1); }
  renderWidgets();
  renderApps();
  renderPicker();
  renderRecent();
  renderVisibility();
  renderTray();
  renderRules();
  renderFlowLog();
  renderGlobalSearch();
  renderBackupModules();
  wireBackupEvents();
  renderStorageStats();
  renderSharedTrash();
  renderDiagnostics();
  if (flows.autoCheck) runFlows(false);
})();

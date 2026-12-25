/*
 * Thói Quen — core.js
 * Logic thuần (không phụ thuộc DOM): thói quen theo ngày tùy chọn,
 * mục tiêu tuần, thói quen dạng số lượng, chuỗi hoạt động có ngày nghỉ
 * (skip không phá chuỗi), bản đồ nhiệt theo tháng, nhật ký ngày với
 * mẫu câu hỏi và tâm trạng tùy chọn, mục tiêu dài hạn có cột mốc,
 * tổng kết tuần và kế hoạch tuần sau từ việc còn dang dở.
 * Nhật ký là dữ liệu riêng tư: không đưa nội dung nhật ký vào tìm kiếm
 * chung của các đợt sau.
 * Dùng được ở trình duyệt (window.ThoiQuenCore) và Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ThoiQuenCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var NAME_MAX = 60;
  var UNIT_MAX = 20;
  var TITLE_MAX = 80;
  var ANSWER_MAX = 1000;
  var WEEKDAY_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
  var GROUPS = ['any', 'morning', 'evening'];
  var GROUP_LABEL = { any: 'Cả ngày', morning: 'Buổi sáng', evening: 'Buổi tối' };
  var KINDS = ['check', 'count'];
  var MOODS = ['rat-te', 'te', 'binh-thuong', 'tot', 'rat-tot'];
  var MOOD_LABEL = {
    'rat-te': 'Rất tệ', te: 'Tệ', 'binh-thuong': 'Bình thường', tot: 'Tốt', 'rat-tot': 'Rất tốt'
  };
  var JOURNAL_QUESTIONS = [
    { id: 'nho', text: 'Hôm nay có điều gì đáng nhớ?' },
    { id: 'biet-on', text: 'Điều gì khiến mình biết ơn hôm nay?' },
    { id: 'mai', text: 'Việc quan trọng nhất ngày mai là gì?' }
  ];

  /* ---------- Ngày tháng ---------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

  function parseDay(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var dim = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1] || 0;
    if (mo < 1 || mo > 12 || d < 1 || d > dim) return null;
    return { y: y, m: mo, d: d };
  }

  function isValidDay(str) { return parseDay(str) !== null; }

  function formatDay(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }

  function toSerial(dayStr) {
    var p = parseDay(dayStr);
    return p ? Date.UTC(p.y, p.m - 1, p.d) / 86400000 : NaN;
  }

  function addDays(dayStr, n) {
    var s = toSerial(dayStr);
    if (!isFinite(s)) return null;
    var dt = new Date((s + Math.round(Number(n) || 0)) * 86400000);
    return formatDay(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  function todayString(now) {
    var d = now instanceof Date ? now : new Date();
    if (!isFinite(d.getTime())) return null;
    return formatDay(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  /** Thứ trong tuần dạng 1 (thứ 2) đến 7 (chủ nhật). */
  function weekdayOf(dayStr) {
    var p = parseDay(dayStr);
    if (!p) return null;
    var dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
    return ((dow + 6) % 7) + 1;
  }

  function mondayOf(dayStr) {
    if (!isValidDay(dayStr)) return null;
    return addDays(dayStr, -(weekdayOf(dayStr) - 1));
  }

  function weekDays(dayStr) {
    var mon = mondayOf(dayStr);
    if (!mon) return [];
    var out = [];
    for (var i = 0; i < 7; i++) out.push(addDays(mon, i));
    return out;
  }

  function cleanText(v) { return typeof v === 'string' ? v.trim() : ''; }

  /* ---------- Thói quen ---------- */

  function cleanDays(raw) {
    if (!Array.isArray(raw)) return [];
    var seen = {};
    var out = [];
    raw.forEach(function (d) {
      var n = Number(d);
      if (!isFinite(n) || Math.floor(n) !== n || n < 1 || n > 7 || seen[n]) return;
      seen[n] = true;
      out.push(n);
    });
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function cleanHabit(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = cleanText(raw.name);
    if (!name || name.length > NAME_MAX) return null;
    var kind = KINDS.indexOf(raw.kind) !== -1 ? raw.kind : 'check';
    var unit = cleanText(raw.unit).slice(0, UNIT_MAX);
    var target = Number(raw.targetAmount);
    if (kind === 'count') {
      if (!isFinite(target) || target <= 0 || target > 100000) target = 1;
    } else {
      target = 1;
      unit = '';
    }
    var weekly = Number(raw.weeklyTarget);
    if (!isFinite(weekly) || Math.floor(weekly) !== weekly || weekly < 0 || weekly > 7) weekly = 0;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      name: name,
      group: GROUPS.indexOf(raw.group) !== -1 ? raw.group : 'any',
      kind: kind,
      unit: unit,
      targetAmount: target,
      days: cleanDays(raw.days),
      weeklyTarget: weekly,
      active: raw.active !== false,
      createdDay: isValidDay(raw.createdDay) ? raw.createdDay : null
    };
  }

  function cleanHabits(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 200).forEach(function (raw) {
      var h = cleanHabit(raw);
      if (!h) return;
      if (h.id && seen[h.id]) return;
      if (h.id) seen[h.id] = true;
      out.push(h);
    });
    return out;
  }

  function validateHabit(input) {
    input = input || {};
    var errors = {};
    var name = cleanText(input.name);
    if (!name) errors.name = 'Hãy nhập tên thói quen.';
    else if (name.length > NAME_MAX) errors.name = 'Tên thói quen tối đa 60 ký tự.';
    var group = GROUPS.indexOf(input.group) !== -1 ? input.group : 'any';
    if (input.group !== undefined && input.group !== null && input.group !== '' && GROUPS.indexOf(input.group) === -1) {
      errors.group = 'Nhóm thói quen không hợp lệ.';
    }
    var kind = KINDS.indexOf(input.kind) !== -1 ? input.kind : 'check';
    if (input.kind !== undefined && input.kind !== null && input.kind !== '' && KINDS.indexOf(input.kind) === -1) {
      errors.kind = 'Loại thói quen không hợp lệ.';
    }
    var unit = cleanText(input.unit);
    if (unit.length > UNIT_MAX) errors.unit = 'Đơn vị tối đa 20 ký tự.';
    var target = Number(input.targetAmount);
    if (kind === 'count') {
      if (!isFinite(target) || target <= 0 || target > 100000) {
        errors.targetAmount = 'Số lượng mục tiêu mỗi lần phải lớn hơn 0.';
        target = 1;
      }
    } else {
      target = 1;
      unit = '';
    }
    var days = cleanDays(input.days);
    var weekly = input.weeklyTarget === undefined || input.weeklyTarget === null || input.weeklyTarget === ''
      ? 0 : Number(input.weeklyTarget);
    if (!isFinite(weekly) || Math.floor(weekly) !== weekly || weekly < 0 || weekly > 7) {
      errors.weeklyTarget = 'Mục tiêu mỗi tuần phải là số nguyên từ 0 đến 7 (0 = theo lịch đặt).';
      weekly = 0;
    } else if (weekly > 0 && days.length && weekly > days.length) {
      errors.weeklyTarget = 'Mục tiêu mỗi tuần không thể vượt số ngày đã đặt lịch trong tuần.';
    }
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? {
        name: name, group: group, kind: kind, unit: unit, targetAmount: target,
        days: days, weeklyTarget: weekly
      } : null
    };
  }

  /* ---------- Nhật ký ghi nhận theo ngày ---------- */

  function cleanEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.status !== 'done' && raw.status !== 'skip') return null;
    var value = raw.value === undefined || raw.value === null || raw.value === '' ? null : Number(raw.value);
    if (value !== null && (!isFinite(value) || value < 0)) return null;
    var at = Number(raw.at);
    return {
      status: raw.status,
      value: value,
      at: isFinite(at) && at > 0 ? at : 0
    };
  }

  function cleanEntries(raw, habitIds) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (habitId) {
      if (habitIds && !habitIds[habitId]) return;
      var days = raw[habitId];
      if (!days || typeof days !== 'object' || Array.isArray(days)) return;
      var cleanedDays = {};
      Object.keys(days).forEach(function (day) {
        if (!isValidDay(day)) return;
        var e = cleanEntry(days[day]);
        if (e) cleanedDays[day] = e;
      });
      if (Object.keys(cleanedDays).length) out[habitId] = cleanedDays;
    });
    return out;
  }

  function entryFor(entries, habitId, day) {
    if (!entries || !entries[habitId]) return null;
    return entries[habitId][day] || null;
  }

  function isSatisfied(habit, entry) {
    if (!habit || !entry || entry.status !== 'done') return false;
    if (habit.kind === 'count') {
      return entry.value !== null && entry.value >= habit.targetAmount;
    }
    return true;
  }

  function scheduledOccurrences(habit, fromDay, toDay) {
    var out = [];
    if (!habit || !isValidDay(fromDay) || !isValidDay(toDay) || fromDay > toDay) return out;
    if (habit.active === false) return out;
    var guard = 0;
    var day = fromDay;
    while (day && day <= toDay && guard < 400) {
      var wd = weekdayOf(day);
      var scheduled = !habit.days || !habit.days.length || habit.days.indexOf(wd) !== -1;
      if (scheduled && (!habit.createdDay || day >= habit.createdDay)) out.push(day);
      day = addDays(day, 1);
      guard += 1;
    }
    return out;
  }

  function occurrenceStatus(habit, entries, day) {
    var scheduled = scheduledOccurrences(habit, day, day).length > 0;
    var entry = entryFor(entries, habit && habit.id, day);
    return {
      scheduled: scheduled,
      entry: entry,
      satisfied: scheduled && isSatisfied(habit, entry),
      skipped: scheduled && !!entry && entry.status === 'skip'
    };
  }

  function weeklyProgress(habit, entries, monday) {
    var days = weekDays(monday);
    if (!days.length) return { scheduled: 0, done: 0, target: 0, pct: 0 };
    var occ = scheduledOccurrences(habit, days[0], days[6]);
    var done = occ.filter(function (d) { return isSatisfied(habit, entryFor(entries, habit.id, d)); }).length;
    var target = habit.weeklyTarget > 0 ? habit.weeklyTarget : occ.length;
    return {
      scheduled: occ.length,
      done: done,
      target: target,
      pct: target > 0 ? Math.round((done / target) * 100) : 0
    };
  }

  /**
   * Chuỗi các lần đặt lịch liên tiếp đã đạt tới hôm nay.
   * Ngày nghỉ (skip) không phá chuỗi; lần đặt lịch đã qua mà bỏ lỡ thì dừng.
   * Hôm nay chưa làm thì không tính vào chuỗi nhưng cũng không phá chuỗi.
   */
  function streak(habit, entries, today) {
    var end = isValidDay(today) ? today : todayString();
    if (!habit || !end) return { count: 0, lastDoneDay: null };
    var start = habit.createdDay && habit.createdDay < addDays(end, -366) ? habit.createdDay : addDays(end, -366);
    var occ = scheduledOccurrences(habit, start, end);
    var count = 0;
    var lastDoneDay = null;
    for (var i = occ.length - 1; i >= 0; i--) {
      var day = occ[i];
      var entry = entryFor(entries, habit.id, day);
      if (isSatisfied(habit, entry)) {
        count += 1;
        if (!lastDoneDay) lastDoneDay = day;
      } else if (entry && entry.status === 'skip') {
        continue;
      } else if (day === end) {
        continue;
      } else {
        break;
      }
    }
    return { count: count, lastDoneDay: lastDoneDay };
  }

  function heatmapMonth(habits, entries, monthDay) {
    var first = isValidDay(monthDay) ? monthDay.slice(0, 8) + '01' : addDays(todayString(), 0).slice(0, 8) + '01';
    var start = mondayOf(first);
    var days = [];
    var byDay = {};
    (Array.isArray(habits) ? habits : []).forEach(function (h) {
      scheduledOccurrences(h, start, addDays(start, 41)).forEach(function (day) {
        if (!byDay[day]) byDay[day] = { scheduled: 0, done: 0 };
        byDay[day].scheduled += 1;
        if (isSatisfied(h, entryFor(entries, h.id, day))) byDay[day].done += 1;
      });
    });
    for (var i = 0; i < 42; i++) {
      var day = addDays(start, i);
      var cell = byDay[day] || { scheduled: 0, done: 0 };
      var ratio = cell.scheduled ? cell.done / cell.scheduled : 0;
      days.push({
        day: day,
        inMonth: day.slice(0, 7) === first.slice(0, 7),
        scheduled: cell.scheduled,
        done: cell.done,
        ratio: ratio,
        level: cell.scheduled === 0 ? 0 : (ratio === 0 ? 1 : ratio < 0.5 ? 2 : ratio < 1 ? 3 : 4)
      });
    }
    return days;
  }

  /* ---------- Nhật ký ngày & tâm trạng ---------- */

  function cleanJournal(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (day) {
      if (!isValidDay(day)) return;
      var item = raw[day];
      if (!item || typeof item !== 'object') return;
      var answers = {};
      var rawAnswers = item.answers && typeof item.answers === 'object' ? item.answers : {};
      JOURNAL_QUESTIONS.forEach(function (q) {
        var text = typeof rawAnswers[q.id] === 'string' ? rawAnswers[q.id].slice(0, ANSWER_MAX) : '';
        if (text.trim()) answers[q.id] = text;
      });
      var mood = MOODS.indexOf(item.mood) !== -1 ? item.mood : null;
      if (!Object.keys(answers).length && !mood) return;
      var at = Number(item.updatedAt);
      out[day] = {
        answers: answers,
        mood: mood,
        updatedAt: isFinite(at) && at > 0 ? at : 0
      };
    });
    return out;
  }

  function validateJournal(input) {
    input = input || {};
    var errors = {};
    var answers = {};
    var rawAnswers = input.answers && typeof input.answers === 'object' ? input.answers : {};
    JOURNAL_QUESTIONS.forEach(function (q) {
      var text = typeof rawAnswers[q.id] === 'string' ? rawAnswers[q.id] : '';
      if (text.length > ANSWER_MAX) errors[q.id] = 'Câu trả lời tối đa 1000 ký tự.';
      if (text.trim()) answers[q.id] = text;
    });
    var mood = MOODS.indexOf(input.mood) !== -1 ? input.mood : null;
    if (input.mood && !mood) errors.mood = 'Tâm trạng không hợp lệ.';
    var ok = Object.keys(errors).length === 0;
    return { ok: ok, errors: errors, value: ok ? { answers: answers, mood: mood } : null };
  }

  /* ---------- Mục tiêu dài hạn & cột mốc ---------- */

  function cleanMilestone(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var text = cleanText(raw.text);
    if (!text || text.length > 120) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      text: text,
      dueDay: isValidDay(raw.dueDay) ? raw.dueDay : null,
      done: raw.done === true
    };
  }

  function cleanGoal(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var title = cleanText(raw.title);
    if (!title || title.length > TITLE_MAX) return null;
    var milestones = [];
    if (Array.isArray(raw.milestones)) {
      raw.milestones.slice(0, 50).forEach(function (m) {
        var c = cleanMilestone(m);
        if (c) milestones.push(c);
      });
    }
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      title: title,
      deadlineDay: isValidDay(raw.deadlineDay) ? raw.deadlineDay : null,
      milestones: milestones
    };
  }

  function cleanGoals(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 100).forEach(function (raw) {
      var g = cleanGoal(raw);
      if (!g) return;
      if (g.id && seen[g.id]) return;
      if (g.id) seen[g.id] = true;
      out.push(g);
    });
    return out;
  }

  function validateGoal(input) {
    input = input || {};
    var errors = {};
    var title = cleanText(input.title);
    if (!title) errors.title = 'Hãy nhập tên mục tiêu.';
    else if (title.length > TITLE_MAX) errors.title = 'Tên mục tiêu tối đa 80 ký tự.';
    var deadlineDay = null;
    if (input.deadlineDay) {
      if (!isValidDay(input.deadlineDay)) errors.deadlineDay = 'Ngày hết hạn không hợp lệ.';
      else deadlineDay = input.deadlineDay;
    }
    var ok = Object.keys(errors).length === 0;
    return { ok: ok, errors: errors, value: ok ? { title: title, deadlineDay: deadlineDay } : null };
  }

  function goalProgress(goal) {
    var list = (goal && goal.milestones) || [];
    var done = list.filter(function (m) { return m.done; }).length;
    return { total: list.length, done: done, pct: list.length ? Math.round((done / list.length) * 100) : 0 };
  }

  /* ---------- Kế hoạch tuần sau ---------- */

  function planItemKey(item) {
    return [item.source || '', item.sourceId || '', item.title || '', item.day || ''].join('|');
  }

  function cleanPlanItems(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 500).forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      var title = cleanText(raw.title).slice(0, 120);
      if (!title || !isValidDay(raw.day)) return;
      var item = {
        id: typeof raw.id === 'string' ? raw.id : '',
        source: raw.source === 'nhip' ? 'nhip' : 'habit',
        sourceId: typeof raw.sourceId === 'string' && raw.sourceId ? raw.sourceId : null,
        title: title,
        day: raw.day,
        dueDay: isValidDay(raw.dueDay) ? raw.dueDay : null,
        done: raw.done === true
      };
      var key = planItemKey(item);
      if (seen[key]) return;
      seen[key] = true;
      out.push(item);
    });
    return out;
  }

  /**
   * Sinh mục kế hoạch tuần sau từ việc còn dang dở:
   * thói quen đã lỡ trong tuần này -> lần đặt lịch đầu tiên tuần sau;
   * việc Nhịp Học đang mở quá hạn hoặc đến hạn tuần sau -> xếp trong tuần sau.
   */
  function generateNextWeekPlan(input) {
    input = input || {};
    var monday = mondayOf(input.fromDay || todayString());
    if (!monday) return [];
    var nextMonday = addDays(monday, 7);
    var nextSunday = addDays(nextMonday, 6);
    var today = isValidDay(input.fromDay) ? input.fromDay : todayString();
    var out = [];
    var seen = {};

    function push(item) {
      var key = planItemKey(item);
      if (seen[key]) return;
      seen[key] = true;
      out.push(item);
    }

    (Array.isArray(input.habits) ? input.habits : []).forEach(function (habit) {
      if (!habit || habit.active === false) return;
      var missed = scheduledOccurrences(habit, monday, addDays(monday, 6)).filter(function (d) {
        var e = entryFor(input.entries, habit.id, d);
        return d <= today && !isSatisfied(habit, e) && !(e && e.status === 'skip');
      });
      if (!missed.length) return;
      var nextOcc = scheduledOccurrences(habit, nextMonday, nextSunday)[0];
      if (!nextOcc) return;
      push({
        source: 'habit',
        sourceId: habit.id || null,
        title: habit.name,
        day: nextOcc,
        dueDay: null
      });
    });

    (Array.isArray(input.nhipTasks) ? input.nhipTasks : []).forEach(function (t) {
      if (!t || t.parentId || t.done === true || t.status === 'done') return;
      var due = isValidDay(t.dueDay) ? t.dueDay : null;
      var day = null;
      if (due && due >= nextMonday && due <= nextSunday) day = due;
      else if (due && due < nextMonday) day = nextMonday;
      if (!day) return;
      push({
        source: 'nhip',
        sourceId: t.id || null,
        title: t.text || 'Việc Nhịp Học',
        day: day,
        dueDay: due
      });
    });

    out.sort(function (a, b) { return a.day < b.day ? -1 : a.title.localeCompare(b.title, 'vi'); });
    return out;
  }

  /* ---------- Tổng kết tuần ---------- */

  function weeklySummary(habits, entries, journal, monday) {
    var days = weekDays(monday);
    var perHabit = (Array.isArray(habits) ? habits : []).map(function (h) {
      var p = weeklyProgress(h, entries, days[0]);
      var st = streak(h, entries, todayString());
      return {
        habitId: h.id,
        name: h.name,
        scheduled: p.scheduled,
        done: p.done,
        target: p.target,
        pct: p.pct,
        streak: st.count
      };
    });
    var moodCounts = {};
    var journalDays = 0;
    if (journal) {
      days.forEach(function (d) {
        var item = journal[d];
        if (!item) return;
        journalDays += 1;
        if (item.mood) moodCounts[item.mood] = (moodCounts[item.mood] || 0) + 1;
      });
    }
    var scheduled = perHabit.reduce(function (s, r) { return s + r.scheduled; }, 0);
    var done = perHabit.reduce(function (s, r) { return s + r.done; }, 0);
    return {
      monday: days[0],
      sunday: days[6],
      scheduled: scheduled,
      done: done,
      pct: scheduled ? Math.round((done / scheduled) * 100) : 0,
      perHabit: perHabit,
      moodCounts: moodCounts,
      journalDays: journalDays
    };
  }

  /* ---------- Trạng thái chung ---------- */

  function cleanEye(raw) {
    var out = { workMin: 20, restSec: 20, cycles: 0, day: null };
    if (!raw || typeof raw !== 'object') return out;
    var w = Number(raw.workMin);
    var r = Number(raw.restSec);
    var c = Number(raw.cycles);
    if (isFinite(w) && Math.floor(w) === w && w >= 1 && w <= 180) out.workMin = w;
    if (isFinite(r) && Math.floor(r) === r && r >= 5 && r <= 600) out.restSec = r;
    if (isFinite(c) && Math.floor(c) === c && c >= 0) out.cycles = c;
    out.day = isValidDay(raw.day) ? raw.day : null;
    return out;
  }

  function cleanEyeSession(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var running = raw.running === true;
    var endAt = Number(raw.endAt);
    var remainingMs = Number(raw.remainingMs);
    var totalMs = Number(raw.totalMs);
    if (running && !(isFinite(endAt) && endAt > 0)) return null;
    if (!isFinite(remainingMs) || remainingMs < 0) remainingMs = 0;
    if (!isFinite(totalMs) || totalMs < 0) totalMs = 0;
    if (totalMs > 0 && remainingMs > totalMs) remainingMs = totalMs;
    return {
      phase: raw.phase === 'rest' ? 'rest' : 'work',
      running: running,
      endAt: running ? Math.floor(endAt) : null,
      remainingMs: Math.floor(remainingMs),
      totalMs: Math.floor(totalMs)
    };
  }

  function advanceEyeSession(session, nowMs, cfg) {
    var clean = cleanEyeSession(session);
    if (!clean) return { session: null, cyclesEarned: 0 };
    var workMin = cfg && isFinite(Number(cfg.workMin)) ? Number(cfg.workMin) : 20;
    var restSec = cfg && isFinite(Number(cfg.restSec)) ? Number(cfg.restSec) : 20;
    if (!(workMin >= 1 && workMin <= 180)) workMin = 20;
    if (!(restSec >= 5 && restSec <= 600)) restSec = 20;
    var workMs = workMin * 60000;
    var restMs = restSec * 1000;
    var out = {
      phase: clean.phase, running: clean.running, endAt: clean.endAt,
      remainingMs: clean.remainingMs, totalMs: clean.totalMs
    };
    if (!out.running || !out.endAt) return { session: out, cyclesEarned: 0 };
    var now = isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    var earned = 0;
    var guard = 0;
    while (out.endAt <= now && guard < 5000) {
      if (out.phase === 'work') {
        out.phase = 'rest';
        out.totalMs = restMs;
        out.endAt += restMs;
      } else {
        earned += 1;
        out.phase = 'work';
        out.totalMs = workMs;
        out.endAt += workMs;
      }
      guard += 1;
    }
    out.remainingMs = Math.max(0, out.endAt - now);
    return { session: out, cyclesEarned: earned };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var habits = cleanHabits(raw.habits);
    var habitIds = {};
    habits.forEach(function (h) { if (h.id) habitIds[h.id] = true; });
    return {
      habits: habits,
      entries: cleanEntries(raw.entries, habitIds),
      journal: cleanJournal(raw.journal),
      goals: cleanGoals(raw.goals),
      nextWeekPlan: cleanPlanItems(raw.nextWeekPlan),
      eye: cleanEye(raw.eye),
      eyeSession: cleanEyeSession(raw.eyeSession)
    };
  }

  return {
    VERSION: '1.0.0',
    NAME_MAX: NAME_MAX,
    WEEKDAY_LABELS: WEEKDAY_LABELS,
    GROUPS: GROUPS,
    GROUP_LABEL: GROUP_LABEL,
    KINDS: KINDS,
    MOODS: MOODS,
    MOOD_LABEL: MOOD_LABEL,
    JOURNAL_QUESTIONS: JOURNAL_QUESTIONS,
    isValidDay: isValidDay,
    todayString: todayString,
    addDays: addDays,
    weekdayOf: weekdayOf,
    mondayOf: mondayOf,
    weekDays: weekDays,
    cleanHabit: cleanHabit,
    cleanHabits: cleanHabits,
    validateHabit: validateHabit,
    cleanEntries: cleanEntries,
    entryFor: entryFor,
    isSatisfied: isSatisfied,
    scheduledOccurrences: scheduledOccurrences,
    occurrenceStatus: occurrenceStatus,
    weeklyProgress: weeklyProgress,
    streak: streak,
    heatmapMonth: heatmapMonth,
    cleanJournal: cleanJournal,
    validateJournal: validateJournal,
    cleanGoal: cleanGoal,
    cleanGoals: cleanGoals,
    validateGoal: validateGoal,
    cleanMilestone: cleanMilestone,
    goalProgress: goalProgress,
    planItemKey: planItemKey,
    cleanPlanItems: cleanPlanItems,
    generateNextWeekPlan: generateNextWeekPlan,
    weeklySummary: weeklySummary,
    cleanEye: cleanEye,
    cleanEyeSession: cleanEyeSession,
    advanceEyeSession: advanceEyeSession,
    normalizeState: normalizeState
  };
});

/*
 * GPA La Bàn — core.js
 * Toàn bộ phép tính thuần, không phụ thuộc DOM. Dùng được ở trình duyệt (window.GpaCore)
 * và trong Node (require('./core.js')).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GpaCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_GPA = 4;
  var EPS = 1e-9;
  var MIN_CREDITS = 1;
  var MAX_CREDITS = 15;
  var MAX_NAME_LENGTH = 80;
  var MAX_ITEMS = 60;
  var SEMESTER_MAX = 24;
  var COMPONENT_NAME_MAX = 40;
  var MAX_COMPONENTS = 12;
  var MAX_SCENARIOS = 20;
  var SCORE_THRESHOLDS = [
    { min: 8.5, grade: 'A' }, { min: 8.0, grade: 'A-' }, { min: 7.5, grade: 'B+' },
    { min: 7.0, grade: 'B' }, { min: 6.5, grade: 'B-' }, { min: 6.0, grade: 'C+' },
    { min: 5.5, grade: 'C' }, { min: 5.0, grade: 'C-' }, { min: 4.5, grade: 'D+' },
    { min: 4.0, grade: 'D' }
  ];

  /** Thang điểm chữ hệ 4 (thứ tự từ cao xuống thấp). */
  var GRADES = [
    { id: 'A',  gpa: 4.0, title: 'A — Xuất sắc' },
    { id: 'A-', gpa: 3.7, title: 'A- — Rất tốt' },
    { id: 'B+', gpa: 3.5, title: 'B+ — Tốt' },
    { id: 'B',  gpa: 3.0, title: 'B — Tốt' },
    { id: 'B-', gpa: 2.7, title: 'B- — Khá' },
    { id: 'C+', gpa: 2.5, title: 'C+ — Khá' },
    { id: 'C',  gpa: 2.0, title: 'C — Trung bình' },
    { id: 'C-', gpa: 1.7, title: 'C- — Trung bình yếu' },
    { id: 'D+', gpa: 1.5, title: 'D+ — Yếu' },
    { id: 'D',  gpa: 1.0, title: 'D — Yếu' },
    { id: 'F',  gpa: 0.0, title: 'F — Không đạt' }
  ];

  var GRADE_BY_ID = {};
  GRADES.forEach(function (g) { GRADE_BY_ID[g.id] = g; });

  /** Các mốc xếp loại / học bổng thường gặp. */
  var TARGET_PRESETS = [
    { id: 'trung-binh', label: 'Trung bình', value: 2.0 },
    { id: 'kha', label: 'Khá', value: 2.5 },
    { id: 'gioi', label: 'Giỏi', value: 3.2 },
    { id: 'xuat-sac', label: 'Xuất sắc', value: 3.6 }
  ];

  /** Xếp loại tốt nghiệp theo GPA hệ 4 (thang phổ biến của nhiều trường). */
  var CLASSIFICATIONS = [
    { id: 'xuat-sac', label: 'Xuất sắc', min: 3.6 },
    { id: 'gioi', label: 'Giỏi', min: 3.2 },
    { id: 'kha', label: 'Khá', min: 2.5 },
    { id: 'trung-binh', label: 'Trung bình', min: 2.0 },
    { id: 'chua-dat', label: 'Chưa đạt', min: 0 }
  ];

  var MESSAGES = {
    creditsEmpty: 'Nhập số tín chỉ (từ 1 đến 15).',
    creditsInvalid: 'Tín chỉ phải là số nguyên từ 1 đến 15.',
    gradeRequired: 'Chọn điểm chữ của môn học.',
    nameTooLong: 'Tên môn tối đa 80 ký tự.',
    targetInvalid: 'GPA mục tiêu phải lớn hơn 0 và không quá 4,00.',
    listFull: 'Danh sách đã đủ 60 mục, hãy bớt mục không cần thiết.'
  };

  /** Làm tròn theo kiểu "half up" ổn định với lỗi số thực (2.675 -> 2.68). */
  function roundTo(value, digits) {
    var d = typeof digits === 'number' ? digits : 2;
    var n = Number(value);
    if (!isFinite(n)) return n;
    var shifted = Number(n + 'e' + d);
    if (!isFinite(shifted)) return Math.round(n * Math.pow(10, d)) / Math.pow(10, d);
    return Number(Math.round(shifted) + 'e-' + d);
  }

  function gradeInfo(id) {
    var g = GRADE_BY_ID[id];
    return g ? { id: g.id, gpa: g.gpa, title: g.title } : null;
  }

  function gradeToGpa(id) {
    var g = GRADE_BY_ID[id];
    return g ? g.gpa : null;
  }

  /** Xếp loại theo GPA (dùng cho mục tiêu hoặc GPA hiện tại). */
  function classifyGpa(gpa) {
    var n = Number(gpa);
    if (!isFinite(n)) return { id: 'chua-dat', label: CLASSIFICATIONS[CLASSIFICATIONS.length - 1].label };
    for (var i = 0; i < CLASSIFICATIONS.length; i++) {
      var c = CLASSIFICATIONS[i];
      if (n + EPS >= c.min) return { id: c.id, label: c.label };
    }
    var last = CLASSIFICATIONS[CLASSIFICATIONS.length - 1];
    return { id: last.id, label: last.label };
  }

  /**
   * Mức điểm chữ nhỏ nhất mà nếu đạt tất cả môn tới ở mức đó thì trung bình >= required.
   * Trả về null nếu required > 4 (không mức nào đủ) hoặc required <= 0 (không cần gì).
   */
  function describeRequired(required) {
    var r = Number(required);
    if (!isFinite(r) || r > MAX_GPA + EPS || r <= EPS) return null;
    var best = null;
    for (var i = GRADES.length - 1; i >= 0; i--) {
      if (GRADES[i].gpa + EPS >= r) { best = GRADES[i]; break; }
    }
    return best ? { id: best.id, gpa: best.gpa, title: best.title } : null;
  }

  /* ---------- Ngày (YYYY-MM-DD) cho ngày thi ---------- */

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

  /** Số ngày từ fromDay tới day (âm nếu day đã qua). */
  function daysUntil(day, fromDay) {
    var a = toSerial(day);
    var b = toSerial(fromDay || todayString());
    if (!isFinite(a) || !isFinite(b)) return null;
    return a - b;
  }

  /* ---------- Điểm thành phần (thang 10, trọng số %) ---------- */

  function parseScore10(value) {
    if (value === undefined || value === null || value === '') return null;
    var raw = typeof value === 'string' ? value.trim().replace(',', '.') : value;
    if (raw === '') return null;
    var n = Number(raw);
    if (!isFinite(n) || n < 0 || n > 10) return NaN;
    return roundTo(n, 2);
  }

  function cleanComponent(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length > COMPONENT_NAME_MAX) return null;
    var wRaw = typeof raw.weight === 'string' ? raw.weight.trim() : raw.weight;
    if (typeof wRaw === 'string' && !/^\d+$/.test(wRaw)) return null;
    var weight = Number(wRaw);
    if (!isFinite(weight) || Math.floor(weight) !== weight || weight < 1 || weight > 100) return null;
    var score = parseScore10(raw.score);
    if (typeof score === 'number' && isNaN(score)) return null;
    return { name: name, weight: weight, score: score, isExam: raw.isExam === true };
  }

  function cleanComponents(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length && out.length < MAX_COMPONENTS; i++) {
      var c = cleanComponent(list[i]);
      if (c) out.push(c);
    }
    return out;
  }

  function componentSummary(course) {
    var comps = cleanComponents(course && course.components);
    var totalWeight = 0;
    var knownWeight = 0;
    var knownPoints = 0;
    comps.forEach(function (c) {
      totalWeight += c.weight;
      if (c.score !== null) {
        knownWeight += c.weight;
        knownPoints += c.score * c.weight;
      }
    });
    var remainingWeight = Math.max(0, 100 - knownWeight);
    return {
      components: comps,
      totalWeight: totalWeight,
      knownWeight: knownWeight,
      knownPoints: knownPoints,
      remainingWeight: remainingWeight,
      currentAvg: knownWeight > 0 ? knownPoints / knownWeight : null,
      finalScore: knownWeight === 100 ? knownPoints / 100 : null
    };
  }

  function letterFromScore10(score) {
    var n = Number(score);
    if (!isFinite(n)) return null;
    for (var i = 0; i < SCORE_THRESHOLDS.length; i++) {
      if (n + 1e-9 >= SCORE_THRESHOLDS[i].min) return SCORE_THRESHOLDS[i].grade;
    }
    return 'F';
  }

  /**
   * Điểm trung bình tối thiểu (thang 10) cần đạt ở phần trọng số còn lại
   * để đạt targetScore10. Nếu chỉ còn đúng một thành phần chưa có điểm
   * (thường là bài thi), đó chính là điểm tối thiểu của thành phần đó.
   */
  function requiredRemainingScore(course, targetScore10) {
    var target = parseScore10(targetScore10);
    if (target === null || (typeof target === 'number' && isNaN(target))) return null;
    var s = componentSummary(course);
    if (!s.components.length || s.remainingWeight <= 0) return null;
    var required = (target * 100 - s.knownPoints) / s.remainingWeight;
    var unscored = s.components.filter(function (c) { return c.score === null; });
    return {
      required: required,
      targetScore10: target,
      totalWeight: s.totalWeight,
      knownWeight: s.knownWeight,
      remainingWeight: s.remainingWeight,
      currentAvg: s.currentAvg,
      singleUnscored: unscored.length === 1 ? unscored[0].name : null,
      feasible: required <= 10 + 1e-9,
      assured: required <= 0
    };
  }

  function validateName(value) {
    if (value === undefined || value === null) return { ok: true, value: '' };
    if (typeof value !== 'string') return { ok: false, error: MESSAGES.nameTooLong };
    var name = value.trim();
    if (name.length > MAX_NAME_LENGTH) return { ok: false, error: MESSAGES.nameTooLong };
    return { ok: true, value: name };
  }

  function validateCredits(value) {
    if (value === undefined || value === null) return { ok: false, error: MESSAGES.creditsEmpty };
    var raw = typeof value === 'string' ? value.trim() : value;
    if (raw === '') return { ok: false, error: MESSAGES.creditsEmpty };
    if (typeof raw === 'string' && !/^\d+$/.test(raw)) return { ok: false, error: MESSAGES.creditsInvalid };
    var n = Number(raw);
    if (!isFinite(n) || Math.floor(n) !== n || n < MIN_CREDITS || n > MAX_CREDITS) {
      return { ok: false, error: MESSAGES.creditsInvalid };
    }
    return { ok: true, value: n };
  }

  function validateGrade(value) {
    if (typeof value === 'string' && Object.prototype.hasOwnProperty.call(GRADE_BY_ID, value)) {
      return { ok: true, value: value, gpa: GRADE_BY_ID[value].gpa };
    }
    return { ok: false, error: MESSAGES.gradeRequired };
  }

  function validateSemester(value) {
    if (value === undefined || value === null || value === '') return { ok: true, value: '' };
    if (typeof value !== 'string') return { ok: false, error: 'Học kỳ không hợp lệ.' };
    var v = value.trim();
    if (v.length > SEMESTER_MAX) return { ok: false, error: 'Tên học kỳ tối đa 24 ký tự.' };
    return { ok: true, value: v };
  }

  function validateComponents(value) {
    if (value === undefined || value === null || value === '') return { ok: true, value: [] };
    if (!Array.isArray(value)) return { ok: false, error: 'Danh sách điểm thành phần không hợp lệ.' };
    if (value.length > MAX_COMPONENTS) return { ok: false, error: 'Tối đa 12 điểm thành phần.' };
    var out = [];
    var totalWeight = 0;
    for (var i = 0; i < value.length; i++) {
      var raw = value[i] || {};
      var name = typeof raw.name === 'string' ? raw.name.trim() : '';
      var score = parseScore10(raw.score);
      var wRaw = typeof raw.weight === 'string' ? raw.weight.trim() : raw.weight;
      var weight = typeof wRaw === 'string' && /^\d+$/.test(wRaw) ? Number(wRaw) : Number(wRaw);
      if (!name || name.length > COMPONENT_NAME_MAX) {
        return { ok: false, error: 'Tên thành phần không hợp lệ.' };
      }
      if (!isFinite(weight) || Math.floor(weight) !== weight || weight < 1 || weight > 100) {
        return { ok: false, error: 'Trọng số phải là số nguyên từ 1 đến 100.' };
      }
      if (typeof score === 'number' && isNaN(score)) {
        return { ok: false, error: 'Điểm thành phần phải từ 0 đến 10.' };
      }
      totalWeight += weight;
      out.push({ name: name, weight: weight, score: score, isExam: raw.isExam === true });
    }
    if (totalWeight > 100) return { ok: false, error: 'Tổng trọng số không được vượt quá 100.' };
    return { ok: true, value: out };
  }

  /** Kiểm tra dữ liệu một học phần đã học. */
  function validateCourse(input) {
    input = input || {};
    var errors = {};
    var nameRes = validateName(input.name);
    var creditRes = validateCredits(input.credits);
    var compRes = validateComponents(input.components);
    var gradeRes = validateGrade(input.grade);
    var semRes = validateSemester(input.semester);
    if (!nameRes.ok) errors.name = nameRes.error;
    if (!creditRes.ok) errors.credits = creditRes.error;
    if (!compRes.ok) errors.components = compRes.error;
    if (!semRes.ok) errors.semester = semRes.error;
    var hasGrade = input.grade !== undefined && input.grade !== null && input.grade !== '';
    if (hasGrade && !gradeRes.ok) errors.grade = gradeRes.error;
    if (!hasGrade && (!compRes.ok || !compRes.value.length)) errors.grade = gradeRes.error;
    var examDate = null;
    if (input.examDate !== undefined && input.examDate !== null && input.examDate !== '') {
      if (!isValidDay(input.examDate)) errors.examDate = 'Ngày thi không hợp lệ.';
      else examDate = input.examDate;
    }
    var ok = Object.keys(errors).length === 0;
    var components = compRes.ok ? compRes.value : [];
    var derived = componentSummary({ components: components }).finalScore;
    var gradeValue = derived !== null ? letterFromScore10(derived) : (gradeRes.ok ? gradeRes.value : null);
    return {
      ok: ok,
      errors: errors,
      value: ok ? {
        name: nameRes.value,
        credits: creditRes.value,
        grade: gradeValue,
        semester: semRes.value,
        examDate: examDate,
        components: components
      } : null
    };
  }

  /** Kiểm tra dữ liệu một môn sắp học (điểm dự kiến là tùy chọn). */
  function validatePlanned(input) {
    input = input || {};
    var errors = {};
    var nameRes = validateName(input.name);
    var creditRes = validateCredits(input.credits);
    var grade = null;
    if (input.grade !== undefined && input.grade !== null && input.grade !== '') {
      var gradeRes = validateGrade(input.grade);
      if (!gradeRes.ok) errors.grade = 'Điểm dự kiến không hợp lệ.';
      else grade = gradeRes.value;
    }
    if (!nameRes.ok) errors.name = nameRes.error;
    if (!creditRes.ok) errors.credits = creditRes.error;
    var semRes = validateSemester(input.semester);
    if (!semRes.ok) errors.semester = semRes.error;
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { name: nameRes.value, credits: creditRes.value, grade: grade, semester: semRes.value } : null
    };
  }

  /** Kiểm tra GPA mục tiêu; chấp nhận dấu phẩy hoặc dấu chấm thập phân. */
  function validateTarget(value) {
    if (value === undefined || value === null) return { ok: false, error: MESSAGES.targetInvalid };
    var raw = typeof value === 'string' ? value.trim().replace(',', '.') : value;
    if (raw === '') return { ok: false, error: MESSAGES.targetInvalid };
    var n = Number(raw);
    if (!isFinite(n) || n <= 0 || n > MAX_GPA + EPS) return { ok: false, error: MESSAGES.targetInvalid };
    var rounded = roundTo(Math.min(n, MAX_GPA), 2);
    if (rounded <= 0) return { ok: false, error: MESSAGES.targetInvalid };
    return { ok: true, value: rounded };
  }

  function cleanCourse(item) {
    if (!item || typeof item !== 'object') return null;
    var c = validateCredits(item.credits);
    if (!c.ok) return null;
    var n = validateName(item.name);
    var components = cleanComponents(item.components);
    var summary = componentSummary({ components: components });
    var derivedGrade = summary.finalScore !== null ? letterFromScore10(summary.finalScore) : null;
    var g = validateGrade(item.grade);
    var grade = derivedGrade || (g.ok ? g.value : null);
    if (!grade && !components.length) return null;
    var semRes = validateSemester(item.semester);
    return {
      id: typeof item.id === 'string' ? item.id : '',
      name: n.ok ? n.value : '',
      credits: c.value,
      grade: grade,
      semester: semRes.ok ? semRes.value : '',
      examDate: isValidDay(item.examDate) ? item.examDate : null,
      components: components,
      derived: derivedGrade !== null
    };
  }

  function cleanCourses(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length && out.length < MAX_ITEMS; i++) {
      var cleaned = cleanCourse(list[i]);
      if (cleaned) out.push(cleaned);
    }
    return out;
  }

  function cleanPlanned(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length && out.length < MAX_ITEMS; i++) {
      var item = list[i];
      if (!item || typeof item !== 'object') continue;
      var c = validateCredits(item.credits);
      if (!c.ok) continue;
      var n = validateName(item.name);
      var grade = null;
      if (item.grade !== undefined && item.grade !== null && item.grade !== '') {
        var g = validateGrade(item.grade);
        if (g.ok) grade = g.value;
      }
      var semRes = validateSemester(item.semester);
      out.push({
        id: typeof item.id === 'string' ? item.id : '',
        name: n.ok ? n.value : '',
        credits: c.value,
        grade: grade,
        semester: semRes.ok ? semRes.value : ''
      });
    }
    return out;
  }

  function cleanScenario(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var nameRes = validateName(raw.name);
    var name = nameRes.ok ? nameRes.value : '';
    if (!name) return null;
    var t = validateTarget(raw.target);
    if (!t.ok) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      name: name,
      target: t.value,
      courses: cleanCourses(raw.courses),
      planned: cleanPlanned(raw.planned)
    };
  }

  function cleanScenarios(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    for (var i = 0; i < list.length && out.length < MAX_SCENARIOS; i++) {
      var s = cleanScenario(list[i]);
      if (!s) continue;
      if (s.id && seen[s.id]) continue;
      if (s.id) seen[s.id] = true;
      out.push(s);
    }
    return out;
  }

  /** Tạo một kịch bản GPA đã chuẩn hóa từ dữ liệu hiện tại; null nếu không hợp lệ. */
  function makeScenario(input, id) {
    input = input || {};
    var s = cleanScenario({
      id: typeof id === 'string' ? id : '',
      name: input.name,
      target: input.target,
      courses: input.courses,
      planned: input.planned
    });
    return s;
  }

  function cleanStudyGoals(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 200).forEach(function (g) {
      if (!g || typeof g !== 'object') return;
      if (typeof g.courseId !== 'string' || !g.courseId || seen[g.courseId]) return;
      var minutes = Number(g.minutes);
      if (!isFinite(minutes) || Math.floor(minutes) !== minutes || minutes < 0 || minutes > 100000) return;
      seen[g.courseId] = true;
      out.push({ courseId: g.courseId, minutes: minutes });
    });
    return out;
  }

  /**
   * Chuẩn hóa dữ liệu thô (ví dụ đọc từ localStorage).
   * Trả về { courses, planned, target, scenarios, studyGoals } hoặc null
   * nếu đầu vào không phải object. target = null nếu giá trị đã lưu không hợp lệ.
   */
  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var t = validateTarget(raw.target);
    return {
      courses: cleanCourses(raw.courses),
      planned: cleanPlanned(raw.planned),
      target: t.ok ? t.value : null,
      scenarios: cleanScenarios(raw.scenarios),
      studyGoals: cleanStudyGoals(raw.studyGoals)
    };
  }

  function findPreset(target) {
    for (var i = 0; i < TARGET_PRESETS.length; i++) {
      if (Math.abs(TARGET_PRESETS[i].value - target) < 1e-9) return TARGET_PRESETS[i];
    }
    return null;
  }

  /**
   * Phân tích toàn bộ kế hoạch GPA.
   *
   * @param {{courses?: Array, planned?: Array, target: number|string}} input
   * @returns {object} Kết quả phân tích (xem README / ghi chú từng trường).
   * @throws {RangeError} nếu target không hợp lệ.
   */
  function analyze(input) {
    input = input || {};
    var targetRes = validateTarget(input.target);
    if (!targetRes.ok) throw new RangeError(targetRes.error);
    var target = targetRes.value;

    var courses = cleanCourses(input.courses);
    var planned = cleanPlanned(input.planned);

    var cCredits = 0;
    var cPoints = 0;
    for (var i = 0; i < courses.length; i++) {
      if (!courses[i].grade || !GRADE_BY_ID[courses[i].grade]) continue;
      cCredits += courses[i].credits;
      cPoints += courses[i].credits * GRADE_BY_ID[courses[i].grade].gpa;
    }
    var hasCurrent = cCredits > 0;
    var currentGpa = hasCurrent ? cPoints / cCredits : 0;

    var pCredits = 0;
    var tCredits = 0;
    var tPoints = 0;
    for (var j = 0; j < planned.length; j++) {
      pCredits += planned[j].credits;
      if (planned[j].grade) {
        tCredits += planned[j].credits;
        tPoints += planned[j].credits * GRADE_BY_ID[planned[j].grade].gpa;
      }
    }
    var ungradedCredits = pCredits - tCredits;

    var result = {
      target: target,
      targetPreset: findPreset(target) ? findPreset(target).id : null,
      targetClassification: classifyGpa(target),
      currentCredits: cCredits,
      currentGpa: currentGpa,
      currentClassification: hasCurrent ? classifyGpa(currentGpa) : null,
      hasCurrent: hasCurrent,
      plannedCredits: pCredits,
      tentativeCredits: tCredits,
      ungradedCredits: ungradedCredits,
      status: 'empty',
      requiredAll: null,
      requiredGrade: null,
      maxAchievable: null,
      minAchievable: null,
      projectedGpa: null,
      projectedGap: null,
      remainingRequired: null,
      remainingMaxAchievable: null,
      remainingMinAchievable: null,
      minTotalRemainingCredits: null,
      extraCreditsNeeded: null
    };

    if (pCredits === 0) {
      result.status = hasCurrent ? 'no-plan' : 'empty';
      return result;
    }

    result.requiredAll = (target * (cCredits + pCredits) - cPoints) / pCredits;
    result.maxAchievable = (cPoints + MAX_GPA * pCredits) / (cCredits + pCredits);
    result.minAchievable = cPoints / (cCredits + pCredits);

    if (hasCurrent && currentGpa + EPS >= target) {
      result.status = 'achieved';
    } else if (result.requiredAll <= MAX_GPA + EPS) {
      result.status = 'feasible';
    } else {
      result.status = 'impossible';
    }

    if (result.status === 'feasible' || result.status === 'achieved') {
      result.requiredGrade = describeRequired(Math.max(0, result.requiredAll));
    }

    if (result.status === 'impossible') {
      if (target >= MAX_GPA - EPS) {
        // Đã có môn dưới A thì không bao giờ đạt trung bình tuyệt đối 4.0.
        result.minTotalRemainingCredits = null;
        result.extraCreditsNeeded = null;
      } else {
        var needed = (cCredits * (target - currentGpa)) / (MAX_GPA - target);
        var minTotal = Math.ceil(needed - 1e-9);
        result.minTotalRemainingCredits = minTotal;
        result.extraCreditsNeeded = Math.max(0, minTotal - pCredits);
      }
    }

    if (tCredits > 0 && ungradedCredits > 0) {
      result.remainingRequired =
        (target * (cCredits + pCredits) - cPoints - tPoints) / ungradedCredits;
      result.remainingMaxAchievable =
        (cPoints + tPoints + MAX_GPA * ungradedCredits) / (cCredits + pCredits);
      result.remainingMinAchievable = (cPoints + tPoints) / (cCredits + pCredits);
    } else if (tCredits > 0 && ungradedCredits === 0) {
      result.projectedGpa = (cPoints + tPoints) / (cCredits + pCredits);
      result.projectedGap = result.projectedGpa - target;
    }

    return result;
  }

  /** GPA theo từng học kỳ (chỉ môn đã có điểm chữ) kèm GPA lũy kế. */
  function semesterStats(courses) {
    var list = cleanCourses(courses);
    var groups = {};
    var order = [];
    list.forEach(function (c) {
      var key = c.semester || '';
      if (!groups[key]) {
        groups[key] = { semester: key, credits: 0, points: 0, graded: 0, total: 0 };
        order.push(key);
      }
      groups[key].total += 1;
      if (c.grade && GRADE_BY_ID[c.grade]) {
        groups[key].credits += c.credits;
        groups[key].points += c.credits * GRADE_BY_ID[c.grade].gpa;
        groups[key].graded += 1;
      }
    });
    order.sort(function (a, b) {
      if (a === '') return 1;
      if (b === '') return -1;
      return a < b ? -1 : a > b ? 1 : 0;
    });
    var cumCredits = 0;
    var cumPoints = 0;
    return order.map(function (key) {
      var g = groups[key];
      cumCredits += g.credits;
      cumPoints += g.points;
      return {
        semester: key,
        credits: g.credits,
        points: g.points,
        gpa: g.credits > 0 ? g.points / g.credits : null,
        graded: g.graded,
        total: g.total,
        cumulativeCredits: cumCredits,
        cumulativeGpa: cumCredits > 0 ? cumPoints / cumCredits : null
      };
    });
  }

  /**
   * Chia các chương cần ôn thành lịch học trước ngày thi.
   * Trải đều từ today tới trước examDate; thừa chương thì xếp chung ngày.
   */
  function planReviewSessions(input) {
    input = input || {};
    var subjectRes = validateName(input.subject);
    var subject = subjectRes.ok ? subjectRes.value : '';
    if (!subject || !isValidDay(input.today) || !isValidDay(input.examDate)) return [];
    var available = daysUntil(input.examDate, input.today);
    if (available === null || available < 1) return [];
    var seen = {};
    var chapters = [];
    (Array.isArray(input.chapters) ? input.chapters : []).forEach(function (ch) {
      var text = typeof ch === 'string' ? ch.trim() : '';
      if (!text || text.length > 120 || seen[text]) return;
      seen[text] = true;
      chapters.push(text);
    });
    chapters = chapters.slice(0, 30);
    if (!chapters.length) return [];
    var estimate = Number(input.estimate);
    if (!isFinite(estimate) || Math.floor(estimate) !== estimate || estimate < 1 || estimate > 8) estimate = 2;
    return chapters.map(function (chapter, i) {
      var offset = Math.floor((i * available) / chapters.length);
      return {
        text: subject + ' — Ôn: ' + chapter,
        scheduledDay: addDays(input.today, offset),
        dueDay: input.examDate,
        estimate: estimate,
        subjectName: subject
      };
    });
  }

  /**
   * Báo cáo thời gian dự kiến so với thực học theo môn.
   * Kế hoạch = tổng estimate (phiên) x focusMin của các việc gắn môn;
   * thực học = tổng phút các phiên có taskId thuộc nhóm việc đó.
   */
  function subjectStudyReport(courses, tasks, sessions, goals, focusMin) {
    var focus = Number(focusMin);
    if (!isFinite(focus) || focus < 1 || focus > 120) focus = 25;
    var goalById = {};
    cleanStudyGoals(goals).forEach(function (g) { goalById[g.courseId] = g.minutes; });
    var taskList = Array.isArray(tasks) ? tasks : [];
    var sessionList = Array.isArray(sessions) ? sessions : [];
    return cleanCourses(courses).map(function (course) {
      var linked = taskList.filter(function (t) {
        if (!t || typeof t !== 'object') return false;
        if (course.id && t.subjectId === course.id) return true;
        return course.name !== '' && t.subjectName === course.name;
      });
      var plannedMinutes = 0;
      var ids = {};
      linked.forEach(function (t) {
        var est = Number(t.estimate);
        if (isFinite(est) && est > 0) plannedMinutes += Math.floor(est) * focus;
        if (t.id) ids[t.id] = true;
      });
      var actualMinutes = 0;
      sessionList.forEach(function (s) {
        if (s && ids[s.taskId] && isFinite(Number(s.minutes))) actualMinutes += Number(s.minutes);
      });
      var goalMinutes = course.id && goalById[course.id] !== undefined ? goalById[course.id] : null;
      return {
        courseId: course.id || '',
        name: course.name,
        semester: course.semester,
        goalMinutes: goalMinutes,
        plannedMinutes: plannedMinutes,
        actualMinutes: actualMinutes,
        diffMinutes: actualMinutes - plannedMinutes,
        plannedPct: plannedMinutes > 0 ? Math.round((actualMinutes / plannedMinutes) * 100) : null,
        goalPct: goalMinutes !== null && goalMinutes > 0 ? Math.round((actualMinutes / goalMinutes) * 100) : null
      };
    });
  }

  return {
    VERSION: '1.0.0',
    MAX_GPA: MAX_GPA,
    EPS: EPS,
    MIN_CREDITS: MIN_CREDITS,
    MAX_CREDITS: MAX_CREDITS,
    MAX_NAME_LENGTH: MAX_NAME_LENGTH,
    MAX_ITEMS: MAX_ITEMS,
    GRADES: GRADES,
    TARGET_PRESETS: TARGET_PRESETS,
    CLASSIFICATIONS: CLASSIFICATIONS,
    MESSAGES: MESSAGES,
    roundTo: roundTo,
    gradeInfo: gradeInfo,
    gradeToGpa: gradeToGpa,
    classifyGpa: classifyGpa,
    describeRequired: describeRequired,
    validateName: validateName,
    validateCredits: validateCredits,
    validateGrade: validateGrade,
    validateCourse: validateCourse,
    validatePlanned: validatePlanned,
    validateTarget: validateTarget,
    SEMESTER_MAX: SEMESTER_MAX,
    COMPONENT_NAME_MAX: COMPONENT_NAME_MAX,
    MAX_COMPONENTS: MAX_COMPONENTS,
    MAX_SCENARIOS: MAX_SCENARIOS,
    SCORE_THRESHOLDS: SCORE_THRESHOLDS,
    isValidDay: isValidDay,
    todayString: todayString,
    addDays: addDays,
    daysUntil: daysUntil,
    parseScore10: parseScore10,
    cleanComponents: cleanComponents,
    componentSummary: componentSummary,
    letterFromScore10: letterFromScore10,
    requiredRemainingScore: requiredRemainingScore,
    validateSemester: validateSemester,
    validateComponents: validateComponents,
    cleanScenario: cleanScenario,
    makeScenario: makeScenario,
    cleanStudyGoals: cleanStudyGoals,
    semesterStats: semesterStats,
    planReviewSessions: planReviewSessions,
    subjectStudyReport: subjectStudyReport,
    cleanCourse: cleanCourse,
    cleanPlanned: cleanPlanned,
    normalizeState: normalizeState,
    analyze: analyze
  };
});

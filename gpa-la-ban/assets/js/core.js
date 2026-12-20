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

  /** Kiểm tra dữ liệu một học phần đã học. */
  function validateCourse(input) {
    input = input || {};
    var errors = {};
    var nameRes = validateName(input.name);
    var creditRes = validateCredits(input.credits);
    var gradeRes = validateGrade(input.grade);
    if (!nameRes.ok) errors.name = nameRes.error;
    if (!creditRes.ok) errors.credits = creditRes.error;
    if (!gradeRes.ok) errors.grade = gradeRes.error;
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { name: nameRes.value, credits: creditRes.value, grade: gradeRes.value } : null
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
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { name: nameRes.value, credits: creditRes.value, grade: grade } : null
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

  function cleanCourses(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length && out.length < MAX_ITEMS; i++) {
      var item = list[i];
      if (!item || typeof item !== 'object') continue;
      var c = validateCredits(item.credits);
      var g = validateGrade(item.grade);
      if (!c.ok || !g.ok) continue;
      var n = validateName(item.name);
      out.push({ name: n.ok ? n.value : '', credits: c.value, grade: g.value });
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
      out.push({ name: n.ok ? n.value : '', credits: c.value, grade: grade });
    }
    return out;
  }

  /**
   * Chuẩn hóa dữ liệu thô (ví dụ đọc từ localStorage).
   * Trả về { courses, planned, target } hoặc null nếu đầu vào không phải object.
   * target = null nếu giá trị đã lưu không hợp lệ.
   */
  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var t = validateTarget(raw.target);
    return {
      courses: cleanCourses(raw.courses),
      planned: cleanPlanned(raw.planned),
      target: t.ok ? t.value : null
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
    normalizeState: normalizeState,
    analyze: analyze
  };
});

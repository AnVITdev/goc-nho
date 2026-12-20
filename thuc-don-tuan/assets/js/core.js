/*
 * Thực Đơn Tuần — core.js
 * Logic thuần (không phụ thuộc DOM): kiểm tra công thức/nguyên liệu,
 * ngày trong tuần (thứ 2 → chủ nhật), quy đổi lượng theo số suất và
 * cộng dồn danh sách đi chợ. Dùng được ở trình duyệt và Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ThucDonCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var NAME_MAX = 80;
  var NOTE_MAX = 200;
  var ING_NAME_MAX = 40;
  var ING_UNIT_MAX = 15;
  var ING_AMOUNT_MAX = 100000;
  var MINUTES_MIN = 1;
  var MINUTES_MAX = 1440;
  var SERVINGS_MIN = 1;
  var SERVINGS_MAX = 20;
  var INGREDIENTS_MAX = 40;

  var WEEKDAY_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

  var MESSAGES = {
    nameRequired: 'Nhập tên món ăn.',
    nameTooLong: 'Tên món tối đa 80 ký tự.',
    minutesInvalid: 'Thời gian nấu phải từ 1 đến 1440 phút.',
    servingsInvalid: 'Số suất phải là số nguyên từ 1 đến 20.',
    noteTooLong: 'Ghi chú tối đa 200 ký tự.',
    ingredientsRequired: 'Nhập ít nhất một nguyên liệu, mỗi dòng một nguyên liệu theo mẫu: Tên nguyên liệu | lượng | đơn vị.',
    ingredientsTooMany: 'Tối đa 40 nguyên liệu cho một món.',
    ingredientLineInvalid: 'Dòng nguyên liệu chưa đúng mẫu “Tên nguyên liệu | lượng | đơn vị” (ví dụ: Thịt gà | 500 | g).',
    ingredientNameTooLong: 'Tên nguyên liệu tối đa 40 ký tự.',
    ingredientAmountInvalid: 'Lượng nguyên liệu phải lớn hơn 0 và không quá 100000.',
    ingredientUnitTooLong: 'Đơn vị tối đa 15 ký tự.',
    dateInvalid: 'Ngày chưa hợp lệ.',
    planServingsInvalid: 'Số suất cho bữa này phải từ 1 đến 20.',
    recipeRequired: 'Hãy chọn một món trong kho công thức.'
  };

  /* ---------- Ngày tháng ---------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m) {
    var D = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return D[m - 1] || 0;
  }

  function parseDay(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    return { y: y, m: mo, d: d };
  }

  function isValidDay(str) { return parseDay(str) !== null; }
  function formatDay(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }

  function toSerial(dayStr) {
    var p = parseDay(dayStr);
    if (!p) return NaN;
    return Date.UTC(p.y, p.m - 1, p.d) / 86400000;
  }

  function fromSerial(serial) {
    var dt = new Date(serial * 86400000);
    return formatDay(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  function addDays(dayStr, n) {
    var s = toSerial(dayStr);
    if (!isFinite(s)) return null;
    return fromSerial(s + Math.round(Number(n) || 0));
  }

  function todayString(now) {
    var d = now instanceof Date ? now : new Date();
    return formatDay(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function displayDay(dayStr) {
    var p = parseDay(dayStr);
    if (!p) return '';
    return pad2(p.d) + '/' + pad2(p.m) + '/' + p.y;
  }

  /** Thứ 2 của tuần chứa ngày đã cho (ngày đã là thứ 2 thì giữ nguyên). */
  function mondayOf(dayStr) {
    var target = isValidDay(dayStr) ? dayStr : todayString();
    var serial = toSerial(target);
    var dow = new Date(serial * 86400000).getUTCDay(); // 0=CN .. 6=T7
    var offset = (dow + 6) % 7; // số ngày lùi về thứ 2
    return fromSerial(serial - offset);
  }

  function weekDays(mondayStr) {
    var mon = mondayOf(mondayStr);
    var out = [];
    for (var i = 0; i < 7; i++) out.push(addDays(mon, i));
    return out;
  }

  function shiftWeek(mondayStr, deltaWeeks) {
    var mon = mondayOf(mondayStr);
    return addDays(mon, 7 * Math.round(Number(deltaWeeks) || 0));
  }

  function inWeek(dayStr, mondayStr) {
    if (!isValidDay(dayStr)) return false;
    var mon = mondayOf(mondayStr);
    return dayStr >= mon && dayStr <= addDays(mon, 6);
  }

  function weekLabel(mondayStr) {
    var mon = mondayOf(mondayStr);
    var sun = addDays(mon, 6);
    return displayDay(mon) + ' – ' + displayDay(sun);
  }

  /* ---------- Số lượng nguyên liệu ---------- */

  function round2(n) {
    var v = Number(n);
    if (!isFinite(v)) return 0;
    var shifted = Number(v + 'e2');
    if (!isFinite(shifted)) return Math.round(v * 100) / 100;
    return Number(Math.round(shifted) + 'e-2');
  }

  function parseAmountNumber(value) {
    if (typeof value === 'number') return isFinite(value) ? value : NaN;
    if (typeof value !== 'string') return NaN;
    var raw = value.trim().replace(/\s+/g, '').replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(raw)) return NaN;
    return Number(raw);
  }

  function formatAmount(n) {
    var v = round2(n);
    var s = String(v);
    if (s.indexOf('.') !== -1) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s.replace('.', ',');
  }

  function scaleAmount(amount, baseServings, targetServings) {
    var base = Number(baseServings);
    var target = Number(targetServings);
    if (!isFinite(base) || base <= 0 || !isFinite(target) || target <= 0) return 0;
    return round2((Number(amount) || 0) * (target / base));
  }

  /**
   * Phân tích khối nguyên liệu dạng mỗi dòng một nguyên liệu:
   *   Tên nguyên liệu | lượng | đơn vị
   * (đơn vị tùy chọn; lượng chấp nhận dấu chấm hoặc dấu phẩy thập phân).
   */
  function parseIngredientLines(text) {
    var rawLines = typeof text === 'string' ? text.split(/\r?\n/) : (Array.isArray(text) ? text : []);
    var lines = [];
    rawLines.forEach(function (l) {
      var t = String(l).trim();
      if (t) lines.push(t);
    });
    if (!lines.length) return { ok: false, error: MESSAGES.ingredientsRequired, value: null };
    if (lines.length > INGREDIENTS_MAX) return { ok: false, error: MESSAGES.ingredientsTooMany, value: null };

    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var parts = lines[i].split('|').map(function (p) { return p.trim(); });
      if (parts.length < 2 || parts.length > 3 || !parts[0] || parts[1] === '') {
        return { ok: false, error: MESSAGES.ingredientLineInvalid + ' (dòng ' + (i + 1) + ')', value: null };
      }
      if (parts[0].length > ING_NAME_MAX) {
        return { ok: false, error: MESSAGES.ingredientNameTooLong + ' (dòng ' + (i + 1) + ')', value: null };
      }
      var amount = parseAmountNumber(parts[1]);
      if (!isFinite(amount) || amount <= 0 || amount > ING_AMOUNT_MAX) {
        return { ok: false, error: MESSAGES.ingredientAmountInvalid + ' (dòng ' + (i + 1) + ')', value: null };
      }
      var unit = parts.length === 3 ? parts[2] : '';
      if (unit.length > ING_UNIT_MAX) {
        return { ok: false, error: MESSAGES.ingredientUnitTooLong + ' (dòng ' + (i + 1) + ')', value: null };
      }
      out.push({ name: parts[0], amount: round2(amount), unit: unit });
    }
    return { ok: true, error: '', value: out };
  }

  function ingredientsToText(ingredients) {
    return (ingredients || []).map(function (ing) {
      var line = ing.name + ' | ' + formatAmount(ing.amount);
      if (ing.unit) line += ' | ' + ing.unit;
      return line;
    }).join('\n');
  }

  function parseBoundedInt(value, min, max) {
    var raw = typeof value === 'string' ? value.trim() : value;
    if (raw === '' || raw === undefined || raw === null) return null;
    if (typeof raw === 'string' && !/^\d+$/.test(raw)) return null;
    var n = Number(raw);
    if (!isFinite(n) || Math.floor(n) !== n || n < min || n > max) return null;
    return n;
  }

  /* ---------- Kiểm tra công thức & kế hoạch ---------- */

  function cleanIngredient(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length > ING_NAME_MAX) return null;
    var amount = parseAmountNumber(raw.amount);
    if (!isFinite(amount) || amount <= 0 || amount > ING_AMOUNT_MAX) return null;
    var unit = typeof raw.unit === 'string' ? raw.unit.trim() : '';
    if (unit.length > ING_UNIT_MAX) unit = unit.slice(0, ING_UNIT_MAX);
    return { name: name, amount: round2(amount), unit: unit };
  }

  function validateRecipe(input) {
    input = input || {};
    var errors = {};
    var name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) errors.name = MESSAGES.nameRequired;
    else if (name.length > NAME_MAX) errors.name = MESSAGES.nameTooLong;

    var minutes = parseBoundedInt(input.minutes, MINUTES_MIN, MINUTES_MAX);
    if (minutes === null) errors.minutes = MESSAGES.minutesInvalid;

    var servings = parseBoundedInt(input.servings, SERVINGS_MIN, SERVINGS_MAX);
    if (servings === null) errors.servings = MESSAGES.servingsInvalid;

    var note = typeof input.note === 'string' ? input.note.trim() : '';
    if (note.length > NOTE_MAX) errors.note = MESSAGES.noteTooLong;

    var parsed;
    if (Array.isArray(input.ingredients)) {
      var cleaned = [];
      var bad = false;
      input.ingredients.forEach(function (raw) {
        var c = cleanIngredient(raw);
        if (!c) bad = true; else cleaned.push(c);
      });
      if (bad || !cleaned.length) {
        errors.ingredients = MESSAGES.ingredientLineInvalid;
        parsed = null;
      } else if (cleaned.length > INGREDIENTS_MAX) {
        errors.ingredients = MESSAGES.ingredientsTooMany;
        parsed = null;
      } else {
        parsed = cleaned;
      }
    } else {
      var pres = parseIngredientLines(input.ingredientsText !== undefined ? input.ingredientsText : input.ingredients);
      if (!pres.ok) errors.ingredients = pres.error;
      else parsed = pres.value;
    }

    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { name: name, minutes: minutes, servings: servings, note: note, ingredients: parsed } : null
    };
  }

  function validatePlanEntry(input) {
    input = input || {};
    var errors = {};
    var date = typeof input.date === 'string' ? input.date.trim() : '';
    if (!isValidDay(date)) errors.date = MESSAGES.dateInvalid;
    var servings = parseBoundedInt(input.servings, SERVINGS_MIN, SERVINGS_MAX);
    if (servings === null) errors.servings = MESSAGES.planServingsInvalid;
    var recipeId = typeof input.recipeId === 'string' ? input.recipeId.trim() : '';
    if (!recipeId) errors.recipeId = MESSAGES.recipeRequired;
    var ok = Object.keys(errors).length === 0;
    return { ok: ok, errors: errors, value: ok ? { date: date, recipeId: recipeId, servings: servings } : null };
  }

  function cleanRecipe(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var res = validateRecipe({
      name: raw.name,
      minutes: raw.minutes,
      servings: raw.servings,
      note: raw.note,
      ingredients: raw.ingredients
    });
    if (!res.ok) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      name: res.value.name,
      minutes: res.value.minutes,
      servings: res.value.servings,
      note: res.value.note,
      ingredients: res.value.ingredients
    };
  }

  function cleanPlanEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var res = validatePlanEntry(raw);
    if (!res.ok) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      date: res.value.date,
      recipeId: res.value.recipeId,
      servings: res.value.servings
    };
  }

  function cleanBought(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (k) {
      if (typeof k === 'string' && k.length <= 200 && raw[k] === true) out[k] = true;
    });
    return out;
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var recipes = [];
    if (Array.isArray(raw.recipes)) {
      raw.recipes.forEach(function (r) { var c = cleanRecipe(r); if (c) recipes.push(c); });
    }
    var ids = {};
    recipes.forEach(function (r) { if (r.id) ids[r.id] = true; });
    var plan = [];
    if (Array.isArray(raw.plan)) {
      raw.plan.forEach(function (p) {
        var c = cleanPlanEntry(p);
        if (c && ids[c.recipeId]) plan.push(c);
      });
    }
    return {
      recipes: recipes,
      plan: plan,
      bought: cleanBought(raw.bought),
      viewedMonday: isValidDay(raw.viewedMonday) ? mondayOf(raw.viewedMonday) : null
    };
  }

  /* ---------- Danh sách đi chợ ---------- */

  function ingredientKey(name, unit) {
    return String(name || '').trim().toLowerCase() + '|' + String(unit || '').trim().toLowerCase();
  }

  /**
   * Cộng dồn nguyên liệu đã quy đổi từ các món trong kế hoạch.
   * entries: [{date, recipeId, servings}], recipes: mảng công thức.
   * Trùng nguyên liệu (không phân biệt hoa thường, cùng đơn vị) được cộng một dòng.
   */
  function aggregateShopping(planEntries, recipes) {
    var byId = {};
    (recipes || []).forEach(function (r) { if (r && r.id) byId[r.id] = r; });
    var map = {};
    var order = [];
    (planEntries || []).forEach(function (entry) {
      var recipe = byId[entry.recipeId];
      if (!recipe) return;
      (recipe.ingredients || []).forEach(function (ing) {
        var key = ingredientKey(ing.name, ing.unit);
        var scaled = scaleAmount(ing.amount, recipe.servings, entry.servings);
        if (!map[key]) {
          map[key] = { key: key, name: ing.name, unit: ing.unit || '', amount: 0, entries: 0 };
          order.push(key);
        }
        map[key].amount = round2(map[key].amount + scaled);
        map[key].entries += 1;
      });
    });
    return order.map(function (k) { return map[k]; }).sort(function (a, b) {
      return a.name.localeCompare(b.name, 'vi') || a.unit.localeCompare(b.unit, 'vi');
    });
  }

  function boughtKey(mondayStr, ingKey) {
    return mondayOf(mondayStr) + '|' + ingKey;
  }

  return {
    VERSION: '1.0.0',
    NAME_MAX: NAME_MAX,
    NOTE_MAX: NOTE_MAX,
    ING_NAME_MAX: ING_NAME_MAX,
    ING_UNIT_MAX: ING_UNIT_MAX,
    SERVINGS_MIN: SERVINGS_MIN,
    SERVINGS_MAX: SERVINGS_MAX,
    WEEKDAY_LABELS: WEEKDAY_LABELS,
    MESSAGES: MESSAGES,
    todayString: todayString,
    addDays: addDays,
    displayDay: displayDay,
    isValidDay: isValidDay,
    mondayOf: mondayOf,
    weekDays: weekDays,
    shiftWeek: shiftWeek,
    inWeek: inWeek,
    weekLabel: weekLabel,
    round2: round2,
    parseAmountNumber: parseAmountNumber,
    formatAmount: formatAmount,
    scaleAmount: scaleAmount,
    parseIngredientLines: parseIngredientLines,
    ingredientsToText: ingredientsToText,
    validateRecipe: validateRecipe,
    validatePlanEntry: validatePlanEntry,
    normalizeState: normalizeState,
    ingredientKey: ingredientKey,
    aggregateShopping: aggregateShopping,
    boughtKey: boughtKey
  };
});

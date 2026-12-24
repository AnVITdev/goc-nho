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

  var UNIT_ALIASES = {
    g: { dimension: 'mass', factor: 1, base: 'g' },
    gam: { dimension: 'mass', factor: 1, base: 'g' },
    gram: { dimension: 'mass', factor: 1, base: 'g' },
    kg: { dimension: 'mass', factor: 1000, base: 'g' },
    kilogam: { dimension: 'mass', factor: 1000, base: 'g' },
    ki: { dimension: 'mass', factor: 1000, base: 'g' },
    lang: { dimension: 'mass', factor: 100, base: 'g' },
    'lạng': { dimension: 'mass', factor: 100, base: 'g' },
    ml: { dimension: 'volume', factor: 1, base: 'ml' },
    mililit: { dimension: 'volume', factor: 1, base: 'ml' },
    l: { dimension: 'volume', factor: 1000, base: 'ml' },
    lit: { dimension: 'volume', factor: 1000, base: 'ml' },
    'lít': { dimension: 'volume', factor: 1000, base: 'ml' },
    'qua': { dimension: 'count', factor: 1, base: 'quả' },
    'quả': { dimension: 'count', factor: 1, base: 'quả' },
    'cai': { dimension: 'count', factor: 1, base: 'quả' },
    'cái': { dimension: 'count', factor: 1, base: 'quả' },
    'trai': { dimension: 'count', factor: 1, base: 'quả' },
    'trái': { dimension: 'count', factor: 1, base: 'quả' }
  };

  function foldUnitText(s) {
    return String(s === undefined || s === null ? '' : s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .trim();
  }

  /**
   * Chuẩn hóa đơn vị: quy về đơn vị gốc theo chiều đo (g cho khối lượng,
   * ml cho thể tích). Không bao giờ quy đổi thể tích thành khối lượng.
   */
  function normalizeUnit(unit) {
    var raw = typeof unit === 'string' ? unit.trim() : '';
    if (!raw) return { unit: '', dimension: 'other', factor: 1, base: '' };
    var folded = foldUnitText(raw);
    var spec = UNIT_ALIASES[folded] || UNIT_ALIASES[raw.toLowerCase()];
    if (spec) return { unit: spec.base, dimension: spec.dimension, factor: spec.factor, base: spec.base };
    return { unit: raw, dimension: 'other', factor: 1, base: raw };
  }

  function convertAmount(amount, unit) {
    var spec = normalizeUnit(unit);
    return {
      amount: round2(Number(amount) * spec.factor),
      unit: spec.base,
      dimension: spec.dimension,
      factor: spec.factor
    };
  }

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

  function cleanDeductions(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.slice(0, 100).forEach(function (d) {
      if (!d || typeof d !== 'object') return;
      var amount = Number(d.amount);
      if (!isFinite(amount) || amount <= 0) return;
      out.push({
        pantryId: typeof d.pantryId === 'string' ? d.pantryId : '',
        name: typeof d.name === 'string' ? d.name : '',
        unit: typeof d.unit === 'string' ? d.unit : '',
        amount: round2(amount)
      });
    });
    return out;
  }

  function cleanPlanEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var res = validatePlanEntry(raw);
    if (!res.ok) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      date: res.value.date,
      recipeId: res.value.recipeId,
      servings: res.value.servings,
      cooked: raw.cooked === true,
      deductions: cleanDeductions(raw.deductions),
      cookNote: typeof raw.cookNote === 'string' ? raw.cookNote.slice(0, 200) : ''
    };
  }

  function cleanBought(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (k) {
      if (typeof k !== 'string' || k.length > 200 || raw[k] !== true) return;
      out[k] = true;
      // Chuyển khóa cũ (đơn vị kg/lít...) sang khóa đơn vị gốc khi đọc được.
      var firstBar = k.indexOf('|');
      if (firstBar > 0) {
        var monday = k.slice(0, firstBar);
        var rest = k.slice(firstBar + 1);
        var lastBar = rest.lastIndexOf('|');
        if (isValidDay(monday) && lastBar > 0) {
          var ingName = rest.slice(0, lastBar);
          var ingUnit = rest.slice(lastBar + 1);
          var migrated = boughtKey(monday, ingredientKey(ingName, ingUnit));
          if (migrated && migrated !== k) out[migrated] = true;
        }
      }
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
      viewedMonday: isValidDay(raw.viewedMonday) ? mondayOf(raw.viewedMonday) : null,
      pantry: cleanPantry(raw.pantry),
      priceBook: cleanPriceBook(raw.priceBook),
      menuTemplates: cleanMenuTemplates(raw.menuTemplates),
      storeAreas: cleanStoreAreas(raw.storeAreas),
      checkouts: cleanCheckouts(raw.checkouts),
      expenseDrafts: cleanExpenseDrafts(raw.expenseDrafts)
    };
  }

  /* ---------- Danh sách đi chợ ---------- */

  function ingredientKey(name, unit) {
    var spec = normalizeUnit(unit);
    return String(name || '').trim().toLowerCase() + '|' + spec.base.toLowerCase();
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
        var converted = convertAmount(scaled, ing.unit);
        if (!map[key]) {
          map[key] = {
            key: key, name: ing.name, unit: converted.unit,
            dimension: converted.dimension, amount: 0, entries: 0
          };
          order.push(key);
        }
        map[key].amount = round2(map[key].amount + converted.amount);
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

  /* ---------- Kho nguyên liệu, giá, mẫu thực đơn, chốt mua, đã nấu ---------- */

  function cleanPantryItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length > ING_NAME_MAX) return null;
    var amount = Number(raw.amount);
    if (!isFinite(amount) || amount <= 0) return null;
    var spec = normalizeUnit(raw.unit);
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      name: name,
      amount: round2(amount * spec.factor),
      unit: spec.base,
      dimension: spec.dimension,
      expiresDay: isValidDay(raw.expiresDay) ? raw.expiresDay : null,
      createdDay: isValidDay(raw.createdDay) ? raw.createdDay : null
    };
  }

  function cleanPantry(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 500).forEach(function (raw) {
      var item = cleanPantryItem(raw);
      if (!item) return;
      if (item.id && seen[item.id]) return;
      if (item.id) seen[item.id] = true;
      out.push(item);
    });
    return out;
  }

  function validatePantryInput(input) {
    input = input || {};
    var errors = {};
    var name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) errors.name = MESSAGES.nameRequired;
    else if (name.length > ING_NAME_MAX) errors.name = MESSAGES.ingredientNameTooLong;
    var amount = parseAmountNumber(input.amount);
    if (!isFinite(amount) || amount <= 0 || amount > ING_AMOUNT_MAX) {
      errors.amount = MESSAGES.ingredientAmountInvalid;
    }
    var unit = typeof input.unit === 'string' ? input.unit.trim() : '';
    if (unit.length > ING_UNIT_MAX) errors.unit = MESSAGES.ingredientUnitTooLong;
    var expiresDay = null;
    if (input.expiresDay) {
      if (!isValidDay(input.expiresDay)) errors.expiresDay = MESSAGES.dateInvalid;
      else expiresDay = input.expiresDay;
    }
    var ok = Object.keys(errors).length === 0;
    var converted = ok ? convertAmount(amount, unit) : null;
    return {
      ok: ok,
      errors: errors,
      value: ok ? {
        name: name, amount: converted.amount, unit: converted.unit,
        dimension: converted.dimension, expiresDay: expiresDay
      } : null
    };
  }

  function isExpired(item, today) {
    return !!(item && item.expiresDay && today && item.expiresDay < today);
  }

  function availableByIngredient(pantry, today) {
    var todayStr = isValidDay(today) ? today : todayString();
    var map = {};
    (Array.isArray(pantry) ? pantry : []).forEach(function (item) {
      if (!item || !(item.amount > 0) || isExpired(item, todayStr)) return;
      var key = ingredientKey(item.name, item.unit);
      if (!map[key]) {
        map[key] = { key: key, name: item.name, unit: item.unit, dimension: item.dimension, amount: 0 };
      }
      map[key].amount = round2(map[key].amount + item.amount);
    });
    return map;
  }

  function pantryWarnings(pantry, today, daysAhead) {
    var todayStr = isValidDay(today) ? today : todayString();
    var limit = addDays(todayStr, isFinite(Number(daysAhead)) ? Number(daysAhead) : 7);
    var expired = [];
    var expiringSoon = [];
    (Array.isArray(pantry) ? pantry : []).forEach(function (item) {
      if (!item.expiresDay) return;
      if (item.expiresDay < todayStr) expired.push(item);
      else if (item.expiresDay <= limit) expiringSoon.push(item);
    });
    return { expired: expired, expiringSoon: expiringSoon };
  }

  function suggestRecipes(recipes, pantry, today) {
    var available = availableByIngredient(pantry, today);
    var rows = (Array.isArray(recipes) ? recipes : []).map(function (recipe) {
      var missing = [];
      var have = 0;
      (recipe.ingredients || []).forEach(function (ing) {
        var required = convertAmount(ing.amount, ing.unit);
        var key = ingredientKey(ing.name, ing.unit);
        var stock = available[key] ? available[key].amount : 0;
        if (stock >= required.amount - 1e-9) {
          have += 1;
        } else {
          missing.push({
            name: ing.name, unit: required.unit,
            need: round2(required.amount - stock), required: required.amount, available: stock
          });
        }
      });
      return {
        recipeId: recipe.id,
        name: recipe.name,
        minutes: recipe.minutes,
        have: have,
        total: (recipe.ingredients || []).length,
        missing: missing
      };
    });
    rows.sort(function (a, b) {
      if (a.missing.length !== b.missing.length) return a.missing.length - b.missing.length;
      return a.name.localeCompare(b.name, 'vi');
    });
    return rows;
  }

  function filterRecipes(recipes, filter) {
    filter = filter || {};
    var q = foldUnitText(filter.query || '');
    var maxMinutes = Number(filter.maxMinutes);
    var excludes = (Array.isArray(filter.excludeIngredients) ? filter.excludeIngredients : [])
      .map(function (s) { return foldUnitText(s); })
      .filter(Boolean);
    return (Array.isArray(recipes) ? recipes : []).filter(function (recipe) {
      if (isFinite(maxMinutes) && maxMinutes > 0 && recipe.minutes > maxMinutes) return false;
      if (q) {
        var hay = foldUnitText(recipe.name + ' ' + (recipe.ingredients || []).map(function (i) { return i.name; }).join(' '));
        if (hay.indexOf(q) === -1) return false;
      }
      if (excludes.length) {
        var names = (recipe.ingredients || []).map(function (i) { return foldUnitText(i.name); }).join(' ');
        for (var i = 0; i < excludes.length; i++) {
          if (names.indexOf(excludes[i]) !== -1) return false;
        }
      }
      return true;
    });
  }

  function shoppingMinusPantry(shoppingItems, pantry, today) {
    var available = availableByIngredient(pantry, today);
    return (Array.isArray(shoppingItems) ? shoppingItems : []).map(function (item) {
      var stock = available[item.key] ? available[item.key].amount : 0;
      var need = round2(Math.max(0, item.amount - stock));
      return {
        key: item.key, name: item.name, unit: item.unit, dimension: item.dimension,
        amount: item.amount, available: stock, need: need, entries: item.entries
      };
    }).filter(function (item) { return item.need > 0; });
  }

  function cleanPriceEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length > ING_NAME_MAX) return null;
    var price = Number(raw.pricePerUnit);
    if (!isFinite(price) || price < 0) return null;
    var spec = normalizeUnit(raw.unit);
    var key = ingredientKey(name, raw.unit);
    var at = Number(raw.updatedAt);
    return {
      key: key,
      name: name,
      unit: spec.base,
      dimension: spec.dimension,
      pricePerUnit: Math.round(price),
      updatedAt: isFinite(at) && at > 0 ? at : 0
    };
  }

  function cleanPriceBook(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 200).forEach(function (raw) {
      var e = cleanPriceEntry(raw);
      if (!e || seen[e.key]) return;
      seen[e.key] = true;
      out.push(e);
    });
    return out;
  }

  function normalizePriceInput(input) {
    input = input || {};
    var errors = {};
    var name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) errors.name = 'Hãy nhập tên nguyên liệu để lưu giá.';
    else if (name.length > ING_NAME_MAX) errors.name = MESSAGES.ingredientNameTooLong;
    var price = Number(String(input.price === undefined ? '' : input.price).replace(/[.,\s]/g, ''));
    if (!isFinite(price) || price <= 0 || Math.floor(price) !== price || price > MAX_AMOUNT_INT()) {
      errors.price = 'Giá phải là số nguyên dương (đồng).';
    }
    function MAX_AMOUNT_INT() { return 999999999999; }
    var unit = typeof input.unit === 'string' ? input.unit.trim() : '';
    if (unit.length > ING_UNIT_MAX) errors.unit = MESSAGES.ingredientUnitTooLong;
    var ok = Object.keys(errors).length === 0;
    if (!ok) return { ok: false, errors: errors, value: null };
    var spec = normalizeUnit(unit);
    return {
      ok: true,
      errors: {},
      value: {
        key: ingredientKey(name, unit),
        name: name,
        unit: spec.base,
        dimension: spec.dimension,
        pricePerUnit: Math.round(price / spec.factor)
      }
    };
  }

  function upsertPrice(book, entry, updatedAt) {
    var out = cleanPriceBook(book);
    var clean = cleanPriceEntry(Object.assign({}, entry, { updatedAt: updatedAt }));
    if (!clean) return out;
    var replaced = false;
    out = out.map(function (e) {
      if (e.key === clean.key) {
        replaced = true;
        return clean;
      }
      return e;
    });
    if (!replaced) out.push(clean);
    return out.slice(0, 200);
  }

  function estimateMealCost(planEntries, recipes, priceBook) {
    var prices = {};
    cleanPriceBook(priceBook).forEach(function (e) { prices[e.key] = e; });
    var shopping = aggregateShopping(planEntries, recipes);
    var lines = shopping.map(function (item) {
      var price = prices[item.key] || null;
      return {
        key: item.key,
        name: item.name,
        unit: item.unit,
        amount: item.amount,
        pricePerUnit: price ? price.pricePerUnit : null,
        cost: price ? Math.round(item.amount * price.pricePerUnit) : null
      };
    });
    var totalKnown = lines.reduce(function (s, l) { return s + (l.cost || 0); }, 0);
    var unknownCount = lines.filter(function (l) { return l.cost === null; }).length;
    return { lines: lines, totalKnown: totalKnown, unknownCount: unknownCount };
  }

  function cleanMenuTemplate(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length > 80) return null;
    var days = [];
    if (Array.isArray(raw.days)) {
      raw.days.slice(0, 30).forEach(function (d) {
        if (!d || typeof d !== 'object') return;
        var offset = Number(d.offset);
        if (!isFinite(offset) || Math.floor(offset) !== offset || offset < 0 || offset > 6) return;
        var recipeId = typeof d.recipeId === 'string' ? d.recipeId.trim() : '';
        if (!recipeId) return;
        var servings = parseBoundedInt(d.servings, SERVINGS_MIN, SERVINGS_MAX);
        days.push({ offset: offset, recipeId: recipeId, servings: servings === null ? 2 : servings });
      });
    }
    if (!days.length) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      name: name,
      days: days
    };
  }

  function cleanMenuTemplates(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 50).forEach(function (raw) {
      var t = cleanMenuTemplate(raw);
      if (!t) return;
      if (t.id && seen[t.id]) return;
      if (t.id) seen[t.id] = true;
      out.push(t);
    });
    return out;
  }

  function validateMenuTemplate(input) {
    input = input || {};
    var errors = {};
    var name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) errors.name = 'Hãy nhập tên mẫu thực đơn.';
    else if (name.length > 80) errors.name = 'Tên mẫu thực đơn tối đa 80 ký tự.';
    var days = [];
    (Array.isArray(input.days) ? input.days : []).forEach(function (d) {
      if (!d) return;
      var recipeId = typeof d.recipeId === 'string' ? d.recipeId.trim() : '';
      if (!recipeId) return;
      var offset = Number(d.offset);
      if (!isFinite(offset) || Math.floor(offset) !== offset || offset < 0 || offset > 6) return;
      var servings = parseBoundedInt(d.servings, SERVINGS_MIN, SERVINGS_MAX);
      days.push({ offset: offset, recipeId: recipeId, servings: servings === null ? 2 : servings });
    });
    if (!days.length) errors.days = 'Mẫu thực đơn cần ít nhất một món trong tuần.';
    var ok = Object.keys(errors).length === 0;
    return { ok: ok, errors: errors, value: ok ? { name: name, days: days } : null };
  }

  function applyMenuTemplate(template, startMonday, weeksCount, existingPlan, recipes) {
    var start = mondayOf(startMonday);
    var weeks = Number(weeksCount);
    if (!template || !start || !isFinite(weeks) || Math.floor(weeks) !== weeks || weeks < 1 || weeks > 8) return [];
    var recipeIds = null;
    if (Array.isArray(recipes)) {
      recipeIds = {};
      recipes.forEach(function (r) { if (r && r.id) recipeIds[r.id] = true; });
    }
    var existing = {};
    (Array.isArray(existingPlan) ? existingPlan : []).forEach(function (e) {
      existing[e.date + '|' + e.recipeId] = true;
    });
    var out = [];
    for (var w = 0; w < weeks; w++) {
      (template.days || []).forEach(function (d) {
        if (recipeIds && !recipeIds[d.recipeId]) return;
        var date = addDays(start, w * 7 + d.offset);
        var key = date + '|' + d.recipeId;
        if (existing[key]) return;
        existing[key] = true;
        out.push({ date: date, recipeId: d.recipeId, servings: d.servings });
      });
    }
    return out;
  }

  function cleanStoreAreas(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = {};
    list.slice(0, 200).forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      var ingredientName = typeof raw.ingredientName === 'string' ? raw.ingredientName.trim() : '';
      var area = typeof raw.area === 'string' ? raw.area.trim() : '';
      if (!ingredientName || ingredientName.length > ING_NAME_MAX) return;
      if (!area || area.length > 40) return;
      var key = foldUnitText(ingredientName);
      if (seen[key]) return;
      seen[key] = true;
      out.push({ ingredientName: ingredientName, area: area });
    });
    return out;
  }

  function shoppingWithAreas(shoppingItems, storeAreas) {
    var areaByName = {};
    (Array.isArray(storeAreas) ? storeAreas : []).forEach(function (a) {
      areaByName[foldUnitText(a.ingredientName)] = a.area;
    });
    var groups = {};
    var order = [];
    (Array.isArray(shoppingItems) ? shoppingItems : []).forEach(function (item) {
      var area = areaByName[foldUnitText(item.name)] || 'Chưa phân khu';
      if (!groups[area]) {
        groups[area] = { area: area, items: [] };
        order.push(area);
      }
      groups[area].items.push(item);
    });
    var out = order.map(function (a) { return groups[a]; });
    out.sort(function (a, b) {
      if (a.area === 'Chưa phân khu') return 1;
      if (b.area === 'Chưa phân khu') return -1;
      return a.area.localeCompare(b.area, 'vi');
    });
    return out;
  }

  function checkoutSignature(items) {
    return (Array.isArray(items) ? items : []).slice().sort(function (a, b) {
      return a.key < b.key ? -1 : 1;
    }).map(function (i) { return i.key + ':' + i.need; }).join(';');
  }

  function cleanCheckouts(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.slice(0, 200).forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      if (!isValidDay(raw.weekMonday)) return;
      var signature = typeof raw.signature === 'string' ? raw.signature : '';
      if (!signature) return;
      var total = Number(raw.totalAmount);
      var at = Number(raw.createdAt);
      out.push({
        id: typeof raw.id === 'string' ? raw.id : '',
        weekMonday: mondayOf(raw.weekMonday),
        signature: signature.slice(0, 500),
        totalAmount: isFinite(total) && total >= 0 ? Math.round(total) : 0,
        createdAt: isFinite(at) && at > 0 ? at : 0
      });
    });
    return out;
  }

  function cleanExpenseDrafts(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.slice(-100).forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      if (!isValidDay(raw.weekMonday)) return;
      var amount = Number(raw.amount);
      out.push({
        id: typeof raw.id === 'string' ? raw.id : '',
        weekMonday: mondayOf(raw.weekMonday),
        amount: isFinite(amount) && amount >= 0 ? Math.round(amount) : 0,
        date: isValidDay(raw.date) ? raw.date : raw.weekMonday,
        category: typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim().slice(0, 30) : 'Ăn uống',
        note: typeof raw.note === 'string' ? raw.note.slice(0, 140) : '',
        confirmedTxId: typeof raw.confirmedTxId === 'string' && raw.confirmedTxId ? raw.confirmedTxId : null,
        createdAt: isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : 0
      });
    });
    return out.slice(-100);
  }

  function deductPantry(pantry, recipe, servings, today) {
    var todayStr = isValidDay(today) ? today : todayString();
    var clones = (Array.isArray(pantry) ? pantry : []).map(function (item) {
      var copy = {};
      Object.keys(item).forEach(function (k) { copy[k] = item[k]; });
      return copy;
    });
    var byIdLocal = {};
    clones.forEach(function (item) { if (item.id) byIdLocal[item.id] = item; });
    var deductions = [];
    var deductionById = {};
    var missing = [];
    var serv = parseBoundedInt(servings, SERVINGS_MIN, SERVINGS_MAX);
    if (!recipe || serv === null) return { pantry: clones, deductions: deductions, missing: missing };
    (recipe.ingredients || []).forEach(function (ing) {
      var required = convertAmount(scaleAmount(ing.amount, recipe.servings, serv), ing.unit);
      var need = required.amount;
      var key = ingredientKey(ing.name, ing.unit);
      var candidates = clones.filter(function (item) {
        return item.amount > 0 && !isExpired(item, todayStr) && ingredientKey(item.name, item.unit) === key;
      }).sort(function (a, b) {
        var ea = a.expiresDay || '9999-12-31';
        var eb = b.expiresDay || '9999-12-31';
        if (ea !== eb) return ea < eb ? -1 : 1;
        return (a.createdDay || '') < (b.createdDay || '') ? -1 : 1;
      });
      candidates.forEach(function (batch) {
        if (need <= 0) return;
        var take = Math.min(batch.amount, need);
        batch.amount = round2(batch.amount - take);
        need = round2(need - take);
        if (deductionById[batch.id]) {
          deductionById[batch.id].amount = round2(deductionById[batch.id].amount + take);
        } else {
          var rec = { pantryId: batch.id, name: batch.name, unit: batch.unit, amount: round2(take) };
          deductionById[batch.id] = rec;
          deductions.push(rec);
        }
      });
      if (need > 0) {
        missing.push({ name: ing.name, unit: required.unit, amount: need });
      }
    });
    return { pantry: clones, deductions: deductions, missing: missing };
  }

  function restorePantry(pantry, deductions) {
    var clones = (Array.isArray(pantry) ? pantry : []).map(function (item) {
      var copy = {};
      Object.keys(item).forEach(function (k) { copy[k] = item[k]; });
      return copy;
    });
    var byIdLocal = {};
    clones.forEach(function (item) { if (item.id) byIdLocal[item.id] = item; });
    (Array.isArray(deductions) ? deductions : []).forEach(function (d) {
      var batch = byIdLocal[d.pantryId];
      if (batch) batch.amount = round2(batch.amount + Number(d.amount || 0));
    });
    return clones;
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
    boughtKey: boughtKey,
    foldUnitText: foldUnitText,
    normalizeUnit: normalizeUnit,
    convertAmount: convertAmount,
    cleanPantryItem: cleanPantryItem,
    cleanPantry: cleanPantry,
    validatePantryInput: validatePantryInput,
    availableByIngredient: availableByIngredient,
    pantryWarnings: pantryWarnings,
    suggestRecipes: suggestRecipes,
    filterRecipes: filterRecipes,
    shoppingMinusPantry: shoppingMinusPantry,
    cleanPriceEntry: cleanPriceEntry,
    cleanPriceBook: cleanPriceBook,
    normalizePriceInput: normalizePriceInput,
    upsertPrice: upsertPrice,
    estimateMealCost: estimateMealCost,
    cleanMenuTemplate: cleanMenuTemplate,
    cleanMenuTemplates: cleanMenuTemplates,
    validateMenuTemplate: validateMenuTemplate,
    applyMenuTemplate: applyMenuTemplate,
    cleanStoreAreas: cleanStoreAreas,
    shoppingWithAreas: shoppingWithAreas,
    checkoutSignature: checkoutSignature,
    cleanCheckouts: cleanCheckouts,
    cleanExpenseDrafts: cleanExpenseDrafts,
    deductPantry: deductPantry,
    restorePantry: restorePantry
  };
});

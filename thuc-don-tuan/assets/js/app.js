/*
 * Thực Đơn Tuần — app.js
 * Kế hoạch tuần, kho công thức và danh sách đi chợ cộng dồn.
 * Phép tính nằm ở core.js (window.ThucDonCore).
 */
(function () {
  'use strict';

  var core = window.ThucDonCore;
  if (!core) return;

  var STORAGE_KEY = 'thuc-don-tuan/v1';

  var TRASH_SVG =
    '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">' +
    '<path d="M4 6h12M8 6V4.5h4V6m-6.5 0 .7 9.5h7.6l.7-9.5M8.5 9v4M11.5 9v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

  var state = null;
  var ui = {};
  var editingRecipeId = null;
  var idSeq = 0;
  var announceTimer = null;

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
    return 'r' + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function announce(message) {
    if (!ui.srStatus) return;
    window.clearTimeout(announceTimer);
    ui.srStatus.textContent = '';
    announceTimer = window.setTimeout(function () { ui.srStatus.textContent = message; }, 30);
  }

  function findRecipe(id) {
    for (var i = 0; i < state.recipes.length; i++) if (state.recipes[i].id === id) return state.recipes[i];
    return null;
  }

  function formatAmountUnit(amount, unit) {
    return core.formatAmount(amount) + (unit ? ' ' + unit : '');
  }

  /* ---------- Trạng thái & lưu trữ ---------- */

  function sampleState() {
    var today = todayNow();
    var monday = core.mondayOf(today);
    var pho = {
      id: makeId(), name: 'Phở gà', minutes: 45, servings: 4, note: 'Thêm quế hồi khi ninh nước dùng',
      ingredients: [
        { name: 'Gà', amount: 800, unit: 'g' },
        { name: 'Bánh phở', amount: 600, unit: 'g' },
        { name: 'Hành lá', amount: 80, unit: 'g' },
        { name: 'Gừng tươi', amount: 40, unit: 'g' }
      ]
    };
    var comTam = {
      id: makeId(), name: 'Cơm tấm sườn nướng', minutes: 60, servings: 2, note: '',
      ingredients: [
        { name: 'Sườn heo', amount: 500, unit: 'g' },
        { name: 'Gạo tấm', amount: 300, unit: 'g' },
        { name: 'Đồ chua', amount: 200, unit: 'g' },
        { name: 'Nước mắm', amount: 30, unit: 'ml' }
      ]
    };
    var canhChua = {
      id: makeId(), name: 'Canh chua cá basa', minutes: 35, servings: 3, note: '',
      ingredients: [
        { name: 'Cá basa', amount: 600, unit: 'g' },
        { name: 'Thơm', amount: 200, unit: 'g' },
        { name: 'Cà chua', amount: 200, unit: 'g' },
        { name: 'Đậu bắp', amount: 200, unit: 'g' },
        { name: 'Giá đỗ', amount: 150, unit: 'g' }
      ]
    };
    var miXao = {
      id: makeId(), name: 'Mì xào bò', minutes: 20, servings: 2, note: 'Xào lửa lớn, không xào quá tay',
      ingredients: [
        { name: 'Mì trứng', amount: 300, unit: 'g' },
        { name: 'Thịt bò', amount: 300, unit: 'g' },
        { name: 'Cải thìa', amount: 250, unit: 'g' },
        { name: 'Hành tây', amount: 100, unit: 'g' }
      ]
    };
    return {
      recipes: [pho, comTam, canhChua, miXao],
      plan: [
        { id: makeId(), date: monday, recipeId: pho.id, servings: 4 },
        { id: makeId(), date: core.addDays(monday, 2), recipeId: canhChua.id, servings: 3 },
        { id: makeId(), date: core.addDays(monday, 4), recipeId: miXao.id, servings: 4 }
      ],
      bought: {},
      viewedMonday: monday,
      isSample: true
    };
  }

  function emptyState() {
    return { recipes: [], plan: [], bought: {}, viewedMonday: core.mondayOf(todayNow()), isSample: false };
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
          recipes: normalizeIds(norm.recipes),
          plan: normalizeIds(norm.plan),
          bought: norm.bought,
          viewedMonday: norm.viewedMonday || core.mondayOf(todayNow()),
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
        recipes: state.recipes,
        plan: state.plan,
        bought: state.bought,
        viewedMonday: state.viewedMonday,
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

  /* ---------- Kế hoạch tuần ---------- */

  function entriesOn(date) {
    return state.plan.filter(function (p) { return p.date === date; });
  }

  function renderWeekNav() {
    ui.weekTitle.textContent = 'Tuần ' + core.weekLabel(state.viewedMonday);
    ui.btnCurrentWeek.hidden = state.viewedMonday === core.mondayOf(todayNow());
  }

  function buildDayForm(date, label) {
    var form = el('form', 'day-add');
    form.dataset.date = date;
    form.setAttribute('aria-label', 'Thêm món cho ' + label);

    var select = el('select', 'day-add__select');
    select.setAttribute('aria-label', 'Chọn món cho ' + label);
    state.recipes.forEach(function (r) {
      var o = el('option', '', r.name);
      o.value = r.id;
      select.appendChild(o);
    });

    var servingsInput = el('input', 'day-add__servings');
    servingsInput.type = 'number';
    servingsInput.min = '1';
    servingsInput.max = '20';
    servingsInput.step = '1';
    servingsInput.inputMode = 'numeric';
    servingsInput.value = state.recipes.length ? String(state.recipes[0].servings) : '2';
    servingsInput.setAttribute('aria-label', 'Số suất cho ' + label);

    var btn = el('button', 'btn btn--primary btn--tiny', 'Thêm');
    btn.type = 'submit';
    btn.setAttribute('aria-label', 'Thêm món vào ' + label);

    form.appendChild(select);
    form.appendChild(servingsInput);
    form.appendChild(btn);
    return form;
  }

  function renderPlanner() {
    renderWeekNav();
    var wrap = ui.weekDays;
    wrap.textContent = '';
    var days = core.weekDays(state.viewedMonday);
    var today = todayNow();

    days.forEach(function (date, idx) {
      var label = core.WEEKDAY_LABELS[idx] + ' ' + core.displayDay(date).slice(0, 5);
      var row = el('div', 'day-row' + (date === today ? ' is-today' : ''));

      var head = el('div', 'day-row__head');
      head.appendChild(el('span', 'day-row__label', label));
      if (date === today) head.appendChild(el('span', 'badge badge--today', 'Hôm nay'));
      row.appendChild(head);

      var entries = entriesOn(date);
      if (entries.length) {
        var chips = el('div', 'day-chips');
        entries.forEach(function (entry) {
          var recipe = findRecipe(entry.recipeId);
          if (!recipe) return;
          var chip = el('span', 'plan-chip');
          chip.appendChild(el('span', 'plan-chip__text', recipe.name + ' · ' + entry.servings + ' suất'));
          var del = el('button', 'plan-chip__del', '×');
          del.type = 'button';
          del.dataset.action = 'remove-entry';
          del.dataset.id = entry.id;
          del.setAttribute('aria-label', 'Xóa món ' + recipe.name + ' khỏi ' + label);
          del.addEventListener('click', function () { removeEntry(entry.id, label); });
          chip.appendChild(del);
          chips.appendChild(chip);
        });
        row.appendChild(chips);
      }

      if (state.recipes.length) {
        row.appendChild(buildDayForm(date, label));
      } else {
        row.appendChild(el('p', 'day-row__hint', 'Thêm món vào kho công thức để lên thực đơn.'));
      }

      wrap.appendChild(row);
    });
  }

  function removeEntry(entryId, label) {
    var entry = null;
    state.plan.forEach(function (p) { if (p.id === entryId) entry = p; });
    if (!entry) return;
    var recipe = findRecipe(entry.recipeId);
    state.plan = state.plan.filter(function (p) { return p.id !== entryId; });
    markEdited();
    renderPlanner();
    renderShopping();
    announce('Đã xóa món' + (recipe ? ' ' + recipe.name : '') + ' khỏi ' + label + '.');
    var select = ui.weekDays.querySelector('select[aria-label^="Chọn món cho ' + label + '"]');
    if (select) select.focus();
  }

  function handleDayAddSubmit(e) {
    var form = e.target && e.target.closest ? e.target.closest('form.day-add') : null;
    if (!form) return;
    e.preventDefault();
    var date = form.dataset.date;
    var select = form.querySelector('select');
    var servingsInput = form.querySelector('input[type="number"]');
    var res = core.validatePlanEntry({ date: date, recipeId: select ? select.value : '', servings: servingsInput ? servingsInput.value : '' });
    if (!res.ok) {
      var firstMsg = res.errors.recipeId || res.errors.servings || res.errors.date || 'Dữ liệu chưa hợp lệ.';
      announce('Chưa thêm được món: ' + firstMsg);
      if (res.errors.servings && servingsInput) {
        servingsInput.setAttribute('aria-invalid', 'true');
        servingsInput.focus();
        servingsInput.select();
      } else if (select) {
        select.focus();
      }
      return;
    }
    servingsInput.removeAttribute('aria-invalid');
    var recipe = findRecipe(res.value.recipeId);
    state.plan.push({ id: makeId(), date: res.value.date, recipeId: res.value.recipeId, servings: res.value.servings });
    markEdited();
    renderPlanner();
    renderShopping();
    announce('Đã thêm món' + (recipe ? ' ' + recipe.name : '') + ' cho ' + core.displayDay(res.value.date) + ', ' + res.value.servings + ' suất.');
    var again = ui.weekDays.querySelector('select[aria-label^="Chọn món cho"][data-date]') ||
      ui.weekDays.querySelector('.day-add[data-date="' + res.value.date + '"] select');
    if (again) again.focus();
  }

  /* ---------- Danh sách đi chợ ---------- */

  function weekEntries() {
    return state.plan.filter(function (p) { return core.inWeek(p.date, state.viewedMonday); });
  }

  function shoppingItems() {
    return core.aggregateShopping(weekEntries(), state.recipes);
  }

  function renderShopping() {
    var items = shoppingItems();
    ui.shoppingList.textContent = '';
    var boughtCount = 0;

    items.forEach(function (item) {
      var key = core.boughtKey(state.viewedMonday, item.key);
      var bought = state.bought[key] === true;
      if (bought) boughtCount += 1;

      var li = el('li', 'shopping-item' + (bought ? ' is-bought' : ''));
      var label = el('label', 'shopping-item__label');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'shopping-check';
      cb.checked = bought;
      cb.dataset.action = 'toggle-bought';
      cb.dataset.key = key;
      cb.setAttribute('aria-label', 'Đánh dấu đã mua: ' + item.name);
      label.appendChild(cb);
      label.appendChild(el('span', 'shopping-item__text',
        item.name + ' — ' + formatAmountUnit(item.amount, item.unit)));
      li.appendChild(label);
      ui.shoppingList.appendChild(li);
    });

    ui.shoppingEmpty.hidden = items.length > 0;
    ui.shoppingList.hidden = items.length === 0;
    ui.shoppingProgress.textContent = items.length
      ? 'Đã mua ' + boughtCount + '/' + items.length + ' nguyên liệu trong tuần này.'
      : '';
  }

  /* ---------- Kho công thức ---------- */

  function clearFormError() {
    ui.formError.textContent = '';
    [ui.recipeName, ui.recipeMinutes, ui.recipeServings, ui.recipeIngredients, ui.recipeNote].forEach(function (f) {
      f.removeAttribute('aria-invalid');
    });
  }

  function showFormError(errors) {
    var fields = {
      name: ui.recipeName,
      minutes: ui.recipeMinutes,
      servings: ui.recipeServings,
      ingredients: ui.recipeIngredients,
      note: ui.recipeNote
    };
    var order = ['name', 'minutes', 'servings', 'ingredients', 'note'];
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
    ui.recipeTitle.textContent = editing ? 'Sửa công thức' : 'Thêm món mới';
    ui.btnSubmitRecipe.textContent = editing ? 'Lưu thay đổi' : 'Thêm món';
    ui.btnCancelEdit.hidden = !editing;
  }

  function resetRecipeForm() {
    editingRecipeId = null;
    ui.recipeForm.reset();
    clearFormError();
    setFormMode(false);
  }

  function startEditRecipe(id) {
    var recipe = findRecipe(id);
    if (!recipe) return;
    editingRecipeId = id;
    ui.recipeName.value = recipe.name;
    ui.recipeMinutes.value = String(recipe.minutes);
    ui.recipeServings.value = String(recipe.servings);
    ui.recipeIngredients.value = core.ingredientsToText(recipe.ingredients);
    ui.recipeNote.value = recipe.note || '';
    clearFormError();
    setFormMode(true);
    ui.recipeName.scrollIntoView({ block: 'center' });
    ui.recipeName.focus();
    announce('Đang sửa công thức: ' + recipe.name);
  }

  function handleRecipeSubmit(e) {
    e.preventDefault();
    clearFormError();
    var res = core.validateRecipe({
      name: ui.recipeName.value,
      minutes: ui.recipeMinutes.value,
      servings: ui.recipeServings.value,
      note: ui.recipeNote.value,
      ingredientsText: ui.recipeIngredients.value
    });
    if (!res.ok) { showFormError(res.errors); return; }

    if (editingRecipeId) {
      var existing = findRecipe(editingRecipeId);
      if (existing) {
        existing.name = res.value.name;
        existing.minutes = res.value.minutes;
        existing.servings = res.value.servings;
        existing.note = res.value.note;
        existing.ingredients = res.value.ingredients;
        markEdited();
        var label = existing.name;
        resetRecipeForm();
        renderAll();
        announce('Đã lưu công thức: ' + label + '. Danh sách đi chợ đã được tính lại.');
        ui.recipeName.focus();
        return;
      }
      editingRecipeId = null;
    }

    state.recipes.push({
      id: makeId(),
      name: res.value.name,
      minutes: res.value.minutes,
      servings: res.value.servings,
      note: res.value.note,
      ingredients: res.value.ingredients
    });
    markEdited();
    resetRecipeForm();
    renderAll();
    announce('Đã thêm món ' + res.value.name + ' vào kho công thức.');
    ui.recipeName.focus();
  }

  function removeRecipe(id) {
    var recipe = findRecipe(id);
    if (!recipe) return;
    var preIdx = -1;
    state.recipes.forEach(function (r, i) { if (r.id === id) preIdx = i; });
    var removedPlan = state.plan.filter(function (p) { return p.recipeId === id; }).length;
    state.recipes = state.recipes.filter(function (r) { return r.id !== id; });
    state.plan = state.plan.filter(function (p) { return p.recipeId !== id; });
    var wasEditing = editingRecipeId === id;
    if (wasEditing) resetRecipeForm();
    markEdited();
    renderAll();
    announce('Đã xóa món ' + recipe.name + (removedPlan ? ' và gỡ ' + removedPlan + ' lượt khỏi thực đơn tuần.' : '.'));
    if (wasEditing) {
      ui.recipeName.focus();
      return;
    }
    var btns = ui.recipeList.querySelectorAll('button[data-action="edit-recipe"]');
    if (btns.length) {
      btns[Math.min(Math.max(preIdx, 0), btns.length - 1)].focus();
    } else {
      ui.recipeName.focus();
    }
  }

  function renderRecipes() {
    ui.recipeList.textContent = '';
    state.recipes.forEach(function (recipe) {
      var li = el('li', 'recipe-item');
      var head = el('div', 'recipe-item__head');
      head.appendChild(el('span', 'recipe-item__name', recipe.name));
      head.appendChild(el('span', 'recipe-item__meta', recipe.minutes + ' phút · ' + recipe.servings + ' suất'));
      li.appendChild(head);

      var ingList = el('ul', 'recipe-ingredients');
      recipe.ingredients.forEach(function (ing) {
        var item = el('li', '', ing.name + ' — ' + formatAmountUnit(ing.amount, ing.unit));
        ingList.appendChild(item);
      });
      li.appendChild(ingList);

      if (recipe.note) li.appendChild(el('p', 'recipe-item__note', recipe.note));

      var actions = el('div', 'item__actions');
      var editBtn = el('button', 'btn btn--mini btn--ghost', 'Sửa');
      editBtn.type = 'button';
      editBtn.dataset.action = 'edit-recipe';
      editBtn.dataset.id = recipe.id;
      editBtn.setAttribute('aria-label', 'Sửa công thức: ' + recipe.name);
      editBtn.addEventListener('click', function () { startEditRecipe(recipe.id); });
      var delBtn = el('button', 'btn btn--mini btn--ghost btn--mini-danger', 'Xóa');
      delBtn.type = 'button';
      delBtn.dataset.action = 'delete-recipe';
      delBtn.dataset.id = recipe.id;
      delBtn.setAttribute('aria-label', 'Xóa công thức: ' + recipe.name);
      delBtn.innerHTML = TRASH_SVG + '<span>Xóa</span>';
      delBtn.addEventListener('click', function () { removeRecipe(recipe.id); });
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      li.appendChild(actions);

      ui.recipeList.appendChild(li);
    });

    ui.recipeEmpty.hidden = state.recipes.length > 0;
    ui.recipeList.hidden = state.recipes.length === 0;
    ui.recipeSummary.textContent = state.recipes.length
      ? state.recipes.length + ' món trong kho công thức.'
      : '';
  }

  function renderSampleBanner() {
    ui.sampleBanner.hidden = !state.isSample;
  }

  function renderAll() {
    renderSampleBanner();
    renderPlanner();
    renderShopping();
    renderRecipes();
  }

  /* ---------- Xuất danh sách & làm lại ---------- */

  function buildExportText() {
    var lines = [];
    lines.push('THỰC ĐƠN TUẦN — DANH SÁCH ĐI CHỢ');
    lines.push('Tuần: ' + core.weekLabel(state.viewedMonday));
    lines.push('');
    lines.push('THỰC ĐƠN');
    var days = core.weekDays(state.viewedMonday);
    days.forEach(function (date, idx) {
      var entries = entriesOn(date);
      var label = core.WEEKDAY_LABELS[idx] + ' ' + core.displayDay(date);
      if (!entries.length) {
        lines.push('- ' + label + ': (trống)');
        return;
      }
      entries.forEach(function (entry) {
        var recipe = findRecipe(entry.recipeId);
        lines.push('- ' + label + ': ' + (recipe ? recipe.name : '(món đã xóa)') + ' · ' + entry.servings + ' suất');
      });
    });
    lines.push('');
    lines.push('DANH SÁCH ĐI CHỢ');
    var items = shoppingItems();
    if (!items.length) lines.push('- (trống)');
    items.forEach(function (item) {
      var bought = state.bought[core.boughtKey(state.viewedMonday, item.key)] === true;
      lines.push('- [' + (bought ? 'x' : ' ') + '] ' + item.name + ' — ' + formatAmountUnit(item.amount, item.unit));
    });
    lines.push('');
    lines.push('Ghi chú: lượng đã quy đổi theo số suất của từng món trong tuần.');
    return lines.join('\r\n');
  }

  function handleExport() {
    try {
      var blob = new Blob(['\uFEFF' + buildExportText()], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'danh-sach-di-cho.txt';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      announce('Đã tạo tệp danh-sach-di-cho.txt trong thư mục Tải về.');
    } catch (e) {
      announce('Trình duyệt không cho tạo tệp tải về.');
    }
  }

  function resetToEmpty(message) {
    state = emptyState();
    editingRecipeId = null;
    saveState();
    resetRecipeForm();
    renderAll();
    ui.recipeName.focus();
    announce(message);
  }

  function openResetDialog() {
    if (ui.confirmDialog && typeof ui.confirmDialog.showModal === 'function') {
      if (!ui.confirmDialog.open) ui.confirmDialog.showModal();
    } else if (window.confirm('Xóa toàn bộ công thức, kế hoạch tuần và danh sách đi chợ?')) {
      resetToEmpty('Đã xóa toàn bộ dữ liệu. Bạn có thể bắt đầu tạo thực đơn mới.');
    }
  }

  function shiftViewed(delta) {
    state.viewedMonday = core.shiftWeek(state.viewedMonday, delta);
    saveState();
    renderPlanner();
    renderShopping();
  }

  /* ---------- Gắn sự kiện & khởi động ---------- */

  function cacheUI() {
    ui = {
      weekTitle: byId('week-title'),
      btnPrevWeek: byId('btn-prev-week'),
      btnNextWeek: byId('btn-next-week'),
      btnCurrentWeek: byId('btn-current-week'),
      weekDays: byId('week-days'),
      shoppingProgress: byId('shopping-progress'),
      shoppingList: byId('shopping-list'),
      shoppingEmpty: byId('shopping-empty'),
      sampleBanner: byId('sample-banner'),
      btnClearSample: byId('btn-clear-sample'),
      recipeTitle: byId('recipe-title'),
      recipeForm: byId('recipe-form'),
      recipeName: byId('recipe-name'),
      recipeMinutes: byId('recipe-minutes'),
      recipeServings: byId('recipe-servings'),
      recipeIngredients: byId('recipe-ingredients'),
      recipeNote: byId('recipe-note'),
      formError: byId('form-error'),
      btnSubmitRecipe: byId('btn-submit-recipe'),
      btnCancelEdit: byId('btn-cancel-edit'),
      recipeList: byId('recipe-list'),
      recipeEmpty: byId('recipe-empty'),
      recipeSummary: byId('recipe-summary'),
      btnExport: byId('btn-export'),
      btnResetAll: byId('btn-reset-all'),
      storageWarning: byId('storage-warning'),
      confirmDialog: byId('confirm-dialog'),
      confirmCancel: byId('confirm-cancel'),
      confirmOk: byId('confirm-ok'),
      srStatus: byId('sr-status')
    };
  }

  function wireEvents() {
    ui.btnPrevWeek.addEventListener('click', function () { shiftViewed(-1); });
    ui.btnNextWeek.addEventListener('click', function () { shiftViewed(1); });
    ui.btnCurrentWeek.addEventListener('click', function () {
      state.viewedMonday = core.mondayOf(todayNow());
      saveState();
      renderPlanner();
      renderShopping();
      ui.weekTitle.focus();
    });

    ui.weekDays.addEventListener('submit', handleDayAddSubmit);
    ui.weekDays.addEventListener('change', function (e) {
      var select = e.target && e.target.closest ? e.target.closest('select.day-add__select') : null;
      if (!select) return;
      var form = select.closest('form.day-add');
      var recipe = findRecipe(select.value);
      var input = form ? form.querySelector('input[type="number"]') : null;
      if (recipe && input) input.value = String(recipe.servings);
    });

    ui.shoppingList.addEventListener('change', function (e) {
      var cb = e.target && e.target.closest ? e.target.closest('input[data-action="toggle-bought"]') : null;
      if (!cb) return;
      if (cb.checked) state.bought[cb.dataset.key] = true;
      else delete state.bought[cb.dataset.key];
      markEdited();
      const key = cb.dataset.key;
      renderShopping();
      var again = ui.shoppingList.querySelector('input[data-key="' + key + '"]');
      if (again) again.focus();
      var item = shoppingItems().filter(function (it) { return core.boughtKey(state.viewedMonday, it.key) === key; })[0];
      announce((cb.checked ? 'Đã mua: ' : 'Chưa mua: ') + (item ? item.name : 'Nguyên liệu') + '.');
    });

    ui.recipeForm.addEventListener('submit', handleRecipeSubmit);
    ui.recipeForm.addEventListener('input', function () {
      if (ui.formError.textContent) clearFormError();
    });
    ui.btnCancelEdit.addEventListener('click', function () {
      resetRecipeForm();
      announce('Đã hủy sửa công thức.');
      ui.recipeName.focus();
    });

    ui.btnClearSample.addEventListener('click', function () {
      resetToEmpty('Đã xóa dữ liệu mẫu. Bạn có thể tạo thực đơn của riêng mình.');
    });

    ui.btnExport.addEventListener('click', handleExport);
    ui.btnResetAll.addEventListener('click', openResetDialog);
    ui.confirmCancel.addEventListener('click', function () { ui.confirmDialog.close(); });
    ui.confirmOk.addEventListener('click', function () {
      ui.confirmDialog.close();
      resetToEmpty('Đã xóa toàn bộ dữ liệu. Bạn có thể bắt đầu tạo thực đơn mới.');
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
    wireEvents();
    resetRecipeForm();
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

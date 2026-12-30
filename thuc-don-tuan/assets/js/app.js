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
        { id: makeId(), date: monday, recipeId: pho.id, servings: 4, cooked: false, deductions: [], cookNote: '' },
        { id: makeId(), date: core.addDays(monday, 2), recipeId: canhChua.id, servings: 3, cooked: false, deductions: [], cookNote: '' },
        { id: makeId(), date: core.addDays(monday, 4), recipeId: miXao.id, servings: 4, cooked: false, deductions: [], cookNote: '' }
      ],
      bought: {},
      viewedMonday: monday,
      pantry: [],
      priceBook: [],
      menuTemplates: [],
      storeAreas: [],
      checkouts: [],
      expenseDrafts: [],
      isSample: true
    };
  }

  function emptyState() {
    return {
      recipes: [], plan: [], bought: {}, viewedMonday: core.mondayOf(todayNow()),
      pantry: [], priceBook: [], menuTemplates: [], storeAreas: [],
      checkouts: [], expenseDrafts: [], isSample: false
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
          recipes: normalizeIds(norm.recipes),
          plan: normalizeIds(norm.plan),
          bought: norm.bought,
          viewedMonday: norm.viewedMonday || core.mondayOf(todayNow()),
          pantry: normalizeIds(norm.pantry || []),
          priceBook: norm.priceBook || [],
          menuTemplates: normalizeIds(norm.menuTemplates || []),
          storeAreas: norm.storeAreas || [],
          checkouts: normalizeIds(norm.checkouts || []),
          expenseDrafts: normalizeIds(norm.expenseDrafts || []),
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
        pantry: state.pantry || [],
        priceBook: state.priceBook || [],
        menuTemplates: state.menuTemplates || [],
        storeAreas: state.storeAreas || [],
        checkouts: state.checkouts || [],
        expenseDrafts: state.expenseDrafts || [],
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
          var chip = el('span', 'plan-chip' + (entry.cooked ? ' is-cooked' : ''));
          chip.appendChild(el('span', 'plan-chip__text', recipe.name + ' · ' + entry.servings + ' suất' +
            (entry.cooked ? ' · Đã nấu' : '')));
          var cookBtn = el('button', 'btn btn--mini btn--ghost', entry.cooked ? 'Hoàn tác nấu' : 'Đã nấu');
          cookBtn.type = 'button';
          cookBtn.dataset.action = entry.cooked ? 'uncook-entry' : 'cook-entry';
          cookBtn.dataset.id = entry.id;
          cookBtn.setAttribute('aria-label', (entry.cooked ? 'Hoàn tác nấu món ' : 'Đánh dấu đã nấu món ') +
            recipe.name + ' ngày ' + label);
          if (entry.cooked) {
            cookBtn.addEventListener('click', function () { uncookEntry(entry.id); });
          } else {
            cookBtn.addEventListener('click', function () { cookEntry(entry.id, label); });
          }
          chip.appendChild(cookBtn);
          if (entry.cooked && entry.cookNote) {
            chip.appendChild(el('span', 'plan-chip__note', entry.cookNote));
          }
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

  function cookEntry(entryId, label) {
    var entry = null;
    state.plan.forEach(function (p) { if (p.id === entryId) entry = p; });
    if (!entry || entry.cooked) return;
    var recipe = findRecipe(entry.recipeId);
    if (!recipe) return;
    var result = core.deductPantry(state.pantry || [], recipe, entry.servings, todayNow());
    state.pantry = result.pantry;
    entry.cooked = true;
    entry.deductions = result.deductions;
    entry.cookNote = result.missing.length
      ? 'Thiếu trong kho: ' + result.missing.map(function (m) {
        return m.name + ' ' + formatAmountUnit(m.amount, m.unit);
      }).join(', ')
      : '';
    markEdited();
    renderPlanner();
    renderShopping();
    renderPantry();
    announce('Đã đánh dấu đã nấu món ' + recipe.name + ' và trừ nguyên liệu khỏi kho.' +
      (entry.cookNote ? ' ' + entry.cookNote + '.' : ''));
  }

  function uncookEntry(entryId) {
    var entry = null;
    state.plan.forEach(function (p) { if (p.id === entryId) entry = p; });
    if (!entry || !entry.cooked) return;
    var recipe = findRecipe(entry.recipeId);
    state.pantry = core.restorePantry(state.pantry || [], entry.deductions || []);
    entry.cooked = false;
    entry.deductions = [];
    entry.cookNote = '';
    markEdited();
    renderPlanner();
    renderShopping();
    renderPantry();
    announce('Đã hoàn tác nấu món ' + (recipe ? recipe.name : '') + ' và trả nguyên liệu về kho.');
  }

  function removeEntry(entryId, label) {
    var entry = null;
    state.plan.forEach(function (p) { if (p.id === entryId) entry = p; });
    if (!entry) return;
    var recipe = findRecipe(entry.recipeId);
    if (entry.cooked) {
      state.pantry = core.restorePantry(state.pantry || [], entry.deductions || []);
    }
    state.plan = state.plan.filter(function (p) { return p.id !== entryId; });
    markEdited();
    renderPlanner();
    renderShopping();
    renderPantry();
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
    state.plan.push({
      id: makeId(), date: res.value.date, recipeId: res.value.recipeId, servings: res.value.servings,
      cooked: false, deductions: [], cookNote: ''
    });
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

  function needItems() {
    return core.shoppingMinusPantry(shoppingItems(), state.pantry || [], todayNow());
  }

  function renderShopping() {
    var full = shoppingItems();
    var items = needItems();
    ui.shoppingList.textContent = '';
    var boughtCount = 0;

    var groups = core.shoppingWithAreas(items, state.storeAreas || []);
    groups.forEach(function (group) {
      ui.shoppingList.appendChild(el('li', 'shopping-area-head', group.area));
      group.items.forEach(function (item) {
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
        var text = item.name + ' — cần ' + formatAmountUnit(item.need, item.unit);
        if (item.available > 0) text += ' (kho có ' + formatAmountUnit(item.available, item.unit) + ')';
        label.appendChild(el('span', 'shopping-item__text', text));
        li.appendChild(label);
        ui.shoppingList.appendChild(li);
      });
    });

    var emptyP = ui.shoppingEmpty ? ui.shoppingEmpty.querySelector('p') : null;
    if (emptyP) {
      emptyP.textContent = full.length
        ? 'Kho đã đủ nguyên liệu cho tuần này nên không cần mua thêm.'
        : 'Chưa có món nào trong tuần này nên chưa phát sinh danh sách đi chợ.';
    }
    ui.shoppingEmpty.hidden = items.length > 0;
    ui.shoppingList.hidden = items.length === 0;
    ui.shoppingProgress.textContent = items.length
      ? 'Cần mua ' + items.length + ' nguyên liệu (đã trừ tồn kho) · Đã đánh dấu mua ' + boughtCount + '/' + items.length + '.'
      : (full.length ? 'Kho đã đủ nguyên liệu cho tuần này.' : '');

    if (ui.costEstimate) {
      var estimate = core.estimateMealCost(weekEntries(), state.recipes, state.priceBook || []);
      ui.costEstimate.textContent = full.length
        ? 'Dự toán chi phí nguyên liệu tuần: ' + formatAmountUnit(estimate.totalKnown, 'đồng') +
          (estimate.unknownCount ? ' (còn ' + estimate.unknownCount + ' nguyên liệu chưa có giá)' : '') + '.'
        : '';
    }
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
    if (window.GocNhoSharedTrash) {
      window.GocNhoSharedTrash.push('thuc-don-tuan', recipe.id, recipe.name, JSON.parse(JSON.stringify(recipe)));
    }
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
    var filtered = core.filterRecipes(state.recipes, {
      query: ui.recipeFilterQuery ? ui.recipeFilterQuery.value : '',
      maxMinutes: ui.recipeFilterMinutes ? ui.recipeFilterMinutes.value : '',
      excludeIngredients: ui.recipeFilterExclude && ui.recipeFilterExclude.value.trim()
        ? [ui.recipeFilterExclude.value.trim()] : []
    });
    filtered.forEach(function (recipe) {
      var li = el('li', 'recipe-item');
      li.id = 'recipe-' + recipe.id;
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

    ui.recipeEmpty.hidden = filtered.length > 0;
    ui.recipeList.hidden = filtered.length === 0;
    if (ui.recipeEmpty && !filtered.length && state.recipes.length) {
      var emptyP = ui.recipeEmpty.querySelector('p');
      if (emptyP) emptyP.textContent = 'Không có món nào khớp bộ lọc hiện tại.';
    }
    ui.recipeSummary.textContent = state.recipes.length
      ? filtered.length + '/' + state.recipes.length + ' món trong kho công thức.'
      : '';
    buildTemplateDays();
  }

  function renderSampleBanner() {
    ui.sampleBanner.hidden = !state.isSample;
  }

  /* ---------- Kho nguyên liệu, gợi ý, mẫu thực đơn, giá, khu vực, chốt mua ---------- */

  function renderPantry() {
    if (!ui.pantryList) return;
    ui.pantryList.textContent = '';
    var warnings = core.pantryWarnings(state.pantry || [], todayNow(), 7);
    var parts = [];
    if (warnings.expired.length) {
      parts.push('Đã hết hạn: ' + warnings.expired.map(function (i) { return i.name; }).join(', '));
    }
    if (warnings.expiringSoon.length) {
      parts.push('Sắp hết hạn: ' + warnings.expiringSoon.map(function (i) {
        return i.name + ' (' + core.displayDay(i.expiresDay) + ')';
      }).join(', '));
    }
    ui.pantryWarnings.textContent = parts.join(' · ');

    var items = (state.pantry || []).slice().sort(function (a, b) {
      var ea = a.expiresDay || '9999-12-31';
      var eb = b.expiresDay || '9999-12-31';
      if (ea !== eb) return ea < eb ? -1 : 1;
      return a.name.localeCompare(b.name, 'vi');
    });
    items.forEach(function (item) {
      var li = el('li', 'recipe-item');
      var head = el('div', 'recipe-item__head');
      head.appendChild(el('span', 'recipe-item__name', item.name));
      head.appendChild(el('span', 'recipe-item__meta', formatAmountUnit(item.amount, item.unit)));
      li.appendChild(head);
      var meta = item.expiresDay
        ? 'Hạn dùng ' + core.displayDay(item.expiresDay) +
          (item.expiresDay < todayNow() ? ' (đã hết hạn)' : '')
        : 'Không đặt hạn dùng';
      li.appendChild(el('p', 'recipe-item__note', meta));
      var del = el('button', 'btn btn--mini btn--ghost btn--mini-danger', 'Xóa lô');
      del.type = 'button';
      del.setAttribute('aria-label', 'Xóa lô ' + item.name + ' trong kho');
      del.addEventListener('click', function () {
        state.pantry = (state.pantry || []).filter(function (x) { return x.id !== item.id; });
        markEdited();
        renderPantry();
        renderShopping();
        announce('Đã xóa lô ' + item.name + ' khỏi kho.');
      });
      li.appendChild(del);
      ui.pantryList.appendChild(li);
    });
    ui.pantryEmpty.hidden = items.length > 0;
  }

  function handlePantrySubmit(e) {
    e.preventDefault();
    var res = core.validatePantryInput({
      name: ui.pantryName.value,
      amount: ui.pantryAmount.value,
      unit: ui.pantryUnit.value,
      expiresDay: ui.pantryExpires.value || null
    });
    if (!res.ok) {
      ui.pantryError.textContent = [res.errors.name, res.errors.amount, res.errors.unit, res.errors.expiresDay]
        .filter(Boolean).join(' ');
      ui.pantryName.focus();
      return;
    }
    ui.pantryError.textContent = '';
    if (!Array.isArray(state.pantry)) state.pantry = [];
    state.pantry.push({
      id: makeId(), name: res.value.name, amount: res.value.amount, unit: res.value.unit,
      dimension: res.value.dimension, expiresDay: res.value.expiresDay, createdDay: todayNow()
    });
    markEdited();
    renderPantry();
    renderShopping();
    ui.pantryName.value = '';
    ui.pantryAmount.value = '';
    ui.pantryUnit.value = '';
    ui.pantryExpires.value = '';
    announce('Đã thêm vào kho: ' + res.value.name + ' ' + formatAmountUnit(res.value.amount, res.value.unit) + '.');
    ui.pantryName.focus();
  }

  function renderSuggestions() {
    if (!ui.suggestionList) return;
    ui.suggestionList.textContent = '';
    var rows = core.suggestRecipes(state.recipes, state.pantry || [], todayNow());
    rows.slice(0, 12).forEach(function (row) {
      var recipe = findRecipe(row.recipeId);
      var li = el('li', 'recipe-item');
      var head = el('div', 'recipe-item__head');
      head.appendChild(el('span', 'recipe-item__name', row.name));
      head.appendChild(el('span', 'recipe-item__meta', row.have + '/' + row.total + ' nguyên liệu đã có trong kho'));
      li.appendChild(head);
      var text = row.missing.length
        ? 'Còn thiếu: ' + row.missing.map(function (m) {
          return m.name + ' ' + formatAmountUnit(m.need, m.unit);
        }).join(', ')
        : 'Đủ nguyên liệu trong kho, nấu ngay được.';
      li.appendChild(el('p', 'recipe-item__note', text));
      var already = state.plan.some(function (p) {
        return p.date === state.viewedMonday && p.recipeId === row.recipeId;
      });
      var addBtn = el('button', 'btn btn--mini btn--primary',
        already ? 'Đã có trong tuần đang xem' : 'Thêm vào thứ Hai tuần đang xem');
      addBtn.type = 'button';
      addBtn.disabled = already;
      addBtn.addEventListener('click', function () {
        state.plan.push({
          id: makeId(), date: state.viewedMonday, recipeId: row.recipeId,
          servings: recipe ? recipe.servings : 2, cooked: false, deductions: [], cookNote: ''
        });
        markEdited();
        renderPlanner();
        renderShopping();
        renderSuggestions();
        announce('Đã thêm món ' + row.name + ' vào ' + core.displayDay(state.viewedMonday) + '.');
      });
      li.appendChild(addBtn);
      ui.suggestionList.appendChild(li);
    });
    ui.suggestionEmpty.hidden = rows.length > 0;
  }

  function buildTemplateDays() {
    var wrap = ui.templateDays;
    if (!wrap) return;
    wrap.textContent = '';
    core.WEEKDAY_LABELS.forEach(function (label, idx) {
      var field = el('div', 'field');
      var lab = el('label', '', label);
      lab.htmlFor = 'template-day-' + idx;
      var sel = document.createElement('select');
      sel.id = 'template-day-' + idx;
      sel.dataset.offset = String(idx);
      sel.setAttribute('aria-label', 'Món cho ' + label + ' trong mẫu thực đơn');
      var none = el('option', '', '— Trống —');
      none.value = '';
      sel.appendChild(none);
      state.recipes.forEach(function (r) {
        var o = el('option', '', r.name);
        o.value = r.id;
        sel.appendChild(o);
      });
      field.appendChild(lab);
      field.appendChild(sel);
      wrap.appendChild(field);
    });
  }

  function renderTemplates() {
    if (!ui.templateList) return;
    ui.templateList.textContent = '';
    (state.menuTemplates || []).forEach(function (tpl) {
      var li = el('li', 'recipe-item');
      var head = el('div', 'recipe-item__head');
      head.appendChild(el('span', 'recipe-item__name', tpl.name));
      head.appendChild(el('span', 'recipe-item__meta', tpl.days.length + ' món trong tuần mẫu'));
      li.appendChild(head);
      li.appendChild(el('p', 'recipe-item__note', tpl.days.map(function (d) {
        var r = findRecipe(d.recipeId);
        return core.WEEKDAY_LABELS[d.offset] + ': ' + (r ? r.name : '(món đã xóa)');
      }).join(' · ')));
      var applyBtn = el('button', 'btn btn--mini btn--primary', 'Áp dụng từ tuần đang xem');
      applyBtn.type = 'button';
      applyBtn.addEventListener('click', function () {
        var weeks = Number(ui.templateWeeks.value);
        if (!isFinite(weeks) || Math.floor(weeks) !== weeks || weeks < 1 || weeks > 8) {
          announce('Số tuần áp dụng phải là số nguyên từ 1 đến 8.');
          ui.templateWeeks.focus();
          return;
        }
        var entries = core.applyMenuTemplate(tpl, state.viewedMonday, weeks, state.plan, state.recipes);
        entries.forEach(function (entry) {
          state.plan.push({
            id: makeId(), date: entry.date, recipeId: entry.recipeId, servings: entry.servings,
            cooked: false, deductions: [], cookNote: ''
          });
        });
        markEdited();
        renderPlanner();
        renderShopping();
        announce('Đã áp dụng mẫu "' + tpl.name + '" cho ' + weeks + ' tuần: thêm ' + entries.length + ' món mới.');
      });
      li.appendChild(applyBtn);
      var delBtn = el('button', 'btn btn--mini btn--ghost', 'Xóa mẫu');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', 'Xóa mẫu thực đơn: ' + tpl.name);
      delBtn.addEventListener('click', function () {
        state.menuTemplates = (state.menuTemplates || []).filter(function (x) { return x.id !== tpl.id; });
        markEdited();
        renderTemplates();
      });
      li.appendChild(delBtn);
      ui.templateList.appendChild(li);
    });
    ui.templateEmpty.hidden = (state.menuTemplates || []).length > 0;
  }

  function handleTemplateSubmit(e) {
    e.preventDefault();
    var days = [];
    ui.templateDays.querySelectorAll('select[data-offset]').forEach(function (sel) {
      if (!sel.value) return;
      var recipe = findRecipe(sel.value);
      days.push({
        offset: Number(sel.dataset.offset),
        recipeId: sel.value,
        servings: recipe ? recipe.servings : 2
      });
    });
    var res = core.validateMenuTemplate({ name: ui.templateName.value, days: days });
    if (!res.ok) {
      ui.templateError.textContent = [res.errors.name, res.errors.days].filter(Boolean).join(' ');
      ui.templateName.focus();
      return;
    }
    ui.templateError.textContent = '';
    if (!Array.isArray(state.menuTemplates)) state.menuTemplates = [];
    state.menuTemplates.push({
      id: makeId(), name: res.value.name, days: res.value.days
    });
    markEdited();
    renderTemplates();
    ui.templateName.value = '';
    announce('Đã lưu mẫu thực đơn: ' + res.value.name + '.');
    ui.templateName.focus();
  }

  function renderPrices() {
    if (!ui.priceList) return;
    ui.priceList.textContent = '';
    (state.priceBook || []).forEach(function (entry) {
      var li = el('li', 'recipe-item');
      li.appendChild(el('span', 'recipe-item__name', entry.name));
      li.appendChild(el('span', 'recipe-item__meta',
        formatAmountUnit(entry.pricePerUnit, 'đồng') + '/' + entry.unit));
      var del = el('button', 'btn btn--mini btn--ghost', 'Xóa giá');
      del.type = 'button';
      del.setAttribute('aria-label', 'Xóa giá của ' + entry.name);
      del.addEventListener('click', function () {
        state.priceBook = (state.priceBook || []).filter(function (x) { return x.key !== entry.key; });
        markEdited();
        renderPrices();
        renderShopping();
      });
      li.appendChild(del);
      ui.priceList.appendChild(li);
    });
    if (!(state.priceBook || []).length) {
      ui.priceList.appendChild(el('li', 'list-empty', 'Chưa lưu giá nguyên liệu nào.'));
    }
  }

  function handlePriceSubmit(e) {
    e.preventDefault();
    var res = core.normalizePriceInput({
      name: ui.priceName.value,
      unit: ui.priceUnit.value,
      price: ui.priceValue.value
    });
    if (!res.ok) {
      ui.priceError.textContent = [res.errors.name, res.errors.price, res.errors.unit]
        .filter(Boolean).join(' ');
      ui.priceName.focus();
      return;
    }
    ui.priceError.textContent = '';
    state.priceBook = core.upsertPrice(state.priceBook || [], res.value, Date.now());
    markEdited();
    renderPrices();
    renderShopping();
    ui.priceName.value = '';
    ui.priceUnit.value = '';
    ui.priceValue.value = '';
    announce('Đã lưu giá ' + res.value.name + ': ' + formatAmountUnit(res.value.pricePerUnit, 'đồng') +
      '/' + res.value.unit + '.');
    ui.priceName.focus();
  }

  function renderAreas() {
    if (!ui.areaList) return;
    ui.areaList.textContent = '';
    (state.storeAreas || []).forEach(function (a) {
      var li = el('li', 'recipe-item');
      li.appendChild(el('span', 'recipe-item__name', a.ingredientName));
      li.appendChild(el('span', 'recipe-item__meta', a.area));
      var del = el('button', 'btn btn--mini btn--ghost', 'Xóa');
      del.type = 'button';
      del.setAttribute('aria-label', 'Xóa khu vực của ' + a.ingredientName);
      del.addEventListener('click', function () {
        state.storeAreas = (state.storeAreas || []).filter(function (x) { return x !== a; });
        markEdited();
        renderAreas();
        renderShopping();
      });
      li.appendChild(del);
      ui.areaList.appendChild(li);
    });
    if (!(state.storeAreas || []).length) {
      ui.areaList.appendChild(el('li', 'list-empty', 'Chưa phân khu vực nào. Đồ chưa phân khu sẽ đứng cuối danh sách đi chợ.'));
    }
  }

  function handleAreaSubmit(e) {
    e.preventDefault();
    var name = ui.areaIngredient.value.trim();
    var area = ui.areaName.value.trim();
    if (!name || name.length > 40) {
      ui.areaError.textContent = 'Hãy nhập tên nguyên liệu (tối đa 40 ký tự).';
      ui.areaIngredient.focus();
      return;
    }
    if (!area || area.length > 40) {
      ui.areaError.textContent = 'Hãy nhập khu vực cửa hàng (tối đa 40 ký tự).';
      ui.areaName.focus();
      return;
    }
    ui.areaError.textContent = '';
    if (!Array.isArray(state.storeAreas)) state.storeAreas = [];
    var key = core.foldUnitText(name);
    var replaced = false;
    state.storeAreas = state.storeAreas.map(function (a) {
      if (core.foldUnitText(a.ingredientName) === key) {
        replaced = true;
        return { ingredientName: name, area: area };
      }
      return a;
    });
    if (!replaced) state.storeAreas.push({ ingredientName: name, area: area });
    markEdited();
    renderAreas();
    renderShopping();
    ui.areaIngredient.value = '';
    ui.areaName.value = '';
    announce('Đã lưu khu vực cho ' + name + ': ' + area + '.');
    ui.areaIngredient.focus();
  }

  function handleCheckout() {
    var need = needItems();
    if (!need.length) {
      ui.checkoutStatus.textContent = shoppingItems().length
        ? 'Kho đã đủ nguyên liệu cho tuần này nên không cần chốt mua thêm.'
        : 'Tuần này chưa có món nào nên chưa chốt mua được.';
      return;
    }
    var signature = core.checkoutSignature(need);
    var duplicate = (state.checkouts || []).some(function (c) {
      return c.weekMonday === state.viewedMonday && c.signature === signature;
    });
    if (duplicate) {
      ui.checkoutStatus.textContent = 'Tuần này đã chốt mua với đúng danh sách này rồi nên không ghi trùng kho hay nháp chi tiêu.';
      announce(ui.checkoutStatus.textContent);
      return;
    }
    if (!Array.isArray(state.pantry)) state.pantry = [];
    need.forEach(function (item) {
      state.pantry.push({
        id: makeId(), name: item.name, amount: item.need, unit: item.unit,
        dimension: item.dimension, expiresDay: null, createdDay: todayNow()
      });
    });
    var estimate = core.estimateMealCost(weekEntries(), state.recipes, state.priceBook || []);
    if (!Array.isArray(state.checkouts)) state.checkouts = [];
    state.checkouts.push({
      id: makeId(), weekMonday: state.viewedMonday, signature: signature,
      totalAmount: estimate.totalKnown, createdAt: Date.now()
    });
    if (!Array.isArray(state.expenseDrafts)) state.expenseDrafts = [];
    state.expenseDrafts.push({
      id: makeId(),
      weekMonday: state.viewedMonday,
      amount: estimate.totalKnown,
      date: todayNow(),
      category: 'Ăn uống',
      note: 'Chốt mua thực đơn tuần ' + core.weekLabel(state.viewedMonday),
      confirmedTxId: null,
      createdAt: Date.now()
    });
    markEdited();
    renderPantry();
    renderShopping();
    renderDrafts();
    ui.checkoutStatus.textContent = 'Đã chốt mua: thêm ' + need.length +
      ' nguyên liệu vào kho và tạo nháp chi tiêu. Chỉ khi ghi vào Sổ Thu Chi mới tính tiền.';
    announce(ui.checkoutStatus.textContent);
  }

  function renderDrafts() {
    if (!ui.draftList) return;
    ui.draftList.textContent = '';
    var drafts = (state.expenseDrafts || []).slice().reverse();
    drafts.forEach(function (draft) {
      var li = el('li', 'recipe-item');
      var head = el('div', 'recipe-item__head');
      head.appendChild(el('span', 'recipe-item__name', draft.note || 'Nháp chi tiêu'));
      head.appendChild(el('span', 'recipe-item__meta',
        core.displayDay(draft.date) + ' · ' + draft.category));
      li.appendChild(head);
      if (draft.confirmedTxId) {
        li.appendChild(el('p', 'recipe-item__note',
          'Đã ghi vào Sổ Thu Chi: ' + formatAmountUnit(draft.amount, 'đồng') + '.'));
      } else {
        var row = el('div', 'goal-row');
        var input = document.createElement('input');
        input.type = 'text';
        input.inputMode = 'numeric';
        input.className = 'count-input';
        input.value = String(draft.amount);
        input.dataset.draftAmount = draft.id;
        input.setAttribute('aria-label', 'Số tiền nháp chi tiêu cho tuần ' + core.weekLabel(draft.weekMonday));
        row.appendChild(input);
        var confirmBtn = el('button', 'btn btn--mini btn--primary', 'Ghi vào Sổ Thu Chi');
        confirmBtn.type = 'button';
        confirmBtn.dataset.action = 'confirm-draft';
        confirmBtn.dataset.id = draft.id;
        row.appendChild(confirmBtn);
        var cancelBtn = el('button', 'btn btn--mini btn--ghost', 'Hủy nháp');
        cancelBtn.type = 'button';
        cancelBtn.dataset.action = 'cancel-draft';
        cancelBtn.dataset.id = draft.id;
        row.appendChild(cancelBtn);
        li.appendChild(row);
        li.appendChild(el('p', 'recipe-item__note', 'Hủy nháp sẽ không ghi khoản tiền nào vào Sổ Thu Chi.'));
      }
      ui.draftList.appendChild(li);
    });
    ui.draftEmpty.hidden = drafts.length > 0;
  }

  function confirmDraft(draftId) {
    var soCore = window.SoThuChiCore;
    if (!soCore) {
      ui.checkoutStatus.textContent = 'Thiếu công cụ Sổ Thu Chi nên chưa ghi được nháp.';
      return;
    }
    var draft = null;
    (state.expenseDrafts || []).forEach(function (d) { if (d.id === draftId) draft = d; });
    if (!draft || draft.confirmedTxId) return;
    var input = ui.draftList.querySelector('input[data-draft-amount="' + draftId + '"]');
    var amt = soCore.parseAmount(input ? input.value : String(draft.amount));
    if (!amt.ok) {
      ui.checkoutStatus.textContent = 'Số tiền nháp chưa hợp lệ, hãy kiểm tra lại trước khi ghi vào Sổ Thu Chi.';
      if (input) input.focus();
      return;
    }
    var raw = null;
    try { raw = window.localStorage.getItem('so-thu-chi/v1'); } catch (e) { /* bỏ qua */ }
    var norm = null;
    var parsed = null;
    if (raw) {
      try { parsed = JSON.parse(raw); } catch (e) {
        ui.checkoutStatus.textContent = 'Dữ liệu Sổ Thu Chi đang hỏng nên chưa ghi được. Hãy mở Sổ Thu Chi kiểm tra trước.';
        return;
      }
      norm = soCore.normalizeState(parsed);
      if (!norm) {
        ui.checkoutStatus.textContent = 'Dữ liệu Sổ Thu Chi không hợp lệ nên chưa ghi được.';
        return;
      }
    } else {
      norm = soCore.normalizeState({ transactions: [], budgets: {} });
    }
    var txInput = {
      type: 'expense', amount: amt.value, category: draft.category || 'Ăn uống',
      date: draft.date, note: draft.note || '', walletId: 'main', splits: []
    };
    var validated = soCore.validateTransaction(txInput);
    if (!validated.ok) {
      ui.checkoutStatus.textContent = 'Nháp chi tiêu chưa hợp lệ để ghi vào Sổ Thu Chi.';
      return;
    }
    var tx = {
      id: makeId(), type: validated.value.type, amount: validated.value.amount,
      category: validated.value.category, date: validated.value.date, note: validated.value.note,
      walletId: validated.value.walletId, splits: []
    };
    norm.transactions.push(tx);
    try {
      window.localStorage.setItem('so-thu-chi/v1', JSON.stringify({
        version: 1,
        transactions: norm.transactions,
        budgets: norm.budgets,
        viewedMonth: norm.viewedMonth || core.currentMonth(todayNow()),
        wallets: norm.wallets,
        transfers: norm.transfers,
        recurring: norm.recurring,
        savingsGoals: norm.savingsGoals,
        groupExpenses: norm.groupExpenses,
        trash: norm.trash,
        isSample: parsed ? parsed.isSample === true : false
      }));
    } catch (e) {
      ui.checkoutStatus.textContent = 'Không lưu được vào Sổ Thu Chi vì trình duyệt chặn lưu trữ.';
      return;
    }
    draft.amount = amt.value;
    draft.confirmedTxId = tx.id;
    markEdited();
    renderDrafts();
    ui.checkoutStatus.textContent = 'Đã ghi nháp chi tiêu ' + formatAmountUnit(amt.value, 'đồng') + ' vào Sổ Thu Chi.';
    announce(ui.checkoutStatus.textContent);
  }

  function handleDraftListClick(e) {
    var btn = e.target && e.target.closest ? e.target.closest('button[data-action]') : null;
    if (!btn || !ui.draftList.contains(btn)) return;
    if (btn.dataset.action === 'confirm-draft') {
      confirmDraft(btn.dataset.id);
    } else if (btn.dataset.action === 'cancel-draft') {
      state.expenseDrafts = (state.expenseDrafts || []).filter(function (d) { return d.id !== btn.dataset.id; });
      markEdited();
      renderDrafts();
      ui.checkoutStatus.textContent = 'Đã hủy nháp chi tiêu. Khoản tiền này không được ghi vào Sổ Thu Chi.';
      announce(ui.checkoutStatus.textContent);
    }
  }

  function handleShoppingToCalendar() {
    var statusEl = ui.shoppingCalendarStatus;
    var nhipCore = window.NhipHocCore;
    if (!nhipCore) {
      statusEl.textContent = 'Thiếu công cụ Nhịp Học nên chưa đưa được vào lịch.';
      return;
    }
    var date = ui.shoppingCalendarDate.value;
    if (!core.isValidDay(date)) {
      statusEl.textContent = 'Hãy chọn ngày đi chợ hợp lệ.';
      ui.shoppingCalendarDate.focus();
      return;
    }
    var need = needItems();
    if (!need.length) {
      statusEl.textContent = shoppingItems().length
        ? 'Kho đã đủ nguyên liệu tuần này nên không cần tạo việc đi chợ.'
        : 'Tuần này chưa có món nào nên chưa có danh sách đi chợ để đưa vào lịch.';
      return;
    }
    var names = need.slice(0, 3).map(function (i) { return i.name; }).join(', ');
    var title = 'Đi chợ: ' + names + (need.length > 3 ? ' +' + (need.length - 3) + ' món khác' : '');
    var raw = null;
    try { raw = window.localStorage.getItem('nhip-hoc/v1'); } catch (e) { /* bỏ qua */ }
    var norm = null;
    var parsed = null;
    if (raw) {
      try { parsed = JSON.parse(raw); } catch (e) {
        statusEl.textContent = 'Dữ liệu Nhịp Học đang hỏng nên chưa đưa vào lịch được.';
        return;
      }
      norm = nhipCore.normalizeState(parsed);
      if (!norm) {
        statusEl.textContent = 'Dữ liệu Nhịp Học không hợp lệ nên chưa đưa vào lịch được.';
        return;
      }
    } else {
      norm = nhipCore.normalizeState({ tasks: [], sessions: [] });
    }
    var existing = null;
    norm.tasks.forEach(function (t) {
      if (!t.parentId && !t.done && t.text === title && t.scheduledDay === date) existing = t;
    });
    if (existing) {
      statusEl.textContent = 'Việc đi chợ ngày này đã có trong Nhịp Học nên không tạo trùng.';
      return;
    }
    norm.tasks.push({
      id: makeId(), text: title, estimate: 1, done: false, focusedCount: 0,
      createdDay: todayNow(), scheduledDay: date, dueDay: date, priority: 'medium', status: 'todo'
    });
    try {
      window.localStorage.setItem('nhip-hoc/v1', JSON.stringify({
        version: 1,
        tasks: norm.tasks,
        projects: norm.projects || [],
        sessions: norm.sessions,
        settings: norm.settings,
        pomodoroPresets: norm.pomodoroPresets || [],
        timerSession: norm.timerSession || null,
        isSample: parsed ? parsed.isSample === true : false
      }));
    } catch (e) {
      statusEl.textContent = 'Không lưu được vào Nhịp Học vì trình duyệt chặn lưu trữ.';
      return;
    }
    statusEl.textContent = 'Đã đưa danh sách đi chợ vào lịch Nhịp Học ngày ' + core.displayDay(date) + '.';
    announce(statusEl.textContent);
  }

  function wireExtraEvents() {
    if (ui.pantryForm) ui.pantryForm.addEventListener('submit', handlePantrySubmit);
    if (ui.btnSuggest) ui.btnSuggest.addEventListener('click', renderSuggestions);
    if (ui.templateForm) ui.templateForm.addEventListener('submit', handleTemplateSubmit);
    if (ui.priceForm) ui.priceForm.addEventListener('submit', handlePriceSubmit);
    if (ui.areaForm) ui.areaForm.addEventListener('submit', handleAreaSubmit);
    if (ui.btnCheckout) ui.btnCheckout.addEventListener('click', handleCheckout);
    if (ui.btnShoppingToCalendar) {
      ui.btnShoppingToCalendar.addEventListener('click', handleShoppingToCalendar);
      if (ui.shoppingCalendarDate && !ui.shoppingCalendarDate.value) {
        ui.shoppingCalendarDate.value = todayNow();
      }
    }
    if (ui.draftList) ui.draftList.addEventListener('click', handleDraftListClick);
    ['recipeFilterQuery', 'recipeFilterMinutes', 'recipeFilterExclude'].forEach(function (key) {
      var input = ui[key];
      if (input) input.addEventListener('input', renderRecipes);
    });
  }

  function renderAll() {
    renderSampleBanner();
    renderPlanner();
    renderShopping();
    renderRecipes();
    renderPantry();
    renderTemplates();
    renderPrices();
    renderAreas();
    renderDrafts();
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
    if (ui.recipeFilterQuery) ui.recipeFilterQuery.value = '';
    if (ui.recipeFilterMinutes) ui.recipeFilterMinutes.value = '';
    if (ui.recipeFilterExclude) ui.recipeFilterExclude.value = '';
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
      recipeFilterQuery: byId('recipe-filter-query'),
      recipeFilterMinutes: byId('recipe-filter-minutes'),
      recipeFilterExclude: byId('recipe-filter-exclude'),
      costEstimate: byId('cost-estimate'),
      btnCheckout: byId('btn-checkout'),
      checkoutStatus: byId('checkout-status'),
      shoppingCalendarDate: byId('shopping-calendar-date'),
      btnShoppingToCalendar: byId('btn-shopping-to-calendar'),
      shoppingCalendarStatus: byId('shopping-calendar-status'),
      pantryForm: byId('pantry-form'),
      pantryName: byId('pantry-name'),
      pantryAmount: byId('pantry-amount'),
      pantryUnit: byId('pantry-unit'),
      pantryExpires: byId('pantry-expires'),
      pantryError: byId('pantry-error'),
      pantryWarnings: byId('pantry-warnings'),
      pantryList: byId('pantry-list'),
      pantryEmpty: byId('pantry-empty'),
      btnSuggest: byId('btn-suggest'),
      suggestionList: byId('suggestion-list'),
      suggestionEmpty: byId('suggestion-empty'),
      templateForm: byId('template-form'),
      templateName: byId('template-name'),
      templateDays: byId('template-days'),
      templateWeeks: byId('template-weeks'),
      templateError: byId('template-error'),
      templateList: byId('template-list'),
      templateEmpty: byId('template-empty'),
      priceForm: byId('price-form'),
      priceName: byId('price-name'),
      priceUnit: byId('price-unit'),
      priceValue: byId('price-value'),
      priceError: byId('price-error'),
      priceList: byId('price-list'),
      areaForm: byId('area-form'),
      areaIngredient: byId('area-ingredient'),
      areaName: byId('area-name'),
      areaError: byId('area-error'),
      areaList: byId('area-list'),
      draftList: byId('draft-list'),
      draftEmpty: byId('draft-empty'),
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
    /* Lưu dữ liệu mẫu ngay lần mở đầu để trang chủ và Văn Phòng Hôm Nay đọc được cùng một nguồn. */
    if (state.isSample) {
      try { if (window.localStorage.getItem(STORAGE_KEY) === null) saveState(); } catch (e) { /* bỏ qua khi trình duyệt chặn lưu trữ */ }
    }
    wireEvents();
    wireExtraEvents();
    resetRecipeForm();
    renderAll();
    var hashRecipe = /^#recipe-(.+)$/.exec(window.location.hash || '');
    if (hashRecipe && !byId('recipe-' + hashRecipe[1])) {
      announce('Không tìm thấy món này (có thể đã bị xóa).');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

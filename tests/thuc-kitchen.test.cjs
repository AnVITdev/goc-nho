'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../thuc-don-tuan/assets/js/core.js');

test('07.5 chuẩn hóa đơn vị: cùng chiều quy về gốc, không quy thể tích thành khối lượng', () => {
  assert.deepEqual(core.convertAmount(1, 'kg'), { amount: 1000, unit: 'g', dimension: 'mass', factor: 1000 });
  assert.deepEqual(core.convertAmount(2, 'lít'), { amount: 2000, unit: 'ml', dimension: 'volume', factor: 1000 });
  assert.equal(core.convertAmount(3, 'quả').unit, 'quả');
  assert.equal(core.convertAmount(3, 'cái').unit, 'quả');
  assert.equal(core.normalizeUnit('hộp').dimension, 'other');
  assert.equal(core.ingredientKey('Thịt gà', 'kg'), core.ingredientKey('thịt gà', 'g'));
  assert.notEqual(core.ingredientKey('Sữa', 'l'), core.ingredientKey('Sữa', 'g'));
});

test('07.5+07.4 cộng dồn 1 kg + 200 g thành 1200 g, trừ tồn 300 g còn cần 900 g', () => {
  const recipes = [
    { id: 'r1', name: 'Thịt kho', servings: 2, ingredients: [{ name: 'Thịt ba chỉ', amount: 1, unit: 'kg' }] },
    { id: 'r2', name: 'Thịt xào', servings: 2, ingredients: [{ name: 'Thịt ba chỉ', amount: 200, unit: 'g' }] }
  ];
  const plan = [
    { date: '2026-12-21', recipeId: 'r1', servings: 2 },
    { date: '2026-12-22', recipeId: 'r2', servings: 2 }
  ];
  const shopping = core.aggregateShopping(plan, recipes);
  assert.equal(shopping.length, 1);
  assert.equal(shopping[0].amount, 1200);
  assert.equal(shopping[0].unit, 'g');

  const pantry = [
    { id: 'p1', name: 'Thịt ba chỉ', amount: 300, unit: 'g', dimension: 'mass', expiresDay: null, createdDay: '2026-12-20' }
  ];
  const need = core.shoppingMinusPantry(shopping, pantry, '2026-12-21');
  assert.equal(need.length, 1);
  assert.equal(need[0].need, 900);
});

test('khóa đã mua cũ theo kg được chuyển sang khóa g khi normalizeState', () => {
  const state = core.normalizeState({
    recipes: [], plan: [],
    bought: { '2026-12-21|thịt ba chỉ|kg': true }
  });
  assert.equal(state.bought['2026-12-21|thịt ba chỉ|g'], true);
});

test('07.1+07.2 kho theo lô: thêm bằng kg quy về g, lô hết hạn không tính khả dụng', () => {
  const added = core.validatePantryInput({ name: 'Gạo', amount: 2, unit: 'kg', expiresDay: '2027-01-31' });
  assert.equal(added.ok, true);
  assert.equal(added.value.amount, 2000);
  assert.equal(added.value.unit, 'g');

  const pantry = core.cleanPantry([
    { id: 'a', name: 'Sữa', amount: 500, unit: 'ml', expiresDay: '2026-12-20', createdDay: '2026-12-01' },
    { id: 'b', name: 'Sữa', amount: 1, unit: 'l', expiresDay: '2026-12-28', createdDay: '2026-12-10' }
  ]);
  const available = core.availableByIngredient(pantry, '2026-12-21');
  assert.equal(available[core.ingredientKey('Sữa', 'ml')].amount, 1000);
  const warnings = core.pantryWarnings(pantry, '2026-12-21', 7);
  assert.equal(warnings.expired.length, 1);
  assert.equal(warnings.expiringSoon.length, 1);
});

test('07.3 gợi ý món từ nguyên liệu sẵn có xếp theo số nguyên liệu thiếu', () => {
  const recipes = [
    { id: 'r1', name: 'Cơm rang', servings: 2, ingredients: [{ name: 'Cơm', amount: 300, unit: 'g' }, { name: 'Trứng', amount: 2, unit: 'quả' }] },
    { id: 'r2', name: 'Phở gà', servings: 2, ingredients: [{ name: 'Gà', amount: 500, unit: 'g' }] }
  ];
  const pantry = [
    { id: 'p1', name: 'Cơm', amount: 500, unit: 'g', expiresDay: null, createdDay: null },
    { id: 'p2', name: 'Trứng', amount: 2, unit: 'cái', expiresDay: null, createdDay: null }
  ];
  const suggestions = core.suggestRecipes(recipes, pantry, '2026-12-21');
  assert.equal(suggestions[0].name, 'Cơm rang');
  assert.equal(suggestions[0].missing.length, 0);
  assert.equal(suggestions[1].missing.length, 1);
  assert.equal(suggestions[1].missing[0].need, 500);
});

test('07.7 lọc món theo thời gian nấu và nguyên liệu loại trừ không dấu', () => {
  const recipes = [
    { id: 'r1', name: 'Nhanh', minutes: 10, ingredients: [{ name: 'Trứng', amount: 1, unit: 'quả' }] },
    { id: 'r2', name: 'Chậm', minutes: 90, ingredients: [{ name: 'Thịt gà', amount: 500, unit: 'g' }] }
  ];
  assert.deepEqual(core.filterRecipes(recipes, { maxMinutes: 30 }).map((r) => r.id), ['r1']);
  assert.deepEqual(core.filterRecipes(recipes, { excludeIngredients: ['trung'] }).map((r) => r.id), ['r2']);
  assert.deepEqual(core.filterRecipes(recipes, { query: 'cham' }).map((r) => r.id), ['r2']);
});

test('07.8+07.9 giá gần nhất theo đơn vị gốc và dự toán chi phí thực đơn', () => {
  const normalized = core.normalizePriceInput({ name: 'Thịt ba chỉ', unit: 'kg', price: 180000 });
  assert.equal(normalized.ok, true);
  assert.equal(normalized.value.pricePerUnit, 180);
  assert.equal(normalized.value.key, core.ingredientKey('Thịt ba chỉ', 'g'));

  let book = core.upsertPrice([], normalized.value, 1000);
  book = core.upsertPrice(book, core.normalizePriceInput({ name: 'Thịt ba chỉ', unit: 'kg', price: 170000 }).value, 2000);
  assert.equal(book.length, 1);
  assert.equal(book[0].pricePerUnit, 170);

  const recipes = [{
    id: 'r1', name: 'Thịt kho', servings: 2,
    ingredients: [
      { name: 'Thịt ba chỉ', amount: 1, unit: 'kg' },
      { name: 'Hành lá', amount: 50, unit: 'g' }
    ]
  }];
  const estimate = core.estimateMealCost([{ date: '2026-12-21', recipeId: 'r1', servings: 2 }], recipes, book);
  assert.equal(estimate.totalKnown, 170000);
  assert.equal(estimate.unknownCount, 1);
});

test('07.6 mẫu thực đơn áp dụng nhiều tuần, không trùng ngày+món đã có', () => {
  const template = core.cleanMenuTemplate({
    id: 'tpl1', name: 'Tuần mẫu',
    days: [
      { offset: 0, recipeId: 'r1', servings: 2 },
      { offset: 2, recipeId: 'r2', servings: 4 }
    ]
  });
  const recipes = [{ id: 'r1' }, { id: 'r2' }];
  const existing = [{ date: '2026-12-21', recipeId: 'r1', servings: 2 }];
  const applied = core.applyMenuTemplate(template, '2026-12-21', 2, existing, recipes);
  assert.deepEqual(applied.map((e) => e.date), ['2026-12-23', '2026-12-28', '2026-12-30']);
  assert.equal(core.validateMenuTemplate({ name: '', days: [] }).ok, false);
});

test('07.10 nhóm đồ cần mua theo khu vực cửa hàng, chưa phân khu đứng cuối', () => {
  const items = [
    { key: 'thịt|g', name: 'Thịt', unit: 'g', amount: 100 },
    { key: 'rau|g', name: 'Rau muống', unit: 'g', amount: 200 },
    { key: 'sữa|ml', name: 'Sữa', unit: 'ml', amount: 500 }
  ];
  const grouped = core.shoppingWithAreas(items, [
    { ingredientName: 'Thịt', area: 'Quầy thịt' },
    { ingredientName: 'Sữa', area: 'Quầy sữa' }
  ]);
  assert.deepEqual(grouped.map((g) => g.area), ['Quầy sữa', 'Quầy thịt', 'Chưa phân khu']);
});

test('07.11 chữ ký chốt mua ổn định theo thứ tự; 07.12 trừ kho FEFO và hoàn tác', () => {
  const a = [{ key: 'b|g', name: 'B', unit: 'g', need: 100 }, { key: 'a|g', name: 'A', unit: 'g', need: 50 }];
  assert.equal(core.checkoutSignature(a), core.checkoutSignature([a[1], a[0]]));

  const recipe = {
    id: 'r1', servings: 2,
    ingredients: [{ name: 'Thịt ba chỉ', amount: 1, unit: 'kg' }]
  };
  const pantry = [
    { id: 'new', name: 'Thịt ba chỉ', amount: 800, unit: 'g', dimension: 'mass', expiresDay: '2026-12-30', createdDay: '2026-12-20' },
    { id: 'old', name: 'Thịt ba chỉ', amount: 500, unit: 'g', dimension: 'mass', expiresDay: '2026-12-22', createdDay: '2026-12-10' },
    { id: 'gone', name: 'Thịt ba chỉ', amount: 900, unit: 'g', dimension: 'mass', expiresDay: '2026-12-01', createdDay: '2026-11-01' }
  ];
  const result = core.deductPantry(pantry, recipe, 2, '2026-12-21');
  assert.equal(result.missing.length, 0);
  assert.equal(result.deductions[0].pantryId, 'old', 'lô hết hạn sớm dùng trước');
  const byIdResult = {};
  result.pantry.forEach((p) => { byIdResult[p.id] = p.amount; });
  assert.equal(byIdResult.old, 0);
  assert.equal(byIdResult.new, 300);
  assert.equal(byIdResult.gone, 900, 'lô đã hết hạn không bị trừ');

  const restored = core.restorePantry(result.pantry, result.deductions);
  const byIdRestored = {};
  restored.forEach((p) => { byIdRestored[p.id] = p.amount; });
  assert.equal(byIdRestored.old, 500);
  assert.equal(byIdRestored.new, 800);

  const short = core.deductPantry([{ id: 'x', name: 'Thịt ba chỉ', amount: 100, unit: 'g', expiresDay: null, createdDay: null }], recipe, 2, '2026-12-21');
  assert.equal(short.missing[0].amount, 900);
});

test('normalizeState giữ kho/giá/mẫu và trường đã nấu của kế hoạch', () => {
  const state = core.normalizeState({
    recipes: [{ id: 'r1', name: 'Món', minutes: 10, servings: 2, ingredients: [{ name: 'Gạo', amount: 100, unit: 'g' }] }],
    plan: [{
      id: 'e1', date: '2026-12-21', recipeId: 'r1', servings: 2, cooked: true,
      deductions: [{ pantryId: 'p1', name: 'Gạo', unit: 'g', amount: 100 }]
    }],
    pantry: [{ id: 'p1', name: 'Gạo', amount: 1, unit: 'kg', expiresDay: null }],
    priceBook: [{ key: 'gạo|g', name: 'Gạo', unit: 'g', pricePerUnit: 20, updatedAt: 5 }]
  });
  assert.equal(state.plan[0].cooked, true);
  assert.equal(state.plan[0].deductions[0].amount, 100);
  assert.equal(state.pantry[0].amount, 1000);
  assert.equal(state.priceBook[0].pricePerUnit, 20);
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../so-thu-chi/assets/js/core.js');

test('tương thích v1: giao dịch cũ vào ví chính mặc định, chưa có ví khác thì tự thêm ví chính', () => {
  const state = core.normalizeState({
    transactions: [
      { id: 't1', type: 'income', amount: 5000000, category: 'Lương', date: '2026-12-01', note: '' }
    ],
    budgets: {},
    viewedMonth: '2026-12'
  });
  assert.equal(state.transactions[0].walletId, 'main');
  assert.deepEqual(state.transactions[0].splits, []);
  assert.deepEqual(state.wallets.map((w) => w.id), ['main']);
  assert.deepEqual(state.transfers, []);
  assert.deepEqual(state.recurring, []);
  assert.deepEqual(state.trash, []);
});

test('06.7 giao dịch tách nhiều nhóm: tổng phần tách phải đúng, hạn mức tính theo phần tách', () => {
  const bad = core.validateTransaction({
    type: 'expense', amount: 300000, category: 'Ăn uống', date: '2026-12-10',
    splits: [{ category: 'Ăn uống', amount: 100000 }]
  });
  assert.equal(bad.ok, false);

  // splits rỗng = không tách (Thực Đơn ghi nháp chi tiêu với splits: [])
  const noSplit = core.validateTransaction({
    type: 'expense', amount: 150000, category: 'Ăn uống', date: '2026-12-24', walletId: 'main', splits: []
  });
  assert.equal(noSplit.ok, true);
  assert.deepEqual(noSplit.value.splits, []);

  const state = core.normalizeState({
    transactions: [{
      id: 't1', type: 'expense', amount: 300000, category: 'Ăn uống', date: '2026-12-10', note: '',
      splits: [
        { category: 'Ăn uống', amount: 200000 },
        { category: 'Đi lại', amount: 100000 }
      ]
    }],
    budgets: { 'Ăn uống': 150000 },
    wallets: [{ id: 'main', name: 'Ví chính', initialBalance: 0 }]
  });
  const progress = core.budgetProgress(state.transactions, state.budgets, '2026-12');
  assert.equal(progress[0].spent, 200000);
  assert.equal(progress[0].over, true);
  const byCat = core.byCategory(state.transactions, '2026-12', 'expense');
  assert.ok(byCat.some((c) => c.category === 'Đi lại' && c.total === 100000));
});

test('06.1+06.2 nhiều ví và chuyển nội bộ tách khỏi thu chi, đối chiếu tổng không đổi', () => {
  const state = core.normalizeState({
    wallets: [
      { id: 'main', name: 'Ví chính', initialBalance: 1000000 },
      { id: 'bank', name: 'Ngân hàng', initialBalance: 2000000 }
    ],
    transactions: [
      { id: 't1', type: 'income', amount: 500000, category: 'Lương', date: '2026-12-01', walletId: 'main' },
      { id: 't2', type: 'expense', amount: 300000, category: 'Ăn uống', date: '2026-12-02', walletId: 'bank' }
    ],
    transfers: [
      { id: 'x1', fromWalletId: 'main', toWalletId: 'bank', amount: 700000, date: '2026-12-05', note: 'gửi tiết kiệm' }
    ]
  });
  const rows = core.walletBalances(state);
  const main = rows.find((r) => r.walletId === 'main');
  const bank = rows.find((r) => r.walletId === 'bank');
  assert.equal(main.balance, 1000000 + 500000 - 700000);
  assert.equal(bank.balance, 2000000 - 300000 + 700000);
  assert.equal(core.totalBalance(state), 3200000);

  const month = core.summarizeMonth(state.transactions, '2026-12');
  assert.equal(month.income, 500000, 'chuyển nội bộ không tính là thu');
  assert.equal(month.expense, 300000, 'chuyển nội bộ không tính là chi');

  assert.equal(core.validateTransfer({
    fromWalletId: 'main', toWalletId: 'main', amount: 1000, date: '2026-12-01'
  }).ok, false);
});

test('06.4+06.5 khoản định kỳ có hàng chờ xác nhận và lịch hóa đơn sắp đến', () => {
  const recurring = core.cleanRecurring({
    id: 'r1', name: 'Tiền điện', type: 'expense', amount: 450000, category: 'Điện nước',
    walletId: 'main', dayOfMonth: 10, active: true, startPeriod: '2026-11',
    confirmedPeriods: ['2026-11']
  });
  const pending = core.pendingRecurring([recurring], '2026-12-21');
  assert.deepEqual(pending.map((p) => p.period), ['2026-12']);
  assert.equal(pending[0].dueDay, '2026-12-10');

  const tx = core.makeTransactionFromRecurring(recurring, '2026-12');
  assert.equal(tx.date, '2026-12-10');
  assert.equal(tx.amount, 450000);

  const confirmed = Object.assign({}, recurring, { confirmedPeriods: ['2026-11', '2026-12'] });
  assert.deepEqual(core.pendingRecurring([confirmed], '2026-12-21'), []);

  const bills = core.upcomingBills([recurring], '2026-12-05', 14);
  assert.ok(bills.some((b) => b.kind === 'upcoming' && b.dueDay === '2026-12-10'));
  const billPending = core.upcomingBills([recurring], '2026-12-21', 14);
  assert.ok(billPending.some((b) => b.kind === 'pending' && b.period === '2026-12'));
});

test('06.6 mục tiêu tiết kiệm theo tiến độ', () => {
  const goal = core.cleanSavingsGoal({
    id: 'g1', name: 'Quỹ dự phòng', targetAmount: 10000000, currentAmount: 2500000, deadlineDay: '2027-06-30'
  });
  assert.deepEqual(core.savingsProgress(goal), { pct: 25, remaining: 7500000 });
  assert.equal(core.validateSavingsGoal({ name: '', targetAmount: 1000 }).ok, false);
});

test('06.8 chia chi phí nhóm: số tiền lẻ chia đều theo thứ tự, cân bằng từng người', () => {
  assert.deepEqual(core.splitEqualAmount(100000, 3), [33334, 33333, 33333]);
  const group = core.cleanGroupExpense({
    id: 'gr1', title: 'Ăn tối', totalAmount: 300000, date: '2026-12-20',
    participants: ['An', 'Bình', 'Chi'], paidBy: 'An'
  });
  const balances = core.memberBalances([group]);
  assert.equal(balances.find((b) => b.name === 'An').balance, 200000);
  assert.equal(balances.find((b) => b.name === 'Bình').balance, -100000);
  assert.equal(core.validateGroupExpense({
    title: 'X', totalAmount: 1000, date: '2026-12-20', participants: ['An'], paidBy: 'An'
  }).ok, false);
});

test('06.9 tìm/lọc giao dịch nhiều điều kiện và 06.10 so sánh dòng tiền tháng', () => {
  const txs = [
    { id: '1', type: 'income', amount: 5000000, category: 'Lương', date: '2026-11-01', note: 'tháng 11', walletId: 'main' },
    { id: '2', type: 'expense', amount: 1500000, category: 'Ăn uống', date: '2026-12-02', note: 'ăn trưa', walletId: 'main' },
    { id: '3', type: 'expense', amount: 500000, category: 'Đi lại', date: '2026-12-03', note: 'xăng', walletId: 'bank' }
  ];
  assert.deepEqual(
    core.filterTransactions(txs, { query: 'an trua' }).map((t) => t.id),
    ['2']
  );
  assert.deepEqual(
    core.filterTransactions(txs, { type: 'expense', walletId: 'bank' }).map((t) => t.id),
    ['3']
  );
  assert.deepEqual(
    core.filterTransactions(txs, { fromMonth: '2026-12', minAmount: 1000000 }).map((t) => t.id),
    ['2']
  );

  const flow = core.cashflowByMonth(txs, ['2026-11', '2026-12']);
  assert.equal(flow[0].balance, 5000000);
  assert.equal(flow[1].balance, -2000000);
  assert.equal(flow[1].expense, 2000000);
});

test('06.11 CSV ánh xạ cột, nhập hai lần lần hai toàn trùng', () => {
  const csv = 'Ngày,Loại,Nhóm,Số tiền,Ghi chú,Ví\r\n01/12/2026,Thu vào,Lương,"5,000,000",tháng 12,Ngân hàng\r\n02/12/2026,Chi ra,Ăn uống,150000,ăn trưa,';
  const parsed = core.parseTransactionsCsv(csv);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].errors.length, 0);
  assert.equal(parsed.items[0].input.date, '2026-12-01');
  assert.equal(parsed.items[0].input.amount, 5000000);
  assert.equal(parsed.items[0].input.walletName, 'Ngân hàng');
  assert.equal(parsed.items[1].input.type, 'expense');

  const items = parsed.items.filter((i) => !i.errors.length).map((i) => i.input);
  const first = core.findTransactionDuplicates(items, []);
  assert.equal(first.fresh.length, 2);
  const second = core.findTransactionDuplicates(items, first.fresh.map((f, idx) => Object.assign({ id: 'x' + idx }, f)));
  assert.equal(second.fresh.length, 0, 'nhập cùng CSV lần hai đều trùng');
  assert.equal(second.duplicates.length, 2);
});

test('06.12 thùng rác giữ giao dịch đã xóa để hoàn tác', () => {
  const state = core.normalizeState({
    transactions: [],
    trash: [
      {
        tx: { id: 't9', type: 'expense', amount: 50000, category: 'Xăng', date: '2026-12-01' },
        deletedAt: 123, index: 2
      },
      { tx: { id: 'bad', type: 'expense', amount: 'rác', category: 'X', date: '2026-12-01' }, deletedAt: 1, index: 0 }
    ]
  });
  assert.equal(state.trash.length, 1);
  assert.equal(state.trash[0].tx.id, 't9');
  assert.equal(state.trash[0].index, 2);
});

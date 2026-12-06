export const expenseCategories = ['Mess & meals', 'Hostel', 'Transport', 'Study', 'Personal', 'Other'];
export const incomeCategories = ['Allowance', 'Income', 'Refund'];
export const methods = ['UPI', 'Cash', 'Card', 'Bank', 'Other'];
export const sources = ['manual', 'sms', 'csv'];
export const maxFileBytes = 2_000_000;
const limit = 100_000_000_00;

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value, index) => String(value).padStart(index ? 2 : 4, '0')).join('-');
}

export function validDate(value) {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function paise(value, allowZero = false) {
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(value).trim());
  const number = match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : NaN;
  if (!Number.isSafeInteger(number) || number < Number(!allowZero) || number > limit) {
    throw new Error('Enter a valid rupee amount with up to two decimal places.');
  }
  return number;
}

export const money = value => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: value % 100 ? 2 : 0
}).format(value / 100);

export function emptyState() {
  return {version: 1, transactions: [], plan: {opening: 0, allowanceDate: '', caps: {}}, bills: []};
}

function amountValid(value, min = 0) {
  return Number.isSafeInteger(value) && value >= min && value <= limit;
}

export function checkTransaction(t) {
  const cats = t?.kind === 'expense' ? expenseCategories : t?.kind === 'income' ? incomeCategories : [];
  if (!t || typeof t.id !== 'string' || !/^[\w-]{1,64}$/.test(t.id) ||
      typeof t.name !== 'string' || !t.name.trim() || t.name.length > 80 ||
      !amountValid(t.amount, 1) || !validDate(t.date) || !cats.includes(t.category) ||
      !methods.includes(t.method) || !sources.includes(t.source)) {
    throw new Error('Check the transaction name, amount, date, type and category.');
  }
  return {id: t.id, name: t.name.trim(), amount: t.amount, date: t.date,
    kind: t.kind, category: t.category, method: t.method, source: t.source};
}

export function validateState(state) {
  if (state?.version !== 1 || !Array.isArray(state.transactions) || !Array.isArray(state.bills) ||
      state.transactions.length > 5000 || state.bills.length > 500 || !state.plan ||
      !Number.isSafeInteger(state.plan.opening) || Math.abs(state.plan.opening) > limit ||
      !(state.plan.allowanceDate === '' || validDate(state.plan.allowanceDate)) ||
      !state.plan.caps || typeof state.plan.caps !== 'object' || Array.isArray(state.plan.caps)) {
    throw new Error('This data is invalid or uses an unsupported format.');
  }
  const caps = Object.fromEntries(Object.entries(state.plan.caps).map(([category, amount]) => {
    if (!expenseCategories.includes(category) || !amountValid(amount)) throw new Error('Invalid budget cap.');
    return [category, amount];
  }));
  const transactions = state.transactions.map(checkTransaction);
  const bills = state.bills.map(bill => {
    if (!bill || typeof bill.id !== 'string' || !/^[\w-]{1,64}$/.test(bill.id) ||
        !validDate(bill.date) || !amountValid(bill.amount, 1) ||
        typeof bill.name !== 'string' || !bill.name.trim() || bill.name.length > 80) {
      throw new Error('Invalid upcoming bill.');
    }
    return {id: bill.id, date: bill.date, amount: bill.amount, name: bill.name.trim()};
  });
  for (const entries of [transactions, bills]) {
    if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error('Duplicate record IDs.');
  }
  return {version: 1, transactions, bills, plan: {opening: state.plan.opening, allowanceDate: state.plan.allowanceDate, caps}};
}

export function summarize(state, today) {
  const posted = state.transactions.filter(t => t.date <= today);
  const monthly = posted.filter(t => t.date.startsWith(today.slice(0, 7)));
  const spending = Object.fromEntries(expenseCategories.map(cat => [cat, 0]));
  let monthIncome = 0;
  let monthExpenses = 0;
  for (const t of monthly) {
    if (t.kind === 'income') monthIncome += t.amount;
    else {
      monthExpenses += t.amount;
      spending[t.category] += t.amount;
    }
  }
  const balance = posted.reduce((sum, t) => sum + (t.kind === 'income' ? t.amount : -t.amount), state.plan.opening);
  const allowance = state.plan.allowanceDate;
  const days = allowance && allowance > today ? (Date.parse(allowance) - Date.parse(today)) / 86400000 : null;
  const reserved = state.bills.filter(bill => !days || bill.date <= allowance).reduce((sum, bill) => sum + bill.amount, 0);
  const available = balance - reserved;
  return {balance, days, reserved, available, daily: days ? Math.max(0, Math.floor(available / days)) : null,
    spending, monthIncome, monthExpenses};
}

export function transactionKey(t) {
  return JSON.stringify([t.date, t.kind, t.amount, t.method, t.name.trim().toLowerCase().replace(/\s+/g, ' ')]);
}

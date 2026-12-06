import {reviewView, wireReview} from './review.js';
import {checkTransaction, emptyState, expenseCategories, incomeCategories, localDate, methods,
  maxFileBytes, money, paise, summarize, transactionKey, validateState} from './core.js';
import {parseAlert, parseCSV} from './imports.js';
import {encryptBackup, decryptBackup} from './backup.js';

const $ = id => document.getElementById(id);
const key = 'pocket-semester-v1';
const routes = ['overview', 'transactions', 'budget', 'review', 'settings'];
const dateLabel = date => new Intl.DateTimeFormat('en-IN', {dateStyle: 'medium', timeZone: 'UTC'})
  .format(new Date(date + 'T00:00:00Z'));
const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
const rupees = value => (value / 100).toFixed(2);
const options = (values, current) => values.map(value =>
  `<option${value === current ? ' selected' : ''}>${escape(value)}</option>`).join('');
const id = () => crypto.randomUUID();
const empty = message => `<p class="empty">${message}</p>`;
let saved = emptyState();
let raw;
let loadError = '';
let sample = null;
let editing = null;
let source = 'manual';
let filter = 'all';
let query = '';
let confirmationPending = false;
let importRunning = false;
let csvDraft = null;
let renderedDate = '';

function load() {
  loadError = '';
  try {
    raw = localStorage.getItem(key);
    saved = raw ? validateState(JSON.parse(raw)) : emptyState();
  } catch {
    loadError = 'Stored data could not be opened. You can restore an encrypted backup from Settings.';
  }
}

load();
const state = () => sample ?? saved;

function commit(next, recover = false) {
  const clean = validateState(next);
  if (sample) sample = clean;
  else {
    if (loadError && !recover) throw new Error('Restore a backup before changing this data.');
    if (localStorage.getItem(key) !== raw) {
      load();
      render();
      throw new Error('Records changed in another tab. Review the latest data and try again.');
    }
    const serialized = JSON.stringify(clean);
    localStorage.setItem(key, serialized);
    saved = clean;
    raw = serialized;
    loadError = '';
  }
  render();
}

function notice(message) {
  $('notice').textContent = message || loadError;
}

function showConfirm(message) {
  if (confirmationPending) return Promise.resolve(false);
  confirmationPending = true;
  const dialog = $('confirmation');
  $('confirm-text').textContent = message;
  dialog.returnValue = 'cancel';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => {
    confirmationPending = false;
    resolve(dialog.returnValue === 'confirm');
  }, {once: true}));
}

function sampleState() {
  const now = new Date();
  const next = new Date(now);
  next.setDate(next.getDate() + 8);
  const tx = [
    ['Monthly allowance', 650000, 'Allowance', 'income', 'UPI'],
    ['Campus mess', 95000, 'Mess & meals', 'expense', 'UPI'],
    ['Hostel laundry', 24000, 'Hostel', 'expense', 'Cash'],
    ['Metro recharge', 30000, 'Transport', 'expense', 'UPI'],
    ['Lab notebook', 18500, 'Study', 'expense', 'Cash']
  ].map(([name, amount, category, kind, method], index) => {
    const day = new Date(now);
    day.setDate(Math.max(1, now.getDate() - 4 + index));
    return {id: id(), name, amount, category, kind, method, source: 'manual', date: localDate(day)};
  });
  return {version: 1, transactions: tx,
    plan: {opening: 0, allowanceDate: localDate(next), caps: {'Mess & meals': 240000, Hostel: 160000, Transport: 85000}},
    bills: [{id: id(), name: 'Hostel utilities', amount: 80000, date: localDate(next)}]};
}

function heading(title, help, actions = '') {
  return `<div class="heading"><div><h1>${title}</h1><p>${help}</p></div><div class="actions">${actions}</div></div>`;
}
const addButtons = '<button class="outline" data-action="sms">Import SMS</button><button class="primary" data-action="add">+ Add transaction</button>';

function sortedTransactions() {
  return state().transactions.slice().reverse().sort((a, b) => b.date.localeCompare(a.date));
}

function records(entries, editable = false) {
  if (!entries.length) return empty('No transactions to show.');
  return `<ul class="list">${entries.map(t => `<li>
    <div class="record"><span class="badge" aria-hidden="true">${t.kind === 'income' ? '+' : '−'}</span>
    <div><strong>${escape(t.name)}</strong><p class="meta">${t.category} · ${t.method} · ${dateLabel(t.date)}</p></div></div>
    <div class="record-actions"><strong class="${t.kind}">${t.kind === 'income' ? '+' : '−'}${money(t.amount)}</strong>
    ${editable ? `<button data-action="edit" data-id="${t.id}">Edit</button>
      <button class="danger" data-action="delete" data-id="${t.id}">Delete</button>` : ''}</div></li>`).join('')}</ul>`;
}

function budgets(summary) {
  const caps = state().plan.caps;
  return expenseCategories.map(cat => {
    const spent = summary.spending[cat];
    const cap = caps[cat];
    if (!spent && cap === undefined) return '';
    return `<div class="budget-line"><strong>${cat}</strong><span class="meta">${money(spent)}
      ${cap !== undefined ? ' / ' + money(cap) : ''}</span>
      ${cap !== undefined ? `<progress aria-label="${cat} budget used" max="${cap || 1}"
        value="${Math.min(spent, cap || 1)}"></progress>
        ${spent > cap ? `<span class="danger meta">${money(spent - cap)} over budget</span>` : ''}` : ''}</div>`;
  }).join('') || empty('Set a monthly cap for mess, hostel or another category.');
}

function weekChart() {
  const days = [];
  for (let offset = 6; offset >= 0; offset--) {
    const day = new Date();
    day.setDate(day.getDate() - offset);
    const key = localDate(day);
    const sum = state().transactions.filter(t => t.date === key && t.kind === 'expense')
      .reduce((total, t) => total + t.amount, 0);
    days.push({label: day.toLocaleDateString('en-IN', {weekday: 'short'}), sum});
  }
  const max = Math.max(1, ...days.map(d => d.sum));
  return '<div class="week-chart">' + days.map((d, index) => {
    const height = Math.round(70 * d.sum / max);
    return `<div class="column"><span>${money(d.sum)}</span><svg viewBox="0 0 40 72" aria-hidden="true">
      <rect class="track" x="8" y="1" width="24" height="70" rx="3"/>
      <rect class="bar-fill ${index === 6 ? 'today' : ''}" x="8" y="${71-height}" width="24" height="${height}" rx="3"/>
      </svg><small>${d.label}</small></div>`;
  }).join('') + '</div>';
}
function overview(summary) {
  const days = summary.days;
  const explanation = days
    ? `${days} ${days === 1 ? 'day' : 'days'} until your allowance on ${dateLabel(state().plan.allowanceDate)}. ${money(summary.reserved)} set aside for bills.`
    : 'Set your next allowance date in Budget to calculate a daily amount.';
  return heading('Semester ledger', 'Your balance, bills and daily spending room.', addButtons) +
    `<div class="overview-lead"><section class="hero"><div class="pass-body"><h2>Safe to spend</h2>
    <strong>${days ? money(summary.daily) + ' <small>/ day</small>' : '—'}</strong>
    <p>${explanation}</p>${summary.available < 0 ? `<p>Shortfall of ${money(-summary.available)} after reserves.</p>` : ''}
    <a href="#budget">Manage plan →</a></div><div class="stub" aria-hidden="true"><span>₹</span><i></i></div></section>
    <section class="card week"><div class="section-heading"><h2>Last 7 days</h2></div>${weekChart()}</section></div>
    <div class="stats">
      <section class="card stat"><p>Available balance</p><strong>${money(summary.balance)}</strong></section>
      <section class="card stat"><p>Spent this month</p><strong>${money(summary.monthExpenses)}</strong></section>
      <section class="card stat"><p>Received this month</p><strong>${money(summary.monthIncome)}</strong></section>
    </div>
    <a href="#review" class="review-banner"><div><strong>Personal AI review</strong><p>Test a purchase or see how a late allowance changes your plan.</p></div><b aria-hidden="true">→</b></a>
    <div class="dashboard-grid">
      <section class="card"><div class="section-heading"><h2>Recent activity</h2><a href="#transactions">View all</a></div>
        ${records(sortedTransactions().slice(0, 5))}</section>
      <section class="card"><div class="section-heading"><h2>Category spending</h2><a href="#budget">Manage</a></div>
        ${budgets(summary)}</section>
    </div>`;
}

function transactionList() {
  return records(sortedTransactions().filter(t =>
    (filter === 'all' || t.kind === filter) &&
    `${t.name} ${t.category} ${t.method}`.toLowerCase().includes(query.trim().toLowerCase())), true);
}

function transactions() {
  return heading('Transactions', 'Add expenses and income or review an imported alert.', addButtons) +
    `<div class="stack"><section class="card">
      <div class="section-heading"><h2>Transaction history</h2><button data-action="csv-template">CSV template</button></div>
      <div class="fields"><label>Search<input id="search" type="search" value="${escape(query)}" placeholder="Name, category or payment method"></label>
      <label>Type<select id="filter">${options(['all', 'expense', 'income'], filter)}</select></label></div>
      <div id="records">${transactionList()}</div></section>
      <section class="card"><h2>Import CSV</h2><p class="hint">Use the template columns. Review valid rows before importing.</p>
      <label class="fields">Choose CSV file<input id="csv-file" type="file" accept=".csv,text/csv"></label>
      <div id="csv-review">${csvReview()}</div></section></div>`;
}

function csvReview() {
  if (!csvDraft) return '';
  return `<p class="hint">${csvDraft.rows.length} valid rows. ${csvDraft.duplicateCount} match existing entries and will be skipped.
    Showing the first ${Math.min(10, csvDraft.rows.length)} rows.</p>
    ${records(csvDraft.rows.slice(0, 10))}
    ${csvDraft.pending.length ? `<button class="primary" data-action="save-csv">Import ${csvDraft.pending.length} ${csvDraft.pending.length === 1 ? 'transaction' : 'transactions'}</button>` : ''}
    <button data-action="clear-csv">Clear preview</button>`;
}

function budget(summary) {
  const {plan, bills} = state();
  return heading('Budget', 'Plan around your next allowance and keep campus costs in view.') +
    `<div class="dashboard-grid"><div class="stack">
      <section class="card"><h2>Allowance plan</h2><form id="plan-form"><div class="fields">
      <label>Opening balance (₹)<input name="opening" inputmode="decimal" value="${rupees(plan.opening)}" required></label>
      <label>Next allowance date<input name="allowance" type="date" value="${plan.allowanceDate}"></label></div>
      <p class="hint">Enter your balance before the first recorded transaction. Recorded income and expenses update it.</p>
      <div class="fields">${expenseCategories.map(cat => `<label>${cat} cap (₹)<input name="${cat}" inputmode="decimal"
        placeholder="No cap" value="${plan.caps[cat] === undefined ? '' : rupees(plan.caps[cat])}"></label>`).join('')}</div>
      <button class="primary">Save plan</button></form></section>
      <section class="card"><h2>Monthly category spending</h2>${budgets(summary)}</section>
    </div><section class="card"><h2>Upcoming bills</h2>
      <p class="hint">Bills due by the allowance date and overdue bills reduce safe-to-spend.</p>
      ${bills.length ? `<ul class="list">${bills.slice().sort((a,b) => a.date.localeCompare(b.date)).map(bill =>
        `<li><div><strong>${escape(bill.name)}</strong><p class="meta">${dateLabel(bill.date)} · ${money(bill.amount)}</p></div>
          <div class="record-actions"><button data-action="pay" data-id="${bill.id}">Record payment</button>
          <button class="danger" data-action="remove-bill" data-id="${bill.id}">Remove</button></div></li>`).join('')}</ul>` : empty('No upcoming bills.')}
      <form id="bill-form"><div class="fields">
      <label class="wide">Bill name<input name="name" maxlength="80" required placeholder="e.g. Hostel electricity"></label>
      <label>Amount (₹)<input name="amount" inputmode="decimal" required></label>
      <label>Due date<input name="date" type="date" required value="${localDate()}"></label></div>
      <button class="primary">Add bill</button></form></section></div>`;
}

function settings() {
  return heading('Settings', 'Manage the records kept on this device.') +
    `<div class="stack"><section class="card"><h2>Encrypted backup</h2>
    <p class="hint">Use a backup to transfer records between your phone and browser. Restoring replaces the current records and budget.</p>
    ${sample ? empty('Exit sample mode to back up or restore your own records.') : `
    <form id="backup-form">
      <div class="fields"><label class="wide">Backup passphrase<input name="passphrase" type="password"
        autocomplete="off" minlength="12" required></label>
      <label class="wide">Backup file (for restore)<input name="file" type="file" accept=".json,application/json"></label></div>
      <div class="actions"><button class="primary" value="export">Download encrypted backup</button>
      <button value="restore">Restore backup</button></div>
      <p class="hint">Use at least 12 characters and keep the passphrase somewhere safe.</p>
    </form>`}</section>
    <section class="card"><h2>Data on this device</h2><p class="hint">Records stay within this browser profile or Android app.
    Clearing site or app data removes your records. Raw SMS text is discarded after extraction or closing the editor.
    Local records use browser or app storage. Exported backups are encrypted.</p>
    ${sample ? '' : '<button class="danger" data-action="reset">Delete all local records</button>'}</section></div>`;
}

function render() {
  const hash = location.hash.slice(1);
  const route = routes.includes(hash) ? hash : 'overview';
  const today = localDate();
  renderedDate = today;
  const summary = summarize(state(), today);
  $('period').textContent = sample ? 'Sample data · changes are temporary' :
    new Intl.DateTimeFormat('en-IN', {month: 'long', year: 'numeric'}).format(new Date());
  $('sample-button').textContent = sample ? 'Exit sample mode' : 'Try sample data';
  document.querySelectorAll('nav a').forEach(a => {
    if (a.hash === '#' + route) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  $('page').innerHTML = route === 'overview' ? overview(summary) :
    route === 'transactions' ? transactions() : route === 'budget' ? budget(summary) : route === 'review' ? reviewView(state(), today) : settings();
  if (route === 'review') wireReview(state(), today);
}

const form = $('transaction-form');
const f = name => form.elements.namedItem(name);

function updateCategories(current) {
  f('category').innerHTML = options(f('kind').value === 'income' ? incomeCategories : expenseCategories, current);
}

function openEditor(mode, transaction = null, shared = '', bill = null) {
  if ($('editor').open) {
    if (shared) notice('Finish or close the open editor, then share the alert again.');
    return;
  }
  editing = transaction;
  source = transaction?.source || 'manual';
  form.dataset.bill = bill?.id || '';
  const value = transaction || {kind: 'expense', method: 'UPI', category: 'Other', date: localDate()};
  $('dialog-title').textContent = mode === 'sms' ? 'Import transaction SMS' :
    bill ? 'Record bill payment' : transaction ? 'Edit transaction' : 'Add transaction';
  $('sms-section').hidden = mode !== 'sms';
  $('sms').value = shared;
  $('sms-hint').textContent = 'Check the amount, date and merchant before saving.';
  $('editor-error').textContent = '';
  f('name').value = bill?.name ?? value.name ?? '';
  f('amount').value = (bill || value).amount ? rupees((bill || value).amount) : '';
  f('date').value = value.date;
  f('date').max = localDate();
  f('kind').value = value.kind;
  f('kind').disabled = Boolean(bill);
  f('method').innerHTML = options(methods, value.method);
  updateCategories(value.category);
  $('editor').showModal();
  if (shared) extract();
  (mode === 'sms' && !shared ? $('sms') : f('name')).focus();
}

function extract() {
  try {
    const alert = parseAlert($('sms').value);
    f('name').value = alert.name;
    f('amount').value = rupees(alert.amount);
    f('date').value = alert.date;
    f('kind').value = alert.kind;
    f('method').value = alert.method;
    updateCategories(alert.category);
    source = 'sms';
    $('sms').value = '';
    $('editor-error').textContent = '';
    $('sms-hint').textContent = alert.usedToday ? 'Date defaulted to today. Check it before saving.' :
      'Details extracted. Review them before saving.';
  } catch (error) {
    $('editor-error').textContent = error.message;
  }
}

$('editor').addEventListener('close', () => { $('sms').value = ''; });
f('kind').addEventListener('change', () => updateCategories());
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (confirmationPending) return;
  try {
    const current = state();
    const transaction = checkTransaction({id: editing?.id || id(), name: f('name').value, amount: paise(f('amount').value),
      date: f('date').value, kind: f('kind').value, category: f('category').value, method: f('method').value, source});
    if (transaction.date > localDate()) throw new Error('Use today or an earlier transaction date.');
    const billId = form.dataset.bill;
    if (billId && !current.bills.some(bill => bill.id === billId)) throw new Error('This bill was already removed.');
    if (current.transactions.some(t => t.id !== transaction.id && transactionKey(t) === transactionKey(transaction)) &&
        !await showConfirm('A similar transaction already exists. Save this record anyway?')) return;
    if (current !== state()) throw new Error('Records changed. Review the transaction and try again.');
    const next = editing ? current.transactions.map(t => t.id === editing.id ? transaction : t) :
      [...current.transactions, transaction];
    if (editing && !next.includes(transaction)) throw new Error('This transaction was removed.');
    commit({...current, transactions: next, bills: current.bills.filter(bill => bill.id !== billId)});
    $('editor').close();
    notice(billId ? 'Bill payment recorded.' : 'Transaction saved.');
  } catch (error) {
    $('editor-error').textContent = error.message;
  }
});

function saveFile(name, content, type) {
  if (window.AndroidFiles) {
    window.AndroidFiles.save(name, type, content);
    return;
  }
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function previewCSV(rows) {
  const counts = new Map();
  for (const t of state().transactions) {
    const key = transactionKey(t);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const pending = rows.filter(row => {
    const key = transactionKey(row);
    const count = counts.get(key);
    if (!count) return true;
    counts.set(key, count - 1);
    return false;
  });
  return {rows, pending, duplicateCount: rows.length - pending.length};
}

async function action(button) {
  const recordId = button.dataset.id;
  const current = state();
  const bill = current.bills.find(item => item.id === recordId);
  switch (button.dataset.action) {
    case 'sample':
      if (importRunning) return;
      csvDraft = null;
      sample = sample ? null : sampleState();
      render();
      notice('');
      break;
    case 'add': openEditor('manual'); break;
    case 'sms': openEditor('sms'); break;
    case 'edit': {
      const t = current.transactions.find(item => item.id === recordId);
      if (t) openEditor('manual', t);
      break;
    }
    case 'close-editor': $('editor').close(); break;
    case 'parse': extract(); break;
    case 'delete':
      if (await showConfirm('Delete this transaction?') && current === state()) {
        commit({...current, transactions: current.transactions.filter(t => t.id !== recordId)});
        notice('Transaction deleted.');
      }
      break;
    case 'pay': if (bill) openEditor('manual', null, '', bill); break;
    case 'remove-bill':
      if (bill && await showConfirm('Remove this upcoming bill?') && current === state()) {
        commit({...current, bills: current.bills.filter(item => item.id !== recordId)});
        notice('Bill removed.');
      }
      break;
    case 'clear-csv': csvDraft = null; render(); break;
    case 'save-csv': {
      const updated = previewCSV(csvDraft.rows);
      if (updated.pending.length !== csvDraft.pending.length) {
        csvDraft = updated;
        render();
        throw new Error('Existing records changed. Review the updated CSV preview.');
      }
      commit({...current, transactions: [...current.transactions, ...updated.pending]});
      csvDraft = null;
      render();
      notice(`Imported ${updated.pending.length} transactions.`);
      break;
    }
    case 'csv-template':
      saveFile('pocket-semester-template.csv', 'date,name,kind,amount,category,method\n2025-07-01,Campus canteen,expense,120.50,Mess & meals,UPI\n', 'text/csv');
      break;
    case 'reset':
      if (await showConfirm('Delete all transactions, bills and budget settings on this device?') && current === state()) {
        commit(emptyState(), true);
        notice('Local records deleted.');
      }
      break;
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button) action(button).catch(error => notice(error.message));
});

document.addEventListener('input', event => {
  if (event.target.id === 'search') {
    query = event.target.value;
    $('records').innerHTML = transactionList();
  }
});

document.addEventListener('change', async event => {
  const input = event.target;
  if (input.id === 'filter') {
    filter = input.value;
    $('records').innerHTML = transactionList();
  }
  if (input.id !== 'csv-file' || !input.files.length) return;
  csvDraft = null;
  $('csv-review').innerHTML = '';
  try {
    const file = input.files[0];
    if (file.size > maxFileBytes) throw new Error('Choose a CSV under 2 MB.');
    const rows = parseCSV(await file.text());
    if (!input.isConnected || input.files[0] !== file) return;
    if (rows.some(t => t.date > localDate())) throw new Error('CSV contains a future transaction date.');
    csvDraft = previewCSV(rows);
    $('csv-review').innerHTML = csvReview();
    notice('Review the CSV preview before importing.');
  } catch (error) {
    if (input.isConnected) notice(error.message);
  }
});

async function handleBackup(form, data, operation) {
  if (importRunning) return;
  const passphrase = data.get('passphrase');
  const current = state();
  const buttons = form.querySelectorAll('button');
  buttons.forEach(button => { button.disabled = true; });
  importRunning = true;
  try {
    if (operation === 'export') {
      if (loadError) throw new Error(loadError);
      const content = await encryptBackup(current, passphrase);
      saveFile(`pocket-semester-${localDate()}.json`, content, 'application/json');
      notice('Encrypted backup prepared.');
    } else {
      const file = data.get('file');
      if (!file?.size || file.size > maxFileBytes) throw new Error('Choose a backup file under 2 MB.');
      const restored = await decryptBackup(await file.text(), passphrase);
      if (await showConfirm('Replace your current data with this backup?')) {
        if (current !== state()) throw new Error('Records changed. Start the restore again.');
        commit(restored, true);
        notice('Encrypted backup restored.');
      }
    }
  } finally {
    form.reset();
    importRunning = false;
    buttons.forEach(button => { button.disabled = false; });
  }
}

$('page').addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(event.target);
  const current = state();
  try {
    switch (event.target.id) {
      case 'plan-form': {
        const opening = data.get('opening').trim();
        const caps = Object.fromEntries(expenseCategories.filter(cat => data.get(cat).trim())
          .map(cat => [cat, paise(data.get(cat), true)]));
        commit({...current, plan: {opening: opening.startsWith('-') ? -paise(opening.slice(1), true) : paise(opening, true),
          allowanceDate: data.get('allowance'), caps}});
        notice('Budget plan saved.');
        break;
      }
      case 'bill-form':
        commit({...current, bills: [...current.bills, {id: id(), name: data.get('name'),
          amount: paise(data.get('amount')), date: data.get('date')}]});
        notice('Bill added.');
        break;
      case 'backup-form': await handleBackup(event.target, data, event.submitter?.value); break;
    }
  } catch (error) { notice(error.message); }
});

addEventListener('hashchange', () => { render(); notice(''); });
addEventListener('storage', event => {
  if (event.key === key || event.key === null) { load(); render(); notice('Records refreshed from another tab.'); }
});
addEventListener('focus', () => {
  if (renderedDate !== localDate()) render();
});
window.receiveSharedAlert = text => {
  if (sample) {
    sample = null;
    csvDraft = null;
    render();
  }
  openEditor('sms', null, String(text).slice(0, 4000));
};
window.reportFileSave = result => notice(result);
render();
notice('');

import assert from 'node:assert/strict';
import test from 'node:test';
import {emptyState, paise, summarize, transactionKey, validDate, validateState} from '../web/core.js';
import {parseAlert, parseCSV} from '../web/imports.js';
import {decryptBackup, encryptBackup} from '../web/backup.js';

const today = '2026-12-06';
const transaction = {id: 'first', name: 'Campus mess', amount: 12050, date: today,
  kind: 'expense', category: 'Mess & meals', method: 'UPI', source: 'manual'};

test('money stays in integer paise and dates must exist', () => {
  assert.equal(paise('120.50'), 12050);
  assert.equal(paise('0.01'), 1);
  for (const invalid of ['-20', '1.001', '0', '9e3', '1,100', '']) {
    assert.throws(() => paise(invalid));
  }
  assert.equal(validDate('2024-02-29'), true);
  assert.equal(validDate('2025-02-29'), false);
  assert.equal(validDate(null), false);
});

test('allowance days, bill reserves and category total are calculated in paise', () => {
  const state = {...emptyState(), transactions: [
    transaction,
    {...transaction, id: 'previous', date: '2026-11-23', amount: 10000},
    {...transaction, id: 'future', date: '2026-12-07', amount: 100000}
  ], plan: {opening: 100000, allowanceDate: '2026-12-10', caps: {}}, bills: [
    {id: 'a', date: '2026-12-01', amount: 5000, name: 'Past due'},
    {id: 'b', date: '2026-12-10', amount: 5000, name: 'Allowance day'},
    {id: 'c', date: '2026-12-11', amount: 5000, name: 'Later'}
  ]};
  const result = summarize(state, today);
  assert.equal(result.days, 4);
  assert.equal(result.reserved, 10000);
  assert.equal(result.balance, 77950);
  assert.equal(result.daily, 16987);
  assert.equal(result.spending['Mess & meals'], 12050);
  assert.equal(summarize({...state, plan: {...state.plan, opening: 0}}, today).daily, 0);
  assert.equal(summarize({...state, plan: {...state.plan, allowanceDate: today}}, today).daily, null);
});

test('completed SMS extracts its INR amount, direction, method, name and date', () => {
  const result = parseAlert('A/c XX31 debited by INR 1,250.50 to Campus Mess on 04/12/26 via UPI. Avl Bal INR 9,000.', today);
  assert.deepEqual(result, {amount: 125050, kind: 'expense', date: '2026-12-04',
    usedToday: false, name: 'Campus Mess', method: 'UPI', category: 'Other'});
  const incoming = parseAlert('INR 500 credited to your account via UPI.', today);
  assert.equal(incoming.kind, 'income');
  assert.equal(incoming.date, today);
  assert.equal(incoming.usedToday, true);
});

test('ignores OTP, failed, ambiguous and foreign currency alerts', () => {
  for (const alert of ['OTP 123456 for INR 200 debit', 'INR 120 debited but transaction failed',
    'INR 20 debited and INR 20 credited', 'INR 20 debited, fee INR 5', 'USD 6 paid by card']) {
    assert.throws(() => parseAlert(alert, today));
  }
});

test('CSV accepts BOM, CRLF, quoting, optional columns and reproducible IDs', () => {
  const content = '\uFEFFamount,date,name,kind,category,method,note\r\n120.50,2026-12-06,"Mess, \"Winter\"",expense,Mess & meals,UPI,\r\n';
  const [row] = parseCSV(content.replace('"Winter"', '""Winter""'), () => 'csv-id');
  assert.equal(row.name, 'Mess, "Winter"');
  assert.equal(row.amount, 12050);
  assert.equal(row.source, 'csv');
  assert.equal(transactionKey({...row, name: '  MESS,   "WINTER"  '}), transactionKey(row));
  assert.throws(() => parseCSV(content), /CSV|quote/);
  assert.throws(() => parseCSV('date,name,kind,amount,category,method\n2026-02-31,X,expense,12,Other,Cash'),
    /CSV record 2/);
});

test('stored and restored data excludes unknown fields and rejects duplicate IDs', () => {
  const state = {...emptyState(), transactions: [{...transaction, rawSms: 'private'}]};
  assert.equal(validateState(state).transactions[0].rawSms, undefined);
  assert.throws(() => validateState({...state, transactions: [transaction, transaction]}), /Duplicate/);
});

test('backup round-trips, authenticates contents and requires the correct passphrase', async () => {
  const state = {...emptyState(), transactions: [transaction]};
  const password = 'correct horse campus';
  const file = await encryptBackup(state, password);
  assert.equal(file.includes(transaction.name), false);
  assert.deepEqual(await decryptBackup(file, password), state);
  await assert.rejects(decryptBackup(file, 'incorrect password'), /Could not open/);
  const damaged = JSON.parse(file);
  damaged.data = (damaged.data[0] === 'A' ? 'B' : 'A') + damaged.data.slice(1);
  await assert.rejects(decryptBackup(JSON.stringify(damaged), password), /Could not open/);
  await assert.rejects(encryptBackup(state, 'short'), /12 characters/);
});

import {checkTransaction, localDate, maxFileBytes, paise, validDate} from './core.js';

export function parseAlert(input, today = localDate()) {
  const body = String(input).trim().slice(0, 4000);
  if (/\b(?:OTP|one[- ]time password|verification code|authentication code)\b/i.test(body)) {
    throw new Error('This looks like a verification message. Use a completed transaction alert.');
  }
  if (/\b(?:failed|declined|unsuccessful|pending|scheduled|requested|reversed|reversal|attempted|cancelled|canceled|request|will be|not debited|not credited|not successful)\b/i.test(body)) {
    throw new Error('This may describe an incomplete or reversed payment. Check your records and enter it manually if needed.');
  }
  const debit = /\b(?:debited|spent|paid|payment of|withdrawn|sent)\b/i.test(body);
  const credit = /\b(?:credited|received|deposited|refund of)\b/i.test(body);
  if (debit === credit) throw new Error('Could not identify one transaction direction. Try manual entry.');
  const transactionPart = body.split(/\b(?:avl|available|closing|current|updated|remaining)(?:\s+a\/?c)?\s*(?:bal(?:ance)?\b)?|\bbalance\b/i)[0];
  const amounts = [...transactionPart.matchAll(/(?:₹|\bINR\b|\bRs\.?)\s*(\d[\d,]*(?:\.\d{1,2})?)(?![\d.])/gi)];
  if (amounts.length !== 1) throw new Error('Could not isolate one INR amount. Try manual entry.');
  const iso = transactionPart.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  const numeric = transactionPart.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](20\d{2}|\d{2})\b/);
  const candidate = iso?.[1] ?? (numeric
    ? [numeric[3].length === 2 ? '20' + numeric[3] : numeric[3], numeric[2].padStart(2, '0'),
      numeric[1].padStart(2, '0')].join('-') : '');
  const party = transactionPart.match(/\b(?:to|from|at)\s+([\p{L}][\p{L}\p{M} .&'-]{0,48}?)(?=\s+(?:on|via|ref|upi|rrn|txn|using|with)\b|[.!,;\n@]|$)/iu)?.[1]?.trim();
  const name = party && !/^(?:your|account|a\/c|bank|card)\b/i.test(party)
    ? party : debit ? 'SMS expense' : 'SMS income';
  const method = /\bUPI\b/i.test(body) ? 'UPI' : /\bcard\b/i.test(body) ? 'Card'
    : /\bATM\b/i.test(body) ? 'Cash' : 'Bank';
  return {amount: paise(amounts[0][1].replaceAll(',', '')), kind: debit ? 'expense' : 'income',
    date: validDate(candidate) ? candidate : today, usedToday: !validDate(candidate), name, method,
    category: debit ? 'Other' : /\brefund\b/i.test(body) ? 'Refund' : 'Income'};
}

function csvRows(text) {
  const rows = [];
  let row = [], field = '', state = 'start';
  const finish = () => { row.push(field); field = ''; state = 'start'; };
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (state === 'quoted') {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index++; }
      else if (char === '"') state = 'closed';
      else field += char;
    } else if (char === ',' || char === '\n' || char === '\r') {
      finish();
      if (char !== ',') {
        rows.push(row);
        row = [];
        if (char === '\r' && text[index + 1] === '\n') index++;
      }
    } else if (state === 'closed') throw new Error('Unexpected text after a quoted CSV field.');
    else if (char === '"' && state === 'start') state = 'quoted';
    else if (char === '"') throw new Error('Unexpected quote in CSV field.');
    else { field += char; state = 'plain'; }
  }
  if (state === 'quoted') throw new Error('A quoted CSV field was left open.');
  if (row.length || field || state === 'closed') { finish(); rows.push(row); }
  return rows.filter(fields => fields.some(value => value.trim()));
}

export const csvColumns = ['date', 'name', 'kind', 'amount', 'category', 'method'];

export function parseCSV(input, newId = () => crypto.randomUUID()) {
  if (new TextEncoder().encode(input).length > maxFileBytes) throw new Error('Choose a CSV under 2 MB.');
  const [header, ...rows] = csvRows(input.replace(/^\uFEFF/, ''));
  const columns = header?.map(column => column.trim().toLowerCase());
  if (!columns || new Set(columns).size !== columns.length || !csvColumns.every(column => columns.includes(column))) {
    throw new Error('CSV must include date, name, kind, amount, category and method columns.');
  }
  if (!rows.length || rows.length > 5000) throw new Error('A CSV must contain 1–5,000 transactions.');
  return rows.map((row, index) => {
    try {
      if (row.length !== columns.length) throw new Error('Wrong number of columns.');
      const fields = Object.fromEntries(columns.map((column, i) => [column, row[i].trim()]));
      return checkTransaction({...fields, id: newId(), amount: paise(fields.amount), source: 'csv'});
    } catch (error) {
      throw new Error(`CSV record ${index + 2}. ${error.message}`);
    }
  });
}

import {expenseCategories, money, summarize} from './core.js';

export const reviewTopics = ['Allowance check-in', 'Category spending', 'Test a purchase'];
export function scenario(state, today, purchase, lateDays) {
  if (!Number.isSafeInteger(purchase) || purchase < 0 || ![0, 3, 7].includes(lateDays)) {
    throw new Error('Choose a valid purchase and delay.');
  }
  const base = summarize(state, today);
  if (!base.days) return null;
  const date = new Date(state.plan.allowanceDate + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + lateDays);
  const cutoff = date.toISOString().slice(0, 10);
  const reserve = state.bills.filter(b => b.date <= cutoff).reduce((total, b) => total + b.amount, 0);
  const left = base.balance - purchase - reserve;
  return {days: base.days + lateDays, reserve, left, daily: Math.max(0, Math.floor(left / (base.days + lateDays)))};
}

// Keep the outbound fields explicit. Transaction names, references and SMS never enter the brief.
export function makeBrief(state, today, topic, includeCategories, purchase = 0, delay = 0) {
  if (!reviewTopics.includes(topic)) throw Error('Choose a review topic.');
  const s = summarize(state, today);
  const lines = [
    'Help a college student in India review their recorded budget in INR.',
    'Question: ' + topic + '.',
    'Use the supplied figures. Explain one observation, one possible pressure point and two practical options. ' +
      'Separate assumptions from facts. Protect essentials. Keep the answer under 180 words.',
    'Recorded balance: ' + money(s.balance),
    'Income recorded this calendar month: ' + money(s.monthIncome),
    'Spending recorded this calendar month: ' + money(s.monthExpenses),
    s.days ? 'Allowance in ' + s.days + ' days; unpaid bills due by then: ' + money(s.reserved) +
      '; current daily allowance after reserves: ' + money(s.daily) : 'Next allowance date is missing or due; no daily estimate.'
  ];
  if (includeCategories) {
    lines.push('Monthly category totals:');
    for (const c of expenseCategories) {
      const cap = state.plan.caps[c];
      if (s.spending[c] || cap !== undefined) lines.push(c + ': ' + money(s.spending[c]) +
        (cap === undefined ? '' : ' against a cap of ' + money(cap)));
    }
  }
  if (topic === 'Test a purchase') {
    const test = scenario(state, today, purchase, delay);
    if (!test) throw Error('Set a future allowance date in Budget to test a purchase.');
    lines.push('Hypothetical purchase: ' + money(purchase), 'Allowance delay: ' + delay + ' days',
      'Revised bill reserve: ' + money(test.reserve), 'Remaining after purchase and bills: ' + money(test.left),
      'Revised daily amount: ' + money(test.daily));
  }
  return lines.join('\n');
}

// Question answering from a written guide. No guessing: if nothing matches well, the question goes to a CA.
import { yearRules } from './rules.js';

const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const date = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const slabText = (slabs) => {
  let lower = 0;
  return slabs.map(([upper, rate]) => {
    const s = upper === Infinity ? `above ${inr(lower)}: ${rate * 100}%` : `${lower ? `${inr(lower)} to ` : 'up to '}${inr(upper)}: ${rate ? `${rate * 100}%` : 'no tax'}`;
    lower = upper;
    return s;
  }).join('; ');
};

// Each entry: the questions it answers (q + extra words people use) and an answer built from that year's rules.
export const GUIDE = [
  { id: 'slabs', q: 'What are the income tax slabs and rates this year?', words: 'slab slabs rate rates percent how much tax bracket', a: (r) => `For ${r.label}, the new regime slabs are: ${slabText(r.new.slabs)}. The old regime slabs (below 60 years) are: ${slabText(r.old.slabs.below60)}. A 4% cess is added to the tax.` },
  { id: 'zero-tax', q: 'Up to what income is there no tax?', words: 'tax free zero nil no tax limit rebate 87a 12 lakh exempt', a: (r) => `In the new regime for ${r.label}, you pay no tax if your taxable income is ${inr(r.new.rebate.incomeLimit)} or less, because of a rebate of up to ${inr(r.new.rebate.max)}. Salaried people also get a ${inr(r.new.standardDeduction)} standard deduction, so a salary up to ${inr(r.new.rebate.incomeLimit + r.new.standardDeduction)} is tax-free. In the old regime the limit is ${inr(r.old.rebate.incomeLimit)}. The rebate does not reduce tax on share gains.` },
  { id: 'regimes', q: 'What is the difference between the old and new tax regime?', words: 'old new regime difference which better choose compare default', a: (r) => `The new regime has lower rates but almost no deductions; you only get the ${inr(r.new.standardDeduction)} standard deduction. The old regime has higher rates but lets you deduct HRA, 80C savings, health insurance, home loan interest and more. The new regime is the default. The old regime usually wins only if your deductions are large. You must choose the old regime in a return filed by the due date; a late return can only use the new regime.` },
  { id: 'standard-deduction', q: 'What is the standard deduction?', words: 'standard deduction flat 75000 50000 salaried pensioner', a: (r) => `It is a flat amount cut from salary or pension before tax, with no bills needed: ${inr(r.new.standardDeduction)} in the new regime and ${inr(r.old.standardDeduction)} in the old regime for ${r.label}.` },
  { id: 'who-files', q: 'Do I need to file an income tax return?', words: 'need must compulsory mandatory required file filing return itr who should', a: (r) => `Filing is compulsory if your total income before deductions is above the basic limit: ${inr(r.new.slabs[0][0])} in the new regime (old regime: ₹2.5 lakh, ₹3 lakh for ages 60 to 79, ₹5 lakh for 80 and above). It is also compulsory in a few special cases, such as foreign assets, electricity bills above ₹1 lakh a year, or foreign travel spending above ₹2 lakh. Even when it is not compulsory, file if tax was cut from your income: that is the only way to get a refund.` },
  { id: 'due-date', q: 'What is the last date to file?', words: 'last date due deadline when file by 31 july august late belated', a: (r) => `For ${r.label}: ${date(r.dates.due)} for salaried people and pensioners (ITR-1 and ITR-2), and ${date(r.dates.dueBusiness)} for freelancers and small businesses with no audit (ITR-3 and ITR-4). A late (belated) return can be filed until ${date(r.dates.belated)} with a late fee. A filed return can be corrected until ${date(r.dates.revised)}.` },
  { id: 'late', q: 'What happens if I file late?', words: 'late miss missed belated penalty fee fine 234f after due date interest', a: (r) => `You can still file a belated return until ${date(r.dates.belated)}. The late fee is ${inr(r.lateFee.normal)}, or ${inr(r.lateFee.smallIncome)} if your income is up to ${inr(r.lateFee.smallIncomeLimit)}; there is no fee if your income is below the basic exemption limit. Interest of 1% a month applies to unpaid tax. A late return must use the new regime, and some losses cannot be carried forward.` },
  { id: 'which-form', q: 'Which ITR form should I use?', words: 'which form itr-1 itr1 itr-2 itr2 itr-3 itr-4 itr4 sahaj sugam', a: () => 'ITR-1 (Sahaj): salary or pension, one house, bank interest, and long-term share gains up to ₹1.25 lakh, with income up to ₹50 lakh. ITR-2: share or property gains beyond that, more than one house, or foreign income. ITR-4 (Sugam): freelancers and small businesses using the simple presumptive scheme, with income up to ₹50 lakh. ITR-3: business or professional income with regular accounts.' },
  { id: 'form16', q: 'What is Form 16 and where do I get it?', words: 'form 16 form16 employer part a part b salary certificate', a: () => 'Form 16 is a certificate from your employer. Part A shows the tax cut from your salary and deposited with the government. Part B shows your salary break-up and deductions. Employers must issue it by 15 June. If you changed jobs, collect one from each employer and add the salaries together.' },
  { id: 'ais', q: 'What are AIS and Form 26AS?', words: 'ais 26as annual information statement tax credit mismatch tis', a: () => 'Both are statements on the income tax portal. Form 26AS lists the tax already paid in your name (TDS, advance tax). AIS is wider: it also lists income reported about you, like salary, interest, dividends and share sales. Check both before filing. If your return shows less income or more TDS than they do, you may get a notice.' },
  { id: 'tds', q: 'What is TDS?', words: 'tds tax deducted at source cut deducted employer bank mean means meaning', a: () => 'TDS means tax deducted at source. Your employer or bank cuts some tax before paying you and deposits it with the government in your name. It is an advance payment of your tax, not an extra tax. When you file, your actual tax is compared with the TDS: if more was cut than needed, you get the difference back as a refund.' },
  { id: 'refund', q: 'How do I get a refund and how long does it take?', words: 'refund get back money returned excess tds how long when status', a: () => 'File your return, e-verify it, and make sure your bank account is pre-validated on the portal. The department then processes the return and pays the refund into that account, usually within a few weeks. Track it on the portal under "View Filed Returns".' },
  { id: 'hra', q: 'How does HRA exemption work?', words: 'hra house rent allowance rent paid landlord exemption rent receipts', a: () => 'If you get HRA in your salary and pay rent, part of the HRA is tax-free in the old regime. The exempt amount is the lowest of: the HRA you received; rent paid minus 10% of basic salary; and 50% of basic salary in Delhi, Mumbai, Kolkata and Chennai (40% elsewhere). Keep rent receipts, and the landlord\'s PAN if rent is above ₹1 lakh a year. The new regime gives no HRA exemption.' },
  { id: '80c', q: 'What is section 80C?', words: '80c ppf epf pf elss lic tuition fees tax saving investment 1.5 lakh', a: (r) => `Section 80C lets you deduct up to ${inr(r.caps.c80)} a year in the old regime for things like employee PF, PPF, ELSS mutual funds, life insurance premiums, children's tuition fees and home loan principal. It is not available in the new regime.` },
  { id: '80d', q: 'Can I claim health insurance premium?', words: '80d health insurance mediclaim medical premium parents', a: (r) => `Yes, in the old regime: up to ${inr(r.caps.health)} for yourself, spouse and children (${inr(r.caps.healthSenior)} if you are 60 or above), plus up to ${inr(r.caps.health)} for parents (${inr(r.caps.healthSenior)} if they are 60 or above). It is not available in the new regime.` },
  { id: 'home-loan', q: 'Is home loan interest deductible?', words: 'home loan housing loan interest emi section 24 principal house', a: (r) => `In the old regime, interest on a loan for the house you live in is deductible up to ${inr(r.caps.homeLoanSelf)} a year, and the principal counts under section 80C. In the new regime, there is no deduction for a house you live in; for a rented-out house, interest can be set against the rent.` },
  { id: 'senior', q: 'What benefits do senior citizens get?', words: 'senior citizen citizens 60 80 pensioner retired old age 80ttb fd interest elderly parents 15h', a: (r) => `In the old regime, people aged 60 to 79 pay no tax up to ₹3 lakh and those 80 or above up to ₹5 lakh, and can deduct up to ${inr(r.caps.seniorInterest)} of bank and post office interest (section 80TTB). Banks cut TDS on a senior's interest only above ₹1 lakh a year; Form 15H stops TDS if your tax is nil. In the new regime, limits are the same for all ages, but income up to ${inr(r.new.rebate.incomeLimit)} is still tax-free. Pensioners get the standard deduction in both regimes.` },
  { id: 'interest', q: 'Is bank interest taxable?', words: 'bank interest savings fixed deposit fd rd taxable 80tta tds on interest 15g', a: (r) => `Yes. Interest from savings accounts, fixed deposits and recurring deposits is added to your income, even when the bank cut no tax on it. In the old regime, those below 60 can deduct up to ${inr(r.caps.savingsInterest)} of savings account interest (80TTA). Banks cut 10% TDS when deposit interest crosses ₹50,000 a year (₹1 lakh for seniors).` },
  { id: 'freelance', q: 'How is freelance income taxed?', words: 'freelance freelancer consultant professional 44ada presumptive designer developer doctor gig self employed', a: (r) => `Freelancers in listed professions (IT, design, medicine, law, accounting, architecture and others) can use the presumptive scheme, section 44ADA: half of what you received is treated as profit and taxed, with no account books. It applies if yearly receipts are up to ₹50 lakh, or ₹75 lakh when at least 95% came through the bank or UPI. You file ITR-4 by ${date(r.dates.dueBusiness)}, and should pay advance tax by 15 March if your tax is ₹10,000 or more.` },
  { id: 'business', q: 'How is a small business taxed?', words: 'small business shop trader 44ad presumptive turnover sales kirana', a: () => 'A small business can use the presumptive scheme, section 44AD: profit is taken as 6% of sales received through bank or UPI and 8% of cash sales, with no account books. It applies if yearly sales are up to ₹2 crore, or ₹3 crore when cash is 5% or less. You file ITR-4.' },
  { id: 'shares', q: 'How are profits from shares and mutual funds taxed?', words: 'shares stocks mutual fund equity capital gains ltcg stcg profit sold demat sip', a: (r) => `For listed shares and equity mutual funds: profit on units held for 1 year or less (short-term) is taxed at ${r.gains.stcgRate * 100}%. Profit on units held longer (long-term) is tax-free up to ${inr(r.gains.ltcgExemption)} a year and taxed at ${r.gains.ltcgRate * 100}% above that. These rates apply in both regimes, and the rebate does not reduce this tax.` },
  { id: 'advance-tax', q: 'What is advance tax?', words: 'advance tax instalment 15 march quarterly pay in advance', a: () => 'If your tax for the year, after TDS, is ₹10,000 or more, you must pay it during the year in instalments: 15% by 15 June, 45% by 15 September, 75% by 15 December and 100% by 15 March. Those on the presumptive scheme can pay it all by 15 March. Senior citizens with no business income are exempt.' },
  { id: 'everify', q: 'How do I e-verify my return?', words: 'e-verify everify verify otp aadhaar itr-v 30 days', a: () => 'After submitting, choose "e-Verify Now" and enter the OTP sent to your Aadhaar-linked mobile. You can also verify through net banking or a bank account. It must be done within 30 days of filing; otherwise the return is treated as not filed.' },
  { id: 'mistake', q: 'I made a mistake in my return. Can I fix it?', words: 'mistake error wrong correct revise revised rectify change after filing', a: (r) => `Yes. File a revised return on the portal with the correct details; it replaces the earlier one. For ${r.label} you can revise until ${date(r.dates.revised)}. After that, an updated return (ITR-U) is possible for up to four years, but only to add income and pay extra tax.` },
  { id: 'notice', q: 'I got a notice from the income tax department. What should I do?', words: 'notice intimation 143(1) demand letter email department scrutiny', a: () => 'Do not panic and do not ignore it. Most are intimations under section 143(1), which simply compare your return with the department\'s calculation. Log in to the portal, open "Pending Actions" and read exactly what is asked and by when. If it shows a demand or you do not understand it, ask a CA before replying.' },
  { id: 'two-jobs', q: 'I changed jobs during the year. What should I do?', words: 'changed switched job two employers multiple form 16 previous employer', a: () => 'Add the salary from both Form 16s. Each employer may have given you the standard deduction and the lower slabs separately, so extra tax is often payable when you file. Compare the total TDS with Form 26AS.' },
  { id: 'new-act', q: 'What is the new Income Tax Act and the Tax Year?', words: 'new income tax act 2025 tax year assessment year financial year previous year ay fy', a: () => 'The Income-tax Act, 2025 replaced the 1961 law from 1 April 2026. It uses simpler language and one term, "Tax Year", in place of "Financial Year" and "Assessment Year". Tax rates and slabs did not change because of it. Income earned up to March 2026 (FY 2025-26) is still filed under the old law\'s forms.' },
  { id: 'documents', q: 'What documents do I need to file?', words: 'documents papers needed required checklist what do i need', a: () => 'Everyone needs PAN, Aadhaar, bank account details, and the AIS and Form 26AS from the portal. Add Form 16 if salaried, interest certificates from banks, a capital gains statement if you sold shares or funds, and proofs of deductions if you use the old regime. Your personal checklist on the "My tax plan" page lists exactly what applies to you.' },
];

const STOP = new Set('a an the is are was am i me my we you your it its to of in on for and or do does did can could should would will be been have has had what which who when where how why this that there with from at by as not if any about get got need want please tell know'.split(' '));
const stem = (w) => w.replace(/(ing|ed|es|s)$/, '');
export const tokens = (text) => String(text).toLowerCase().replace(/[^a-z0-9()\- ]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w)).map(stem);

function score(qTokens, entryTokens) {
  if (!qTokens.length) return 0;
  const set = new Set(entryTokens);
  const hits = qTokens.filter((t) => set.has(t)).length;
  return hits / qTokens.length + hits * 0.05;
}

/** Answers that depend on the person's own numbers. */
function personal(question, result) {
  if (!result?.supported) return null;
  const q = question.toLowerCase();
  const mine = /\b(my|me|i)\b/.test(q);
  if (!mine) return null;
  const r = result[result.recommended];
  const other = result[result.recommended === 'new' ? 'old' : 'new'];
  if (/regime/.test(q) && /better|best|which|should|choose|suits?/.test(q)) {
    const why = !result.oldAllowed ? ' The due date has passed, and a late return can only use the new regime.' : result.saving ? ` It saves you ${inr(result.saving)} compared with the ${other.regime} regime.` : ' Both give the same tax, and the new regime needs no proofs.';
    return { id: 'my-regime', answer: `For your numbers, the ${result.recommended} regime is better: tax of ${inr(r.tax)} against ${inr(other.tax)} in the ${other.regime} regime.${why}` };
  }
  if (/(will|do|can|should|how much|what).*(refund|get back)/.test(q)) {
    return { id: 'my-refund', answer: result.outcome === 'refund' ? `Yes. Your tax is ${inr(result.tax)} and ${inr(result.alreadyPaid)} was already paid, so you should get back about ${inr(result.amount)} after you file and e-verify.` : `No refund is due on your numbers. Your tax is ${inr(result.tax)} and ${inr(result.alreadyPaid)} was already paid.${result.outcome === 'pay' ? ` You still need to pay ${inr(result.amount)}.` : ''}` };
  }
  if (/how much.*(tax|pay|owe)|what is my tax|do i (owe|have to pay)/.test(q)) {
    const tail = result.outcome === 'refund' ? `${inr(result.alreadyPaid)} was already cut, so you get back ${inr(result.amount)}.` : result.outcome === 'pay' ? `After the ${inr(result.alreadyPaid)} already paid, you need to pay ${inr(result.amount)}.` : 'Nothing more to pay.';
    return { id: 'my-tax', answer: `On a taxable income of ${inr(r.taxableIncome)}, your tax for ${result.yearLabel} is ${inr(result.tax)} in the ${result.recommended} regime. ${tail}` };
  }
  if (/which (itr|form)|what (itr|form)|form (should|do) i/.test(q)) return { id: 'my-form', answer: `You should use ${result.form.form}. ${result.form.why}` };
  if (/need to file|have to file|should i file|must i file/.test(q)) return { id: 'my-file', answer: `${result.shouldFile.answer === 'yes' ? 'Yes.' : result.shouldFile.answer === 'recommended' ? 'It is not compulsory, but you should.' : 'It is optional for you.'} ${result.shouldFile.why}` };
  return null;
}

/**
 * @param {string} question
 * @param {{ year: string, result?: object, caAnswers?: {id:string,question:string,answer:string,answeredBy?:string}[] }} ctx
 */
export function answerQuestion(question, { year, result, caAnswers = [] }) {
  const rules = yearRules(year);
  const mine = personal(question, result);
  if (mine) return { found: true, kind: 'personal', id: mine.id, answer: mine.answer, source: 'Worked out from your own answers' };

  const qt = tokens(question);
  let best = { s: 0 };
  for (const e of GUIDE) {
    const s = score(qt, tokens(`${e.q} ${e.words}`));
    if (s > best.s) best = { s, id: e.id, title: e.q, answer: e.a(rules), kind: 'guide', source: `TaxParchi guide for ${rules.label}` };
  }
  for (const c of caAnswers) {
    const s = score(qt, tokens(c.question)) * 1.1; // a CA's answer to nearly the same question wins a tie
    if (s > best.s) best = { s, id: c.id, title: c.question, answer: c.answer, kind: 'ca', source: `Answered by ${c.answeredBy || 'a Chartered Accountant'}` };
  }
  if (best.s < 0.6) return { found: false, answer: 'I do not have a reliable answer to that in the guide, and I will not guess with your taxes. You can send this question to a Chartered Accountant.' };
  const { s, ...rest } = best;
  return { found: true, confidence: Math.min(1, Math.round(s * 100) / 100), ...rest };
}

export const suggestedQuestions = (result) => (result?.supported
  ? ['Which regime is better for me?', 'Will I get a refund?', 'Which ITR form should I use?', 'What is the last date to file?']
  : ['Do I need to file a return?', 'Up to what income is there no tax?', 'What is Form 16?', 'What is the difference between old and new regime?']);

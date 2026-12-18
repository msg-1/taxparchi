// Works out income tax under both regimes for one person and one year. Pure functions, rupees in, rupees out.
import { z } from 'zod';
import { yearRules } from './rules.js';

const money = z.coerce.number().int().min(0).max(1_000_000_000).default(0);
const flag = z.boolean().default(false);

export const SOURCES = ['salary', 'pension', 'interest', 'rent', 'shares', 'freelance', 'business'];
export const SPECIAL = ['foreign', 'director', 'unlistedShares', 'crypto', 'fno', 'nri', 'otherGains', 'lottery'];

export const answersSchema = z.object({
  age: z.enum(['below60', '60to79', '80plus']).default('below60'),
  sources: z.array(z.enum(SOURCES)).max(SOURCES.length).default([]),
  salary: z.object({ gross: money, basic: money, hraReceived: money, rentPaid: money, metro: flag, professionalTax: money }).prefault({}),
  pension: z.object({ amount: money }).prefault({}),
  interest: z.object({ savings: money, deposits: money }).prefault({}),
  house: z.object({ homeLoanInterest: money, rentReceived: money, municipalTax: money, loanInterestLetOut: money }).prefault({}),
  gains: z.object({ shortTerm: money, longTerm: money }).prefault({}),
  freelance: z.object({ receiptsDigital: money, receiptsCash: money }).prefault({}),
  business: z.object({ salesDigital: money, salesCash: money }).prefault({}),
  deductions: z.object({ c80: money, nps: money, healthSelf: money, healthParents: money, parentsSenior: flag, educationLoanInterest: money }).prefault({}),
  paid: z.object({ tds: money, advanceTax: money }).prefault({}),
  special: z.array(z.enum(SPECIAL)).max(SPECIAL.length).default([]),
}).strict();

const round10 = (n) => Math.round(n / 10) * 10;
const has = (a, s) => a.sources.includes(s);

export function slabTax(income, slabs) {
  let tax = 0; let lower = 0;
  for (const [upper, rate] of slabs) {
    if (income > lower) tax += (Math.min(income, upper) - lower) * rate;
    lower = upper;
  }
  return tax;
}

function hraExemption(s) {
  if (!s.hraReceived || !s.rentPaid || !s.basic) return 0;
  return Math.max(0, Math.min(s.hraReceived, s.rentPaid - 0.1 * s.basic, (s.metro ? 0.5 : 0.4) * s.basic));
}

function regime(a, rules, name) {
  const r = rules[name];
  const old = name === 'old';
  const caps = rules.caps;
  const lines = []; // plain-language working, shown to the user
  const add = (label, amount, note) => { if (amount) lines.push({ label, amount: Math.round(amount), note }); };

  // Salary and pension
  const salaryGross = (has(a, 'salary') ? a.salary.gross : 0) + (has(a, 'pension') ? a.pension.amount : 0);
  add('Salary and pension', salaryGross);
  const std = Math.min(salaryGross, r.standardDeduction);
  add('Standard deduction', -std, 'A flat amount everyone with salary or pension gets. No bills needed.');
  let salary = salaryGross - std;
  if (old && has(a, 'salary')) {
    const hra = Math.min(hraExemption(a.salary), salary);
    add('House rent allowance (HRA) exemption', -hra, 'Because you pay rent and get HRA.');
    const pt = Math.min(a.salary.professionalTax, salary - hra);
    add('Professional tax', -pt);
    salary -= hra + pt;
  }

  // House property
  let house = 0;
  if (has(a, 'rent')) {
    house = (a.house.rentReceived - a.house.municipalTax) * 0.7 - a.house.loanInterestLetOut;
    add('Rent from your house, after 30% standard cut and loan interest', house);
  }
  if (old && a.house.homeLoanInterest) {
    const self = Math.min(a.house.homeLoanInterest, caps.homeLoanSelf);
    add('Home loan interest on the house you live in', -self, `Allowed up to ₹${caps.homeLoanSelf.toLocaleString('en-IN')} in the old regime.`);
    house -= self;
  }
  house = old ? Math.max(house, -caps.housePropertyLossSetOff) : Math.max(house, 0);

  // Bank interest
  const interest = has(a, 'interest') ? a.interest.savings + a.interest.deposits : 0;
  add('Bank interest', interest);

  // Presumptive income
  let work = 0;
  if (has(a, 'freelance')) {
    work += (a.freelance.receiptsDigital + a.freelance.receiptsCash) * rules.presumptive.profession.rate;
    add('Freelance income (half of what you received is treated as profit)', work, 'Presumptive scheme, section 44ADA. No account books needed.');
  }
  if (has(a, 'business')) {
    const b = a.business.salesDigital * rules.presumptive.business.digitalRate + a.business.salesCash * rules.presumptive.business.cashRate;
    add('Business profit (6% of digital sales, 8% of cash sales)', b, 'Presumptive scheme, section 44AD.');
    work += b;
  }

  const grossNormal = Math.max(0, salary + house + interest + work);

  // Deductions (old regime only)
  let deductions = 0;
  if (old) {
    const senior = a.age !== 'below60';
    const d = a.deductions;
    const list = [
      ['Section 80C savings (PF, PPF, ELSS, LIC, tuition fees)', Math.min(d.c80, caps.c80)],
      ['NPS, extra deduction', Math.min(d.nps, caps.nps)],
      ['Health insurance, self and family', Math.min(d.healthSelf, senior ? caps.healthSenior : caps.health)],
      ['Health insurance, parents', Math.min(d.healthParents, d.parentsSenior ? caps.healthSenior : caps.health)],
      ['Education loan interest', d.educationLoanInterest],
      senior
        ? ['Interest deduction for senior citizens (80TTB)', Math.min(interest, caps.seniorInterest)]
        : ['Savings account interest (80TTA)', Math.min(has(a, 'interest') ? a.interest.savings : 0, caps.savingsInterest)],
    ];
    for (const [label, amount] of list) {
      const allowed = Math.min(amount, grossNormal - deductions);
      add(label, -allowed);
      deductions += allowed;
    }
  }
  const normal = round10(grossNormal - deductions);

  // Share and mutual fund gains: taxed at special rates. Unused basic exemption is set against them first.
  let stcg = has(a, 'shares') ? a.gains.shortTerm : 0;
  let ltcg = has(a, 'shares') ? a.gains.longTerm : 0;
  const slabs = old ? r.slabs[a.age] : r.slabs;
  const exemptionLimit = slabs[0][0];
  let unused = Math.max(0, exemptionLimit - normal);
  const useStcg = Math.min(unused, stcg); stcg -= useStcg; unused -= useStcg;
  const useLtcg = Math.min(unused, ltcg); ltcg -= useLtcg;
  const ltcgTaxable = Math.max(0, ltcg - rules.gains.ltcgExemption);
  const totalIncome = normal + (has(a, 'shares') ? a.gains.shortTerm + a.gains.longTerm : 0);
  if (has(a, 'shares')) add('Profit from shares and mutual funds', a.gains.shortTerm + a.gains.longTerm);

  const onSlabs = slabTax(normal, slabs);
  const onStcg = stcg * rules.gains.stcgRate;
  const onLtcg = ltcgTaxable * rules.gains.ltcgRate;
  const hasGains = onStcg + onLtcg > 0;

  // Rebate (section 87A) and marginal relief
  let rebate = 0;
  if (totalIncome <= r.rebate.incomeLimit) {
    rebate = Math.min(r.rebate.max, old ? onSlabs + onStcg : onSlabs);
  } else if (!old && !hasGains) {
    rebate = Math.max(0, onSlabs - (totalIncome - r.rebate.incomeLimit)); // tax can't exceed income above the limit
  }
  const beforeCess = Math.max(0, onSlabs + onStcg + onLtcg - rebate);
  const cess = beforeCess * rules.cess;
  const tax = round10(beforeCess + cess);

  return {
    regime: name, lines, grossIncome: Math.round(grossNormal + (totalIncome - normal)), deductions: Math.round(deductions), taxableIncome: totalIncome,
    exemptionLimit, taxOnSlabs: Math.round(onSlabs), taxOnGains: Math.round(onStcg + onLtcg), rebate: Math.round(rebate), cess: Math.round(cess), tax,
  };
}

function reasonsForCa(a, rules, totalIncome) {
  const why = [];
  const label = {
    foreign: 'You have income or assets outside India', director: 'You are a director in a company', unlistedShares: 'You hold shares of a company not listed on the stock exchange',
    crypto: 'You sold crypto or other digital assets', fno: 'You trade in futures and options or do intraday trading', nri: 'You lived outside India for most of the year',
    otherGains: 'You sold property, gold or other assets', lottery: 'You won a lottery, game show or online game',
  };
  for (const s of a.special) why.push(label[s]);
  if (totalIncome > rules.maxSupportedIncome) why.push('Your income is above ₹50 lakh, so a surcharge applies');
  if (has(a, 'freelance')) {
    const total = a.freelance.receiptsDigital + a.freelance.receiptsCash;
    const p = rules.presumptive.profession;
    if (total > (a.freelance.receiptsCash <= 0.05 * total ? p.limitDigital : p.limit)) why.push('Your freelance receipts are above the limit for the simple (presumptive) scheme');
  }
  if (has(a, 'business')) {
    const total = a.business.salesDigital + a.business.salesCash;
    const p = rules.presumptive.business;
    if (total > (a.business.salesCash <= 0.05 * total ? p.limitDigital : p.limit)) why.push('Your business sales are above the limit for the simple (presumptive) scheme');
  }
  return why;
}

function pickForm(a, totalIncome, needsCa) {
  const works = has(a, 'freelance') || has(a, 'business');
  const twoHouses = has(a, 'rent') && a.house.homeLoanInterest > 0;
  const bigGains = has(a, 'shares') && (a.gains.shortTerm > 0 || a.gains.longTerm > 125000);
  if (needsCa) return { form: works ? 'ITR-3' : 'ITR-2', why: 'Your situation needs a longer form. A CA should prepare it.' };
  if (works) {
    return twoHouses || bigGains
      ? { form: 'ITR-3', why: 'You have business or freelance income along with share gains or two houses.' }
      : { form: 'ITR-4', why: 'It is the short form for freelancers and small businesses using the simple (presumptive) scheme.' };
  }
  if (bigGains) return { form: 'ITR-2', why: 'You sold shares or mutual funds with short-term profit, or long-term profit above ₹1.25 lakh.' };
  if (twoHouses) return { form: 'ITR-2', why: 'You have more than one house.' };
  return { form: 'ITR-1', why: 'It is the simplest form, for salary, pension, one house and bank interest up to ₹50 lakh.' };
}

/**
 * @param {object} raw answers from the interview
 * @param {string} yearKey e.g. '2025-26'
 * @param {{ asOf?: string }} [opts] asOf = today's date (YYYY-MM-DD), for deadlines
 */
export function computeTax(raw, yearKey, opts = {}) {
  const rules = yearRules(yearKey);
  if (!rules) throw new Error(`Unknown year ${yearKey}`);
  const a = answersSchema.parse(raw);
  const asOf = opts.asOf || new Date().toISOString().slice(0, 10);
  const old = regime(a, rules, 'old');
  const neu = regime(a, rules, 'new');
  const works = has(a, 'freelance') || has(a, 'business');

  // Deadlines
  const due = works ? rules.dates.dueBusiness : rules.dates.due;
  const status = rules.mode === 'plan' || asOf <= due ? 'on_time' : asOf <= rules.dates.belated ? 'late' : 'closed';
  // The old regime can only be chosen in a return filed by the due date.
  const oldAllowed = status === 'on_time';

  const recommended = old.tax < neu.tax && oldAllowed ? 'old' : 'new';
  const chosen = recommended === 'old' ? old : neu;
  const saving = Math.abs(old.tax - neu.tax);
  const caReasons = reasonsForCa(a, rules, chosen.taxableIncome);
  const supported = caReasons.length === 0;

  const lateFee = status === 'late' && chosen.taxableIncome > chosen.exemptionLimit
    ? (chosen.taxableIncome <= rules.lateFee.smallIncomeLimit ? rules.lateFee.smallIncome : rules.lateFee.normal) : 0;
  const alreadyPaid = a.paid.tds + a.paid.advanceTax;
  const balance = chosen.tax + lateFee - alreadyPaid;

  const mustFile = chosen.grossIncome > chosen.exemptionLimit;
  const shouldFile = mustFile
    ? { answer: 'yes', why: `Your income is above ₹${chosen.exemptionLimit.toLocaleString('en-IN')}, so filing is compulsory even if your tax is zero.` }
    : alreadyPaid > 0
      ? { answer: 'recommended', why: 'Filing is not compulsory at your income, but it is the only way to get back the tax already cut.' }
      : { answer: 'optional', why: 'Filing is not compulsory at your income. A filed return still helps as income proof for loans and visas.' };

  return {
    year: rules.key, yearLabel: rules.label, assessmentYear: rules.assessmentYear, mode: rules.mode, supported, caReasons,
    old, new: neu, recommended, oldAllowed, saving,
    tax: chosen.tax, lateFee, alreadyPaid, balance,
    outcome: balance < 0 ? 'refund' : balance > 0 ? 'pay' : 'nil',
    amount: Math.abs(balance),
    form: pickForm(a, chosen.taxableIncome, !supported),
    shouldFile,
    deadline: { due, belated: rules.dates.belated, revised: rules.dates.revised, status },
    answers: a,
  };
}

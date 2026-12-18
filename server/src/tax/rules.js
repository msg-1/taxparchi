// Year-wise income-tax rules for resident individuals. To add a year: copy the latest block and edit it.
// All amounts are rupees. Slabs are [upper limit, rate]; the last slab has no upper limit.

const OLD_SLABS = {
  below60: [[250000, 0], [500000, 0.05], [1000000, 0.2], [Infinity, 0.3]],
  '60to79': [[300000, 0], [500000, 0.05], [1000000, 0.2], [Infinity, 0.3]],
  '80plus': [[500000, 0], [1000000, 0.2], [Infinity, 0.3]],
};

const OLD_REGIME = {
  slabs: OLD_SLABS,
  standardDeduction: 50000,
  rebate: { incomeLimit: 500000, max: 12500 },
};

// Where each year's figures were taken from, and who has checked them. Shown to users on "What's new".
const provenance = (basis) => ({ basis, source: 'Income Tax Department, incometax.gov.in', lastChecked: '2026-12-18', reviewedBy: null });

const COMMON = {
  cess: 0.04,
  maxSupportedIncome: 5000000, // above this a surcharge applies; we hand over to a CA
  gains: { stcgRate: 0.2, ltcgRate: 0.125, ltcgExemption: 125000 },
  caps: {
    c80: 150000, nps: 50000, health: 25000, healthSenior: 50000, savingsInterest: 10000, seniorInterest: 50000,
    homeLoanSelf: 200000, housePropertyLossSetOff: 200000,
  },
  presumptive: {
    profession: { rate: 0.5, limit: 5000000, limitDigital: 7500000 },
    business: { digitalRate: 0.06, cashRate: 0.08, limit: 20000000, limitDigital: 30000000 },
  },
  lateFee: { normal: 5000, smallIncome: 1000, smallIncomeLimit: 500000 },
  old: OLD_REGIME,
};

const NEW_2025 = {
  slabs: [[400000, 0], [800000, 0.05], [1200000, 0.1], [1600000, 0.15], [2000000, 0.2], [2400000, 0.25], [Infinity, 0.3]],
  standardDeduction: 75000,
  rebate: { incomeLimit: 1200000, max: 60000 },
};

export const YEARS = {
  '2024-25': {
    ...COMMON,
    key: '2024-25',
    label: 'FY 2024-25',
    plain: 'Money you earned from April 2024 to March 2025',
    mode: 'past',
    assessmentYear: 'AY 2025-26',
    new: {
      slabs: [[300000, 0], [700000, 0.05], [1000000, 0.1], [1200000, 0.15], [1500000, 0.2], [Infinity, 0.3]],
      standardDeduction: 75000,
      rebate: { incomeLimit: 700000, max: 25000 },
    },
    provenance: provenance('Finance (No. 2) Act, 2024'),
    dates: { due: '2025-09-16', dueBusiness: '2025-09-16', belated: '2025-12-31', revised: '2025-12-31' },
    changes: [],
  },
  '2025-26': {
    ...COMMON,
    key: '2025-26',
    label: 'FY 2025-26',
    plain: 'Money you earned from April 2025 to March 2026',
    mode: 'file',
    assessmentYear: 'AY 2026-27',
    new: NEW_2025,
    provenance: provenance('Finance Act, 2025 and Finance Act, 2026 (Income-tax Act, 1961)'),
    dates: { due: '2026-07-31', dueBusiness: '2026-08-31', belated: '2026-12-31', revised: '2027-03-31' },
    changes: [
      { title: 'No tax up to ₹12 lakh of income in the new regime', detail: 'The rebate went up from ₹25,000 to ₹60,000. If your taxable income is ₹12 lakh or less, your tax becomes zero. For salaried people that means a salary of up to ₹12.75 lakh, because of the ₹75,000 standard deduction.', who: 'Almost everyone' },
      { title: 'New, wider tax slabs', detail: 'The new regime now starts taxing at ₹4 lakh instead of ₹3 lakh, and the 30% rate starts only above ₹24 lakh instead of ₹15 lakh.', who: 'Everyone in the new regime' },
      { title: 'Banks cut tax on interest later', detail: 'Banks now deduct TDS on deposit interest only above ₹50,000 a year (₹1 lakh for senior citizens). Earlier it was ₹40,000 and ₹50,000.', who: 'People with fixed deposits' },
      { title: 'Freelancers and small businesses get one more month', detail: 'If you use ITR-3 or ITR-4 and need no audit, the due date is 31 August instead of 31 July.', who: 'Freelancers, shop owners' },
      { title: 'More time to correct a filed return', detail: 'A revised return can now be filed up to 31 March 2027 (a fee applies after 31 December 2026).', who: 'Anyone who made a mistake' },
      { title: 'The rebate does not cover gains from shares', detail: 'Tax on share and mutual fund gains (special rates) is not reduced by the ₹60,000 rebate.', who: 'Investors' },
    ],
  },
  '2026-27': {
    ...COMMON,
    key: '2026-27',
    label: 'Tax Year 2026-27',
    plain: 'Money you earn from April 2026 to March 2027',
    mode: 'plan',
    assessmentYear: 'Tax Year 2026-27',
    new: NEW_2025,
    provenance: provenance('Income-tax Act, 2025 and Finance Act, 2026'),
    dates: { due: '2027-07-31', dueBusiness: '2027-08-31', belated: '2027-12-31', revised: '2028-03-31' },
    changes: [
      { title: 'A new, simpler Income Tax Act', detail: 'The Income-tax Act, 2025 replaced the 1961 law from 1 April 2026. The language is plainer and section numbers changed, but how your tax is worked out stays the same.', who: 'Everyone' },
      { title: 'One name: "Tax Year"', detail: 'The confusing pair "Financial Year" and "Assessment Year" is gone. There is just the Tax Year, the year in which you earn the income.', who: 'Everyone' },
      { title: 'Slabs and rates did not change', detail: 'Budget 2026 kept the same slabs for both regimes. Income up to ₹12 lakh stays tax-free in the new regime.', who: 'Everyone' },
    ],
  },
};

export const yearRules = (key) => YEARS[key] || null;
/** The year people are filing now: the latest one in "file" mode. */
export const currentYear = () => Object.keys(YEARS).sort().filter((k) => YEARS[k].mode === 'file').at(-1) || Object.keys(YEARS).sort().at(-1);
/** Adds or replaces a year at runtime (rules uploaded by an admin). */
export function registerYear(rules) { YEARS[rules.key] = rules; }

// The interview, one small question at a time. Each step explains itself in plain words.
const has = (s) => (a) => (a.sources || []).includes(s);
const money = (path, label, hint) => ({ path, label, hint, type: 'money' });
const tick = (path, label) => ({ path, label, type: 'tick' });

export const STEPS = [
  { id: 'year', kind: 'year', say: 'Namaste! Which year shall we sort out?', why: 'Tax is worked out one year at a time, and the rules change a little every year.' },
  {
    id: 'age', kind: 'choice', path: 'age', say: 'How old are you?', why: 'People aged 60 and above get some extra relief.',
    options: [['below60', 'Below 60'], ['60to79', '60 to 79'], ['80plus', '80 or above']],
  },
  {
    id: 'sources', kind: 'multi', path: 'sources', say: 'Where did your money come from in this year?', why: 'Pick everything that applies. Each one is taxed a little differently.',
    options: [
      ['salary', 'Salary', 'From a job', '💼'], ['pension', 'Pension', 'After retirement', '🪑'], ['interest', 'Bank interest', 'Savings account, FD or RD', '🏦'],
      ['rent', 'Rent', 'From a house or shop you own', '🏠'], ['shares', 'Shares or mutual funds', 'That you sold this year', '📈'],
      ['freelance', 'Freelance work', 'Clients pay you for a skill', '💻'], ['business', 'Shop or small business', 'You sell goods or services', '🛒'],
    ],
  },
  {
    id: 'salary', when: has('salary'), say: 'How much salary did you get in the whole year, before any cuts?',
    find: 'Look at Form 16 from your employer: Part B, the line "Gross Salary". No Form 16 yet? Add the "gross earnings" from your 12 payslips.',
    fields: [money('salary.gross', 'Total salary for the year')],
  },
  {
    id: 'hra', when: has('salary'), say: 'Do you live in a rented home?', skip: 'No, I do not pay rent',
    why: 'If you pay rent and your salary has a House Rent Allowance (HRA), part of it can be tax-free.',
    find: 'HRA and basic salary are separate lines on your payslip and in Form 16.',
    fields: [
      money('salary.rentPaid', 'Rent you paid in the whole year'), money('salary.hraReceived', 'HRA you received in the year'), money('salary.basic', 'Basic salary for the year'),
      tick('salary.metro', 'I live in Delhi, Mumbai, Kolkata or Chennai'), money('salary.professionalTax', 'Professional tax cut from salary', 'Usually ₹2,400 or ₹2,500 a year. Leave empty if none.'),
    ],
  },
  { id: 'pension', when: has('pension'), say: 'How much pension did you get in the whole year?', find: 'Your pension passbook, or the yearly statement from the bank that pays it.', fields: [money('pension.amount', 'Total pension for the year')] },
  {
    id: 'interest', when: has('interest'), say: 'How much interest did your banks pay you?', why: 'All bank interest counts as income, even when the bank did not cut any tax.',
    find: 'Ask each bank for an "interest certificate", or check the AIS on the income tax portal.',
    fields: [money('interest.savings', 'Interest on savings accounts'), money('interest.deposits', 'Interest on fixed and recurring deposits')],
  },
  {
    id: 'rent', when: has('rent'), say: 'Tell me about the property you have rented out.', why: 'You pay tax on rent after property tax, a flat 30% cut for upkeep, and loan interest.',
    fields: [money('house.rentReceived', 'Rent received in the whole year'), money('house.municipalTax', 'Property tax you paid'), money('house.loanInterestLetOut', 'Loan interest paid on this property')],
  },
  {
    id: 'shares', when: has('shares'), say: 'How much profit did you make on shares and equity mutual funds you sold?',
    why: 'Profit on units held up to 1 year is "short-term". Held longer, it is "long-term" and taxed less.', find: 'Download the "tax P&L" or "capital gains statement" from your broker or mutual fund app.',
    fields: [money('gains.shortTerm', 'Short-term profit (held 1 year or less)'), money('gains.longTerm', 'Long-term profit (held more than 1 year)')],
  },
  {
    id: 'freelance', when: has('freelance'), say: 'How much did your clients pay you in the whole year?', why: 'Good news: for most freelancers only half of this is treated as profit. No account books needed.',
    find: 'Add up the credits in your bank statement and UPI apps from clients.',
    fields: [money('freelance.receiptsDigital', 'Received through bank or UPI'), money('freelance.receiptsCash', 'Received in cash')],
  },
  {
    id: 'business', when: has('business'), say: 'What were your total sales in the whole year?', why: 'For small businesses, profit is taken as 6% of digital sales and 8% of cash sales. No account books needed.',
    fields: [money('business.salesDigital', 'Sales received through bank, card or UPI'), money('business.salesCash', 'Sales received in cash')],
  },
  {
    id: 'homeloan', say: 'Do you have a home loan on the house you live in?', skip: 'No home loan',
    find: 'Your bank gives an "interest certificate" for the year. We need only the interest part, not the full EMI.', fields: [money('house.homeLoanInterest', 'Interest paid in the year')],
  },
  {
    id: 'savings', say: 'Did you put money into any of these?', skip: 'None of these, or not sure', why: 'These can lower your tax in the old regime. I will check both regimes and tell you which one wins.',
    fields: [
      money('deductions.c80', 'PF, PPF, ELSS, LIC, children\'s school fees', 'Counted up to ₹1.5 lakh.'), money('deductions.nps', 'National Pension System (NPS)', 'Your own extra contribution, up to ₹50,000.'),
      money('deductions.healthSelf', 'Health insurance for you and family'), money('deductions.healthParents', 'Health insurance for your parents'),
      tick('deductions.parentsSenior', 'My parents are 60 or above'), money('deductions.educationLoanInterest', 'Interest on an education loan'),
    ],
  },
  {
    id: 'paid', say: 'Was any tax already cut from your income or paid by you?', skip: 'No tax was cut', why: 'This is called TDS. If more was cut than your actual tax, you get the extra back as a refund.',
    find: 'Form 16 shows the tax cut by your employer. Form 26AS on the income tax portal shows the full total from everyone.',
    fields: [money('paid.tds', 'Tax already cut (TDS)'), money('paid.advanceTax', 'Advance tax you paid yourself')],
  },
  {
    id: 'special', kind: 'multi', path: 'special', say: 'Last one. Does any of this apply to you?', none: 'None of these', why: 'These cases have extra rules. If one applies, a Chartered Accountant should look at your return.',
    options: [
      ['foreign', 'Income or assets outside India'], ['nri', 'Lived outside India most of the year'], ['crypto', 'Sold crypto'], ['fno', 'Futures, options or intraday trading'],
      ['otherGains', 'Sold property, gold or other assets'], ['director', 'Director in a company'], ['unlistedShares', 'Shares of an unlisted company'], ['lottery', 'Lottery or game winnings'],
    ],
  },
];

export const visibleSteps = (answers) => STEPS.filter((s) => !s.when || s.when(answers));

export const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
export function setPath(obj, path, value) {
  const [head, ...rest] = path.split('.');
  return { ...obj, [head]: rest.length ? setPath(obj?.[head] || {}, rest.join('.'), value) : value };
}

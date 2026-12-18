// Example people. Used for "try an example" in the app, in tests and in the demo.
export const PERSONAS = {
  riya: {
    name: 'Riya', line: 'First job, 24. Has never filed.', year: '2025-26',
    answers: { age: 'below60', sources: ['salary'], salary: { gross: 540000 }, paid: { tds: 4200 } },
  },
  arjun: {
    name: 'Arjun', line: 'Salaried, pays rent, has a home loan and savings.', year: '2026-27',
    answers: {
      age: 'below60', sources: ['salary'],
      salary: { gross: 1600000, basic: 800000, hraReceived: 400000, rentPaid: 420000, metro: true, professionalTax: 2400 },
      house: { homeLoanInterest: 200000 },
      deductions: { c80: 150000, nps: 50000, healthSelf: 25000, healthParents: 50000, parentsSenior: true },
      paid: { tds: 90000 },
    },
  },
  lakshmi: {
    name: 'Mrs. Lakshmi', line: 'Retired, 67. Pension and fixed deposits.', year: '2025-26',
    answers: { age: '60to79', sources: ['pension', 'interest'], pension: { amount: 420000 }, interest: { savings: 10000, deposits: 240000 }, paid: { tds: 14000 } },
  },
  karthik: {
    name: 'Karthik', line: 'Freelance designer, paid by clients through the bank.', year: '2026-27',
    answers: { age: 'below60', sources: ['freelance', 'interest'], freelance: { receiptsDigital: 2800000 }, interest: { savings: 8000 }, paid: { tds: 28000 } },
  },
  meera: {
    name: 'Meera', line: 'Salaried and invests in shares and mutual funds.', year: '2026-27',
    answers: { age: 'below60', sources: ['salary', 'shares'], salary: { gross: 1000000 }, gains: { shortTerm: 100000, longTerm: 200000 }, paid: { tds: 30000 } },
  },
};

// Tax engine: every figure below was worked out by hand from the published slabs.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { computeTax, slabTax } from '../src/tax/compute.js';
import { YEARS } from '../src/tax/rules.js';
import { buildChecklist, buildFilingGuide } from '../src/tax/guide.js';
import { answerQuestion, GUIDE } from '../src/tax/kb.js';
import { PERSONAS } from '../src/tax/personas.js';

const ON_TIME = { asOf: '2026-07-01' };
const LATE = { asOf: '2026-12-18' };
const salaried = (gross, extra = {}) => ({ sources: ['salary'], salary: { gross }, ...extra });

describe('new regime, FY 2025-26', () => {
  test('salary up to ₹12.75 lakh pays nothing', () => {
    assert.equal(computeTax(salaried(1275000), '2025-26', ON_TIME).new.tax, 0);
    assert.equal(computeTax(salaried(720000), '2025-26', ON_TIME).new.tax, 0);
  });
  test('just above the limit, tax is capped at the extra income (marginal relief)', () => {
    const r = computeTax(salaried(1285000), '2025-26', ON_TIME).new;
    assert.equal(r.taxableIncome, 1210000);
    assert.equal(r.tax, 10400); // (61,500 limited to 10,000) + 4% cess
  });
  test('₹15 lakh salary', () => {
    const r = computeTax(salaried(1500000), '2025-26', ON_TIME).new;
    assert.equal(r.taxOnSlabs, 93750);
    assert.equal(r.tax, 97500);
  });
  test('slab arithmetic at each boundary', () => {
    const s = YEARS['2025-26'].new.slabs;
    assert.deepEqual([400000, 800000, 1200000, 1600000, 2000000, 2400000, 3000000].map((i) => slabTax(i, s)), [0, 20000, 60000, 120000, 200000, 300000, 480000]);
  });
});

describe('old regime', () => {
  test('₹7.2 lakh salary with no deductions', () => {
    assert.equal(computeTax(salaried(720000), '2025-26', ON_TIME).old.tax, 48360);
  });
  test('income up to ₹5 lakh is wiped out by the rebate', () => {
    assert.equal(computeTax(salaried(550000), '2025-26', ON_TIME).old.tax, 0);
  });
  test('HRA, professional tax, home loan and deductions with their caps', () => {
    const r = computeTax(PERSONAS.arjun.answers, '2026-27', { asOf: '2026-12-18' });
    const line = (label) => r.old.lines.find((l) => l.label.startsWith(label))?.amount;
    assert.equal(line('House rent allowance'), -340000);
    assert.equal(line('Home loan interest'), -200000);
    assert.equal(r.old.deductions, 275000);
    assert.equal(r.old.taxableIncome, 732600);
    assert.equal(r.old.tax, 61380);
    assert.equal(r.new.tax, 113100);
    assert.equal(r.recommended, 'old');
    assert.equal(r.saving, 51720);
    assert.equal(r.outcome, 'refund');
    assert.equal(r.amount, 90000 - 61380);
  });
  test('deduction caps: 80C at 1.5 lakh, health by age, never below zero income', () => {
    const r = computeTax(salaried(300000, { deductions: { c80: 900000, healthSelf: 90000 } }), '2025-26', ON_TIME).old;
    assert.equal(r.deductions, 175000);
    const tiny = computeTax(salaried(120000, { deductions: { c80: 150000 } }), '2025-26', ON_TIME).old;
    assert.equal(tiny.taxableIncome, 0);
  });
  test('senior citizen: higher exemption and 80TTB', () => {
    const r = computeTax(PERSONAS.lakshmi.answers, '2025-26', ON_TIME);
    assert.equal(r.old.taxableIncome, 570000);
    assert.equal(r.old.tax, 24960);
    assert.equal(r.new.tax, 0);
    assert.equal(r.recommended, 'new');
    assert.equal(r.outcome, 'refund');
    assert.equal(r.amount, 14000);
    assert.equal(r.form.form, 'ITR-1');
  });
});

describe('the year changes the answer', () => {
  test('the same ₹12.75 lakh salary: ₹83,200 last year, zero this year', () => {
    assert.equal(computeTax(salaried(1275000), '2024-25', { asOf: '2025-07-01' }).new.tax, 83200);
    assert.equal(computeTax(salaried(1275000), '2025-26', ON_TIME).new.tax, 0);
    assert.equal(computeTax(salaried(1275000), '2026-27').new.tax, 0);
  });
  test('unknown year is refused', () => assert.throws(() => computeTax({}, '1999-00'), /Unknown year/));
  test('every year has complete rules', () => {
    for (const y of Object.values(YEARS)) {
      assert.ok(y.new.slabs.at(-1)[0] === Infinity && y.old.slabs.below60 && y.dates.due < y.dates.belated && y.dates.belated <= y.dates.revised, y.key);
      assert.ok(y.provenance.basis && y.provenance.lastChecked, `${y.key} says where its rules come from`);
    }
  });
});

describe('freelancers, businesses, investors, landlords', () => {
  test('freelancer: half of receipts is profit, ITR-4, later due date', () => {
    const r = computeTax({ sources: ['freelance'], freelance: { receiptsDigital: 1400000 } }, '2025-26', { asOf: '2026-08-15' });
    assert.equal(r.new.taxableIncome, 700000);
    assert.equal(r.tax, 0);
    assert.equal(r.form.form, 'ITR-4');
    assert.equal(r.deadline.due, '2026-08-31');
    assert.equal(r.deadline.status, 'on_time');
  });
  test('Karthik: ₹28 lakh receipts', () => {
    const r = computeTax(PERSONAS.karthik.answers, '2026-27');
    assert.equal(r.new.taxableIncome, 1408000);
    assert.equal(r.new.tax, 94850); // 60,000 + 15% of 2,08,000 = 91,200; + 4% cess = 94,848 -> 94,850
    assert.equal(r.outcome, 'pay');
    assert.equal(r.amount, 66850);
  });
  test('small shop: 6% of digital and 8% of cash sales', () => {
    const r = computeTax({ sources: ['business'], business: { salesDigital: 5000000, salesCash: 1000000 } }, '2025-26', ON_TIME);
    assert.equal(r.new.taxableIncome, 380000);
    assert.equal(r.tax, 0);
  });
  test('share gains: special rates, ₹1.25 lakh exemption, no rebate on them, ITR-2', () => {
    const r = computeTax(PERSONAS.meera.answers, '2026-27');
    assert.equal(r.new.taxOnSlabs, 32500);
    assert.equal(r.new.taxOnGains, 29375);
    assert.equal(r.new.tax, 64350);
    assert.equal(r.form.form, 'ITR-2');
  });
  test('rebate covers slab tax but not tax on gains', () => {
    const r = computeTax({ sources: ['salary', 'shares'], salary: { gross: 875000 }, gains: { shortTerm: 100000 } }, '2025-26', ON_TIME).new;
    assert.equal(r.rebate, 20000);
    assert.equal(r.tax, 20800); // 20% of 1,00,000 + cess
  });
  test('unused basic exemption is set against gains', () => {
    const r = computeTax({ sources: ['shares'], gains: { shortTerm: 450000 } }, '2025-26', ON_TIME).new;
    assert.equal(r.tax, 10400); // only 50,000 is taxed at 20%
  });
  test('long-term gains up to ₹1.25 lakh keep ITR-1', () => {
    assert.equal(computeTax({ sources: ['salary', 'shares'], salary: { gross: 900000 }, gains: { longTerm: 125000 } }, '2025-26', ON_TIME).form.form, 'ITR-1');
  });
  test('rented house: 30% cut and interest; loss set-off only in the old regime', () => {
    const a = { sources: ['salary', 'rent'], salary: { gross: 1000000 }, house: { rentReceived: 240000, municipalTax: 12000, loanInterestLetOut: 300000 } };
    const r = computeTax(a, '2025-26', ON_TIME);
    assert.equal(r.old.taxableIncome, 950000 - 140400);
    assert.equal(r.new.taxableIncome, 925000);
  });
});

describe('deadlines, late fees and who must file', () => {
  test('a late return cannot use the old regime and carries a fee', () => {
    const onTime = computeTax(PERSONAS.arjun.answers, '2025-26', ON_TIME);
    const late = computeTax(PERSONAS.arjun.answers, '2025-26', LATE);
    assert.equal(onTime.recommended, 'old');
    assert.equal(late.recommended, 'new');
    assert.equal(late.oldAllowed, false);
    assert.equal(late.lateFee, 5000);
    assert.equal(late.deadline.status, 'late');
    assert.equal(late.balance, 113100 + 5000 - 90000);
  });
  test('small incomes pay ₹1,000; below the exemption limit nothing', () => {
    const riya = computeTax(PERSONAS.riya.answers, '2025-26', LATE);
    assert.equal(riya.tax, 0);
    assert.equal(riya.lateFee, 1000);
    assert.equal(riya.outcome, 'refund');
    assert.equal(riya.amount, 3200);
    assert.equal(computeTax(salaried(300000), '2025-26', LATE).lateFee, 0);
  });
  test('after 31 December the window is closed', () => {
    assert.equal(computeTax(salaried(900000), '2025-26', { asOf: '2027-01-02' }).deadline.status, 'closed');
  });
  test('who must file', () => {
    assert.equal(computeTax(salaried(900000), '2025-26', ON_TIME).shouldFile.answer, 'yes');
    assert.equal(computeTax({ sources: ['interest'], interest: { deposits: 300000 }, paid: { tds: 5000 } }, '2025-26', ON_TIME).shouldFile.answer, 'recommended');
    assert.equal(computeTax({ sources: ['interest'], interest: { deposits: 100000 } }, '2025-26', ON_TIME).shouldFile.answer, 'optional');
  });
});

describe('cases handed to a CA, and bad input', () => {
  test('special situations and high incomes are not calculated blindly', () => {
    const r = computeTax(salaried(900000, { special: ['crypto', 'foreign'] }), '2025-26', ON_TIME);
    assert.equal(r.supported, false);
    assert.equal(r.caReasons.length, 2);
    assert.match(computeTax(salaried(6500000), '2025-26', ON_TIME).caReasons[0], /₹50 lakh/);
    assert.match(computeTax({ sources: ['freelance'], freelance: { receiptsDigital: 4000000, receiptsCash: 2000000 } }, '2025-26', ON_TIME).caReasons[0], /freelance receipts/);
    assert.equal(computeTax({ sources: ['freelance'], freelance: { receiptsDigital: 7000000 } }, '2025-26', ON_TIME).supported, true);
  });
  test('empty answers work; junk is rejected', () => {
    const r = computeTax({}, '2025-26', ON_TIME);
    assert.equal(r.tax, 0);
    assert.equal(r.outcome, 'nil');
    assert.throws(() => computeTax({ salary: { gross: -5 } }, '2025-26'));
    assert.throws(() => computeTax({ sources: ['smuggling'] }, '2025-26'));
    assert.throws(() => computeTax({ hacker: true }, '2025-26'));
    assert.equal(computeTax({ sources: ['salary'], salary: { gross: '850000' } }, '2025-26', ON_TIME).new.taxableIncome, 775000, 'numbers typed as text are accepted');
  });
  test('amounts for a source that is not selected are ignored', () => {
    assert.equal(computeTax({ sources: [], salary: { gross: 2000000 } }, '2025-26', ON_TIME).tax, 0);
  });
  test('tax never goes down when salary goes up', () => {
    let last = 0;
    for (let g = 0; g <= 5000000; g += 12500) {
      const t = computeTax(salaried(g), '2025-26', ON_TIME).new.tax;
      assert.ok(t >= last, `at ${g}`);
      last = t;
    }
  });
});

describe('checklist and filing guide', () => {
  test('checklist follows the person', () => {
    const ids = (p, asOf) => buildChecklist(computeTax(PERSONAS[p].answers, PERSONAS[p].year, { asOf })).map((i) => i.id);
    assert.deepEqual(ids('riya', '2026-12-18'), ['pan-aadhaar', 'bank', 'ais', 'form16']);
    assert.ok(ids('arjun').includes('rent-paid') && ids('arjun').includes('home-loan') && ids('arjun').includes('health'));
    assert.ok(ids('lakshmi', '2026-12-18').includes('interest') && !ids('lakshmi', '2026-12-18').includes('form16'));
    assert.ok(ids('karthik').includes('receipts'));
    assert.ok(ids('meera').includes('gains'));
  });
  test('guide carries the person\'s own numbers and outcome', () => {
    const riya = buildFilingGuide(computeTax(PERSONAS.riya.answers, '2025-26', LATE));
    const text = JSON.stringify(riya);
    assert.match(text, /Assessment Year 2026-27|AY 2026-27/);
    assert.match(text, /ITR-1/);
    assert.match(text, /refund of about ₹3,200/);
    assert.match(text, /Salary and pension: ₹5,40,000/);
    const karthik = buildFilingGuide(computeTax(PERSONAS.karthik.answers, '2026-27'));
    assert.ok(karthik.some((s) => /Pay the balance of ₹66,850/.test(s.title)));
    assert.ok(karthik.some((s) => /presumptive/.test(s.title)));
  });
});

describe('question answering', () => {
  const ask = (q, extra = {}) => answerQuestion(q, { year: '2025-26', ...extra });
  test('finds the right guide entry for everyday wording', () => {
    const expect = {
      'what is the last date to file my return?': 'due-date', 'I missed the deadline, is there a penalty?': 'late', 'what is form 16': 'form16',
      'is fd interest taxable': 'interest', 'how are mutual fund profits taxed?': 'shares', 'what benefits do senior citizens get': 'senior',
      'can i claim health insurance': '80d', 'how do i everify': 'everify', 'i am a freelancer how am i taxed': 'freelance',
      'what does TDS mean': 'tds', 'difference between old and new regime': 'regimes', 'how does hra work': 'hra',
    };
    for (const [q, id] of Object.entries(expect)) assert.equal(ask(q).id, id, q);
  });
  test('answers use that year\'s figures', () => {
    assert.match(ask('up to what income is there no tax').answer, /₹12,00,000/);
    assert.match(answerQuestion('up to what income is there no tax', { year: '2024-25' }).answer, /₹7,00,000/);
    assert.match(ask('last date to file').answer, /31 July 2026/);
  });
  test('personal questions are answered from the person\'s numbers', () => {
    const result = computeTax(PERSONAS.arjun.answers, '2026-27');
    const regime = answerQuestion('Which regime is better for me?', { year: '2026-27', result });
    assert.equal(regime.kind, 'personal');
    assert.match(regime.answer, /old regime is better.*₹61,380.*₹1,13,100.*saves you ₹51,720/);
    assert.match(answerQuestion('will I get a refund?', { year: '2026-27', result }).answer, /get back about ₹28,620/);
    assert.match(answerQuestion('which form should I use', { year: '2026-27', result }).answer, /ITR-2|ITR-1/);
    assert.equal(ask('which regime is better for me').kind, 'guide', 'without numbers it falls back to the general answer');
    for (const [q, id] of [['what is form 16 and where do i get it', 'form16'], ['how do i e-verify my return', 'everify'], ['is my fd interest taxable', 'interest'], ['can i claim health insurance for my parents', '80d']]) {
      assert.equal(answerQuestion(q, { year: '2026-27', result }).id, id, `general question stays general: ${q}`);
    }
    assert.match(answerQuestion('how much tax do I have to pay?', { year: '2026-27', result }).answer, /your tax for Tax Year 2026-27 is ₹61,380/);
  });
  test('it refuses to guess', () => {
    for (const q of ['how do I claim relief under DTAA for my US stock options?', 'what is the weather today', '', '???']) {
      assert.equal(ask(q).found, false, q);
    }
  });
  test('a CA\'s published answer becomes part of the guide', () => {
    const caAnswers = [{ id: 'q1', question: 'Can I claim HRA if I pay rent to my parents?', answer: 'Yes, if you really pay rent and your parent shows it as income.', answeredBy: 'CA Nisha Rao' }];
    const r = ask('can i claim hra when paying rent to my parents', { caAnswers });
    assert.equal(r.kind, 'ca');
    assert.match(r.source, /CA Nisha Rao/);
  });
  test('every guide entry renders for every year', () => {
    for (const y of Object.keys(YEARS)) for (const e of GUIDE) assert.ok(e.a(YEARS[y]).length > 40, `${e.id} ${y}`);
  });
});

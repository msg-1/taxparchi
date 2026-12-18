// TaxParchi API end to end: guest estimate, saved plan, guide paywall, Q&A, ask-a-CA and the CA desk.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/db.js';
import { outbox } from '../src/lib/mailer.js';
import { User } from '../src/models/User.js';
import { TaxReturn } from '../src/models/Tax.js';
import { PERSONAS } from '../src/tax/personas.js';
import { startServer, client } from './helpers.js';

let dbReady = false;
if (process.env.TEST_DB_NO_TTL === '1') {
  for (const m of Object.values(mongoose.models)) {
    m.schema.eachPath((_, type) => { if (type._index?.expireAfterSeconds !== undefined) type._index = true; });
  }
}
try {
  await connectDB(process.env.MONGO_URI.replace(/\/[^/]*$/, '/taxparchi_tax_test'), { serverSelectionTimeoutMS: 2000 });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  dbReady = true;
} catch (err) {
  await disconnectDB().catch(() => {});
  console.warn(`[tax-api] skipped: MongoDB not reachable (${err.message})`);
}

const PASSWORD = 'correct-horse-42';

describe('TaxParchi API', { skip: !dbReady && 'MongoDB not reachable' }, () => {
  let srv; let riya; let other; let ca; let questionId;

  async function user(email, name) {
    const c = client(srv.base);
    const r = await c.req('POST', '/auth/signup', { name, email, password: PASSWORD });
    assert.equal(r.status, 201);
    return c;
  }

  before(async () => {
    srv = await startServer();
    riya = await user('riya@example.com', 'Riya');
    other = await user('other@example.com', 'Other');
    ca = await user('nisha@ca-firm.in', 'CA Nisha Rao');
    await User.updateOne({ email: 'nisha@ca-firm.in' }, { role: 'ca' });
  });
  after(async () => { await srv?.close(); await disconnectDB(); });

  test('guests can see the years, what changed, and example people', async () => {
    const r = await client(srv.base).req('GET', '/tax/years');
    assert.equal(r.status, 200);
    assert.equal(r.data.current, '2025-26');
    assert.deepEqual(r.data.years.map((y) => y.key), ['2024-25', '2025-26', '2026-27']);
    assert.ok(r.data.years[1].changes.length >= 5);
    assert.equal(r.data.years[1].zeroTaxUpTo, 1200000);
    assert.equal(r.data.personas.length, 5);
  });

  test('guests get an estimate without an account; bad input is explained', async () => {
    const guest = client(srv.base);
    const r = await guest.req('POST', '/tax/estimate', { year: '2025-26', answers: PERSONAS.riya.answers });
    assert.equal(r.status, 200);
    assert.equal(r.data.result.tax, 0);
    assert.equal(r.data.result.lateFee, 1000);
    assert.equal(r.data.result.outcome, 'refund');
    assert.equal(r.data.result.amount, 3200);
    assert.deepEqual(r.data.result.checklist.map((i) => i.id), ['pan-aadhaar', 'bank', 'ais', 'form16']);
    assert.equal((await guest.req('POST', '/tax/estimate', { year: '2031-32', answers: {} })).status, 400);
    const bad = await guest.req('POST', '/tax/estimate', { year: '2025-26', answers: { salary: { gross: -1 } } });
    assert.equal(bad.status, 400);
    assert.match(bad.data.error, /salary\.gross/);
    assert.equal((await guest.req('POST', '/tax/estimate', { year: '2025-26', answers: { $where: '1' } })).status, 400);
    assert.equal((await guest.req('PUT', '/tax/return/2025-26', { answers: {} })).status, 401);
  });

  test('a signed-in person saves a plan, ticks the checklist, and only they can read it', async () => {
    assert.equal((await riya.req('GET', '/tax/return/2025-26')).data.answers, null);
    const put = await riya.req('PUT', '/tax/return/2025-26', { answers: PERSONAS.riya.answers });
    assert.equal(put.status, 200);
    assert.equal(put.data.result.form.form, 'ITR-1');
    const tick = await riya.req('PUT', '/tax/return/2025-26', { answers: PERSONAS.riya.answers, checklistDone: ['form16', 'ais'] });
    assert.deepEqual(tick.data.checklistDone, ['form16', 'ais']);
    const again = await riya.req('PUT', '/tax/return/2025-26', { answers: { ...PERSONAS.riya.answers, paid: { tds: 9000 } } });
    assert.deepEqual(again.data.checklistDone, ['form16', 'ais'], 'ticks survive an edit');
    assert.equal(again.data.result.amount, 8000);
    assert.equal(await TaxReturn.countDocuments({}), 1, 'one plan per person per year');
    assert.equal((await other.req('GET', '/tax/return/2025-26')).data.answers, null, 'someone else sees nothing');
    assert.equal((await riya.req('PUT', '/tax/return/2025-26', { answers: { age: 'ancient' } })).status, 400);
    assert.equal((await riya.req('PUT', '/tax/return/2025-26', { answers: {}, userId: 'x' })).status, 400);
    assert.deepEqual((await riya.req('GET', '/tax/returns')).data.returns.map((r) => r.year), ['2025-26']);
  });

  test('the filing guide needs a plan, a supported case, and the Filing Pack', async () => {
    assert.equal((await other.req('GET', '/tax/return/2025-26/guide')).data.code, 'NO_PLAN');
    assert.equal((await riya.req('GET', '/tax/return/2025-26/guide')).data.code, 'PRO_REQUIRED');
    await other.req('PUT', '/tax/return/2025-26', { answers: { sources: ['salary'], salary: { gross: 900000 }, special: ['crypto'] } });
    assert.equal((await other.req('GET', '/tax/return/2025-26/guide')).data.code, 'NEEDS_CA');
    await User.updateOne({ email: 'riya@example.com' }, { plan: 'pro', proUntil: new Date(Date.now() + 86400000) });
    const g = await riya.req('GET', '/tax/return/2025-26/guide');
    assert.equal(g.status, 200);
    assert.ok(g.data.steps.length >= 9);
    assert.match(JSON.stringify(g.data.steps), /refund of about ₹8,000/);
    await User.updateOne({ email: 'riya@example.com' }, { plan: 'free', proUntil: null });
  });

  test('questions: general for guests, personal when signed in, and no guessing', async () => {
    const guest = client(srv.base);
    const general = await guest.req('POST', '/tax/ask', { year: '2025-26', question: 'What is the last date to file?' });
    assert.equal(general.data.id, 'due-date');
    assert.match(general.data.source, /TaxParchi guide for FY 2025-26/);
    const mine = await riya.req('POST', '/tax/ask', { year: '2025-26', question: 'Will I get a refund?' });
    assert.equal(mine.data.kind, 'personal');
    assert.match(mine.data.answer, /₹8,000/);
    const withAnswers = await guest.req('POST', '/tax/ask', { year: '2026-27', question: 'Which regime is better for me?', answers: PERSONAS.arjun.answers });
    assert.match(withAnswers.data.answer, /old regime is better/);
    const unknown = await guest.req('POST', '/tax/ask', { year: '2025-26', question: 'Can I claim HRA if I pay rent to my parents?' });
    assert.equal(unknown.data.found, false);
    assert.equal((await guest.req('POST', '/tax/ask', { year: '2025-26', question: '' })).status, 400);
    assert.equal((await guest.req('POST', '/tax/ask', { year: '2025-26', question: 'x'.repeat(501) })).status, 400);
  });

  test('ask a CA: one free question, the CA sees the situation, answers, and the person sees it', async () => {
    const asked = await riya.req('POST', '/tax/questions', { year: '2025-26', question: 'Can I claim HRA if I pay rent to my parents?' });
    assert.equal(asked.status, 201);
    questionId = asked.data.question.id;
    assert.equal((await riya.req('POST', '/tax/questions', { year: '2025-26', question: 'short' })).status, 400);
    const second = await riya.req('POST', '/tax/questions', { year: '2025-26', question: 'A second question that should need the pack' });
    assert.equal(second.data.code, 'PRO_REQUIRED');

    assert.equal((await riya.req('GET', '/tax/desk/questions')).status, 403, 'customers cannot open the CA desk');
    assert.equal((await riya.req('POST', `/tax/desk/questions/${questionId}/answer`, { answer: 'I answer my own question' })).status, 403);
    const desk = await ca.req('GET', '/tax/desk/questions');
    assert.equal(desk.data.questions.length, 1);
    assert.equal(desk.data.questions[0].askedBy, 'Riya');
    assert.match(desk.data.questions[0].situation, /FY 2025-26.*salary.*ITR-1/);
    assert.equal((await ca.req('POST', `/tax/desk/questions/${questionId}/answer`, { answer: 'no' })).status, 400);
    assert.equal((await ca.req('POST', '/tax/desk/questions/nope/answer', { answer: 'A long enough answer' })).status, 404);
    const answered = await ca.req('POST', `/tax/desk/questions/${questionId}/answer`, {
      answer: 'Yes. Pay the rent by bank transfer, keep a rent agreement and receipts, and your parent must show the rent as income in their own return.', publish: true,
    });
    assert.equal(answered.data.question.status, 'answered');
    assert.equal((await ca.req('GET', '/tax/desk/questions')).data.questions.length, 0);
    assert.equal((await ca.req('GET', '/tax/desk/questions?status=answered')).data.questions.length, 1);

    const mine = (await riya.req('GET', '/tax/questions')).data;
    assert.equal(mine.questions[0].answeredBy, 'CA Nisha Rao');
    assert.match(mine.questions[0].answer, /bank transfer/);
    assert.equal(mine.freeLimit, 1);
    assert.equal((await other.req('GET', '/tax/questions')).data.questions.length, 0, 'questions are private');
  });

  test('a published CA answer now answers the same question for everyone', async () => {
    const r = await client(srv.base).req('POST', '/tax/ask', { year: '2025-26', question: 'can I claim HRA if i pay rent to my parents' });
    assert.equal(r.data.found, true);
    assert.equal(r.data.kind, 'ca');
    assert.match(r.data.source, /CA Nisha Rao/);
  });

  test('an admin can make someone a CA; deleting an account removes its plan', async () => {
    const admin = client(srv.base);
    await admin.req('POST', '/auth/signup', { name: 'Admin', email: 'admin@example.com', password: PASSWORD });
    await new Promise((r) => setTimeout(r, 50));
    const mail = [...outbox].reverse().find((m) => m.to === 'admin@example.com');
    await admin.req('POST', '/auth/verify-email', { token: mail.text.match(/token=([\w-]+)/)[1] });
    const otherId = (await other.req('GET', '/auth/me')).data.user.id;
    const made = await admin.req('PATCH', `/admin/users/${otherId}`, { role: 'ca' });
    assert.equal(made.data.user.role, 'ca');
    assert.equal((await riya.req('DELETE', '/auth/me', { password: PASSWORD })).status, 204);
    assert.equal(await TaxReturn.countDocuments({ year: '2025-26' }), 1, 'only the other user\'s plan remains');
  });

  test('an admin uploads next year\'s rules as a file: validated, previewed, then live for everyone', async () => {
    const admin = client(srv.base);
    await admin.req('POST', '/auth/login', { email: 'admin@example.com', password: PASSWORD });
    const guest = client(srv.base);
    assert.equal((await guest.req('GET', '/tax/rules/2026-27')).status, 401);
    assert.equal((await ca.req('GET', '/tax/rules/2026-27')).status, 403, 'a CA cannot change the rules');
    assert.equal((await ca.req('PUT', '/tax/rules', { rules: {} })).status, 403);

    const template = (await admin.req('GET', '/tax/rules/2026-27')).data.rules;
    assert.equal(template.new.slabs.at(-1)[0], null, 'the open-ended slab is null in the file');
    assert.equal((await admin.req('GET', '/tax/rules/1999-00')).status, 404);

    // Next year's Budget: rebate limit raised to 15 lakh, standard deduction to 1 lakh.
    const next = { ...template, key: '2027-28', label: 'Tax Year 2027-28', plain: 'Money you earn from April 2027 to March 2028', assessmentYear: 'Tax Year 2027-28',
      new: { ...template.new, standardDeduction: 100000, rebate: { incomeLimit: 1500000, max: 105000 } },
      dates: { due: '2028-07-31', dueBusiness: '2028-08-31', belated: '2028-12-31', revised: '2029-03-31' },
      changes: [{ title: 'No tax up to ₹15 lakh', detail: 'The rebate limit went up from ₹12 lakh to ₹15 lakh.', who: 'Everyone in the new regime' }],
      provenance: { basis: 'Finance Act, 2027', source: 'Income Tax Department, incometax.gov.in', lastChecked: '2027-02-10', reviewedBy: 'CA Nisha Rao' } };

    const broken = { ...next, cess: 4, new: { ...next.new, slabs: [[800000, 0], [400000, 0.05], [null, 0.3]] }, dates: { ...next.dates, belated: '2028-01-01' }, hacker: true };
    const bad = await admin.req('POST', '/tax/rules/preview', { rules: broken });
    assert.equal(bad.status, 400);
    assert.equal(bad.data.code, 'BAD_RULES');
    assert.ok(bad.data.details.length >= 4, bad.data.details.join(' | '));
    assert.ok(bad.data.details.some((d) => /slab limits must increase/.test(d)) && bad.data.details.some((d) => /^cess/.test(d)) && bad.data.details.some((d) => /dates must be in order/.test(d)));
    assert.equal((await admin.req('PUT', '/tax/rules', { rules: broken })).status, 400, 'a broken file can never be published');
    assert.equal((await admin.req('POST', '/tax/rules/preview', {})).status, 400);

    const preview = await admin.req('POST', '/tax/rules/preview', { rules: next });
    assert.equal(preview.status, 200, JSON.stringify(preview.data));
    assert.equal(preview.data.preview.comparedWith, '2026-27');
    const at15 = preview.data.preview.samples.find((x) => x.salary === 1500000);
    assert.equal(at15.previousNewRegime, 97500);
    assert.equal(at15.newRegime, 0, '₹15 lakh salary becomes tax-free under the uploaded rules');
    assert.equal((await guest.req('POST', '/tax/estimate', { year: '2027-28', answers: {} })).status, 400, 'a preview publishes nothing');

    assert.equal((await admin.req('PUT', '/tax/rules', { rules: next })).status, 200);
    const years = (await guest.req('GET', '/tax/years')).data;
    assert.deepEqual(years.years.map((y) => y.key), ['2024-25', '2025-26', '2026-27', '2027-28']);
    assert.equal(years.years.at(-1).provenance.reviewedBy, 'CA Nisha Rao');
    assert.equal(years.current, '2025-26', 'a planning year does not become the filing year');
    const est = await guest.req('POST', '/tax/estimate', { year: '2027-28', answers: { sources: ['salary'], salary: { gross: 1500000 } } });
    assert.equal(est.data.result.new.tax, 0);
    const ask = await guest.req('POST', '/tax/ask', { year: '2027-28', question: 'up to what income is there no tax' });
    assert.match(ask.data.answer, /₹15,00,000/, 'the assistant answers from the uploaded year');
  });
});

// TaxParchi screens against a fake API: interview, plan, questions, CA desk, guide, what's new.
import React from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth.jsx';
import { PlanProvider } from './plan.jsx';
import { api, setAccessToken } from './api.js';

const years = {
  current: '2025-26', today: '2026-12-18',
  years: [
    { key: '2024-25', label: 'FY 2024-25', plain: 'Money you earned from April 2024 to March 2025', mode: 'past', dates: { due: '2025-09-16', belated: '2025-12-31' }, changes: [] },
    { key: '2025-26', label: 'FY 2025-26', plain: 'Money you earned from April 2025 to March 2026', mode: 'file', dates: { due: '2026-07-31', belated: '2026-12-31' }, changes: [{ title: 'No tax up to ₹12 lakh', detail: 'The rebate went up.', who: 'Almost everyone' }] },
    { key: '2026-27', label: 'Tax Year 2026-27', plain: 'Money you earn from April 2026 to March 2027', mode: 'plan', dates: { due: '2027-07-31', belated: '2027-12-31' }, changes: [{ title: 'A new Income Tax Act', detail: 'Plainer language.', who: 'Everyone' }] },
  ],
  personas: [{ key: 'riya', name: 'Riya', line: 'First job', year: '2025-26', answers: { age: 'below60', sources: ['salary'], salary: { gross: 540000 }, paid: { tds: 4200 } } }],
};
const regime = (name, tax) => ({ regime: name, lines: [{ label: 'Salary and pension', amount: 540000 }, { label: 'Standard deduction', amount: -75000 }], taxableIncome: 465000, taxOnSlabs: 3250, taxOnGains: 0, rebate: 3250, cess: 0, tax });
const result = {
  year: '2025-26', yearLabel: 'FY 2025-26', mode: 'file', supported: true, caReasons: [], old: regime('old', 0), new: regime('new', 0), recommended: 'new', oldAllowed: false, saving: 0,
  tax: 0, lateFee: 1000, alreadyPaid: 4200, balance: -3200, outcome: 'refund', amount: 3200, today: '2026-12-18',
  form: { form: 'ITR-1', why: 'It is the simplest form.' }, shouldFile: { answer: 'yes', why: 'Your income is above ₹4,00,000.' },
  deadline: { due: '2026-07-31', belated: '2026-12-31', revised: '2027-03-31', status: 'late' },
  checklist: [{ id: 'form16', title: 'Form 16 from your employer', why: 'It lists your salary.', where: 'Ask HR.' }, { id: 'ais', title: 'AIS and Form 26AS', why: 'What the department knows.', where: 'The portal.' }],
};
const me = { id: 'u1', name: 'Riya Sen', email: 'riya@example.com', role: 'user', plan: 'free', emailVerified: true };

let routes; let calls;
const json = (status, body) => Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

beforeEach(() => {
  calls = [];
  sessionStorage.clear();
  routes = {
    'POST /api/auth/refresh': () => json(401, { error: 'Session expired' }),
    'GET /api/tax/years': () => json(200, years),
    'POST /api/tax/estimate': () => json(200, { result }),
  };
  vi.stubGlobal('fetch', vi.fn((url, opts = {}) => {
    const key = `${opts.method || 'GET'} ${url.split('?')[0]}`;
    calls.push({ key, url, body: opts.body ? JSON.parse(opts.body) : undefined, headers: opts.headers });
    return (routes[key] || (() => json(404, { error: `no route ${key}` })))(opts);
  }));
  setAccessToken(null);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const renderAt = (path) => render(
  <React.StrictMode><MemoryRouter initialEntries={[path]}><AuthProvider><PlanProvider><App /></PlanProvider></AuthProvider></MemoryRouter></React.StrictMode>
);
const signedIn = (user = me) => { routes['POST /api/auth/refresh'] = () => json(200, { accessToken: 'at', user }); };
const lastBody = (key) => calls.filter((c) => c.key === key).at(-1)?.body;

describe('the interview', () => {
  test('a guest is walked from the first question to a tax plan, seeing only relevant questions', async () => {
    renderAt('/start');
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { name: /Which year shall we sort out/ })).toBeTruthy();
    expect(screen.getByText(/usual due date for this year has passed/)).toBeTruthy();
    expect(screen.queryByText(/April 2024/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Continue' })); // age: default below 60
    expect(screen.getByRole('button', { name: 'Continue' }).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: /Salary/ }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.type(screen.getByLabelText('Total salary for the year'), '5,40,000');
    expect(screen.getByText('₹5,40,000, that is 5.4 lakh')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Where do I find this?' }));
    expect(screen.getByText(/Form 16 from your employer: Part B/)).toBeTruthy();
    expect(await screen.findByLabelText('Tax slip')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'No, I do not pay rent' }));
    await user.click(screen.getByRole('button', { name: 'No home loan' }));
    await user.click(screen.getByRole('button', { name: 'None of these, or not sure' }));
    expect(screen.queryByLabelText('Total pension for the year')).toBeNull();
    await user.type(screen.getByLabelText('Tax already cut (TDS)'), '4200');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Show my tax plan' }));
    expect(await screen.findByRole('heading', { name: 'You get ₹3,200 back.' })).toBeTruthy();
    await waitFor(() => expect(lastBody('POST /api/tax/estimate').answers.paid?.tds).toBe(4200));
    const sent = lastBody('POST /api/tax/estimate');
    expect(sent.year).toBe('2025-26');
    expect(sent.answers.salary.gross).toBe(540000);
    expect(sent.answers.paid.tds).toBe(4200);
    expect(sent.answers.sources).toEqual(['salary']);
  });
});

describe('the tax plan', () => {
  test('an example person opens a full plan: stamp, late notice, form, checklist, and a prompt to save', async () => {
    renderAt('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Riya/ }));
    expect(await screen.findByRole('heading', { name: 'You get ₹3,200 back.' })).toBeTruthy();
    const slip = screen.getByLabelText('Tax slip');
    expect(within(slip).getByText('Refund')).toBeTruthy();
    expect(within(slip).getByText('Late filing fee')).toBeTruthy();
    expect(screen.getByText(/13 days left/)).toBeTruthy();
    expect(screen.getByText('ITR-1')).toBeTruthy();
    expect(screen.getByText('0 of 2 ready. Tick them off as you collect them.')).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: /Form 16/ }));
    expect(screen.getByText('1 of 2 ready. Tick them off as you collect them.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Save my plan' })).toBeTruthy();
  });

  test('a signed-in person\'s guest plan is saved, and ticks are stored', async () => {
    signedIn();
    sessionStorage.setItem('taxparchi-plan', JSON.stringify({ year: '2025-26', answers: years.personas[0].answers }));
    routes['PUT /api/tax/return/2025-26'] = (o) => json(200, { answers: {}, checklistDone: JSON.parse(o.body).checklistDone || [], result });
    renderAt('/plan');
    expect(await screen.findByRole('heading', { name: 'Riya, you get ₹3,200 back.' })).toBeTruthy();
    expect(await screen.findByText(/Your plan is saved to your account/)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('checkbox', { name: /AIS/ }));
    await waitFor(() => expect(lastBody('PUT /api/tax/return/2025-26').checklistDone).toEqual(['ais']));
  });

  test('a returning person with no local answers gets their saved plan back', async () => {
    signedIn();
    routes['GET /api/tax/returns'] = () => json(200, { returns: [{ year: '2025-26' }] });
    routes['GET /api/tax/return/2025-26'] = () => json(200, { answers: years.personas[0].answers, checklistDone: ['form16'], result });
    renderAt('/plan');
    expect(await screen.findByRole('heading', { name: 'Riya, you get ₹3,200 back.' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: /Form 16/ }).checked).toBe(true);
  });

  test('cases that need a CA show reasons and no numbers', async () => {
    routes['POST /api/tax/estimate'] = () => json(200, { result: { ...result, supported: false, caReasons: ['You sold crypto or other digital assets'] } });
    sessionStorage.setItem('taxparchi-plan', JSON.stringify({ year: '2025-26', answers: { sources: ['salary'], special: ['crypto'] } }));
    renderAt('/plan');
    expect(await screen.findByRole('heading', { name: 'This one needs a Chartered Accountant.' })).toBeTruthy();
    expect(screen.getByText('You sold crypto or other digital assets')).toBeTruthy();
    expect(screen.queryByLabelText('Tax slip')).toBeNull();
  });

  test('with nothing answered it invites you to start', async () => {
    renderAt('/plan');
    expect(await screen.findByRole('heading', { name: 'No tax plan yet' })).toBeTruthy();
  });
});

describe('questions', () => {
  test('an answer shows its source; an unknown question offers a CA and asks guests to sign up', async () => {
    routes['POST /api/tax/ask'] = (o) => (JSON.parse(o.body).question.includes('last date')
      ? json(200, { found: true, kind: 'guide', answer: 'For FY 2025-26: 31 July 2026.', source: 'TaxParchi guide for FY 2025-26', suggestions: ['What is Form 16?'] })
      : json(200, { found: false, answer: 'I do not have a reliable answer to that in the guide.' }));
    renderAt('/ask');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'What is the last date to file?' }));
    expect(await screen.findByText('For FY 2025-26: 31 July 2026.')).toBeTruthy();
    expect(screen.getByText('TaxParchi guide for FY 2025-26')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'What is Form 16?' })).toBeTruthy();
    await user.type(screen.getByLabelText('Your question'), 'Can I claim HRA for rent paid to my parents?{Enter}');
    expect(await screen.findByText(/do not have a reliable answer/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'create a free account' })).toBeTruthy();
    expect(lastBody('POST /api/tax/ask')).toEqual({ year: '2025-26', question: 'Can I claim HRA for rent paid to my parents?' });
  });

  test('a signed-in person sends the question to a CA and sees the CA\'s answer', async () => {
    signedIn();
    let asked = false;
    routes['GET /api/tax/returns'] = () => json(200, { returns: [] });
    routes['POST /api/tax/ask'] = () => json(200, { found: false, answer: 'I will not guess.' });
    routes['POST /api/tax/questions'] = () => { asked = true; return json(201, { question: {} }); };
    routes['GET /api/tax/questions'] = () => json(200, { questions: asked ? [{ id: 'q1', question: 'Can I claim HRA for rent paid to my parents?', status: 'answered', answer: 'Yes, with a rent agreement.', answeredBy: 'CA Nisha Rao' }] : [] });
    renderAt('/ask');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Your question'), 'Can I claim HRA for rent paid to my parents?{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Send this to a CA' }));
    expect(await screen.findByText(/A Chartered Accountant will answer here/)).toBeTruthy();
    expect(await screen.findByText('Yes, with a rent agreement.')).toBeTruthy();
    expect(screen.getByText('Answered by CA Nisha Rao')).toBeTruthy();
    expect(lastBody('POST /api/tax/questions')).toEqual({ year: '2025-26', question: 'Can I claim HRA for rent paid to my parents?' });
  });

  test('when the free CA question is used, the Filing Pack is offered', async () => {
    signedIn();
    routes['GET /api/tax/questions'] = () => json(200, { questions: [] });
    routes['POST /api/tax/ask'] = () => json(200, { found: false, answer: 'I will not guess.' });
    routes['POST /api/tax/questions'] = () => json(402, { error: 'Your free question to a CA is used.', code: 'PRO_REQUIRED' });
    renderAt('/ask');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Your question'), 'Something unusual about my taxes{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Send this to a CA' }));
    expect(await screen.findByRole('link', { name: 'See the Filing Pack' })).toBeTruthy();
  });
});

describe('CA desk, filing guide, what\'s new', () => {
  test('a CA answers a waiting question; customers cannot open the desk', async () => {
    signedIn({ ...me, name: 'CA Nisha Rao', role: 'ca' });
    let open = [{ id: 'q1', question: 'Can I claim HRA for rent paid to my parents?', askedBy: 'Riya', situation: 'FY 2025-26; salary; ITR-1', createdAt: '2026-12-18T10:00:00Z' }];
    routes['GET /api/tax/desk/questions'] = () => json(200, { questions: open });
    routes['POST /api/tax/desk/questions/q1/answer'] = () => { open = []; return json(200, { question: {} }); };
    renderAt('/desk');
    const user = userEvent.setup();
    expect(await screen.findByText('Their situation: FY 2025-26; salary; ITR-1')).toBeTruthy();
    await user.type(screen.getByLabelText(/Answer to:/), 'Yes, if you pay by bank transfer and keep receipts.');
    await user.click(screen.getByRole('button', { name: 'Send answer' }));
    expect(await screen.findByText('No questions are waiting.')).toBeTruthy();
    expect(lastBody('POST /api/tax/desk/questions/q1/answer')).toEqual({ answer: 'Yes, if you pay by bank transfer and keep receipts.', publish: true });
    cleanup();
    signedIn();
    routes['GET /api/tax/returns'] = () => json(200, { returns: [] });
    renderAt('/desk');
    expect(await screen.findByRole('heading', { name: 'No tax plan yet' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'CA desk' })).toBeNull();
  });

  test('the filing guide is locked behind the pack, then shows steps with the person\'s numbers', async () => {
    signedIn();
    routes['GET /api/tax/return/2025-26/guide'] = () => json(402, { error: 'Part of the Filing Pack', code: 'PRO_REQUIRED' });
    renderAt('/guide');
    expect(await screen.findByRole('heading', { name: 'Your filing guide is ready to unlock' })).toBeTruthy();
    expect(screen.getByText('₹499.00')).toBeTruthy();
    cleanup();
    routes['GET /api/tax/return/2025-26/guide'] = () => json(200, { result, steps: [{ title: 'Log in to the income tax portal', text: 'Go to incometax.gov.in.' }, { title: 'Check your income against these figures', text: 'Compare.', values: ['Salary and pension: ₹5,40,000'] }] });
    renderAt('/guide');
    expect(await screen.findByText('Salary and pension: ₹5,40,000')).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('checkbox', { name: /Log in to the income tax portal/ }));
    expect(screen.getByRole('checkbox', { name: /Log in/ }).checked).toBe(true);
  });

  test('what\'s new lists changes per year and compares the same salary across years', async () => {
    routes['POST /api/tax/estimate'] = (o) => json(200, { result: { new: { tax: JSON.parse(o.body).year === '2024-25' ? 83200 : 0 } } });
    renderAt('/whats-new');
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { name: 'No tax up to ₹12 lakh' })).toBeTruthy();
    expect(await screen.findByText('₹83,200')).toBeTruthy();
    expect(screen.getAllByText('No tax')).toHaveLength(2);
    await user.click(screen.getByRole('tab', { name: 'Tax Year 2026-27' }));
    expect(screen.getByRole('heading', { name: 'A new Income Tax Act' })).toBeTruthy();
  });
});

describe('admin: year rules as a file', () => {
  test('an uploaded file is checked, previewed with its effect on tax, then published', async () => {
    signedIn({ ...me, role: 'admin' });
    routes['GET /api/admin/stats'] = () => json(200, { users: 1, pro: 0, revenue: [] });
    routes['GET /api/admin/users'] = () => json(200, { users: [], total: 0, page: 1, pages: 1 });
    routes['POST /api/tax/rules/preview'] = (o) => (JSON.parse(o.body).rules.cess > 1
      ? json(400, { error: 'The rules file has 2 problem(s). First: cess: Too big', code: 'BAD_RULES', details: ['cess: Too big', 'dates: dates must be in order'] })
      : json(200, { key: '2027-28', label: 'Tax Year 2027-28', reviewedBy: null, preview: { comparedWith: '2026-27', replaces: false, samples: [{ salary: 1500000, newRegime: 0, oldRegime: 257400, previousNewRegime: 97500, previousOldRegime: 257400 }] } }));
    routes['PUT /api/tax/rules'] = () => json(200, { key: '2027-28', label: 'Tax Year 2027-28' });
    renderAt('/admin');
    const user = userEvent.setup();
    const file = (obj) => new File([typeof obj === 'string' ? obj : JSON.stringify(obj)], 'rules.json', { type: 'application/json' });
    await user.upload(await screen.findByTestId('rules-file'), file('{not json'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/not valid JSON/);
    await user.upload(screen.getByTestId('rules-file'), file({ key: '2027-28', cess: 4 }));
    expect(await screen.findByText('dates: dates must be in order')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Publish/ })).toBeNull();
    await user.upload(screen.getByTestId('rules-file'), file({ key: '2027-28', cess: 0.04 }));
    expect(await screen.findByText('₹97,500')).toBeTruthy();
    expect(screen.getByText(/No reviewer is named/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Publish Tax Year 2027-28' }));
    expect(await screen.findByText(/Tax Year 2027-28 is now live/)).toBeTruthy();
    expect(lastBody('PUT /api/tax/rules').rules.key).toBe('2027-28');
  });
});

describe('account basics still work', () => {
  test('login lands on the plan; tokens stay out of storage; expired tokens refresh once', async () => {
    routes['POST /api/auth/login'] = () => json(200, { accessToken: 'secret-token', user: me });
    routes['GET /api/tax/returns'] = () => json(200, { returns: [] });
    renderAt('/login');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'riya@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct-horse-42');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { name: 'No tax plan yet' })).toBeTruthy();
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('secret-token');
    let n = 0;
    routes['GET /api/auth/me'] = (o) => { n++; return o.headers.Authorization === 'Bearer new' ? json(200, { user: me }) : json(401, { error: 'expired' }); };
    routes['POST /api/auth/refresh'] = () => json(200, { accessToken: 'new', user: me });
    setAccessToken('old');
    expect((await api('/auth/me')).user.name).toBe('Riya Sen');
    expect(n).toBe(2);
  });
});

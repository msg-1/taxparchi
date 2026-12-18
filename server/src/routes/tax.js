import { Router } from 'express';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { Question, TaxReturn } from '../models/Tax.js';
import { isPro } from '../models/User.js';
import { AppError, parse } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { answersSchema, computeTax } from '../tax/compute.js';
import { currentYear, YEARS } from '../tax/rules.js';
import { buildChecklist, buildFilingGuide } from '../tax/guide.js';
import { answerQuestion, suggestedQuestions } from '../tax/kb.js';
import { PERSONAS } from '../tax/personas.js';
import { exportYear, previewRules, publishRules, validateRuleFile } from '../tax/ruleFile.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();
export const FREE_CA_QUESTIONS = 1;
const publicLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests, slow down.', code: 'RATE_LIMITED' } });
const year = z.string().refine((y) => Boolean(YEARS[y]), 'Unknown year');
const today = () => config.taxToday || new Date().toISOString().slice(0, 10);

const optionalAuth = (req, res, next) => (req.get('authorization') ? requireAuth(req, res, next) : next());
const requireStaff = (req, _res, next) => {
  if (!['ca', 'admin'].includes(req.user?.role)) throw new AppError(403, 'Forbidden', 'FORBIDDEN');
  next();
};

function compute(answers, y) {
  let clean;
  try {
    clean = answersSchema.parse(answers ?? {});
  } catch (err) {
    const issue = err.issues?.[0];
    throw new AppError(400, issue ? `${issue.path.join('.')}: ${issue.message}` : 'Invalid answers', 'VALIDATION');
  }
  const result = computeTax(clean, y, { asOf: today() });
  return { ...result, checklist: buildChecklist(result), today: today() };
}

router.get('/years', (_req, res) => {
  res.json({
    current: currentYear(),
    today: today(),
    years: Object.keys(YEARS).sort().map((k) => YEARS[k]).map((y) => ({
      key: y.key, label: y.label, plain: y.plain, mode: y.mode, dates: y.dates, changes: y.changes, provenance: y.provenance,
      zeroTaxUpTo: y.new.rebate.incomeLimit, standardDeduction: y.new.standardDeduction, newSlabs: y.new.slabs.map(([upto, rate]) => [upto === Infinity ? null : upto, rate]),
    })),
    personas: Object.entries(PERSONAS).map(([key, p]) => ({ key, ...p })),
  });
});

router.post('/estimate', publicLimiter, (req, res) => {
  const data = parse(z.object({ year, answers: z.unknown() }), req.body);
  res.json({ result: compute(data.answers, data.year) });
});

router.post('/ask', publicLimiter, optionalAuth, async (req, res) => {
  const data = parse(z.object({ year, question: z.string().trim().min(1, 'Type a question').max(500), answers: z.unknown().optional() }), req.body);
  let answers = data.answers;
  if (!answers && req.user) answers = (await TaxReturn.findOne({ userId: req.user._id, year: data.year }))?.answers;
  const result = answers ? compute(answers, data.year) : null;
  const published = await Question.find({ published: true, status: 'answered' }).sort({ answeredAt: -1 }).limit(500).lean();
  const caAnswers = published.map((q) => ({ id: String(q._id), question: q.question, answer: q.answer, answeredBy: q.answeredBy }));
  res.json({ ...answerQuestion(data.question, { year: data.year, result, caAnswers }), suggestions: suggestedQuestions(result) });
});

// ---------- signed-in: saved plan ----------

router.get('/return/:year', requireAuth, async (req, res) => {
  const { year: y } = parse(z.object({ year }), req.params);
  const saved = await TaxReturn.findOne({ userId: req.user._id, year: y });
  res.json(saved ? { answers: saved.answers, checklistDone: saved.checklistDone, result: compute(saved.answers, y) } : { answers: null });
});

router.get('/returns', requireAuth, async (req, res) => {
  const saved = await TaxReturn.find({ userId: req.user._id }).sort({ updatedAt: -1 }).select('year updatedAt');
  res.json({ returns: saved.map((r) => ({ year: r.year, updatedAt: r.updatedAt })) });
});

router.put('/return/:year', requireAuth, async (req, res) => {
  const { year: y } = parse(z.object({ year }), req.params);
  const data = parse(z.object({ answers: z.unknown(), checklistDone: z.array(z.string().max(40)).max(40).optional() }).strict(), req.body);
  const result = compute(data.answers, y); // validates
  const saved = await TaxReturn.findOneAndUpdate(
    { userId: req.user._id, year: y },
    { $set: { answers: result.answers, ...(data.checklistDone ? { checklistDone: data.checklistDone } : {}) } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
  res.json({ answers: saved.answers, checklistDone: saved.checklistDone, result });
});

router.get('/return/:year/guide', requireAuth, async (req, res) => {
  const { year: y } = parse(z.object({ year }), req.params);
  const saved = await TaxReturn.findOne({ userId: req.user._id, year: y });
  if (!saved) throw new AppError(404, 'Answer the questions first to build your plan', 'NO_PLAN');
  const result = compute(saved.answers, y);
  if (!result.supported) throw new AppError(409, 'Your situation needs a Chartered Accountant. Send them a question from the Ask page.', 'NEEDS_CA');
  if (!isPro(req.user)) throw new AppError(402, 'The step-by-step filing guide is part of the Filing Pack', 'PRO_REQUIRED');
  res.json({ steps: buildFilingGuide(result), result });
});

// ---------- ask a Chartered Accountant ----------

const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;

router.post('/questions', requireAuth, async (req, res) => {
  const data = parse(z.object({ year, question: z.string().trim().min(10, 'Please describe your question in a sentence').max(1000) }).strict(), req.body);
  if (!isPro(req.user) && (await Question.countDocuments({ userId: req.user._id })) >= FREE_CA_QUESTIONS) {
    throw new AppError(402, `Your free question to a CA is used. The Filing Pack includes unlimited questions.`, 'PRO_REQUIRED');
  }
  const saved = await TaxReturn.findOne({ userId: req.user._id, year: data.year });
  let situation = '';
  if (saved) {
    const r = compute(saved.answers, data.year);
    situation = `${r.yearLabel}; age ${r.answers.age}; income from ${r.answers.sources.join(', ') || 'none'}; taxable income ${inr(r[r.recommended].taxableIncome)}; ${r.recommended} regime; tax ${inr(r.tax)}; ${r.form.form}`;
  }
  const q = await Question.create({ userId: req.user._id, askedBy: req.user.name, year: data.year, question: data.question, situation });
  res.status(201).json({ question: q.toPublic() });
});

router.get('/questions', requireAuth, async (req, res) => {
  const mine = await Question.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(100);
  res.json({ questions: mine.map((q) => q.toPublic()), freeLimit: isPro(req.user) ? null : FREE_CA_QUESTIONS });
});

router.get('/desk/questions', requireAuth, requireStaff, async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['open', 'answered']).default('open') }), req.query);
  const list = await Question.find({ status }).sort({ createdAt: status === 'open' ? 1 : -1 }).limit(200);
  res.json({ questions: list.map((q) => ({ ...q.toPublic(), askedBy: q.askedBy, situation: q.situation, published: q.published })) });
});

router.post('/desk/questions/:id/answer', requireAuth, requireStaff, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(404, 'Question not found', 'NOT_FOUND');
  const data = parse(z.object({ answer: z.string().trim().min(10, 'Write a full answer').max(4000), publish: z.boolean().default(false) }).strict(), req.body);
  const q = await Question.findByIdAndUpdate(
    req.params.id,
    { $set: { answer: data.answer, published: data.publish, status: 'answered', answeredBy: req.user.name, answeredAt: new Date() } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!q) throw new AppError(404, 'Question not found', 'NOT_FOUND');
  res.json({ question: { ...q.toPublic(), published: q.published } });
});

// ---------- year rules as an uploadable file (admin) ----------

router.get('/rules/:year', requireAuth, requireRole('admin'), (req, res) => {
  const file = exportYear(req.params.year);
  if (!file) throw new AppError(404, 'No rules for that year', 'NOT_FOUND');
  res.json({ rules: file });
});

function checkedRules(body) {
  const checked = validateRuleFile(body?.rules);
  if (!checked.ok) {
    const err = new AppError(400, `The rules file has ${checked.errors.length} problem(s). First: ${checked.errors[0]}`, 'BAD_RULES');
    err.details = checked.errors;
    throw err;
  }
  return checked.rules;
}

router.post('/rules/preview', requireAuth, requireRole('admin'), (req, res) => {
  const rules = checkedRules(req.body);
  res.json({ key: rules.key, label: rules.label, reviewedBy: rules.provenance.reviewedBy, preview: previewRules(rules) });
});

router.put('/rules', requireAuth, requireRole('admin'), async (req, res) => {
  const rules = checkedRules(req.body);
  await publishRules(rules, req.user.email);
  req.log?.info({ admin: String(req.user._id), year: rules.key }, 'tax rules published');
  res.json({ key: rules.key, label: rules.label });
});

export default router;

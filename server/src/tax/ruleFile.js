// Year rules as an uploadable JSON file: export a year as a template, validate an edited copy, publish it.
import mongoose from 'mongoose';
import { z } from 'zod';
import { computeTax } from './compute.js';
import { registerYear, YEARS } from './rules.js';

const money = z.number().int().min(0).max(1_000_000_000);
const rate = z.number().min(0).max(1);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date like 2027-07-31');
// In the file the last slab's limit is null ("no upper limit"); in memory it is Infinity.
const slabs = z.array(z.tuple([money.nullable(), rate])).min(2).max(12).superRefine((list, ctx) => {
  if (list.at(-1)[0] !== null) ctx.addIssue({ code: 'custom', message: 'the last slab must have null as its limit (no upper limit)' });
  for (let i = 0; i < list.length - 1; i++) {
    if (list[i][0] === null || (i > 0 && list[i][0] <= list[i - 1][0])) ctx.addIssue({ code: 'custom', message: 'slab limits must increase, and only the last may be null' });
  }
});
const regime = (slabShape) => z.object({ slabs: slabShape, standardDeduction: money, rebate: z.object({ incomeLimit: money, max: money }).strict() }).strict();

export const ruleFileSchema = z.object({
  key: z.string().regex(/^\d{4}-\d{2}$/, 'must look like 2027-28'),
  label: z.string().min(3).max(40),
  plain: z.string().min(10).max(120),
  mode: z.enum(['past', 'file', 'plan']),
  assessmentYear: z.string().min(3).max(40),
  new: regime(slabs),
  old: regime(z.object({ below60: slabs, '60to79': slabs, '80plus': slabs }).strict()),
  cess: rate,
  maxSupportedIncome: money,
  gains: z.object({ stcgRate: rate, ltcgRate: rate, ltcgExemption: money }).strict(),
  caps: z.object({ c80: money, nps: money, health: money, healthSenior: money, savingsInterest: money, seniorInterest: money, homeLoanSelf: money, housePropertyLossSetOff: money }).strict(),
  presumptive: z.object({
    profession: z.object({ rate, limit: money, limitDigital: money }).strict(),
    business: z.object({ digitalRate: rate, cashRate: rate, limit: money, limitDigital: money }).strict(),
  }).strict(),
  lateFee: z.object({ normal: money, smallIncome: money, smallIncomeLimit: money }).strict(),
  dates: z.object({ due: isoDate, dueBusiness: isoDate, belated: isoDate, revised: isoDate }).strict()
    .refine((d) => d.due <= d.dueBusiness && d.dueBusiness <= d.belated && d.belated <= d.revised, 'dates must be in order: due, dueBusiness, belated, revised'),
  changes: z.array(z.object({ title: z.string().min(3).max(120), detail: z.string().min(10).max(600), who: z.string().min(2).max(80) }).strict()).max(20),
  provenance: z.object({ basis: z.string().min(3).max(200), source: z.string().min(3).max(200), lastChecked: isoDate, reviewedBy: z.string().max(120).nullable() }).strict(),
}).strict();

const mapSlabs = (r, fn) => ({
  ...r,
  new: { ...r.new, slabs: r.new.slabs.map(fn) },
  old: { ...r.old, slabs: Object.fromEntries(Object.entries(r.old.slabs).map(([age, list]) => [age, list.map(fn)])) },
});
const toFile = (r) => mapSlabs(r, ([upto, rt]) => [upto === Infinity ? null : upto, rt]);
const toMemory = (r) => mapSlabs(r, ([upto, rt]) => [upto === null ? Infinity : upto, rt]);

/** A year as a JSON-safe file, usable as the template for the next year. */
export function exportYear(key) {
  const y = YEARS[key];
  return y ? ruleFileSchema.parse(toFile(y)) : null;
}

/** @returns {{ ok: true, rules: object } | { ok: false, errors: string[] }} */
export function validateRuleFile(input) {
  const parsed = ruleFileSchema.safeParse(input);
  if (parsed.success) return { ok: true, rules: parsed.data };
  return { ok: false, errors: parsed.error.issues.slice(0, 20).map((i) => `${i.path.join('.') || 'file'}: ${i.message}`) };
}

const SAMPLES = [600000, 1000000, 1275000, 1500000, 2500000];

/** What the uploaded rules would do to a few salaries, next to the year before. Shown before publishing. */
export function previewRules(rules) {
  const before = Object.keys(YEARS).sort().filter((k) => k < rules.key).at(-1) || null;
  const mem = toMemory(rules);
  const saved = YEARS[rules.key];
  YEARS[rules.key] = mem; // computeTax reads the registry; restore right after
  try {
    const tax = (year, gross) => computeTax({ sources: ['salary'], salary: { gross } }, year, { asOf: mem.dates.due });
    return {
      comparedWith: before,
      replaces: Boolean(saved),
      samples: SAMPLES.map((salary) => {
        const now = tax(rules.key, salary);
        const prev = before ? computeTax({ sources: ['salary'], salary: { gross: salary } }, before, { asOf: YEARS[before].dates.due }) : null;
        return { salary, newRegime: now.new.tax, oldRegime: now.old.tax, previousNewRegime: prev?.new.tax ?? null, previousOldRegime: prev?.old.tax ?? null };
      }),
    };
  } finally {
    if (saved) YEARS[rules.key] = saved; else delete YEARS[rules.key];
  }
}

const RuleSet = mongoose.model('RuleSet', new mongoose.Schema(
  { key: { type: String, required: true, unique: true }, json: { type: String, required: true }, uploadedBy: String }, // json is stored as text and validated on every load
  { timestamps: true }
));

export async function publishRules(rules, uploadedBy) {
  await RuleSet.findOneAndUpdate({ key: rules.key }, { $set: { json: JSON.stringify(rules), uploadedBy } }, { upsert: true });
  // shortcut: only this process picks the change up at once; with several API instances, restart them or reload on a timer.
  registerYear(toMemory(rules));
}

/** Loads uploaded years over the built-in ones. Called once at startup. */
export async function loadPublishedRules() {
  for (const set of await RuleSet.find().lean()) {
    let data = null;
    try { data = JSON.parse(set.json); } catch { /* skipped below */ }
    const checked = validateRuleFile(data);
    if (checked.ok) registerYear(toMemory(checked.rules));
  }
}

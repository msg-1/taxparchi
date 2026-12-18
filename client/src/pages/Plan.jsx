import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { hasAnswers, inr, longDate, usePlan } from '../plan.jsx';
import Slip, { Saathi } from '../Slip.jsx';
import { Alert } from '../ui.jsx';

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

function headline(result, name) {
  const who = name ? `${name.split(' ')[0]}, ` : '';
  const cap = (s) => (who ? s : s[0].toUpperCase() + s.slice(1));
  if (result.outcome === 'refund') return `${who}${cap(`you get ${inr(result.amount)} back.`)}`;
  if (result.outcome === 'pay') return `${who}${cap(`you need to pay ${inr(result.amount)}.`)}`;
  return `${who}${cap('you have nothing to pay.')}`;
}

function story(result) {
  const r = result[result.recommended];
  const parts = [];
  if (result.tax === 0 && r.rebate > 0) parts.push(`Your taxed income of ${inr(r.taxableIncome)} is within the limit where the government waives the whole tax.`);
  else if (result.tax === 0) parts.push(`Your taxed income of ${inr(r.taxableIncome)} is below the level where tax starts.`);
  else parts.push(`Your tax for the year is ${inr(result.tax)} on a taxed income of ${inr(r.taxableIncome)}.`);
  if (result.lateFee) parts.push(`Because the due date has passed, a late fee of ${inr(result.lateFee)} is added.`);
  if (result.alreadyPaid) parts.push(`${inr(result.alreadyPaid)} was already cut or paid during the year.`);
  if (result.outcome === 'refund') parts.push('File your return and the extra comes back to your bank account.');
  return parts.join(' ');
}

function Regimes({ result }) {
  const max = Math.max(result.old.tax, result.new.tax, 1);
  const row = (key, label) => (
    <div className={`regime ${result.recommended === key ? 'win' : ''}`}>
      <div className="row between"><strong>{label}</strong><span>{inr(result[key].tax)}</span></div>
      <div className="bar"><span style={{ width: `${Math.max(2, (result[key].tax / max) * 100)}%` }} /></div>
      {result.recommended === key && <small>Better for you{result.saving > 0 && result.oldAllowed ? `, saves ${inr(result.saving)}` : ''}</small>}
    </div>
  );
  return (
    <section className="panel">
      <h2>Old regime or new regime?</h2>
      <p className="muted">There are two ways to work out tax. I calculated both.</p>
      {row('new', 'New regime: lower rates, no bills needed')}
      {row('old', 'Old regime: higher rates, but your savings and rent count')}
      {!result.oldAllowed && result.old.tax < result.new.tax && (
        <p className="note warn">The old regime would have saved you {inr(result.saving)}, but it can only be chosen in a return filed by the due date. Next year, file by {longDate(result.deadline.due).replace(/\d{4}$/, '').trim()} to keep that choice.</p>
      )}
    </section>
  );
}

function Deadline({ result }) {
  const d = result.deadline;
  if (result.mode === 'plan') return <p>This year is still running. The return is due by <strong>{longDate(d.due)}</strong>. Use this plan to decide your savings and advance tax now.</p>;
  if (d.status === 'on_time') return <p>File by <strong>{longDate(d.due)}</strong>. That is {daysBetween(result.today, d.due)} days from now.</p>;
  if (d.status === 'late') return <p className="note warn">The due date was {longDate(d.due)}. You can still file a late return until <strong>{longDate(d.belated)}</strong>: {daysBetween(result.today, d.belated)} days left.</p>;
  return <p className="note warn">The last date for this year ({longDate(d.belated)}) has passed. Only an "updated return" is possible now, and a CA should help with it.</p>;
}

function Checklist({ result, done, onToggle }) {
  return (
    <section className="panel">
      <h2>Papers to keep ready</h2>
      <p className="muted">{done.length} of {result.checklist.length} ready. Tick them off as you collect them.</p>
      <ul className="checklist">
        {result.checklist.map((c) => (
          <li key={c.id} className={done.includes(c.id) ? 'done' : ''}>
            <label><input type="checkbox" checked={done.includes(c.id)} onChange={() => onToggle(c.id)} /> <strong>{c.title}</strong></label>
            <p>{c.why}</p>
            <p className="muted small">Where to get it: {c.where}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Plan() {
  const { user } = useAuth();
  const { meta, year, answers, result, error, loadPlan } = usePlan();
  const [done, setDone] = useState([]);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);
  const synced = useRef(false);

  // Signed in: save a plan made as a guest, or load the saved one.
  useEffect(() => {
    if (!user || !year || synced.current) return;
    synced.current = true;
    if (hasAnswers(answers)) {
      api(`/tax/return/${year}`, { method: 'PUT', body: { answers } }).then((d) => { setDone(d.checklistDone); setSaved(true); }).catch((e) => setSaveError(e.message));
    } else {
      api('/tax/returns').then(async ({ returns }) => {
        if (!returns.length) return;
        const d = await api(`/tax/return/${returns[0].year}`);
        loadPlan(returns[0].year, d.answers); setDone(d.checklistDone); setSaved(true);
      }).catch((e) => setSaveError(e.message));
    }
  }, [user, year, answers, loadPlan]);

  const toggle = (id) => {
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
    setDone(next);
    if (user) api(`/tax/return/${year}`, { method: 'PUT', body: { answers, checklistDone: next } }).catch((e) => setSaveError(e.message));
  };

  if (!meta) return <p role="status">{error || 'Loading…'}</p>;
  if (!hasAnswers(answers)) {
    return (
      <div className="panel center-text">
        <Saathi size={64} />
        <h1>No tax plan yet</h1>
        <p>Answer a few simple questions and I will work out your tax, your papers and your next steps.</p>
        <Link className="btn big" to="/start">Start my tax plan</Link>
      </div>
    );
  }
  if (!result) return <p role="status">{error || 'Working it out…'}</p>;

  if (!result.supported) {
    return (
      <div className="plan">
        <section className="panel">
          <h1>This one needs a Chartered Accountant.</h1>
          <p>I can do the simple cases well. Yours has something that needs a professional, and a wrong number here could cost you money:</p>
          <ul>{result.caReasons.map((r) => <li key={r}>{r}</li>)}</ul>
          <div className="row"><Link className="btn" to="/ask">Ask a CA your question</Link><Link className="btn ghost" to="/start">Change my answers</Link></div>
        </section>
      </div>
    );
  }

  return (
    <div className="plan">
      <header className="plan-head">
        <div>
          <p className="muted">{result.yearLabel}. {meta.years.find((y) => y.key === year)?.plain}.</p>
          <h1>{headline(result, user?.name)}</h1>
          <p className="lead">{story(result)}</p>
          <div className="row">
            <Link className="btn ghost" to="/start">Change my answers</Link>
            <Link className="btn ghost" to="/ask">Ask a question</Link>
          </div>
        </div>
        <Slip result={result} />
      </header>
      <Alert>{error || saveError}</Alert>

      <div className="plan-grid">
        <Regimes result={result} />
        <section className="panel">
          <h2>What you need to do</h2>
          <p><strong>{result.shouldFile.answer === 'yes' ? 'You must file a return.' : result.shouldFile.answer === 'recommended' ? 'You should file a return.' : 'Filing is your choice.'}</strong> {result.shouldFile.why}</p>
          <p>Your form is <strong>{result.form.form}</strong>. {result.form.why}</p>
          <Deadline result={result} />
        </section>
      </div>

      <Checklist result={result} done={done} onToggle={toggle} />

      <section className="panel next">
        <h2>Ready to file?</h2>
        {user ? (
          <>
            <p>{saved ? 'Your plan is saved to your account.' : 'Saving your plan…'} The filing guide walks you through the government portal screen by screen, with your own numbers.</p>
            <div className="row"><Link className="btn" to="/guide">Open my filing guide</Link><Link className="btn ghost" to="/ask">Ask a CA</Link></div>
          </>
        ) : (
          <>
            <p>Create a free account to save this plan and your checklist, and to send a question to a Chartered Accountant.</p>
            <div className="row"><Link className="btn" to="/signup">Save my plan</Link><Link className="btn ghost" to="/login">I already have an account</Link></div>
          </>
        )}
      </section>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { inr, usePlan } from '../plan.jsx';
import { getPath, setPath, visibleSteps } from '../steps.js';
import Slip, { Saathi } from '../Slip.jsx';

const inLakhs = (n) => (n >= 10000000 ? `${+(n / 10000000).toFixed(2)} crore` : n >= 100000 ? `${+(n / 100000).toFixed(2)} lakh` : '');

function Money({ field, answers, onChange, autoFocus }) {
  const value = getPath(answers, field.path) || '';
  return (
    <label className="field">
      <span>{field.label}</span>
      <div className="money">
        <span aria-hidden="true">₹</span>
        <input inputMode="numeric" autoComplete="off" autoFocus={autoFocus} value={value} placeholder="0" aria-label={field.label}
          onChange={(e) => onChange(field.path, Number(e.target.value.replace(/\D/g, '').slice(0, 10)) || 0)} />
      </div>
      <small>{value ? `${inr(value)}${inLakhs(value) ? `, that is ${inLakhs(value)}` : ''}` : field.hint || '\u00a0'}</small>
    </label>
  );
}

function Options({ step, answers, onChange }) {
  const multi = step.kind === 'multi';
  const current = getPath(answers, step.path);
  const on = (key) => (multi ? (current || []).includes(key) : current === key);
  const toggle = (key) => onChange(step.path, multi ? (on(key) ? current.filter((k) => k !== key) : [...(current || []), key]) : key);
  return (
    <div className={`options ${step.options.length > 4 ? 'grid' : ''}`} role="group" aria-label={step.say}>
      {step.options.map(([key, label, sub, icon]) => (
        <button key={key} type="button" className={`option ${on(key) ? 'on' : ''}`} aria-pressed={on(key)} onClick={() => toggle(key)}>
          {icon && <span className="icon" aria-hidden="true">{icon}</span>}
          <span><strong>{label}</strong>{sub && <small>{sub}</small>}</span>
        </button>
      ))}
    </div>
  );
}

function YearPicker() {
  const { meta, year, setYear, yearInfo } = usePlan();
  const fileable = meta.years.filter((y) => y.mode !== 'past');
  return (
    <>
      <div className="options" role="group" aria-label="Year">
        {fileable.map((y) => (
          <button key={y.key} type="button" className={`option ${year === y.key ? 'on' : ''}`} aria-pressed={year === y.key} onClick={() => setYear(y.key)}>
            <span><strong>{y.plain}</strong><small>{y.label}{y.mode === 'plan' ? '. Plan ahead for the year that is still running' : '. The return to file now'}</small></span>
          </button>
        ))}
      </div>
      {yearInfo?.mode === 'file' && meta.today > yearInfo.dates.due && meta.today <= yearInfo.dates.belated && (
        <p className="note warn">The usual due date for this year has passed. You can still file a late return until 31 December, with a small fee. I will include it.</p>
      )}
    </>
  );
}

export default function Start() {
  const { meta, answers, setAnswers, result, error } = usePlan();
  const nav = useNavigate();
  const [index, setIndex] = useState(0);
  const [showFind, setShowFind] = useState(false);
  useEffect(() => { setShowFind(false); window.scrollTo?.(0, 0); }, [index]);
  if (!meta) return <p role="status">{error || 'Loading…'}</p>;

  const steps = visibleSteps(answers);
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;
  const change = (path, value) => setAnswers((a) => setPath(a, path, value));
  const next = () => (last ? nav('/plan') : setIndex(index + 1));
  const skip = () => {
    setAnswers((a) => (step.fields || []).reduce((acc, f) => setPath(acc, f.path, f.type === 'tick' ? false : 0), step.kind === 'multi' ? setPath(a, step.path, []) : a));
    next();
  };
  const blocked = step.id === 'sources' && !(answers.sources || []).length;

  return (
    <div className="interview">
      <section className="talk" aria-live="polite">
        <div className="progress" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={index + 1} aria-label={`Question ${index + 1} of ${steps.length}`}>
          <span style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
        </div>
        <div className="bubble-row">
          <Saathi />
          <div className="bubble">
            <h1>{step.say}</h1>
            {step.why && <p>{step.why}</p>}
          </div>
        </div>
        <form className="answer" onSubmit={(e) => { e.preventDefault(); if (!blocked) next(); }}>
          {step.kind === 'year' && <YearPicker />}
          {(step.kind === 'choice' || step.kind === 'multi') && <Options step={step} answers={answers} onChange={change} />}
          {step.fields?.map((f, i) => (f.type === 'tick'
            ? <label key={f.path} className="tick"><input type="checkbox" checked={Boolean(getPath(answers, f.path))} onChange={(e) => change(f.path, e.target.checked)} /> {f.label}</label>
            : <Money key={f.path} field={f} answers={answers} onChange={change} autoFocus={i === 0} />))}
          {step.find && (
            <div className="find">
              <button type="button" className="link" aria-expanded={showFind} onClick={() => setShowFind(!showFind)}>Where do I find this?</button>
              {showFind && <p>{step.find}</p>}
            </div>
          )}
          <div className="row actions">
            {index > 0 && <button type="button" className="btn ghost" onClick={() => setIndex(index - 1)}>Back</button>}
            <button className="btn" disabled={blocked}>{last ? 'Show my tax plan' : 'Continue'}</button>
            {(step.skip || step.none) && <button type="button" className="btn ghost" onClick={skip}>{step.skip || step.none}</button>}
          </div>
          {blocked && <p className="muted small">Pick at least one to continue.</p>}
        </form>
      </section>
      <aside className="slip-side"><Slip result={result} small /></aside>
    </div>
  );
}

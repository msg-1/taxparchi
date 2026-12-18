import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { inr, usePlan } from '../plan.jsx';

/** The same salary, taxed under each year's rules: the clearest way to show what changed. */
function SameSalary({ years }) {
  const [salary, setSalary] = useState(1275000);
  const [rows, setRows] = useState([]);
  useEffect(() => {
    const t = setTimeout(() => {
      Promise.all(years.map((y) => api('/tax/estimate', { method: 'POST', body: { year: y.key, answers: { sources: ['salary'], salary: { gross: salary } } } })
        .then((d) => ({ label: y.label, tax: d.result.new.tax })))).then(setRows).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [salary, years]);
  const max = Math.max(...rows.map((r) => r.tax), 1);
  return (
    <section className="panel">
      <h2>The same salary, year by year</h2>
      <label className="field narrow"><span>Yearly salary</span>
        <div className="money"><span aria-hidden="true">₹</span><input inputMode="numeric" aria-label="Yearly salary" value={salary || ''} onChange={(e) => setSalary(Number(e.target.value.replace(/\D/g, '').slice(0, 9)) || 0)} /></div>
        <small>{inr(salary)} a year, new regime</small>
      </label>
      <div className="year-bars">
        {rows.map((r) => (
          <div key={r.label}><span>{r.label}</span><div className="bar"><span style={{ width: `${Math.max(1, (r.tax / max) * 100)}%` }} /></div><strong>{r.tax ? inr(r.tax) : 'No tax'}</strong></div>
        ))}
      </div>
    </section>
  );
}

export default function WhatsNew() {
  const { meta, year: planYear } = usePlan();
  const [key, setKey] = useState(null);
  if (!meta) return <p role="status">Loading…</p>;
  const withChanges = meta.years.filter((y) => y.changes.length);
  const current = withChanges.find((y) => y.key === (key || planYear)) || withChanges[0];
  return (
    <div className="stack">
      <header>
        <h1>What changed in the tax rules</h1>
        <p className="lead">Rules change every year after the Budget. Here is what is different, in plain words, and who it touches.</p>
      </header>
      <div className="tabs" role="tablist">
        {withChanges.map((y) => <button key={y.key} type="button" role="tab" aria-selected={current.key === y.key} className={current.key === y.key ? 'active' : ''} onClick={() => setKey(y.key)}>{y.label}</button>)}
      </div>
      <p className="muted">{current.plain}.</p>
      <ul className="changes">
        {current.changes.map((c) => (
          <li key={c.title}><h2>{c.title}</h2><p>{c.detail}</p><p className="who">Affects: {c.who}</p></li>
        ))}
      </ul>
      {current.provenance && (
        <p className="note">Where these rules come from: {current.provenance.basis}, as published by the {current.provenance.source}. Entered and last checked on {new Date(`${current.provenance.lastChecked}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}. {current.provenance.reviewedBy ? `Reviewed by ${current.provenance.reviewedBy}.` : 'Review by a Chartered Accountant is pending.'}</p>
      )}
      <SameSalary years={meta.years} />
      <p><Link className="btn" to="/start">See what this means for me</Link></p>
    </div>
  );
}

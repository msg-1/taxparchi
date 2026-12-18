import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatMoney } from '../api.js';
import { usePlan } from '../plan.jsx';
import { Alert } from '../ui.jsx';

const PRICE = Number(import.meta.env.VITE_PRO_PRICE_PAISE || 49900);

export default function Guide() {
  const { year } = usePlan();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [done, setDone] = useState([]);
  useEffect(() => { if (year) api(`/tax/return/${year}/guide`).then(setData).catch(setError); }, [year]);

  if (error?.code === 'PRO_REQUIRED') {
    return (
      <div className="panel center-text">
        <h1>Your filing guide is ready to unlock</h1>
        <p>The Filing Pack walks you through the government portal screen by screen, with your own numbers on each step, and includes unlimited questions to a Chartered Accountant.</p>
        <p className="price">{formatMoney(PRICE)} <small>for this filing year</small></p>
        <Link className="btn big" to="/billing">Get the Filing Pack</Link>
      </div>
    );
  }
  if (error?.code === 'NO_PLAN') return <div className="panel center-text"><h1>First, your tax plan</h1><p>{error.message}.</p><Link className="btn" to="/start">Start my tax plan</Link></div>;
  if (error) return <div className="panel"><Alert>{error.message}</Alert><Link className="btn ghost" to="/ask">Ask a CA</Link></div>;
  if (!data) return <p role="status">Loading…</p>;

  return (
    <div className="stack guide">
      <header className="row between wrap">
        <div><h1>File your return, step by step</h1><p className="muted">{data.result.yearLabel}, {data.result.form.form}. Keep the income tax portal open in another tab and follow along.</p></div>
        <button type="button" className="btn ghost" onClick={() => window.print()}>Print this guide</button>
      </header>
      <p className="note">TaxParchi prepares everything and guides you. You submit the return yourself on incometax.gov.in, so your login and OTP never leave your hands.</p>
      <ol className="steps">
        {data.steps.map((s, i) => (
          <li key={s.title} className={done.includes(i) ? 'done' : ''}>
            <label><input type="checkbox" checked={done.includes(i)} onChange={() => setDone(done.includes(i) ? done.filter((x) => x !== i) : [...done, i])} /> <strong>{s.title}</strong></label>
            <p>{s.text}</p>
            {s.values && <ul className="values">{s.values.map((v) => <li key={v}>{v}</li>)}</ul>}
          </li>
        ))}
      </ol>
      <p>Stuck on a screen? <Link to="/ask">Ask a question</Link>.</p>
    </div>
  );
}

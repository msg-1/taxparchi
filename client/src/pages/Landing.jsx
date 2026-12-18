import { Link, useNavigate } from 'react-router-dom';
import { usePlan } from '../plan.jsx';
import { Saathi } from '../Slip.jsx';

const SAMPLE = [['Salary for the year', '₹5,40,000'], ['Standard deduction', '− ₹75,000'], ['Income that is taxed', '₹4,65,000'], ['Your tax for the year', '₹0'], ['Tax already cut', '− ₹4,200']];

export default function Landing() {
  const { meta, loadPlan, yearInfo } = usePlan();
  const nav = useNavigate();
  const current = meta?.years.find((y) => y.key === meta.current);
  return (
    <div className="landing">
      <section className="hero">
        <div>
          <h1>Income tax, explained the way a friend would.</h1>
          <p className="lead">Answer a few simple questions. TaxParchi works out your tax, tells you which papers to collect, and walks you through filing. No tax words you have to know first.</p>
          <div className="row">
            <Link to="/start" className="btn big">Start my tax plan</Link>
            <Link to="/ask" className="btn big ghost">Ask a question</Link>
          </div>
          <p className="small">Free to try. No account needed to see your tax.</p>
        </div>
        <div className="slip sample" aria-label="Example tax slip">
          <p className="slip-title">Tax slip <span>Riya, first job</span></p>
          <dl>{SAMPLE.map(([k, v], i) => <div key={k} className={i === 2 || i === 3 ? 'rule' : v.startsWith('−') ? 'minus' : ''}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <span className="stamp stamp-good"><b>Refund</b><span>₹4,200</span></span>
        </div>
      </section>

      {meta && (
        <section>
          <h2>Find someone like you</h2>
          <p className="muted">Open an example to see how it works, then put in your own numbers.</p>
          <div className="people">
            {meta.personas.map((p) => (
              <button key={p.key} type="button" className="person" onClick={() => { loadPlan(p.year, p.answers); nav('/plan'); }}>
                <strong>{p.name}</strong><span>{p.line}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="three">
        <div><Saathi /><h2>It asks, you answer</h2><p>One small question at a time, with "where do I find this?" on every screen.</p></div>
        <div><Saathi /><h2>It never guesses</h2><p>Answers come from a written guide for each year. Anything else goes to a real Chartered Accountant.</p></div>
        <div><Saathi /><h2>It keeps up with the Budget</h2><p>Rules are stored year by year, so your plan always uses the right ones.</p></div>
      </section>

      {current && (
        <section className="panel">
          <h2>New for {current.label}</h2>
          <ul className="changes compact">{current.changes.slice(0, 3).map((c) => <li key={c.title}><h3>{c.title}</h3><p>{c.detail}</p></li>)}</ul>
          <Link to="/whats-new">See everything that changed</Link>
        </section>
      )}

      <section className="pricing">
        <div className="panel"><h2>Free</h2><p className="price">₹0</p><p>Your tax under both regimes, your form, your checklist, the question assistant, and one question to a CA.</p></div>
        <div className="panel featured"><h2>Filing Pack</h2><p className="price">₹499 <small>a year</small></p><p>Screen-by-screen filing guide with your own numbers, and unlimited questions to a Chartered Accountant.</p></div>
      </section>
      <p className="muted small">TaxParchi prepares and guides. You submit your return yourself on the government portal, incometax.gov.in. {yearInfo ? `Rules shown are for ${yearInfo.label}.` : ''}</p>
    </div>
  );
}

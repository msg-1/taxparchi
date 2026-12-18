import { inr } from './plan.jsx';

export function Saathi({ size = 44 }) {
  return (
    <svg className="saathi" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill="var(--marigold)" stroke="var(--ink)" strokeWidth="2" />
      <circle cx="17" cy="20" r="2.6" fill="var(--ink)" /><circle cx="31" cy="20" r="2.6" fill="var(--ink)" />
      <path d="M15 28c3 5 15 5 18 0" fill="none" stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

const STAMP = {
  refund: (r) => ['stamp-good', 'Refund', inr(r.amount)],
  pay: (r) => ['stamp-due', 'To pay', inr(r.amount)],
  nil: () => ['stamp-good', 'Nothing', 'to pay'],
};

/** The tax slip: a paper receipt of how the tax was worked out, with a rubber stamp for the outcome. */
export default function Slip({ result, small = false }) {
  if (!result) {
    return (
      <div className={`slip empty ${small ? 'small' : ''}`}>
        <p className="slip-title">Your tax slip</p>
        <p>It fills in here as you answer. Nothing is saved until you ask.</p>
      </div>
    );
  }
  if (!result.supported) {
    return (
      <div className={`slip ${small ? 'small' : ''}`}>
        <p className="slip-title">Your tax slip</p>
        <p>This one needs a Chartered Accountant, so I have not put numbers here.</p>
        <span className="stamp stamp-due"><b>Ask</b><span>a CA</span></span>
      </div>
    );
  }
  const r = result[result.recommended];
  const [tone, top, bottom] = STAMP[result.outcome](result);
  return (
    <div className={`slip ${small ? 'small' : ''}`} aria-label="Tax slip">
      <p className="slip-title">Tax slip <span>{result.yearLabel}, {result.recommended} regime</span></p>
      <dl>
        {r.lines.map((l) => (
          <div key={l.label} className={l.amount < 0 ? 'minus' : ''}><dt>{l.label}</dt><dd>{l.amount < 0 ? '− ' : ''}{inr(Math.abs(l.amount))}</dd></div>
        ))}
        <div className="rule"><dt>Income that is taxed</dt><dd>{inr(r.taxableIncome)}</dd></div>
        <div><dt>Tax on it{r.rebate ? ' (before rebate)' : ''}</dt><dd>{inr(r.taxOnSlabs + r.taxOnGains)}</dd></div>
        {r.rebate > 0 && <div className="minus"><dt>Rebate for smaller incomes</dt><dd>− {inr(r.rebate)}</dd></div>}
        {r.cess > 0 && <div><dt>Health and education cess, 4%</dt><dd>{inr(r.cess)}</dd></div>}
        <div className="rule strong"><dt>Your tax for the year</dt><dd>{inr(result.tax)}</dd></div>
        {result.lateFee > 0 && <div><dt>Late filing fee</dt><dd>{inr(result.lateFee)}</dd></div>}
        {result.alreadyPaid > 0 && <div className="minus"><dt>Tax already cut or paid</dt><dd>− {inr(result.alreadyPaid)}</dd></div>}
      </dl>
      <span className={`stamp ${tone}`}><b>{top}</b><span>{bottom}</span></span>
    </div>
  );
}

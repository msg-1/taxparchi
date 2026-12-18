import { useRef, useState } from 'react';
import { api } from '../api.js';
import { inr, usePlan } from '../plan.jsx';
import { Alert, useAction } from '../ui.jsx';

/** Admin: download a year's rules as a file, edit the numbers after the Budget, upload, check the effect, publish. */
export default function Rules() {
  const { meta } = usePlan();
  const input = useRef(null);
  const [rules, setRules] = useState(null);
  const [checked, setChecked] = useState(null);
  const [problems, setProblems] = useState([]);
  const [published, setPublished] = useState('');
  const { busy, error, setError, run } = useAction();
  if (!meta) return null;
  const latest = meta.years.at(-1);

  const download = () => run(async () => {
    const { rules: file } = await api(`/tax/rules/${latest.key}`);
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `tax-rules-${latest.key}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const choose = async (file) => {
    setChecked(null); setProblems([]); setPublished(''); setError('');
    let parsed;
    try { parsed = JSON.parse(await file.text()); } catch { return setError('That file is not valid JSON. Start from the downloaded template.'); }
    setRules(parsed);
    try {
      setChecked(await api('/tax/rules/preview', { method: 'POST', body: { rules: parsed } }));
    } catch (e) { setError(e.message); setProblems(e.details || []); }
  };

  const publish = () => run(async () => {
    const done = await api('/tax/rules', { method: 'PUT', body: { rules } });
    setPublished(`${done.label} is now live. Reload the page to see it in the year list.`);
    setChecked(null);
  });

  return (
    <div className="card">
      <h2>Tax rules by year</h2>
      <p>After each Budget: download the latest year as a file, change the numbers and the "what changed" notes, and upload it here. Nothing goes live until you publish.</p>
      <div className="row">
        <button type="button" className="btn secondary" disabled={busy} onClick={download}>Download {latest.label} as a template</button>
        <input ref={input} type="file" accept=".json,application/json" hidden data-testid="rules-file" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) choose(f); }} />
        <button type="button" className="btn" onClick={() => input.current.click()}>Upload a rules file</button>
      </div>
      <Alert>{error}</Alert>
      {problems.length > 1 && <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      {published && <Alert kind="success">{published}</Alert>}
      {checked && (
        <>
          <h3 style={{ marginTop: 16 }}>{checked.label}: check before publishing</h3>
          <p className="muted">{checked.preview.replaces ? 'This replaces the rules already live for this year.' : 'This adds a new year.'} New-regime tax on a few salaries{checked.preview.comparedWith ? `, next to ${checked.preview.comparedWith}` : ''}:</p>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Salary</th><th>{checked.preview.comparedWith || 'Before'}</th><th>{checked.key}</th><th>Old regime, {checked.key}</th></tr></thead>
              <tbody>{checked.preview.samples.map((s) => <tr key={s.salary}><td>{inr(s.salary)}</td><td>{inr(s.previousNewRegime)}</td><td><strong>{inr(s.newRegime)}</strong></td><td>{inr(s.oldRegime)}</td></tr>)}</tbody>
            </table>
          </div>
          <p className={checked.reviewedBy ? '' : 'note warn'}>{checked.reviewedBy ? `Reviewed by ${checked.reviewedBy}.` : 'No reviewer is named in the file. Users will see "Review by a Chartered Accountant is pending".'}</p>
          <button type="button" className="btn" disabled={busy} onClick={publish}>Publish {checked.label}</button>
        </>
      )}
    </div>
  );
}

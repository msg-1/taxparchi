import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { Alert, useAction } from '../ui.jsx';

function Card({ q, onDone }) {
  const [answer, setAnswer] = useState('');
  const [publish, setPublish] = useState(true);
  const { busy, error, run } = useAction();
  return (
    <li className="panel">
      <p className="muted small">{q.askedBy}, {new Date(q.createdAt).toLocaleDateString('en-IN')}</p>
      <h2>{q.question}</h2>
      {q.situation && <p className="situation">Their situation: {q.situation}</p>}
      <form onSubmit={(e) => { e.preventDefault(); run(async () => { await api(`/tax/desk/questions/${q.id}/answer`, { method: 'POST', body: { answer, publish } }); onDone(); }); }}>
        <textarea rows={5} required minLength={10} maxLength={4000} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Write your answer in plain language" aria-label={`Answer to: ${q.question}`} />
        <label className="tick"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> Add to the guide so the assistant can answer this for everyone (no personal details in the answer)</label>
        <Alert>{error}</Alert>
        <button className="btn" disabled={busy}>Send answer</button>
      </form>
    </li>
  );
}

export default function Desk() {
  const [status, setStatus] = useState('open');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api(`/tax/desk/questions?status=${status}`).then((d) => setList(d.questions)).catch((e) => setError(e.message)), [status]);
  useEffect(() => { setList(null); load(); }, [load]);
  return (
    <div className="stack">
      <header><h1>CA desk</h1><p className="muted">Questions the guide could not answer. Your published answers teach the assistant.</p></header>
      <div className="tabs" role="tablist">
        {[['open', 'Waiting'], ['answered', 'Answered']].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={status === k} className={status === k ? 'active' : ''} onClick={() => setStatus(k)}>{l}</button>)}
      </div>
      <Alert>{error}</Alert>
      {list?.length === 0 && <p className="panel">{status === 'open' ? 'No questions are waiting.' : 'Nothing answered yet.'}</p>}
      <ul className="desk">
        {list?.map((q) => (status === 'open'
          ? <Card key={q.id} q={q} onDone={load} />
          : <li key={q.id} className="panel"><h2>{q.question}</h2><p>{q.answer}</p><p className="source ca">Answered by {q.answeredBy}{q.published ? ', in the guide' : ''}</p></li>))}
      </ul>
    </div>
  );
}

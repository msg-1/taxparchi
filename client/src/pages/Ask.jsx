import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { hasAnswers, usePlan } from '../plan.jsx';
import { Saathi } from '../Slip.jsx';
import { Alert } from '../ui.jsx';

const FIRST = ['Do I need to file a return?', 'Up to what income is there no tax?', 'What is Form 16?', 'What is the last date to file?'];
const FIRST_PERSONAL = ['Which regime is better for me?', 'Will I get a refund?', 'Which ITR form should I use?', 'What is the last date to file?'];

function SendToCa({ question, year, onSent }) {
  const { user } = useAuth();
  const [state, setState] = useState({ status: 'idle', error: '' });
  if (!user) return <p className="small">To send this to a Chartered Accountant, <Link to="/signup">create a free account</Link>. Your first question is free.</p>;
  if (state.status === 'sent') return <p className="note good">Sent. A Chartered Accountant will answer here, usually within one working day.</p>;
  const send = async () => {
    setState({ status: 'busy', error: '' });
    try {
      await api('/tax/questions', { method: 'POST', body: { year, question } });
      setState({ status: 'sent', error: '' }); onSent();
    } catch (e) { setState({ status: 'idle', error: e.message, upsell: e.code === 'PRO_REQUIRED' }); }
  };
  return (
    <>
      <button type="button" className="btn small" disabled={state.status === 'busy'} onClick={send}>Send this to a CA</button>
      {state.error && <p className="small text-due" role="alert">{state.error} {state.upsell && <Link to="/billing">See the Filing Pack</Link>}</p>}
    </>
  );
}

export default function Ask() {
  const { user } = useAuth();
  const { meta, year, answers, yearInfo } = usePlan();
  const [thread, setThread] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState(() => (hasAnswers(answers) ? FIRST_PERSONAL : FIRST));
  const [mine, setMine] = useState([]);
  const [error, setError] = useState('');
  const end = useRef(null);

  const loadMine = useCallback(() => { if (user) api('/tax/questions').then((d) => setMine(d.questions)).catch(() => {}); }, [user]);
  useEffect(() => { loadMine(); }, [loadMine]);
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'nearest' }); }, [thread]);
  if (!meta || !year) return <p role="status">Loading…</p>;

  const ask = async (question) => {
    const q = question.trim();
    if (!q || busy) return;
    setText(''); setBusy(true); setError('');
    setThread((t) => [...t, { from: 'me', text: q }]);
    try {
      const body = { year, question: q, ...(hasAnswers(answers) ? { answers } : {}) };
      const a = await api('/tax/ask', { method: 'POST', body });
      setThread((t) => [...t, { from: 'saathi', ...a, question: q }]);
      if (a.suggestions) setSuggestions(a.suggestions);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="ask">
      <header>
        <h1>Ask anything about your tax</h1>
        <p className="muted">Answers come from the TaxParchi guide for {yearInfo?.label}{hasAnswers(answers) ? ' and from your own numbers' : ''}. If the guide does not cover it, a Chartered Accountant answers.</p>
      </header>

      <div className="thread" aria-live="polite">
        <div className="msg saathi"><Saathi size={36} /><div className="bubble"><p>Ask in your own words. I will not guess: if I am not sure, I will say so and pass it to a CA.</p></div></div>
        {thread.map((m, i) => (m.from === 'me'
          ? <div key={i} className="msg me"><div className="bubble">{m.text}</div></div>
          : (
            <div key={i} className="msg saathi">
              <Saathi size={36} />
              <div className="bubble">
                <p>{m.answer}</p>
                {m.found ? <p className={`source ${m.kind}`}>{m.source}</p> : <SendToCa question={m.question} year={year} onSent={loadMine} />}
              </div>
            </div>
          )))}
        {busy && <div className="msg saathi"><Saathi size={36} /><div className="bubble"><p className="muted">Looking it up…</p></div></div>}
        <div ref={end} />
      </div>

      <div className="chips">{suggestions.map((s) => <button key={s} type="button" className="chip" onClick={() => ask(s)}>{s}</button>)}</div>
      <form className="ask-box" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <input value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Type your question" aria-label="Your question" />
        <button className="btn" disabled={busy || !text.trim()}>Ask</button>
      </form>
      <Alert>{error}</Alert>

      {mine.length > 0 && (
        <section className="panel">
          <h2>Your questions to a Chartered Accountant</h2>
          <ul className="ca-list">
            {mine.map((q) => (
              <li key={q.id}>
                <p><strong>{q.question}</strong></p>
                {q.status === 'answered'
                  ? <><p>{q.answer}</p><p className="source ca">Answered by {q.answeredBy}</p></>
                  : <p className="muted">Waiting for a CA. You will see the answer here.</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

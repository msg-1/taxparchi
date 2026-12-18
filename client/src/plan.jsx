import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const PlanContext = createContext(null);
export const usePlan = () => useContext(PlanContext);

const KEY = 'taxparchi-plan';
function load() {
  try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export const inr = (n) => (n === null || n === undefined ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`);
export const longDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const hasAnswers = (a) => Boolean(a?.sources?.length);

/** Holds the year, the interview answers and the latest computed result. Survives a refresh in the same tab. */
export function PlanProvider({ children }) {
  const saved = useMemo(load, []);
  const [meta, setMeta] = useState(null);
  const [year, setYear] = useState(saved.year || null);
  const [answers, setAnswers] = useState(saved.answers || { age: 'below60', sources: [] });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/tax/years').then((m) => { setMeta(m); setYear((y) => y || m.current); }).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem(KEY, JSON.stringify({ year, answers })); } catch { /* private mode: plan just won't survive a refresh */ }
  }, [year, answers]);

  // Recompute a moment after the answers stop changing.
  useEffect(() => {
    if (!year) return undefined;
    if (!hasAnswers(answers)) { setResult(null); return undefined; }
    const t = setTimeout(() => {
      api('/tax/estimate', { method: 'POST', body: { year, answers } }).then((d) => { setResult(d.result); setError(''); }).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [year, answers]);

  const reset = useCallback(() => { setAnswers({ age: 'below60', sources: [] }); setResult(null); }, []);
  const loadPlan = useCallback((y, a) => { setYear(y); setAnswers(a); }, []);
  const value = { meta, year, setYear, answers, setAnswers, result, error, reset, loadPlan, yearInfo: meta?.years.find((y) => y.key === year) };
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
}

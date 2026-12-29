import { useState, useEffect, useCallback } from 'react';
import { loadJourneyRows } from '../data/journeyParser';
import { runInWorker } from '../data/workerClient';

// Parsed journey data is cached per (url, data version) so opening the Journey or
// CPO Trends tab again doesn't re-download and re-parse the ~8 MB CSV every time.
const resolved = new Map();   // key -> parsed rows
const inflight = new Map();   // key -> Promise
let dataVersion = 0;
const listeners = new Set();

// Called when the dashboard reloads its data (Refresh / pipeline Apply / Restore)
export function invalidateJourneyData() {
  dataVersion += 1;
  resolved.clear();
  inflight.clear();
  listeners.forEach((fn) => fn(dataVersion));
}

function loadJourney(url, key) {
  if (!inflight.has(key)) {
    const p = runInWorker({ kind: 'journey', url }, () => loadJourneyRows(url).then((rows) => ({ rows })))
      .then(({ rows }) => { resolved.set(key, rows); return rows; })
      .catch((err) => { inflight.delete(key); throw err; });
    inflight.set(key, p);
  }
  return inflight.get(key);
}

export function useJourneyData(baseCsvUrl = '/journey_data.csv') {
  const [version, setVersion] = useState(dataVersion);
  const [fetchTrigger, setFetchTrigger] = useState(0);
  const key = `${baseCsvUrl}|${version}|${fetchTrigger}`;
  const [rawData, setRawData] = useState(() => resolved.get(key) || []);
  const [loading, setLoading] = useState(() => !resolved.has(key));
  const [error, setError] = useState(null);

  const refreshData = useCallback(() => setFetchTrigger(p => p + 1), []);

  useEffect(() => {
    listeners.add(setVersion);
    return () => listeners.delete(setVersion);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (resolved.has(key)) {
      setRawData(resolved.get(key));
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const sep = baseCsvUrl.includes('?') ? '&' : '?';
    loadJourney(`${baseCsvUrl}${sep}t=${version}-${fetchTrigger}`, key)
      .then((rows) => { if (!cancelled) { setRawData(rows); setError(null); setLoading(false); } })
      .catch((err) => { if (!cancelled) { setError(err.message || String(err)); setLoading(false); } });
    return () => { cancelled = true; };
  }, [key, baseCsvUrl, version, fetchTrigger]);

  return { rawData, loading, error, refreshData };
}

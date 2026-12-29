// Runs data loading jobs in one shared background Web Worker (src/data/dataWorker.js).
// Rows come back in batches; if workers are unavailable the fallback runs on the
// main thread instead.
let worker = null;
let workerBroken = false;
let nextId = 0;

export function runInWorker(payload, fallback) {
  if (workerBroken || typeof Worker === 'undefined') return fallback();
  return new Promise((resolve, reject) => {
    try {
      if (!worker) worker = new Worker(new URL('./dataWorker.js', import.meta.url), { type: 'module' });
    } catch {
      workerBroken = true;
      resolve(fallback());
      return;
    }
    const id = ++nextId;
    const rows = [];
    const onMessage = (e) => {
      if (e.data?.id !== id) return;
      if (e.data.rows) {
        for (let i = 0; i < e.data.rows.length; i++) rows.push(e.data.rows[i]);
        return;
      }
      cleanup();
      if (e.data.ok) resolve({ ...e.data.extra, rows });
      else reject(new Error(e.data.error));
    };
    const onError = (e) => {
      cleanup();
      console.warn('Data worker failed; loading on the main thread instead.', e?.message || e);
      workerBroken = true;
      worker?.terminate();
      worker = null;
      resolve(fallback());
    };
    const cleanup = () => {
      worker?.removeEventListener('message', onMessage);
      worker?.removeEventListener('error', onError);
    };
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage({ id, ...payload });
  });
}

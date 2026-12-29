// Background thread that downloads + parses dashboard data. Rows are sent back in
// batches so the page never has to unpack ~85k rows in one long, blocking step.
import { loadAllData } from './campaignParser.js';
import { loadJourneyRows } from './journeyParser.js';

const BATCH = 4000;

self.onmessage = async (e) => {
  const { id, kind, version, url } = e.data || {};
  try {
    let rows;
    const extra = {};
    if (kind === 'journey') {
      rows = await loadJourneyRows(url);
    } else {
      ({ rawData: rows } = await loadAllData(version));
    }
    for (let i = 0; i < rows.length; i += BATCH) self.postMessage({ id, rows: rows.slice(i, i + BATCH) });
    self.postMessage({ id, ok: true, extra });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err) });
  }
};

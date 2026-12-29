import { useState, useEffect, useCallback, startTransition } from 'react';
import { startOfDay } from 'date-fns';
import { invalidateJourneyData } from './useJourneyData';
import { loadAllData, parseRichCardMessage } from '../data/campaignParser';
import { runInWorker } from '../data/workerClient';

export { parseRichCardMessage };

export function calcMetrics(rows) {
  if (!rows || !rows.length) return { sent: 0, delivered: 0, clicks: 0, orders: 0, cost: 0, campCount: 0, deliveryRate: 0, ctr: 0, cr: 0, cpc: 0, cpo: 0 };
  
  let sent = 0;
  let delivered = 0;
  let clicks = 0;
  let orders = 0;
  let cost = 0;
  let campCount = 0;
  
  const len = rows.length;
  for (let i = 0; i < len; i++) {
    const c = rows[i];
    const campaignsCount = Number(c.totalCampaigns || c.Total_Campaigns || c.campCount || 1);
    if (c.sent > 0) sent += c.sent;
    if (c.delivered > 0) delivered += c.delivered;
    if (c.clicks > 0) clicks += c.clicks;
    if (c.orders > 0) orders += c.orders;
    if (c.cost > 0) cost += c.cost;
    if (campaignsCount > 0) campCount += campaignsCount;
  }
  
  // Guard: orders cannot exceed clicks (data quality safeguard)
  const safeOrders = Math.min(orders, clicks || orders);
  
  return {
    sent,
    delivered,
    clicks,
    orders,
    cost,
    campCount,
    deliveryRate: sent      ? Math.min(100, (delivered / sent)      * 100) : 0,
    ctr:          delivered ? Math.min(100, (clicks    / delivered)  * 100) : 0,
    cr:           clicks    ? Math.min(100, (safeOrders  / clicks)     * 100) : 0,
    cpc:          clicks    ? cost / clicks : 0,
    cpo:          safeOrders  ? cost / safeOrders : 0,
  };
}

export function calcDailyAvg(rows) {
  if (!rows || !rows.length) {
    return {
      sent: 0, delivered: 0, clicks: 0, orders: 0, cost: 0, campCount: 0,
      deliveryRate: 0, ctr: 0, cr: 0, cpc: 0, cpo: 0, dayCount: 0
    };
  }
  
  let sent = 0;
  let delivered = 0;
  let clicks = 0;
  let orders = 0;
  let cost = 0;
  let campCount = 0;
  
  const daySet = new Set();
  const len = rows.length;
  for (let i = 0; i < len; i++) {
    const c = rows[i];
    const campaignsCount = Number(c.totalCampaigns || c.Total_Campaigns || c.campCount || 1);
    if (c.sent > 0) sent += c.sent;
    if (c.delivered > 0) delivered += c.delivered;
    if (c.clicks > 0) clicks += c.clicks;
    if (c.orders > 0) orders += c.orders;
    if (c.cost > 0) cost += c.cost;
    if (campaignsCount > 0) campCount += campaignsCount;
    
    const dk = c.dateMs || startOfDay(c.Campaign_Start_Date).getTime();
    daySet.add(dk);
  }
  
  const n = daySet.size || 1;
  const avg = {
    sent: sent / n,
    delivered: delivered / n,
    clicks: clicks / n,
    orders: orders / n,
    cost: cost / n,
    campCount: campCount / n,
  };
  
  return {
    ...avg,
    dayCount: n,
    deliveryRate: avg.sent ? (avg.delivered / avg.sent) * 100 : 0,
    ctr: avg.delivered ? (avg.clicks / avg.delivered) * 100 : 0,
    cr: avg.clicks ? (avg.orders / avg.clicks) * 100 : 0,
    cpc: avg.clicks ? avg.cost / avg.clicks : 0,
    cpo: avg.orders ? avg.cost / avg.orders : 0,
  };
}

export function calcYTDAvg(rows, targetDate) {
  if (!rows || !rows.length || !targetDate) return calcDailyAvg([]);
  const targetYear = targetDate.getFullYear();
  const ytdRows = [];
  const len = rows.length;
  for (let i = 0; i < len; i++) {
    if (rows[i].Campaign_Start_Date.getFullYear() === targetYear) {
      ytdRows.push(rows[i]);
    }
  }
  return calcDailyAvg(ytdRows);
}

export function fmtLakhsCrores(v) {
  if (v === null || v === undefined || isNaN(v) || v === 0) return '0';
  let val = Number(v);
  let isNeg = val < 0;
  val = Math.abs(val);
  
  let suffix = '';
  if (val >= 10000000) {
    val = val / 10000000;
    suffix = 'Cr';
  } else if (val >= 100000) {
    val = val / 100000;
    suffix = 'L';
  } else if (val >= 1000) {
    val = val / 1000;
    suffix = 'k';
  }
  
  const formattedNum = val.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  }) + suffix;

  return isNeg ? `-₹${formattedNum}` : `₹${formattedNum}`;
}

// Parse in the background worker so the page keeps responding (spinners keep spinning)
function loadInBackground(version) {
  return runInWorker({ kind: 'all', version }, () => loadAllData(version).then((r) => ({ rows: r.rawData })))
    .then(({ rows }) => ({ rawData: rows }));
}

export function useData() {
  const [rawData, setRawData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [fetchTrigger, setFetchTrigger] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const refreshData = useCallback(() => {
    invalidateJourneyData();
    setFetchTrigger(p => p + 1);
  }, []);

  useEffect(() => {
    // First load shows the loading screen; a refresh keeps the current data on screen
    // and swaps it in when the new files are parsed.
    if (fetchTrigger === 0) setLoading(true);
    else setRefreshing(true);
    let cancelled = false;

    loadInBackground(fetchTrigger)
      .then(({ rawData: rows }) => {
        if (cancelled) return;
        // Re-rendering every open page with the new data is heavy; as a transition
        // React does it in small slices so the page keeps responding.
        startTransition(() => {
          setRawData(rows);
          setError(null);
          setLoading(false);
          setRefreshing(false);
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message || String(err));
        setLoading(false);
        setRefreshing(false);
      });
    return () => { cancelled = true; };
  }, [fetchTrigger]);

  return { rawData, loading, refreshing, error, refreshData };
}

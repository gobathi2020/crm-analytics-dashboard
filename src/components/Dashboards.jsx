import React, { useMemo, useState, useRef, useEffect } from 'react';
import {  startOfDay, subDays, format, subMonths, getISOWeek } from 'date-fns';
import { calcMetrics, calcDailyAvg, calcYTDAvg } from '../hooks/useData';
import { Award, TrendingUp, TrendingDown, Minus, ChevronDown, ChevronUp, Radio, SlidersHorizontal, Layers, Search } from 'lucide-react';
import { ExportControls } from './ExportControls';
import { DimensionMetricPivotGroup, CrossDimensionMetricPivotGroup } from './PivotTables';
import { Sel } from './PageFilterBar';

// Shared empty object, so a missing group keeps the same identity between renders.
const NO_GROUPS = {};

// Helper to calculate YYYYWW week number
const getWeekVal = (date) => {
  const wNum = getISOWeek(date);
  const yr = date.getFullYear();
  let adjustedYear = yr;
  const month = date.getMonth();
  if (month === 0 && wNum >= 52) {
    adjustedYear = yr - 1;
  } else if (month === 11 && wNum === 1) {
    adjustedYear = yr + 1;
  }
  return adjustedYear * 100 + wNum;
};


const fmtN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const fmtP = v => `${(v || 0).toFixed(2)}%`;
const fmtR = v => `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const COLS = [
  { key: 'campCount', label: 'Camps',     fmt: fmtN },
  { key: 'sent',      label: 'Sent',      fmt: fmtN },
  { key: 'delivered', label: 'Delivered', fmt: fmtN },
  { key: 'clicks',    label: 'Clicks',    fmt: fmtN },
  { key: 'orders',    label: 'Orders',    fmt: fmtN },
  { key: 'cost',      label: 'Cost',      fmt: v => `₹${Math.round(v||0).toLocaleString('en-IN')}`, isReverse: true },
  { key: 'deliveryRate', label: 'Del%',   fmt: fmtP },
  { key: 'ctr',       label: 'CTR',       fmt: fmtP },
  { key: 'cr',        label: 'CR',        fmt: fmtP },
  { key: 'cpc',       label: 'CPC',       fmt: fmtR, isReverse: true },
  { key: 'cpo',       label: 'CPO',       fmt: fmtR, isReverse: true },
];

const thStyle = {
  padding: '4px 10px', textAlign: 'right', fontWeight: 700, fontSize: '0.68rem',
  color: 'var(--text-dim)', borderBottom: '1px solid var(--border)',
  background: 'rgba(10,15,28,0.95)', whiteSpace: 'nowrap',
  fontFamily: 'Montserrat, sans-serif', letterSpacing: '0.03em',
};
const tdStyle = {
  padding: '4px 10px', textAlign: 'right', borderBottom: '1px solid var(--border)',
  whiteSpace: 'nowrap', fontFamily: 'Montserrat, sans-serif', fontSize: '0.74rem',
};

function pctDelta(curr, prev) {
  if (prev == null || prev === 0) return null;
  return ((curr - prev) / prev) * 100;
}

const deltaTdStyle = { padding: '4px 8px', borderBottom: '1px solid var(--border)' };

function DeltaCell({ curr, prev, isReverse = false, fmt }) {
  const delta = pctDelta(curr, prev);
  if (delta === null) return <td style={deltaTdStyle}>{fmt(curr)}</td>;
  const good = isReverse ? delta < 0 : delta > 0;
  const color = Math.abs(delta) < 0.5 ? 'var(--text-dim)' : good ? 'var(--green)' : 'var(--red)';
  const arrow = delta > 0.5 ? '▲' : delta < -0.5 ? '▼' : '–';
  return (
    <td style={deltaTdStyle}>
      <div style={{ fontWeight: 600, color: 'var(--text)' }}>{fmt(curr)}</div>
      <div style={{ fontSize: '0.62rem', color, fontWeight: 700, marginTop: '2px' }}>
        {arrow} {Math.abs(delta).toFixed(1)}%
      </div>
    </td>
  );
}

// ── Master Performance Table (Target vs Historical) ──


// ── Segment Comparison for Master Dashboard ──
function MasterSegmentCompare({ rangeMap, ranges, targetIdx }) {
  const [isOpen, setIsOpen] = useState(false);
  const [compareIdx, setCompareIdx] = useState(1);
  const [sortMetric, setSortMetric] = useState('orders');
  const [showDelta, setShowDelta] = useState(false);
  const tableRef = useRef(null);

  useEffect(() => {
    if (ranges.length > 1) {
      if (compareIdx >= ranges.length || compareIdx < 1) {
        setCompareIdx(1);
      }
    } else {
      setCompareIdx(0);
    }
  }, [ranges, compareIdx]);

  const targetKey = ranges[targetIdx]?.key;
  const compKey = ranges[compareIdx]?.key;

  const tSgMap = rangeMap[targetKey]?.groupMap?.combinedSegment || NO_GROUPS;
  const cSgMap = rangeMap[compKey]?.groupMap?.combinedSegment || NO_GROUPS;

  const getMetrics = (gVal) => {
    if (!gVal) return {};
    return gVal.metrics ? gVal.metrics : gVal;
  };

  const groups = useMemo(() => {
    const all = new Set();
    [targetKey, compKey].forEach(k => {
      if (!k) return;
      const gMap = rangeMap[k]?.groupMap?.combinedSegment;
      if (gMap) Object.keys(gMap).forEach(key => all.add(key));
    });
    const list = Array.from(all);
    return list.sort((a, b) => {
      const valA = getMetrics(tSgMap[a])[sortMetric] ?? 0;
      const valB = getMetrics(tSgMap[b])[sortMetric] ?? 0;
      return valB - valA;
    });
  }, [rangeMap, targetKey, compKey, tSgMap, sortMetric]);

  const totals = useMemo(() => {
    if (!targetKey || !compKey || !rangeMap[targetKey] || !rangeMap[compKey]) return null;
    return {
      target: rangeMap[targetKey].metrics || {},
      compare: rangeMap[compKey].metrics || {},
    };
  }, [rangeMap, targetKey, compKey]);

  const thSg = { padding: '5px 10px', fontWeight: 800, fontSize: '0.62rem', color: 'var(--text-dim)', borderBottom: '2px solid var(--border)', background: 'var(--surface)', whiteSpace: 'nowrap', textTransform: 'uppercase', textAlign: 'right' };
  const tdSg = { padding: '4px 10px', borderBottom: '1px solid var(--border)', fontSize: '0.73rem', textAlign: 'right', whiteSpace: 'nowrap' };

  return (
    <div className="section-card" style={{ padding: '0', overflow: 'hidden', marginTop: '20px' }}>
      <div style={{ padding: '14px 20px', fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', cursor: 'pointer', userSelect: 'none', borderBottom: isOpen ? '1px solid var(--border)' : 'none', background: 'var(--surface)' }} onClick={() => setIsOpen(!isOpen)}>
        <SlidersHorizontal size={16} color="var(--purple-light)" style={{ marginRight: '10px' }} />
        Segment Comparison
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600 }}>{isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
        </span>
      </div>
      {isOpen && (
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 700 }}>COMPARE WITH:</span>
              {ranges.slice(1).map((r, idx) => {
                const i = idx + 1;
                return (
                  <button key={i} onClick={() => setCompareIdx(i)} style={{ padding: '4px 12px', fontSize: '0.68rem', fontWeight: 700, borderRadius: '6px', cursor: 'pointer', border: 'none', background: compareIdx === i ? 'var(--blue)' : 'var(--surface2)', color: compareIdx === i ? '#fff' : 'var(--text-muted)' }}>
                    {r.label}
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 700 }}>SORT BY:</span>
              {['orders', 'ctr', 'cr', 'sent'].map(m => (
                <button key={m} onClick={() => setSortMetric(m)} style={{
                  padding: '4px 12px', fontSize: '0.68rem', fontWeight: 700, borderRadius: '6px',
                  cursor: 'pointer', border: 'none',
                  background: sortMetric === m ? 'var(--amber)' : 'var(--surface2)',
                  color: sortMetric === m ? '#000' : 'var(--text-muted)',
                }}>{m.toUpperCase()}</button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px', marginLeft: 'auto' }}>
              <button 
                onClick={() => setShowDelta(!showDelta)}
                style={{ padding: '4px 12px', fontSize: '0.65rem', borderRadius: '6px', border: '1px solid var(--border)', background: showDelta ? 'var(--blue-dim)' : 'var(--bg2)', color: showDelta ? 'var(--blue-light)' : 'var(--text-muted)', cursor: 'pointer', fontWeight: 700 }}
              >
                {showDelta ? 'HIDE VALUES' : 'SHOW VALUES'}
              </button>
              <ExportControls targetRef={tableRef} title="Segment Comparison" />
            </div>
          </div>
          {!groups.length ? <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>No segment data available.</div> : (
            <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '700px' }}>
                <thead><tr>
                  <th style={{ ...thSg, textAlign: 'left', position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 4, width: '180px' }}>SEGMENT</th>
                  {COLS.map(c => <th key={c.key} style={{...thSg, color: sortMetric === c.key ? 'var(--amber-light)' : 'var(--text-dim)'}}>{c.label}</th>)}
                </tr></thead>
                <tbody>
                  {groups.map(g => {
                    const tM = getMetrics(tSgMap[g]); const cM = getMetrics(cSgMap[g]);
                    return (
                      <tr key={g} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                        <td style={{ ...tdSg, textAlign: 'left', fontWeight: 700, color: 'var(--text)', position: 'sticky', left: 0, background: 'var(--bg2)', zIndex: 2 }}>{g}</td>
                        {COLS.map(c => {
                          const tv = tM[c.key] ?? 0; const cv = cM[c.key] ?? 0;
                          const d = tv - cv; const pct = cv !== 0 ? (d / Math.abs(cv)) * 100 : 0;
                          const isFlat = Math.abs(d) < 0.001;
                          const dColor = isFlat ? 'var(--text-dim)' : (c.isReverse ? d < 0 : d > 0) ? 'var(--green)' : 'var(--red)';
                          const Icon = isFlat ? Minus : (c.isReverse ? d < 0 : d > 0) ? TrendingUp : TrendingDown;
                          return (
                            <td key={c.key} style={tdSg}>
                              <div style={{ fontWeight: 700, color: 'var(--text)', display: 'flex', justifyContent: 'flex-end' }}>{c.fmt(tv)}</div>
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '1px' }}>
                                <div style={{ fontSize: '0.6rem', color: dColor, fontWeight: 700, display: 'flex', alignItems: 'center', gap: '1px' }}>
                                  <Icon size={7} />{isFlat ? '—' : `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`}
                                </div>
                                {showDelta && !isFlat && (
                                  <div style={{ fontSize: '0.55rem', color: dColor, opacity: 0.8 }}>({d > 0 ? '+' : ''}{c.fmt(d)})</div>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                  {totals && (
                    <tr style={{ background: 'var(--surface)', borderTop: '2px solid var(--border)' }}>
                      <td style={{ ...tdSg, textAlign: 'left', fontWeight: 800, color: 'var(--text)', position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 2 }}>TOTAL</td>
                      {COLS.map(c => {
                        const tv = totals.target[c.key] ?? 0;
                        const cv = totals.compare[c.key] ?? 0;
                        const d = tv - cv;
                        const pct = cv !== 0 ? (d / Math.abs(cv)) * 100 : 0;
                        const isFlat = Math.abs(d) < 0.001;
                        const dColor = isFlat ? 'var(--text-dim)' : (c.isReverse ? d < 0 : d > 0) ? 'var(--green)' : 'var(--red)';
                        const Icon = isFlat ? Minus : (c.isReverse ? d < 0 : d > 0) ? TrendingUp : TrendingDown;
                        return (
                          <td key={c.key} style={{ ...tdSg, fontWeight: 800 }}>
                            <div style={{ color: 'var(--text)' }}>{c.fmt(tv)}</div>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '1px' }}>
                              <div style={{ fontSize: '0.6rem', color: dColor, fontWeight: 800, display: 'flex', alignItems: 'center', gap: '1px' }}>
                                <Icon size={7} />{isFlat ? '—' : `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`}
                              </div>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
// ===== MASTER DASHBOARD: Audience + Segment + Channel rows =====
export function MasterDashboard({ filteredData, targetDate }) {
  const [compareView, setCompareView] = useState('monthly'); // 'daily', 'monthly', 'avg'

  const ranges = useMemo(() => {
    if (!targetDate) return [];
    if (compareView === 'daily') {
      return [
        { key: 'target', label: 'Target', d: targetDate, type: 'date' },
        { key: 'd1', label: 'D1', d: subDays(targetDate, 1), type: 'date' },
        { key: 'd2', label: 'D2', d: subDays(targetDate, 2), type: 'date' },
        { key: 'd3', label: 'D3', d: subDays(targetDate, 3), type: 'date' },
        { key: 'd4', label: 'D4', d: subDays(targetDate, 4), type: 'date' },
        { key: 'd5', label: 'D5', d: subDays(targetDate, 5), type: 'date' },
      ];
    } else if (compareView === 'avg') {
      const prevWeekDate = subDays(targetDate, 7);
      const prevWeekNum = getWeekVal(prevWeekDate);
      return [
        { key: 'target', label: 'Target', d: targetDate, type: 'date' },
        { key: 'm0_avg', label: 'M0 Avg', d: targetDate, type: 'month_avg' },
        { key: 'm1_avg', label: 'M1 Avg', d: subMonths(targetDate, 1), type: 'month_avg' },
        { key: 'm2_avg', label: 'M2 Avg', d: subMonths(targetDate, 2), type: 'month_avg' },
        { key: 'm3_avg', label: 'M3 Avg', d: subMonths(targetDate, 3), type: 'month_avg' },
        { key: 'last_week_avg', label: `${prevWeekNum} Avg`, d: prevWeekDate, type: 'week_avg' },
        { key: 'ytd_avg', label: 'YTD Avg', d: targetDate, type: 'ytd_avg' },
      ];
    } else {
      // default: monthly (MoM)
      return [
        { key: 'target', label: 'Target', d: targetDate, type: 'date' },
        { key: '1m', label: '1M Ago', d: subMonths(targetDate, 1), type: 'date' },
        { key: '2m', label: '2M Ago', d: subMonths(targetDate, 2), type: 'date' },
        { key: '3m', label: '3M Ago', d: subMonths(targetDate, 3), type: 'date' },
        { key: '4m', label: '4M Ago', d: subMonths(targetDate, 4), type: 'date' },
        { key: '5m', label: '5M Ago', d: subMonths(targetDate, 5), type: 'date' },
      ];
    }
  }, [targetDate, compareView]);

  const rangeMap = useMemo(() => {
    const map = {};
    ranges.forEach(r => {
      let dayRows = [];
      const type = r.type || 'date';

      if (type === 'date') {
        const rDMs = startOfDay(r.d).getTime();
        dayRows = filteredData.filter(d => d.dateMs === rDMs);
      } else if (type === 'week_avg') {
        const targetWeekVal = getWeekVal(r.d);
        dayRows = filteredData.filter(d => getWeekVal(d.Campaign_Start_Date) === targetWeekVal);
      } else if (type === 'month_avg') {
        dayRows = filteredData.filter(d =>
          d.Campaign_Start_Date.getMonth() === r.d.getMonth() &&
          d.Campaign_Start_Date.getFullYear() === r.d.getFullYear()
        );
      } else if (type === 'ytd_avg') {
        const targetYear = r.d.getFullYear();
        dayRows = filteredData.filter(d => d.Campaign_Start_Date.getFullYear() === targetYear);
      }

      const buildGroupMap = (rows, key, rangeType) => {
        const m = {};
        rows.forEach(d => {
          const v = d[key] || 'Unknown';
          if (!m[v]) m[v] = [];
          m[v].push(d);
        });
        const res = {};
        Object.entries(m).forEach(([k, rs]) => {
          res[k] = {
            metrics: rangeType === 'date' ? calcMetrics(rs) : calcDailyAvg(rs),
            rawRows: rs
          };
        });
        return res;
      };

      map[r.key] = {
        type,
        rawRows: dayRows,
        metrics: type === 'date' ? calcMetrics(dayRows) : calcDailyAvg(dayRows),
        groupMap: {
          audienceType: buildGroupMap(dayRows, 'audienceType', type),
          channel: buildGroupMap(dayRows, 'channel', type),
          productSegment: buildGroupMap(dayRows, 'productSegment', type),
          combinedSegment: buildGroupMap(dayRows, 'combinedSegment', type),
        }
      };
    });
    return map;
  }, [filteredData, ranges]);

  if (!targetDate) return <div style={{ color: 'var(--text-muted)', padding: '16px' }}>Please select a target date.</div>;

  return (
    <div>
      {/* Dropdown Selector for Comparison Mode */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px', background: 'var(--bg2)', padding: '10px 16px', borderRadius: '8px', border: '1px solid var(--border)' }}>
        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-dim)' }}>COMPARISON MODE:</span>
        <div style={{ width: '220px' }}>
          <Sel 
            options={[
              { value: 'daily', label: 'DoD (Day-on-Day)' },
              { value: 'monthly', label: 'MoM (Month-on-Month)' },
              { value: 'avg', label: 'Average Benchmarks' }
            ]}
            value={[
              { value: 'daily', label: 'DoD (Day-on-Day)' },
              { value: 'monthly', label: 'MoM (Month-on-Month)' },
              { value: 'avg', label: 'Average Benchmarks' }
            ].find(o => o.value === compareView)}
            onChange={val => setCompareView(val ? val.value : 'monthly')}
            isClearable={false}
          />
        </div>
      </div>

      <MasterSegmentCompare rangeMap={rangeMap} ranges={ranges} targetIdx={0} />

      <div style={{ marginTop: '32px' }} />
      <DimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label)} targetKey={ranges[0]?.key} groupKey="combinedSegment" title="Segment Performance" icon={Layers} />

      <div style={{ marginTop: '24px' }} />
      <CrossDimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label)} targetKey={ranges[0]?.key} primaryKey="productSegment" secondaryKey="marketingType" title="Product × Mktg Type Performance" icon={Layers} />

      <div style={{ marginTop: '24px' }} />
      <CrossDimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label)} targetKey={ranges[0]?.key} primaryKey="productSegment" secondaryKey="audienceType" title="Product × Audience Performance" icon={Layers} />

      <div style={{ marginTop: '24px' }} />
      <CrossDimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label)} targetKey={ranges[0]?.key} primaryKey="productSegment" secondaryKey="channel" title="Product × Channel Performance" icon={Radio} />

      <div style={{ marginTop: '32px' }}>
        <TopWorstCampaigns data={filteredData} targetDate={targetDate} />
      </div>

      <div style={{ marginTop: '32px' }}>
        <AllCampaignsPerformanceTable data={filteredData} targetDate={targetDate} />
      </div>
    </div>
  );
}


function TopWorstCampaigns({ data, targetDate }) {
  const [sortMetric, setSortMetric] = React.useState('orders');
  const { top10, bot10 } = useMemo(() => {
    if (!targetDate || !data.length) return { top10: [], bot10: [] };
    const targetMs = startOfDay(targetDate).getTime();
    const onTarget = data.filter(d => d.dateMs === targetMs);
    
    const rows = onTarget.map(d => {
      const sent = d.sent || 0;
      const delivered = d.delivered || 0;
      const clicks = d.clicks || 0;
      const orders = d.orders || 0;
      const cost = d.cost || 0;
      return {
        name: d.campaignName || 'Campaign',
        channel: d.channel || '-',
        sent, delivered, clicks, orders, cost,
        deliveryRate: sent ? (delivered / sent) * 100 : 0,
        ctr: delivered ? (clicks / delivered) * 100 : 0,
        cr: clicks ? (orders / clicks) * 100 : 0,
        cpc: clicks ? cost / clicks : 0,
        cpo: orders ? cost / orders : 0,
      };
    });

    const sorted = [...rows].sort((a, b) => (b[sortMetric] || 0) - (a[sortMetric] || 0));
    return { top10: sorted.slice(0, 10), bot10: sorted.slice(-10).reverse() };
  }, [data, targetDate, sortMetric]);

  const topRef = useRef(null);
  const botRef = useRef(null);

  // after all hooks (returning before a hook crashes React when data comes back)
  if (!top10.length && !bot10.length) return null;

  const renderTable = (rows, title, color, ref) => {
    const total = { name: 'TOTAL', channel: '-', sent: 0, delivered: 0, clicks: 0, orders: 0, cost: 0 };
    rows.forEach(r => {
      total.sent += r.sent; total.delivered += r.delivered;
      total.clicks += r.clicks; total.orders += r.orders; total.cost += r.cost;
    });
    total.deliveryRate = total.sent ? (total.delivered / total.sent) * 100 : 0;
    total.ctr = total.delivered ? (total.clicks / total.delivered) * 100 : 0;
    total.cr = total.clicks ? (total.orders / total.clicks) * 100 : 0;
    total.cpc = total.clicks ? total.cost / total.clicks : 0;
    total.cpo = total.orders ? total.cost / total.orders : 0;

    return (
      <div style={{ marginBottom: '24px', flex: 1, minWidth: '300px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <div style={{ fontWeight: 800, fontSize: '0.72rem', color, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{title}</div>
          <ExportControls targetRef={ref} title={title.replace(/[^a-z0-9]/gi, '_')} />
        </div>
        <div ref={ref} style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.72rem', background: 'var(--bg2)' }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, textAlign: 'left' }}>Campaign</th>
                <th style={{ ...thStyle, textAlign: 'left' }}>Channel</th>
              {COLS.map(c => (
                <th key={c.key} style={{ 
                  ...thStyle, 
                  color: sortMetric === c.key ? 'var(--blue-light)' : 'var(--text-dim)',
                  background: sortMetric === c.key ? 'var(--surface2)' : 'rgba(10,15,28,0.95)'
                }}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 600, wordBreak: 'break-word', whiteSpace: 'normal', minWidth: '150px' }} title={r.name}>{r.name}</td>
                <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--green-light)', fontWeight: 700 }}>{r.channel}</td>
                {COLS.map(c => (
                  <td key={c.key} style={{ 
                    ...tdStyle, 
                    fontWeight: sortMetric === c.key ? 700 : 400,
                    color: sortMetric === c.key ? '#fff' : 'var(--text)'
                  }}>{c.fmt(r[c.key])}</td>
                ))}
              </tr>
            ))}
            {rows.length > 0 && (
              <tr style={{ background: 'var(--surface)', borderTop: '2px solid var(--border)' }}>
                <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 800, color: 'var(--text)', maxWidth: '180px' }}>{total.name}</td>
                <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--text-dim)', fontWeight: 700 }}>{total.channel}</td>
                {COLS.map(c => (
                  <td key={c.key} style={{ 
                    ...tdStyle, 
                    fontWeight: 800,
                    color: 'var(--text)'
                  }}>{c.fmt(total[c.key])}</td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Award size={16} color="var(--amber-light)" />
          <span style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text)' }}>Campaign Highlights</span>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 700 }}>SORT BY:</span>
          {['sent', 'clicks', 'orders', 'ctr', 'cr', 'cpo'].map(m => (
            <button key={m} onClick={() => setSortMetric(m)} style={{
              padding: '4px 10px', fontSize: '0.68rem', fontWeight: 700, borderRadius: '6px', cursor: 'pointer', border: 'none',
              background: sortMetric === m ? 'var(--blue)' : 'var(--surface2)', color: sortMetric === m ? '#fff' : 'var(--text-muted)',
              transition: 'all 0.2s'
            }}>{m.toUpperCase()}</button>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {renderTable(top10, `🏆 Top 10 by ${sortMetric.toUpperCase()}`, 'var(--green)', topRef)}
        {renderTable(bot10, `⚠️ Bottom 10 by ${sortMetric.toUpperCase()}`, 'var(--red)', botRef)}
      </div>
    </div>
  );
}

// ===== CHANNEL DASHBOARD =====
export function ChannelDashboard({ filteredData, targetDate, compareDate, compareMode }) {
  const tableRef = useRef(null);

  const { rows, totals } = useMemo(() => {
    if (!targetDate || !filteredData.length) return { rows: [], totals: null };
    const targetMs = startOfDay(targetDate).getTime();
    const compareMs = compareDate ? startOfDay(compareDate).getTime() : null;
    const onTarget  = filteredData.filter(d => d.dateMs === targetMs);
    const onCompare = compareMs ? filteredData.filter(d => d.dateMs === compareMs) : [];
    const channels  = Array.from(new Set(onTarget.map(d => d.channel))).filter(Boolean).sort();

    const r = channels.map(ch => {
      const historical = filteredData.filter(d => d.channel === ch);
      const cmpRows = onCompare.filter(d => d.channel === ch);
      
      let prevMetrics;
      if (compareMode === 'Last Week (AVG)' || compareMode === 'Last Week') {
        const startMs = startOfDay(subDays(targetDate, 7)).getTime();
        const endMs = startOfDay(subDays(targetDate, 1)).getTime();
        const trailingRows = historical.filter(d => d.dateMs >= startMs && d.dateMs <= endMs);
        prevMetrics = calcDailyAvg(trailingRows);
      } else if (compareMode === 'Last Month (AVG)' || compareMode === 'Last Month') {
        const startMs = startOfDay(subDays(targetDate, 30)).getTime();
        const endMs = startOfDay(subDays(targetDate, 1)).getTime();
        const trailingRows = historical.filter(d => d.dateMs >= startMs && d.dateMs <= endMs);
        prevMetrics = calcDailyAvg(trailingRows);
      } else if (compareMode === 'YTD (AVG)' || compareMode === 'YTD') {
        prevMetrics = calcYTDAvg(historical, targetDate);
      } else {
        prevMetrics = cmpRows.length ? calcMetrics(cmpRows) : null;
      }

      return {
        channel: ch,
        curr: calcMetrics(onTarget.filter(d => d.channel === ch)),
        prev: prevMetrics,
        allAvg: calcDailyAvg(historical),
      };
    });

    const allHistorical = filteredData.filter(d => channels.includes(d.channel));
    
    let prevTotal;
    if (compareMode === 'Last Week (AVG)' || compareMode === 'Last Week') {
      const startMs = startOfDay(subDays(targetDate, 7)).getTime();
      const endMs = startOfDay(subDays(targetDate, 1)).getTime();
      const trailingRows = allHistorical.filter(d => d.dateMs >= startMs && d.dateMs <= endMs);
      prevTotal = calcDailyAvg(trailingRows);
    } else if (compareMode === 'Last Month (AVG)' || compareMode === 'Last Month') {
      const startMs = startOfDay(subDays(targetDate, 30)).getTime();
      const endMs = startOfDay(subDays(targetDate, 1)).getTime();
      const trailingRows = allHistorical.filter(d => d.dateMs >= startMs && d.dateMs <= endMs);
      prevTotal = calcDailyAvg(trailingRows);
    } else if (compareMode === 'YTD (AVG)' || compareMode === 'YTD') {
      prevTotal = calcYTDAvg(allHistorical, targetDate);
    } else {
      prevTotal = onCompare.length ? calcMetrics(onCompare) : null;
    }

    const t = {
      curr: calcMetrics(onTarget),
      prev: prevTotal,
      allAvg: calcDailyAvg(allHistorical)
    };

    return { rows: r, totals: t };
  }, [filteredData, targetDate, compareDate, compareMode]);

  if (!rows.length) return <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '32px' }}>No channel data for selected date.</div>;

  return (
    <div style={{ position: 'relative', marginTop: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
        <ExportControls targetRef={tableRef} title="Channel Dashboard" />
      </div>
      <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem', background: 'var(--bg2)' }}>
          <thead>
            <tr>
              <th style={{ ...thStyle, textAlign: 'left' }}>Channel</th>
              {COLS.map(c => <th key={c.key} style={thStyle}>{c.label}</th>)}
              <th style={{ ...thStyle, color: 'var(--text-muted)', borderLeft: '1px solid var(--border)' }}>All-Time Avg (CR)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ channel, curr, prev, allAvg }) => (
              <tr key={channel}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'}
                onMouseLeave={e => e.currentTarget.style.background = ''}>
                <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 700, color: '#34d399' }}>{channel || '—'}</td>
                {COLS.map(col => (
                  <DeltaCell key={col.key} curr={curr[col.key]} prev={prev ? prev[col.key] : null} isReverse={col.isReverse} fmt={col.fmt} />
                ))}
                <td style={{ ...tdStyle, color: 'var(--text-dim)', fontSize: '0.7rem', borderLeft: '1px solid var(--border)' }}>
                  {fmtP(allAvg.cr)}
                </td>
              </tr>
            ))}
            {totals && (
              <tr style={{ background: 'var(--surface)', borderTop: '2px solid var(--border)' }}>
                <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 800, color: 'var(--text)' }}>TOTAL</td>
                {COLS.map(col => (
                  <DeltaCell key={col.key} curr={totals.curr[col.key]} prev={totals.prev ? totals.prev[col.key] : null} isReverse={col.isReverse} fmt={col.fmt} />
                ))}
                <td style={{ ...tdStyle, color: 'var(--text-dim)', fontSize: '0.7rem', borderLeft: '1px solid var(--border)', fontWeight: 800 }}>
                  {fmtP(totals.allAvg.cr)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AllCampaignsPerformanceTable({ data, targetDate }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'sent', direction: 'desc' });
  const [page, setPage] = useState(1);
  const ITEMS_PER_PAGE = 50;
  const tableRef = useRef(null);

  const rows = useMemo(() => {
    if (!targetDate || !data || !data.length) return [];
    const targetMs = startOfDay(targetDate).getTime();
    const onTarget = data.filter(d => d.dateMs === targetMs);
    
    return onTarget.map(d => {
      const sent = d.sent || 0;
      const delivered = d.delivered || 0;
      const clicks = d.clicks || 0;
      const orders = d.orders || 0;
      const cost = d.cost || 0;
      return {
        name: d.campaignName || 'Campaign',
        channel: d.channel || '-',
        productSegment: d.productSegment || '-',
        audienceType: d.audienceType || '-',
        sent, delivered, clicks, orders, cost,
        deliveryRate: sent ? (delivered / sent) * 100 : 0,
        ctr: delivered ? (clicks / delivered) * 100 : 0,
        cr: clicks ? (orders / clicks) * 100 : 0,
        cpc: clicks ? cost / clicks : 0,
        cpo: orders ? cost / orders : 0,
      };
    });
  }, [data, targetDate]);

  // Filter rows based on search query
  const filteredRows = useMemo(() => {
    if (!searchQuery.trim()) return rows;
    const q = searchQuery.toLowerCase();
    return rows.filter(r => 
      r.name.toLowerCase().includes(q) || 
      r.channel.toLowerCase().includes(q) ||
      (r.productSegment && r.productSegment.toLowerCase().includes(q)) ||
      (r.audienceType && r.audienceType.toLowerCase().includes(q))
    );
  }, [rows, searchQuery]);

  // Sort rows based on sortConfig
  const sortedRows = useMemo(() => {
    if (!sortConfig.key) return filteredRows;
    const sorted = [...filteredRows].sort((a, b) => {
      let aVal = a[sortConfig.key];
      let bVal = b[sortConfig.key];
      
      if (typeof aVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = bVal.toLowerCase();
      }
      
      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [filteredRows, sortConfig]);

  // Reset page when data or filters change
  React.useEffect(() => {
    setPage(1);
  }, [filteredRows.length, searchQuery, sortConfig]);

  // Calculate totals for the filtered subset
  const total = useMemo(() => {
    const t = { name: 'TOTAL', channel: '—', sent: 0, delivered: 0, clicks: 0, orders: 0, cost: 0 };
    filteredRows.forEach(r => {
      t.sent += r.sent; t.delivered += r.delivered;
      t.clicks += r.clicks; t.orders += r.orders; t.cost += r.cost;
    });
    t.deliveryRate = t.sent ? (t.delivered / t.sent) * 100 : 0;
    t.ctr = t.delivered ? (t.clicks / t.delivered) * 100 : 0;
    t.cr = t.clicks ? (t.orders / t.clicks) * 100 : 0;
    t.cpc = t.clicks ? t.cost / t.clicks : 0;
    t.cpo = t.orders ? t.cost / t.orders : 0;
    return t;
  }, [filteredRows]);

  const requestSort = (key) => {
    let direction = 'desc';
    if (sortConfig.key === key && sortConfig.direction === 'desc') {
      direction = 'asc';
    }
    setSortConfig({ key, direction });
  };

  if (!rows.length) return null;

  return (
    <div style={{ marginTop: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Award size={16} color="var(--blue-light)" />
          <span style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text)' }}>
            All Campaign Performance Details ({filteredRows.length} of {rows.length} Campaigns)
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--surface2)', padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--border)' }}>
            <Search size={10} color="var(--text-dim)" />
            <input
              type="text"
              placeholder="Search campaigns..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ background: 'none', border: 'none', color: '#fff', fontSize: '0.66rem', width: '130px', outline: 'none', fontFamily: 'Montserrat, sans-serif' }}
            />
          </div>
          <ExportControls targetRef={tableRef} title={`Campaign_Performance_Details_${format(targetDate, 'yyyyMMdd')}`} />
        </div>
      </div>

      <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.7rem', background: 'var(--bg2)', tableLayout: 'auto' }}>
          <thead>
            <tr style={{ background: 'rgba(10,15,28,0.95)', borderBottom: '1px solid var(--border)', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.02em' }}>
              <th 
                onClick={() => requestSort('name')} 
                style={{ ...thStyle, textAlign: 'left', cursor: 'pointer', userSelect: 'none' }}
              >
                Campaign {sortConfig.key === 'name' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
              </th>
              <th 
                onClick={() => requestSort('channel')} 
                style={{ ...thStyle, textAlign: 'left', cursor: 'pointer', userSelect: 'none', width: '55px' }}
              >
                Chan {sortConfig.key === 'channel' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
              </th>
              <th 
                onClick={() => requestSort('productSegment')} 
                style={{ ...thStyle, textAlign: 'left', cursor: 'pointer', userSelect: 'none', width: '55px' }}
              >
                Prod {sortConfig.key === 'productSegment' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
              </th>
              <th 
                onClick={() => requestSort('audienceType')} 
                style={{ ...thStyle, textAlign: 'left', cursor: 'pointer', userSelect: 'none', width: '55px' }}
              >
                Aud {sortConfig.key === 'audienceType' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
              </th>
              {COLS.filter(c => c.key !== 'campCount').map(c => (
                <th 
                  key={c.key} 
                  onClick={() => requestSort(c.key)} 
                  style={{ 
                    ...thStyle, 
                    cursor: 'pointer', 
                    userSelect: 'none',
                    color: sortConfig.key === c.key ? 'var(--blue-light)' : 'var(--text-dim)',
                    background: sortConfig.key === c.key ? 'var(--surface2)' : 'rgba(10,15,28,0.95)'
                  }}
                >
                  {c.label} {sortConfig.key === c.key ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!sortedRows.length ? (
              <tr>
                <td colSpan={14} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No campaigns match the search criteria on this date.
                </td>
              </tr>
            ) : (
              sortedRows.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE).map((r, i) => (
                <tr 
                  key={i} 
                  style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.15s ease' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = ''; }}
                >
                  <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 600, color: '#fff', wordBreak: 'break-word', whiteSpace: 'normal', minWidth: '150px' }}>
                    {r.name}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--green-light)', fontWeight: 700 }}>
                    {r.channel}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--text-dim)' }}>
                    {r.productSegment}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--text-dim)' }}>
                    {r.audienceType}
                  </td>
                  {COLS.filter(c => c.key !== 'campCount').map(c => (
                    <td 
                      key={c.key} 
                      style={{ 
                        ...tdStyle, 
                        fontWeight: sortConfig.key === c.key ? 700 : 400,
                        color: sortConfig.key === c.key ? '#fff' : 'var(--text)'
                      }}
                    >
                      {c.fmt(r[c.key])}
                    </td>
                  ))}
                </tr>
              ))
            )}
            {sortedRows.length > 0 && (
              <tr style={{ background: 'var(--surface)', borderTop: '2px solid var(--border)', fontWeight: 800 }}>
                <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--text)' }}>TOTAL</td>
                <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--text-dim)' }}>—</td>
                <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--text-dim)' }}>—</td>
                <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--text-dim)' }}>—</td>
                {COLS.filter(c => c.key !== 'campCount').map(c => (
                  <td key={c.key} style={{ ...tdStyle, color: 'var(--text)' }}>
                    {c.fmt(total[c.key])}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      {sortedRows.length > ITEMS_PER_PAGE && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', padding: '0 8px' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
            Showing {((page - 1) * ITEMS_PER_PAGE) + 1} to {Math.min(page * ITEMS_PER_PAGE, sortedRows.length)} of {sortedRows.length} campaigns
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button 
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              style={{ background: 'var(--bg2)', border: '1px solid var(--border)', padding: '6px 12px', borderRadius: '6px', color: page === 1 ? 'var(--text-muted)' : '#fff', cursor: page === 1 ? 'not-allowed' : 'pointer', fontSize: '0.75rem' }}
            >
              Previous
            </button>
            <button 
              onClick={() => setPage(p => Math.min(Math.ceil(sortedRows.length / ITEMS_PER_PAGE), p + 1))}
              disabled={page >= Math.ceil(sortedRows.length / ITEMS_PER_PAGE)}
              style={{ background: 'var(--bg2)', border: '1px solid var(--border)', padding: '6px 12px', borderRadius: '6px', color: page >= Math.ceil(sortedRows.length / ITEMS_PER_PAGE) ? 'var(--text-muted)' : '#fff', cursor: page >= Math.ceil(sortedRows.length / ITEMS_PER_PAGE) ? 'not-allowed' : 'pointer', fontSize: '0.75rem' }}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}


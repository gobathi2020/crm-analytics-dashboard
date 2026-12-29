import React, { useState, useMemo, useRef, useEffect } from 'react';
import { BarChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';
import {  format } from 'date-fns';
import { calcMetrics, calcDailyAvg } from '../hooks/useData';
import { CalendarDays, TrendingUp, TrendingDown, Minus, Radio, SlidersHorizontal, Tag, Award, ChevronDown, ChevronUp, BarChart3, Layers, FileText, Copy, Check } from 'lucide-react';
import { Sel, PageFilterBar } from './PageFilterBar';
import { DeltaMetricsTable } from './DeltaMetricsTable';
import { ExportControls } from './ExportControls';

function SortIcon({ col, sortConfig }) {
  if (sortConfig.key !== col) return <span style={{ opacity: 0.3, fontSize: '0.6rem', marginLeft: '3px' }}>▼</span>;
  return <span style={{ color: 'var(--blue-light)', fontSize: '0.6rem', marginLeft: '3px' }}>{sortConfig.direction === 'asc' ? '▲' : '▼'}</span>;
}


const fmtN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtP = v => `${(v || 0).toFixed(2)}%`;
const fmtR = v => `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtC = v => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;

const METRICS = [
  { key: 'campCount',    label: 'Camps',       fmt: fmtN,  isReverse: false },
  { key: 'sent',         label: 'Sent',        fmt: fmtN,  isReverse: false },
  { key: 'delivered',    label: 'Delivered',   fmt: fmtN,  isReverse: false },
  { key: 'clicks',       label: 'Clicks',      fmt: fmtN,  isReverse: false },
  { key: 'orders',       label: 'CRM Orders',  fmt: fmtN,  isReverse: false },
  { key: 'cost',         label: 'Cost',        fmt: fmtC,  isReverse: true  },
  { key: 'deliveryRate', label: 'Del %',       fmt: fmtP,  isReverse: false },
  { key: 'ctr',          label: 'CTR',         fmt: fmtP,  isReverse: false },
  { key: 'cr',           label: 'Conv Rate',   fmt: fmtP,  isReverse: false },
  { key: 'cpc',          label: 'CPC',         fmt: fmtR,  isReverse: true  },
  { key: 'cpo',          label: 'CPO',         fmt: fmtR,  isReverse: true  },
];

const MAIN_METRICS = [
  ...METRICS,
];

const DB_COLS = [
  { key: 'campCount',    label: 'Camps',     fmt: fmtN,  isReverse: false },
  { key: 'sent',         label: 'Sent',       fmt: fmtN,  isReverse: false },
  { key: 'delivered',    label: 'Delivered',  fmt: fmtN,  isReverse: false },
  { key: 'clicks',       label: 'Clicks',     fmt: fmtN,  isReverse: false },
  { key: 'orders',       label: 'Orders',     fmt: fmtN,  isReverse: false },
  { key: 'cost',         label: 'Cost',       fmt: fmtC,  isReverse: true  },
  { key: 'deliveryRate', label: 'Del %',      fmt: fmtP,  isReverse: false },
  { key: 'ctr',          label: 'CTR',        fmt: fmtP,  isReverse: false },
  { key: 'cr',           label: 'Conv Rate',  fmt: fmtP,  isReverse: false },
  { key: 'cpc',          label: 'CPC',        fmt: fmtR,  isReverse: true  },
  { key: 'cpo',          label: 'CPO',        fmt: fmtR,  isReverse: true  },
];

function DailyBreakdown({ rows, label }) {
  const [isOpen, setIsOpen] = useState(true);
  const tableRef = useRef(null);

  const { byDay, avgMetrics, totalMetrics } = useMemo(() => {
    const map = {};
    rows.forEach(r => {
      const d = r.dateMs;
      if (!map[d]) map[d] = { rows: [], label: format(r.Campaign_Start_Date, 'dd MMM yyyy') };
      map[d].rows.push(r);
    });
    const days = Object.entries(map).sort(([a],[b]) => b - a).map(([k, v]) => ({
      key: k, label: v.label, metrics: calcMetrics(v.rows),
    }));
    const n = days.length || 1;
    const avg = {};
    DB_COLS.forEach(c => {
      avg[c.key] = days.reduce((s, d) => s + (d.metrics[c.key] || 0), 0) / n;
    });
    return { byDay: days, avgMetrics: avg, totalMetrics: calcMetrics(rows) };
  }, [rows]);

  if (!rows.length) return null;

  const thDB = { padding: '5px 10px', fontWeight: 800, fontSize: '0.62rem', color: 'var(--text-dim)', borderBottom: '2px solid var(--border)', background: 'var(--surface)', whiteSpace: 'nowrap', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' };
  const tdDB = { padding: '4px 10px', borderBottom: '1px solid var(--border)', fontSize: '0.73rem', textAlign: 'right', whiteSpace: 'nowrap' };

  return (
    <div className="section-card" style={{ padding: '0', overflow: 'hidden', marginTop: '20px' }}>
      <div
        style={{ padding: '14px 20px', fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', cursor: 'pointer', userSelect: 'none', borderBottom: isOpen ? '1px solid var(--border)' : 'none', background: 'var(--surface)' }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <CalendarDays size={16} color="var(--blue-light)" style={{ marginRight: '10px' }} />
        {label || 'Daily Breakdown'} — Daily Breakdown
        <span style={{ marginLeft: 'auto', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
          {byDay.length} days {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </div>

      {isOpen && (
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
            <ExportControls targetRef={tableRef} title="Daily Breakdown" />
          </div>
          <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '900px', background: 'var(--bg2)' }}>
              <thead>
                <tr>
                  <th style={{ ...thDB, textAlign: 'left', width: '130px', position: 'sticky', left: 0, zIndex: 5, background: 'var(--surface)' }}>DATE</th>
                  {DB_COLS.map(c => <th key={c.key} style={thDB}>{c.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {byDay.map(day => (
                  <tr key={day.key} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                    <td style={{ ...tdDB, textAlign: 'left', fontWeight: 800, color: 'var(--blue-light)', position: 'sticky', left: 0, background: 'var(--bg2)', zIndex: 2 }}>{day.label}</td>
                    {DB_COLS.map(c => (
                      <td key={c.key} style={{ ...tdDB, color: 'var(--text)' }}>{c.fmt(day.metrics[c.key] ?? 0)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: 'var(--surface)', borderTop: '2px solid var(--border)' }}>
                  <td style={{ ...tdDB, textAlign: 'left', fontWeight: 900, color: 'var(--blue-light)', position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 2 }}>TOTAL</td>
                  {DB_COLS.map(c => (
                    <td key={c.key} style={{ ...tdDB, fontWeight: 800, color: 'var(--text)' }}>{c.fmt(totalMetrics[c.key] ?? 0)}</td>
                  ))}
                </tr>
                <tr style={{ background: 'rgba(234,179,8,0.08)' }}>
                  <td style={{ ...tdDB, textAlign: 'left', fontWeight: 900, color: 'var(--amber-light)', position: 'sticky', left: 0, background: 'rgba(234,179,8,0.08)', zIndex: 2 }}>DAILY AVG</td>
                  {DB_COLS.map(c => (
                    <td key={c.key} style={{ ...tdDB, fontWeight: 800, color: 'var(--amber-light)' }}>{c.fmt(avgMetrics[c.key] ?? 0)}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function CampaignBreakdown({ rows, label }) {
  const [isOpen, setIsOpen] = useState(true);
  const tableRef = useRef(null);
  const [sortConfig, setSortConfig] = useState({ key: 'orders', direction: 'desc' });
  // Drawing every campaign row (1,700+) made each filter change slow; show them in pages
  const ROWS_PER_PAGE = 50;
  const [rowLimit, setRowLimit] = useState(ROWS_PER_PAGE);
  useEffect(() => { setRowLimit(ROWS_PER_PAGE); }, [rows, sortConfig]);

  const baseCampaignData = useMemo(() => {
    const map = {};
    rows.forEach(r => {
      const cn = r.campaignName || 'Unknown';
      const ch = r.channel || 'Unknown';
      const key = `${cn}||${ch}`;
      if (!map[key]) map[key] = { name: cn, channel: ch, rows: [] };
      map[key].rows.push(r);
    });
    return Object.values(map).map(item => ({
      name: item.name,
      channel: item.channel,
      metrics: calcMetrics(item.rows),
    }));
  }, [rows]);

  const campaignData = useMemo(() => {
    const { key, direction } = sortConfig;
    return [...baseCampaignData].sort((a, b) => {
      let aVal = key === 'name' ? a.name : key === 'channel' ? a.channel : (a.metrics[key] ?? 0);
      let bVal = key === 'name' ? b.name : key === 'channel' ? b.channel : (b.metrics[key] ?? 0);
      if (typeof aVal === 'string') { aVal = aVal.toLowerCase(); bVal = bVal.toLowerCase(); }
      if (aVal < bVal) return direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [baseCampaignData, sortConfig]);

  const requestSort = (key) => {
    setSortConfig(prev => ({ key, direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc' }));
  };


  const totalMetrics = useMemo(() => calcMetrics(rows), [rows]);

  if (!rows.length) return null;

  const thCB = { padding: '5px 6px', fontWeight: 800, fontSize: '0.62rem', color: 'var(--text-dim)', borderBottom: '2px solid var(--border)', background: 'var(--surface)', whiteSpace: 'nowrap', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right', cursor: 'pointer', userSelect: 'none' };
  const tdCB = { padding: '4px 6px', borderBottom: '1px solid var(--border)', fontSize: '0.73rem', textAlign: 'right', whiteSpace: 'nowrap' };

  const channelLabels = {
    'PUSH': 'Push',
    'WHATSAPP': 'WhatsApp',
    'SMS': 'SMS',
    'EMAIL': 'Email',
    'RCS': 'RCS'
  };

  return (
    <div className="section-card" style={{ padding: '0', overflow: 'hidden', marginTop: '20px' }}>
      <div
        style={{ padding: '14px 20px', fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', cursor: 'pointer', userSelect: 'none', borderBottom: isOpen ? '1px solid var(--border)' : 'none', background: 'var(--surface)' }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Radio size={16} color="var(--purple-light)" style={{ marginRight: '10px' }} />
        {label || 'Campaign Breakdown'} — Campaign-wise Performance
        <span style={{ marginLeft: 'auto', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
          {campaignData.length} campaigns {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </div>

      {isOpen && (
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
            <ExportControls targetRef={tableRef} title="Campaign-wise Performance" />
          </div>
          <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '900px', background: 'var(--bg2)' }}>
              <thead>
                <tr>
                  <th onClick={() => requestSort('name')} style={{ ...thCB, textAlign: 'left', minWidth: '350px', position: 'sticky', left: 0, zIndex: 5, background: sortConfig.key === 'name' ? 'rgba(37,99,235,0.12)' : 'var(--surface)', color: sortConfig.key === 'name' ? 'var(--blue-light)' : 'var(--text-dim)' }}>
                    CAMPAIGN NAME <SortIcon sortConfig={sortConfig} col="name" />
                  </th>
                  <th onClick={() => requestSort('channel')} style={{ ...thCB, textAlign: 'left', background: sortConfig.key === 'channel' ? 'rgba(37,99,235,0.12)' : 'var(--surface)', color: sortConfig.key === 'channel' ? 'var(--blue-light)' : 'var(--text-dim)' }}>
                    CHANNEL <SortIcon sortConfig={sortConfig} col="channel" />
                  </th>
                  {DB_COLS.filter(c => c.key !== 'campCount').map(c => (
                    <th key={c.key} onClick={() => requestSort(c.key)}
                      style={{ ...thCB, background: sortConfig.key === c.key ? 'rgba(37,99,235,0.12)' : 'var(--surface)', color: sortConfig.key === c.key ? 'var(--blue-light)' : 'var(--text-dim)' }}>
                      {c.label} <SortIcon sortConfig={sortConfig} col={c.key} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {campaignData.slice(0, rowLimit).map((c, i) => (
                  <tr key={i} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                    <td style={{ ...tdCB, textAlign: 'left', fontWeight: 800, color: '#fff', position: 'sticky', left: 0, background: 'var(--bg2)', zIndex: 2, whiteSpace: 'nowrap', minWidth: '350px' }}>{c.name}</td>
                    <td style={{ ...tdCB, textAlign: 'left', color: 'var(--text-muted)' }}>{channelLabels[c.channel] || c.channel}</td>
                    {DB_COLS.filter(col => col.key !== 'campCount').map(col => (
                      <td key={col.key} style={{ ...tdCB, color: sortConfig.key === col.key ? '#fff' : 'var(--text)', fontWeight: sortConfig.key === col.key ? 700 : 400 }}>{col.fmt(c.metrics[col.key] ?? 0)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: 'var(--surface)', borderTop: '2px solid var(--border)' }}>
                  <td style={{ ...tdCB, textAlign: 'left', fontWeight: 900, color: 'var(--blue-light)', position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 2, minWidth: '350px' }}>TOTAL</td>
                  <td style={{ ...tdCB, textAlign: 'left', color: 'var(--blue-light)', fontWeight: 900 }}>—</td>
                  {DB_COLS.filter(col => col.key !== 'campCount').map(col => (
                    <td key={col.key} style={{ ...tdCB, fontWeight: 800, color: 'var(--text)' }}>{col.fmt(totalMetrics[col.key] ?? 0)}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          {campaignData.length > rowLimit && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', padding: '10px 0 2px', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              <span>Showing {rowLimit.toLocaleString('en-IN')} of {campaignData.length.toLocaleString('en-IN')} campaigns (total row includes all)</span>
              <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: '0.72rem' }} onClick={() => setRowLimit((n) => n + ROWS_PER_PAGE * 4)}>Show {Math.min(ROWS_PER_PAGE * 4, campaignData.length - rowLimit)} more</button>
              <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: '0.72rem' }} onClick={() => setRowLimit(campaignData.length)}>Show all</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const thS = { padding: '4px 8px', textAlign: 'right', fontWeight: 800, fontSize: '0.62rem', color: 'var(--text-dim)', borderBottom: '2px solid var(--border)', background: 'var(--bg2)', whiteSpace: 'normal', textTransform: 'uppercase', letterSpacing: '0.04em', position: 'sticky', top: 0, zIndex: 2, lineHeight: '1.1' };
const tdS = { padding: '4px 8px', textAlign: 'right', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap', fontSize: '0.72rem', color: 'var(--text)' };

// ── Section 1: Metric pivot (rows=metric, cols=weeks) ──
function MetricPivot({ weekMap, allWeeks, targetWeek, metrics = MAIN_METRICS }) {
  const [showDelta, setShowDelta] = useState(false);
  if (!allWeeks.length) return null;
  const targetData = weekMap[targetWeek]?.metrics || {};
  const compWeeks = allWeeks.filter(w => w !== targetWeek);

  const labelS = { padding: '3px 8px', textAlign: 'left', borderBottom: '1px solid var(--border)', fontSize: '0.68rem', color: 'var(--text-dim)', background: 'var(--bg2)', width: '130px', position: 'sticky', left: 0, zIndex: 5, fontWeight: 700 };
  const cellS = { padding: '3px 8px', textAlign: 'center', borderBottom: '1px solid var(--border)', fontSize: '0.75rem' };

  return (
    <div style={{ position: 'relative' }}>
      <button 
        onClick={() => setShowDelta(!showDelta)}
        style={{ position: 'absolute', right: '0', top: '-35px', padding: '3px 10px', fontSize: '0.62rem', borderRadius: '4px', border: '1px solid var(--border)', background: showDelta ? 'var(--blue-dim)' : 'var(--bg2)', color: showDelta ? 'var(--blue-light)' : 'var(--text-muted)', cursor: 'pointer', fontWeight: 700, zIndex: 20 }}
      >
        {showDelta ? 'HIDE VALUES' : 'SHOW VALUES'}
      </button>
      <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <thead>
            <tr style={{ background: 'var(--surface)' }}>
              <th style={{ ...labelS, background: 'transparent', height: '40px' }}>METRIC</th>
              <th style={{ ...cellS, color: 'var(--blue-light)', fontWeight: 800 }}>
                W{targetWeek} (TARGET)
                <div style={{ fontSize: '0.55rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '1px', textTransform: 'uppercase' }}>
                  {weekMap[targetWeek]?.label || ''}
                </div>
              </th>
              {compWeeks.map(w => (
                <th key={w} style={{ ...cellS, color: 'var(--purple-light)', fontWeight: 800, borderLeft: '1px solid var(--border)' }}>
                  W{w}
                  <div style={{ fontSize: '0.55rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '1px', textTransform: 'uppercase' }}>
                    {weekMap[w]?.label || ''}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.map(m => {
              const targetVal = targetData[m.key] ?? 0;
              return (
                <tr key={m.key} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                  <td style={labelS}>{m.label}</td>
                  <td style={{ ...cellS, fontWeight: 500, color: 'var(--blue-light)', fontSize: '0.75rem' }}>{m.fmt(targetVal)}</td>
                  {compWeeks.map(w => {
                    const val = weekMap[w]?.metrics?.[m.key] ?? 0;
                    const d = targetVal - val;
                    const pct = val !== 0 ? (d / Math.abs(val)) * 100 : 0;
                    const isFlat = Math.abs(d) < 0.001;
                    const isGood = isFlat ? null : m.isReverse ? d < 0 : d > 0;
                    const dColor = isFlat ? 'var(--text-dim)' : isGood ? 'var(--green)' : 'var(--red)';
                    const Icon = isFlat ? Minus : isGood ? TrendingUp : TrendingDown;
                    return (
                      <td key={w} style={{ ...cellS, borderLeft: '1px solid var(--border)' }}>
                        <div style={{ fontWeight: 500, color: '#fff' }}>{m.fmt(val)}</div>
                        {!isFlat && (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '2px' }}>
                            <span style={{ fontSize: '0.62rem', color: dColor, fontWeight: 700, display: 'flex', alignItems: 'center', gap: '1px' }}>
                              <Icon size={8} />{pct > 0 ? '+' : ''}{pct.toFixed(1)}%
                            </span>
                            {showDelta && (
                              <span style={{ fontSize: '0.58rem', color: dColor, opacity: 0.75, fontWeight: 600 }}>
                                ({d > 0 ? '+' : ''}{m.fmt(d)})
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Month-on-Month (MoM) Comparison ──
 
// ── Dimension Metric Pivot ──
function DimensionMetricPivot({ weekMap, allWeeks, targetWeek, groupKey, groupValue }) {
  const tableRef = useRef(null);
  if (!allWeeks.length) return null;
  const compWeeks = allWeeks.filter(w => w !== targetWeek);

  const labelS = { padding: '3px 8px', textAlign: 'left', borderBottom: '1px solid var(--border)', fontSize: '0.68rem', color: 'var(--text-dim)', background: 'var(--bg2)', width: '130px', position: 'sticky', left: 0, zIndex: 5, fontWeight: 700 };
  const cellS = { padding: '3px 8px', textAlign: 'center', borderBottom: '1px solid var(--border)', fontSize: '0.75rem', verticalAlign: 'middle' };

  return (
    <div style={{ position: 'relative', marginBottom: '20px' }}>
      <div style={{ marginBottom: '8px', fontSize: '0.9rem', fontWeight: 800, color: 'var(--blue-light)', display: 'flex', justifyContent: 'space-between' }}>
         <span>{groupValue}</span>
         <ExportControls targetRef={tableRef} title={`${groupKey}-${groupValue}-Pivot`} />
      </div>
      <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <thead>
            <tr style={{ background: 'var(--surface)' }}>
              <th style={{ ...labelS, background: 'transparent', height: '40px' }}>METRIC</th>
              <th style={{ ...cellS, color: 'var(--blue-light)', fontWeight: 800 }}>
                W{targetWeek} (TARGET)
                <div style={{ fontSize: '0.55rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '1px', textTransform: 'uppercase' }}>
                  {weekMap[targetWeek]?.label || ''}
                </div>
              </th>
              {compWeeks.map(w => (
                <th key={w} style={{ ...cellS, color: 'var(--purple-light)', fontWeight: 800, borderLeft: '1px solid var(--border)' }}>
                  W{w}
                  <div style={{ fontSize: '0.55rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '1px', textTransform: 'uppercase' }}>
                    {weekMap[w]?.label || ''}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(groupKey === 'productSegment' ? MAIN_METRICS : METRICS).map(m => {
              return (
                <tr key={m.key} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                  <td style={labelS}>{m.label}</td>
                  <td style={{ ...cellS, fontWeight: 500, color: 'var(--blue-light)' }}>
                    {m.fmt(weekMap[targetWeek]?.groupMap?.[groupKey]?.[groupValue]?.[m.key] ?? 0)}
                  </td>
                  {compWeeks.map(w => (
                    <td key={w} style={{ ...cellS, borderLeft: '1px solid var(--border)' }}>
                      <div style={{ fontWeight: 500, color: '#fff' }}>
                        {m.fmt(weekMap[w]?.groupMap?.[groupKey]?.[groupValue]?.[m.key] ?? 0)}
                      </div>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Multi-Dimension Wrapper ──
function DimensionMetricPivotGroup({ weekMap, allWeeks, targetWeek, groupKey, title, icon: Icon }) {
  const [isOpen, setIsOpen] = useState(false);
  const groups = useMemo(() => {
    const all = new Set();
    allWeeks.forEach(w => { 
      const gMap = weekMap[w]?.groupMap?.[groupKey];
      if (gMap) Object.keys(gMap).forEach(k => all.add(k)); 
    });
    return Array.from(all).sort();
  }, [weekMap, allWeeks, groupKey]);

  return (
    <div className="section-card" style={{ padding: '0', overflow: 'hidden', marginBottom: '24px' }}>
      <div
        style={{ padding: '14px 20px', fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', cursor: 'pointer', userSelect: 'none', borderBottom: isOpen ? '1px solid var(--border)' : 'none', background: 'var(--surface)' }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Icon size={16} color="var(--purple-light)" style={{ marginRight: '10px' }} />
        {title} (Detailed Range View)
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.62rem', background: 'var(--blue-dim)', color: 'var(--blue-light)', padding: '2px 8px', borderRadius: '10px', fontWeight: 700 }}>{groups.length} groups</span>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>{isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
        </span>
      </div>
      {isOpen && (
        <div style={{ padding: '20px' }}>
          {!groups.length ? (
             <div style={{ color: 'var(--text-muted)' }}>No data available.</div>
          ) : (
             groups.map(g => (
                <DimensionMetricPivot key={g} weekMap={weekMap} allWeeks={allWeeks} targetWeek={targetWeek} groupKey={groupKey} groupValue={g} />
             ))
          )}
        </div>
      )}
    </div>
  );
}

// ── Segment Comparison for Week by Week ──
function WeekSegmentCompare({ weekMap, targetWeek, allWeeks, combinedSegFilter }) {
  const [isOpen, setIsOpen] = useState(false);
  const [compareWeekState, setCompareWeek] = useState(null);
  const [sortMetric, setSortMetric] = useState('orders');
  const [showDelta, setShowDelta] = useState(false);
  const compWeeks = allWeeks.filter(w => w !== targetWeek);
  const compareWeek = compWeeks.includes(compareWeekState) ? compareWeekState : (compWeeks[0] || null);

  const tSgMap = useMemo(() => weekMap[targetWeek]?.groupMap?.combinedSegment || {}, [weekMap, targetWeek]);
  const cSgMap = useMemo(() => compareWeek ? (weekMap[compareWeek]?.groupMap?.combinedSegment || {}) : {}, [weekMap, compareWeek]);

  const groups = useMemo(() => {
    const all = new Set();
    [targetWeek, compareWeek].filter(Boolean).forEach(w => {
      Object.keys(weekMap[w]?.groupMap?.combinedSegment || {}).forEach(k => all.add(k));
    });
    const list = Array.from(all);
    return list.sort((a, b) => {
      const valA = tSgMap[a]?.[sortMetric] ?? 0;
      const valB = tSgMap[b]?.[sortMetric] ?? 0;
      return valB - valA;
    });
  }, [weekMap, targetWeek, compareWeek, tSgMap, sortMetric]);

  const thSg = { padding: '5px 10px', fontWeight: 800, fontSize: '0.62rem', color: 'var(--text-dim)', borderBottom: '2px solid var(--border)', background: 'var(--surface)', whiteSpace: 'nowrap', textTransform: 'uppercase', textAlign: 'right' };
  const tdSg = { padding: '4px 10px', borderBottom: '1px solid var(--border)', fontSize: '0.73rem', textAlign: 'right', whiteSpace: 'nowrap' };

  return (
    <div className="section-card" style={{ padding: '0', overflow: 'hidden' }}>
      <div style={{ padding: '14px 20px', fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', cursor: 'pointer', userSelect: 'none', borderBottom: isOpen ? '1px solid var(--border)' : 'none', background: 'var(--surface)' }} onClick={() => setIsOpen(!isOpen)}>
        <SlidersHorizontal size={16} color="var(--purple-light)" style={{ marginRight: '10px' }} />
        Segment Comparison (Combined Seg)
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
          {combinedSegFilter?.length > 0 && <span style={{ fontSize: '0.62rem', background: 'var(--blue-dim)', color: 'var(--blue-light)', padding: '2px 8px', borderRadius: '10px', fontWeight: 700 }}>{combinedSegFilter.length} filtered</span>}
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600 }}>{isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
        </span>
      </div>
      {isOpen && (
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 700 }}>COMPARE WITH WEEK:</span>
              {compWeeks.map(w => (
                <button key={w} onClick={() => setCompareWeek(w)} style={{ padding: '4px 12px', fontSize: '0.68rem', fontWeight: 700, borderRadius: '6px', cursor: 'pointer', border: 'none', background: compareWeek === w ? 'var(--blue)' : 'var(--surface2)', color: compareWeek === w ? '#fff' : 'var(--text-muted)' }}>
                  W{w}
                </button>
              ))}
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
            <button 
              onClick={() => setShowDelta(!showDelta)}
              style={{ marginLeft: 'auto', padding: '4px 12px', fontSize: '0.65rem', borderRadius: '6px', border: '1px solid var(--border)', background: showDelta ? 'var(--blue-dim)' : 'var(--bg2)', color: showDelta ? 'var(--blue-light)' : 'var(--text-muted)', cursor: 'pointer', fontWeight: 700 }}
            >
              {showDelta ? 'HIDE VALUES' : 'SHOW VALUES'}
            </button>
          </div>
          {!groups.length ? <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>No segment data available.</div> : (
            <div style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '700px' }}>
                <thead><tr>
                  <th style={{ ...thSg, textAlign: 'left', position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 4, width: '180px' }}>SEGMENT</th>
                  {METRICS.map(c => <th key={c.key} style={{...thSg, color: sortMetric === c.key ? 'var(--amber-light)' : 'var(--text-dim)'}}>{c.label}</th>)}
                </tr></thead>
                <tbody>
                  {groups.map(g => {
                    const tM = tSgMap[g] || {}; const cM = cSgMap[g] || {};
                    return (
                      <tr key={g} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                        <td style={{ ...tdSg, textAlign: 'left', fontWeight: 700, color: 'var(--text)', position: 'sticky', left: 0, background: 'var(--bg2)', zIndex: 2 }}>{g}</td>
                        {METRICS.map(c => {
                          const tv = tM[c.key] ?? 0; const cv = cM[c.key] ?? 0;
                          const d = tv - cv; const pct = cv !== 0 ? (d / Math.abs(cv)) * 100 : 0;
                          const isFlat = Math.abs(d) < 0.001;
                          const dColor = isFlat ? 'var(--text-dim)' : (c.isReverse ? d < 0 : d > 0) ? 'var(--green)' : 'var(--red)';
                          return (
                            <td key={c.key} style={tdSg}>
                              <div style={{ fontWeight: 700, color: 'var(--text)', display: 'flex', justifyContent: 'center' }}>{c.fmt(tv)}</div>
                              {compareWeek && (
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '1px' }}>
                                  <div style={{ fontSize: '0.6rem', color: dColor, fontWeight: 700 }}>{isFlat ? '—' : `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`}</div>
                                  {showDelta && !isFlat && (
                                    <div style={{ fontSize: '0.55rem', color: dColor, opacity: 0.8 }}>({d > 0 ? '+' : ''}{c.fmt(d)})</div>
                                  )}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function buildGroupMap(rows, groupKey) {
  const map = {};
  rows.forEach(d => {
    const rawVal = d[groupKey];
    const k = typeof rawVal === 'string' ? rawVal.trim() : (rawVal || 'Unknown');
    if (!map[k]) map[k] = [];
    map[k].push(d);
  });
  const result = {};
  Object.entries(map).forEach(([k, rs]) => { result[k] = calcMetrics(rs); });
  return result;
}

// ── S8 Delta Analysis Wrapper ──
function DeltaAnalysisSection({ weekMap, allWeeks, targetWeek, isJourneyView = false }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const compWeeks = allWeeks.filter(w => w !== targetWeek);
  const [compareWeekState, setCompareWeek] = React.useState(null);
  const compareWeek = compWeeks.includes(compareWeekState) ? compareWeekState : (compWeeks.length > 0 ? compWeeks[compWeeks.length - 1] : (targetWeek - 1));
  
  const currRows = weekMap[targetWeek]?.rawRows || [];
  const prevRows = weekMap[compareWeek]?.rawRows || [];
  if (!currRows.length) return null;

  const secTitle = { fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' };

  return (
    <div className="section-card" style={{ padding: '22px 24px' }}>
      <div style={{ ...secTitle, justifyContent: 'space-between', cursor: 'pointer', marginBottom: isOpen ? '16px' : '0' }} onClick={() => setIsOpen(!isOpen)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <TrendingUp size={17} color="var(--blue-light)" /> Delta Analysis 
          <span className="section-badge">W{targetWeek} vs W{compareWeek}</span>
          <span style={{ fontSize: '0.7rem', color: 'var(--blue)', background: 'rgba(59,130,246,0.1)', padding: '2px 6px', borderRadius: '4px' }}>
            {isOpen ? 'Hide' : 'Show'}
          </span>
        </div>
        {isOpen && compWeeks.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={e => e.stopPropagation()}>
            <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 700 }}>COMPARE WITH:</span>
            {compWeeks.map(w => (
              <button key={w} onClick={() => setCompareWeek(w)} style={{
                padding: '4px 12px', fontSize: '0.68rem', fontWeight: 700, borderRadius: '6px',
                cursor: 'pointer', border: 'none',
                background: compareWeek === w ? 'var(--blue)' : 'var(--surface2)',
                color: compareWeek === w ? '#fff' : 'var(--text-muted)',
              }}>W{w}</button>
            ))}
          </div>
        )}
      </div>
      {isOpen && (
        isJourneyView ? (
          <>
            <DeltaMetricsTable currData={currRows} prevData={prevRows} groupKey="journeyName" title="Journey" sectionLabel="By Journey Name" />
            <div style={{ marginTop: '20px' }} />
            <DeltaMetricsTable currData={currRows} prevData={prevRows} groupKey="channel" title="Channel" sectionLabel="By Channel" />
            <div style={{ marginTop: '20px' }} />
            <DeltaMetricsTable currData={currRows} prevData={prevRows} groupKey="productSegment" title="Product" sectionLabel="By Product Line" />
          </>
        ) : (
          <>
            <DeltaMetricsTable currData={currRows} prevData={prevRows} groupKey="channel" title="Channel" sectionLabel="By Channel" />
            <div style={{ marginTop: '20px' }} />
            <DeltaMetricsTable currData={currRows} prevData={prevRows} groupKey="productSegment" title="Product" sectionLabel="By Product Line" />
            <div style={{ marginTop: '20px' }} />
            <DeltaMetricsTable currData={currRows} prevData={prevRows} groupKey="audienceType" title="Audience" sectionLabel="By Audience" />
          </>
        )
      )}
    </div>
  );
}

// ── Top & Bottom Campaigns ──
function TopBottomCampaigns({ campaigns, sortMetric }) {
  const isReverse = sortMetric === 'cpo';
  const sorted = useMemo(() => {
    const valid = campaigns.filter(c => c.sent > 0);
    return [...valid].sort((a, b) => isReverse ? (a[sortMetric] - b[sortMetric]) : (b[sortMetric] - a[sortMetric]));
  }, [campaigns, sortMetric, isReverse]);

  const top10 = sorted.slice(0, 10);
  const bot10 = sorted.slice(-10).reverse();

  const renderTable = (list, label, color) => (
    <div style={{ marginBottom: '16px' }}>
      <div style={{ fontSize: '0.72rem', fontWeight: 800, color, marginBottom: '8px', textTransform: 'uppercase' }}>{label}</div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>
            <th style={{ ...thS, textAlign: 'left', width: 'auto' }}>Campaign</th>
            {METRICS.map(m => <th key={m.key} style={{ ...thS, fontWeight: sortMetric === m.key ? 900 : 700, color: sortMetric === m.key ? 'var(--blue-light)' : 'var(--text-dim)' }}>{m.label}</th>)}
          </tr></thead>
          <tbody>
            {list.map((c, i) => (
              <tr key={i} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                <td style={{ ...tdS, textAlign: 'left', fontWeight: 600, whiteSpace: 'nowrap' }} title={c.name}>{c.name}</td>
                {METRICS.map(m => <td key={m.key} style={{ ...tdS, fontWeight: sortMetric === m.key ? 800 : 500, color: sortMetric === m.key ? 'var(--blue-light)' : 'var(--text)' }}>{m.fmt(c[m.key])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <>
      {renderTable(top10, `🏆 Top 10 by ${sortMetric.toUpperCase()}`, '#22c55e')}
      {renderTable(bot10, `⚠️ Bottom 10 by ${sortMetric.toUpperCase()}`, '#ef4444')}
    </>
  );
}

// ── Custom Tables for Week-over-Week Executive Dashboard ──
const TABLE1_METRICS = [
  { key: 'orders', label: 'CRM Orders', fmt: fmtN, isReverse: false },
  { key: 'clicks', label: 'Clicks', fmt: fmtN, isReverse: false },
  { key: 'delivered', label: 'Delivered', fmt: fmtN, isReverse: false },
  { key: 'sent', label: 'Sent', fmt: fmtN, isReverse: false },
  { key: 'cost', label: 'Cost', fmt: fmtC, isReverse: true },
  { key: 'cpo', label: 'CPO', fmt: v => `₹${(v || 0).toFixed(2)}`, isReverse: true },
  { key: 'orderSent', label: 'Order / Sent', fmt: v => `${(v || 0).toFixed(2)}%`, isPct: true, isReverse: false },
  { key: 'cr', label: 'CR (Orders / Clicks)', fmt: fmtP, isPct: true, isReverse: false },
  { key: 'ctr', label: 'CTR (Clicks / Delivered)', fmt: fmtP, isPct: true, isReverse: false },
  { key: 'dr', label: 'DR (Delivered / Sent)', fmt: fmtP, isPct: true, isReverse: false },
];

function getTable1Data(metrics) {
  const safeOrders = Math.min(metrics.orders, metrics.clicks || metrics.orders);
  return {
    orders: metrics.orders,
    clicks: metrics.clicks,
    delivered: metrics.delivered,
    sent: metrics.sent,
    cost: metrics.cost,
    cpo: metrics.cpo,
    orderSent: metrics.sent ? (safeOrders / metrics.sent) * 100 : 0,
    cr: metrics.cr,
    ctr: metrics.ctr,
    dr: metrics.deliveryRate,
  };
}

function WeekMasterWoWTable({ targetWeek, compWeek, targetMetrics, compareMetrics, targetYear, compareYear }) {
  const tableRef = useRef(null);
  const tData = getTable1Data(targetMetrics);
  const cData = getTable1Data(compareMetrics);

  const tHeader = targetWeek > 100000 ? String(targetWeek) : `${targetYear}${String(targetWeek).padStart(2, '0')}`;
  const cHeader = compWeek > 100000 ? String(compWeek) : `${compareYear}${String(compWeek).padStart(2, '0')}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#c084fc', display: 'flex', alignItems: 'center', gap: '6px' }}>
          📊 1. Week-over-Week Master Performance Table
        </div>
        <ExportControls targetRef={tableRef} title={`WoW-Master-Performance-W${targetWeek}`} />
      </div>

      <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--surface)' }}>
              <th style={{ padding: '8px 12px', textAlign: 'left', background: 'rgba(168, 85, 247, 0.15)', color: '#d8b4fe', fontWeight: 800, fontSize: '0.72rem', width: '200px' }}>VALUES</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', background: 'rgba(76, 29, 149, 0.4)', color: '#c084fc', fontWeight: 800, fontSize: '0.72rem' }}>{tHeader}</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', background: 'rgba(76, 29, 149, 0.2)', color: '#a78bfa', fontWeight: 800, fontSize: '0.72rem' }}>{cHeader}</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--text-dim)', fontWeight: 800, fontSize: '0.72rem' }}>DELTA (ABSOLUTE)</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--text-dim)', fontWeight: 800, fontSize: '0.72rem' }}>DELTA (PERCENTAGE)</th>
            </tr>
          </thead>
          <tbody>
            {TABLE1_METRICS.map(m => {
              if (m.isBlank) {
                return (
                  <tr key={m.key} style={{ height: '32px', background: 'rgba(255,255,255,0.01)' }}>
                    <td style={{ padding: '6px 12px', textAlign: 'left', background: 'rgba(168, 85, 247, 0.08)', fontWeight: 800, fontSize: '0.72rem', color: '#c084fc', borderRight: '1px solid var(--border)' }}>{m.label}</td>
                    <td style={{ padding: '6px 12px' }}></td>
                    <td style={{ padding: '6px 12px' }}></td>
                    <td style={{ padding: '6px 12px' }}></td>
                    <td style={{ padding: '6px 12px' }}></td>
                  </tr>
                );
              }

              const tv = tData[m.key] ?? 0;
              const cv = cData[m.key] ?? 0;
              const absD = tv - cv;
              const pctD = cv !== 0 ? (absD / Math.abs(cv)) * 100 : 0;
              const isFlat = Math.abs(absD) < 0.001;
              const isGood = isFlat ? null : m.isReverse ? absD < 0 : absD > 0;
              const color = isFlat ? 'var(--text-dim)' : isGood ? '#34d399' : '#f87171';

              let absStr = m.fmt(absD);
              if (m.isPct) {
                absStr = `${absD > 0 ? '+' : ''}${absD.toFixed(2)}%`;
              } else if (absD > 0) {
                absStr = `+${absStr}`;
              }

              return (
                <tr key={m.key} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '6px 12px', textAlign: 'left', background: 'rgba(168, 85, 247, 0.05)', fontWeight: 700, fontSize: '0.72rem', color: '#e9d5ff', borderRight: '1px solid var(--border)' }}>{m.label}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 600, color: 'var(--blue-light)', fontSize: '0.75rem' }}>{m.fmt(tv)}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', color: 'var(--text-muted)', fontSize: '0.75rem' }}>{m.fmt(cv)}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', color, fontWeight: 600, fontSize: '0.75rem' }}>{isFlat ? '—' : absStr}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', color, fontWeight: 700, fontSize: '0.75rem' }}>
                    {isFlat ? '—' : `${pctD > 0 ? '+' : ''}${pctD.toFixed(2)}%`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function buildProductMarketingPivot(rows) {
  const prodMap = {};
  rows.forEach(d => {
    const prod = d.productSegment || 'Unknown';
    const mktg = d.marketingType || 'Unknown';
    
    if (!prodMap[prod]) {
      prodMap[prod] = {
        rows: [],
        mktgMap: {}
      };
    }
    prodMap[prod].rows.push(d);
    
    if (!prodMap[prod].mktgMap[mktg]) {
      prodMap[prod].mktgMap[mktg] = [];
    }
    prodMap[prod].mktgMap[mktg].push(d);
  });
  
  const result = {};
  Object.entries(prodMap).forEach(([prod, data]) => {
    const mktgMetrics = {};
    Object.entries(data.mktgMap).forEach(([mktg, mRows]) => {
      mktgMetrics[mktg] = calcMetrics(mRows);
    });
    result[prod] = {
      metrics: calcMetrics(data.rows),
      mktgMetrics
    };
  });
  return result;
}

function WeekProductMarketingPivotTable({ targetRows, compareRows, targetWeek, compWeek }) {
  const tableRef = useRef(null);
  const targetPivot = useMemo(() => buildProductMarketingPivot(targetRows), [targetRows]);
  const comparePivot = useMemo(() => buildProductMarketingPivot(compareRows), [compareRows]);

  const allProds = useMemo(() => {
    const s = new Set([...Object.keys(targetPivot), ...Object.keys(comparePivot)]);
    return Array.from(s).sort();
  }, [targetPivot, comparePivot]);

  const targetHeader = `W${targetWeek}`;
  const compareHeader = `W${compWeek}`;

  const fCPO = v => v > 0 ? v.toFixed(2) : '—';
  const fCPC = v => v > 0 ? v.toFixed(2) : '—';
  const fOrd = v => v > 0 ? v.toLocaleString('en-IN') : '—';

  const targetGrand = calcMetrics(targetRows);
  const compareGrand = calcMetrics(compareRows);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#a78bfa', display: 'flex', alignItems: 'center', gap: '6px' }}>
          🎯 2. Product Line × Marketing Type Two-Level Pivot Table
        </div>
        <ExportControls targetRef={tableRef} title={`WoW-Product-Marketing-Pivot-W${targetWeek}`} />
      </div>

      <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
              <th rowSpan={2} style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 850, fontSize: '0.7rem', color: 'var(--text-dim)', verticalAlign: 'middle', borderRight: '1px solid var(--border)', width: '200px' }}>ROW LABELS</th>
              <th colSpan={2} style={{ padding: '6px 12px', textAlign: 'center', fontWeight: 800, fontSize: '0.7rem', color: 'var(--blue-light)', borderRight: '1px solid var(--border)' }}>CPO</th>
              <th colSpan={2} style={{ padding: '6px 12px', textAlign: 'center', fontWeight: 800, fontSize: '0.7rem', color: 'var(--purple-light)', borderRight: '1px solid var(--border)' }}>CPC</th>
              <th colSpan={2} style={{ padding: '6px 12px', textAlign: 'center', fontWeight: 800, fontSize: '0.7rem', color: 'var(--amber-light)' }}>ORDERS</th>
            </tr>
            <tr style={{ background: 'var(--surface)' }}>
              <th style={{ padding: '4px 8px', textAlign: 'right', fontSize: '0.62rem', color: '#fff', borderRight: '1px solid rgba(255,255,255,0.05)' }}>{targetHeader}</th>
              <th style={{ padding: '4px 8px', textAlign: 'right', fontSize: '0.62rem', color: 'var(--text-muted)', borderRight: '1px solid var(--border)' }}>{compareHeader}</th>
              <th style={{ padding: '4px 8px', textAlign: 'right', fontSize: '0.62rem', color: '#fff', borderRight: '1px solid rgba(255,255,255,0.05)' }}>{targetHeader}</th>
              <th style={{ padding: '4px 8px', textAlign: 'right', fontSize: '0.62rem', color: 'var(--text-muted)', borderRight: '1px solid var(--border)' }}>{compareHeader}</th>
              <th style={{ padding: '4px 8px', textAlign: 'right', fontSize: '0.62rem', color: '#fff', borderRight: '1px solid rgba(255,255,255,0.05)' }}>{targetHeader}</th>
              <th style={{ padding: '4px 8px', textAlign: 'right', fontSize: '0.62rem', color: 'var(--text-muted)' }}>{compareHeader}</th>
            </tr>
          </thead>
          <tbody>
            {allProds.map(prod => {
              const tProd = targetPivot[prod] || { metrics: {}, mktgMetrics: {} };
              const cProd = comparePivot[prod] || { metrics: {}, mktgMetrics: {} };

              const allMktg = Array.from(new Set([
                ...Object.keys(tProd.mktgMetrics),
                ...Object.keys(cProd.mktgMetrics)
              ])).sort();

              return (
                <React.Fragment key={prod}>
                  <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '6px 12px', textAlign: 'left', fontWeight: 800, fontSize: '0.72rem', color: '#fff', borderRight: '1px solid var(--border)' }}>
                      {prod}
                    </td>
                    <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)', borderRight: '1px solid rgba(255,255,255,0.05)', fontSize: '0.72rem' }}>
                      {fCPO(tProd.metrics.cpo)}
                    </td>
                    <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 600, color: 'var(--text-dim)', borderRight: '1px solid var(--border)', fontSize: '0.72rem' }}>
                      {fCPO(cProd.metrics.cpo)}
                    </td>
                    <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)', borderRight: '1px solid rgba(255,255,255,0.05)', fontSize: '0.72rem' }}>
                      {fCPC(tProd.metrics.cpc)}
                    </td>
                    <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 600, color: 'var(--text-dim)', borderRight: '1px solid var(--border)', fontSize: '0.72rem' }}>
                      {fCPC(cProd.metrics.cpc)}
                    </td>
                    <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 700, color: 'var(--amber-light)', borderRight: '1px solid rgba(255,255,255,0.05)', fontSize: '0.72rem' }}>
                      {fOrd(tProd.metrics.orders)}
                    </td>
                    <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 600, color: 'var(--text-dim)', fontSize: '0.72rem' }}>
                      {fOrd(cProd.metrics.orders)}
                    </td>
                  </tr>

                  {allMktg.map(mktg => {
                    const tM = tProd.mktgMetrics[mktg] || {};
                    const cM = cProd.mktgMetrics[mktg] || {};

                    return (
                      <tr key={`${prod}-${mktg}`} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding: '5px 12px 5px 24px', textAlign: 'left', fontSize: '0.7rem', color: 'var(--text-muted)', borderRight: '1px solid var(--border)' }}>
                          {mktg}
                        </td>
                        <td style={{ padding: '5px 12px', textAlign: 'right', color: 'var(--text)', borderRight: '1px solid rgba(255,255,255,0.05)', fontSize: '0.7rem' }}>
                          {fCPO(tM.cpo)}
                        </td>
                        <td style={{ padding: '5px 12px', textAlign: 'right', color: 'var(--text-dim)', borderRight: '1px solid var(--border)', fontSize: '0.7rem' }}>
                          {fCPO(cM.cpo)}
                        </td>
                        <td style={{ padding: '5px 12px', textAlign: 'right', color: 'var(--text)', borderRight: '1px solid rgba(255,255,255,0.05)', fontSize: '0.7rem' }}>
                          {fCPC(tM.cpc)}
                        </td>
                        <td style={{ padding: '5px 12px', textAlign: 'right', color: 'var(--text-dim)', borderRight: '1px solid var(--border)', fontSize: '0.7rem' }}>
                          {fCPC(cM.cpc)}
                        </td>
                        <td style={{ padding: '5px 12px', textAlign: 'right', color: 'var(--text)', borderRight: '1px solid rgba(255,255,255,0.05)', fontSize: '0.7rem' }}>
                          {fOrd(tM.orders)}
                        </td>
                        <td style={{ padding: '5px 12px', textAlign: 'right', color: 'var(--text-dim)', fontSize: '0.7rem' }}>
                          {fOrd(cM.orders)}
                        </td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              );
            })}

            <tr style={{ background: 'rgba(37, 99, 235, 0.1)', borderTop: '2px solid var(--blue)', fontWeight: 800 }}>
              <td style={{ padding: '8px 12px', textAlign: 'left', fontSize: '0.72rem', color: '#fff', borderRight: '1px solid var(--border)' }}>Grand Total</td>
              <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--blue-light)', borderRight: '1px solid rgba(255,255,255,0.05)', fontSize: '0.72rem' }}>
                {fCPO(targetGrand.cpo)}
              </td>
              <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--text-dim)', borderRight: '1px solid var(--border)', fontSize: '0.72rem' }}>
                {fCPO(compareGrand.cpo)}
              </td>
              <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--purple-light)', borderRight: '1px solid rgba(255,255,255,0.05)', fontSize: '0.72rem' }}>
                {fCPC(targetGrand.cpc)}
              </td>
              <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--text-dim)', borderRight: '1px solid var(--border)', fontSize: '0.72rem' }}>
                {fCPC(compareGrand.cpc)}
              </td>
              <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--amber-light)', borderRight: '1px solid rgba(255,255,255,0.05)', fontSize: '0.72rem' }}>
                {fOrd(targetGrand.orders)}
              </td>
              <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--text-dim)', fontSize: '0.72rem' }}>
                {fOrd(compareGrand.orders)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function WeekChannelPerformanceTable({ targetRows, targetWeek }) {
  const tableRef = useRef(null);
  const chanMap = useMemo(() => {
    const map = {};
    targetRows.forEach(d => {
      const ch = d.channel || 'Unknown';
      if (!map[ch]) map[ch] = [];
      map[ch].push(d);
    });
    const res = {};
    Object.entries(map).forEach(([ch, rs]) => {
      res[ch] = calcMetrics(rs);
    });
    return res;
  }, [targetRows]);

  const allChannels = useMemo(() => {
    const list = ['PNS', 'PS', 'S', 'RCS', 'W', 'E', 'INAPP'];
    const present = Object.keys(chanMap);
    present.forEach(ch => {
      if (!list.includes(ch)) list.push(ch);
    });
    return list.filter(ch => present.includes(ch) || chanMap[ch]);
  }, [chanMap]);

  const grandTotal = calcMetrics(targetRows);

  const fN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
  const fP = v => `${(v || 0).toFixed(2)}%`;
  const fCPO = v => v > 0 ? v.toFixed(2) : '0.00';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#ffb74d', display: 'flex', alignItems: 'center', gap: '6px' }}>
          ⚡ 3. Channel/Mode Performance Breakdown (W{targetWeek})
        </div>
        <ExportControls targetRef={tableRef} title={`Channel-Performance-W${targetWeek}`} />
      </div>

      <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--surface)', borderBottom: '2px solid var(--border)' }}>
              <th style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-dim)' }}>MODE</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-dim)' }}>COST</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-dim)' }}>SENT</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-dim)' }}>DELIVERED</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-dim)' }}>CLICKS</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, fontSize: '0.7rem', color: 'var(--amber-light)', background: 'rgba(249, 115, 22, 0.08)' }}>ORDERS</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-dim)' }}>CTR</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-dim)' }}>CR</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, fontSize: '0.7rem', color: 'var(--text-dim)' }}>CPO</th>
            </tr>
          </thead>
          <tbody>
            {allChannels.map(ch => {
              const m = chanMap[ch] || { cost: 0, sent: 0, delivered: 0, clicks: 0, orders: 0, ctr: 0, cr: 0, cpo: 0 };
              return (
                <tr key={ch} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '6px 12px', textAlign: 'left', fontWeight: 700, fontSize: '0.72rem', color: '#fff' }}>{ch}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontSize: '0.72rem', color: 'var(--text)' }}>{fN(m.cost)}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontSize: '0.72rem', color: 'var(--text)' }}>{fN(m.sent)}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontSize: '0.72rem', color: 'var(--text)' }}>{fN(m.delivered)}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontSize: '0.72rem', color: 'var(--text)' }}>{fN(m.clicks)}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 700, fontSize: '0.75rem', color: '#ff9800', background: 'rgba(249, 115, 22, 0.05)' }}>{fN(m.orders)}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontSize: '0.72rem', color: 'var(--text)' }}>{fP(m.ctr)}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontSize: '0.72rem', color: 'var(--text)' }}>{fP(m.cr)}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontSize: '0.72rem', color: 'var(--text)' }}>{fCPO(m.cpo)}</td>
                </tr>
              );
            })}
            <tr style={{ background: 'rgba(37, 99, 235, 0.1)', borderTop: '2px solid var(--blue)', fontWeight: 800 }}>
              <td style={{ padding: '8px 12px', textAlign: 'left', fontSize: '0.72rem', color: '#fff' }}>Grand Total / कुल योग</td>
              <td style={{ padding: '8px 12px', textAlign: 'right', fontSize: '0.72rem', color: '#fff' }}>{fN(grandTotal.cost)}</td>
              <td style={{ padding: '8px 12px', textAlign: 'right', fontSize: '0.72rem', color: '#fff' }}>{fN(grandTotal.sent)}</td>
              <td style={{ padding: '8px 12px', textAlign: 'right', fontSize: '0.72rem', color: '#fff' }}>{fN(grandTotal.delivered)}</td>
              <td style={{ padding: '8px 12px', textAlign: 'right', fontSize: '0.72rem', color: '#fff' }}>{fN(grandTotal.clicks)}</td>
              <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, fontSize: '0.75rem', color: '#ff9800', background: 'rgba(249, 115, 22, 0.1)' }}>{fN(grandTotal.orders)}</td>
              <td style={{ padding: '8px 12px', textAlign: 'right', fontSize: '0.72rem', color: '#fff' }}>{fP(grandTotal.ctr)}</td>
              <td style={{ padding: '8px 12px', textAlign: 'right', fontSize: '0.72rem', color: '#fff' }}>{fP(grandTotal.cr)}</td>
              <td style={{ padding: '8px 12px', textAlign: 'right', fontSize: '0.72rem', color: '#fff' }}>{fCPO(grandTotal.cpo)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

const WEEKLY_CHART_METRICS = [
  { key: 'sent', label: 'Sent', fmt: fmtN, isReverse: false },
  { key: 'delivered', label: 'Delivered', fmt: fmtN, isReverse: false },
  { key: 'clicks', label: 'Clicks', fmt: fmtN, isReverse: false },
  { key: 'orders', label: 'CRM Orders', fmt: fmtN, isReverse: false },
  { key: 'cost', label: 'Cost', fmt: fmtC, isReverse: true },
  { key: 'ctr', label: 'CTR', fmt: fmtP, isReverse: false },
  { key: 'cr', label: 'CR (CVR)', fmt: fmtP, isReverse: false },
  { key: 'cpc', label: 'CPC', fmt: v => `₹${(v || 0).toFixed(2)}`, isReverse: true },
  { key: 'cpo', label: 'CPO', fmt: v => `₹${(v || 0).toFixed(2)}`, isReverse: true },
];

function ProductLineContributionWeekly({ weekMap, allWeeks, targetWeek }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeMetric, setActiveMetric] = useState('orders');
  const tableRef = useRef(null);

  const productLines = useMemo(() => {
    const s = new Set();
    allWeeks.forEach(w => {
      const gMap = weekMap[w]?.groupMap?.productSegment || {};
      Object.keys(gMap).forEach(p => {
        if (p && p !== 'Unknown') s.add(p);
      });
    });
    return Array.from(s).sort();
  }, [allWeeks, weekMap]);

  const metricConfig = WEEKLY_CHART_METRICS.find(m => m.key === activeMetric) || WEEKLY_CHART_METRICS[3]; // default orders

  const chartData = useMemo(() => {
    return productLines.map(prod => {
      const displayName = prod;
const row = { name: displayName };
      allWeeks.forEach(w => {
        const m = weekMap[w]?.groupMap?.productSegment?.[prod];
        let val = 0;
        if (m) {
          if (activeMetric === 'cr') val = m.cr || 0;
          else if (activeMetric === 'ctr') val = m.ctr || 0;
          else if (activeMetric === 'dr') val = m.deliveryRate || 0;
          else val = m[activeMetric] || 0;
        }
        row[`W${w}`] = val;
      });
      return row;
    });
  }, [productLines, allWeeks, weekMap, activeMetric]);

  
  const thSg = { padding: '5px 10px', fontWeight: 800, fontSize: '0.62rem', color: 'var(--text-dim)', borderBottom: '2px solid var(--border)', background: 'var(--surface)', whiteSpace: 'nowrap', textTransform: 'uppercase', textAlign: 'right' };
  const tdSg = { padding: '6px 10px', borderBottom: '1px solid var(--border)', fontSize: '0.73rem', textAlign: 'right', whiteSpace: 'nowrap' };

  const colors = ['#3b82f6', '#a855f7', '#fb923c', '#a3e635', '#ec4899', '#06b6d4', '#fb7185', '#38bdf8'];

  return (
    <div className="section-card" style={{ padding: '0', overflow: 'hidden', marginBottom: '24px' }}>
      <div
        style={{ padding: '14px 20px', fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', cursor: 'pointer', userSelect: 'none', borderBottom: isOpen ? '1px solid var(--border)' : 'none', background: 'var(--surface)' }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <BarChart3 size={16} color="var(--purple-light)" style={{ marginRight: '10px' }} />
        Product Line Contribution (Weekly Comparison)
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>{isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
        </span>
      </div>

      {isOpen && (
        <div style={{ padding: '22px 24px' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
            <ExportControls targetRef={tableRef} title={`Product-Line-Contribution-Weekly-${activeMetric}`} />
          </div>

          {/* Metric selection pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '20px', background: 'rgba(10,15,28,0.5)', padding: '4px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
            {WEEKLY_CHART_METRICS.map(m => {
              const active = activeMetric === m.key;
              return (
                <button
                  key={m.key}
                  onClick={() => setActiveMetric(m.key)}
                  style={{
                    padding: '5px 10px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    borderRadius: '6px',
                    border: 'none',
                    cursor: 'pointer',
                    background: active ? 'var(--blue)' : 'transparent',
                    color: active ? '#fff' : 'var(--text-muted)',
                    transition: 'all 0.15s'
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Recharts Bar Chart */}
          <div style={{ width: '100%', height: '280px', marginBottom: '24px', background: 'rgba(10,15,28,0.2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                <YAxis stroke="var(--text-dim)" fontSize={10} tickLine={false} tickFormatter={v => metricConfig.fmt(v).replace('₹', '')} />
                <Tooltip
                  contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                  labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.74rem' }}
                  itemStyle={{ fontSize: '0.72rem' }}
                  formatter={(val, name) => [metricConfig.fmt(val), name]}
                />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                {allWeeks.map((w, idx) => (
                  <Bar isAnimationActive={false}
                    key={w}
                    dataKey={`W${w}`}
                    name={w === targetWeek ? `Target W${w}` : `W${w}`}
                    fill={colors[idx % colors.length]}
                    radius={[4, 4, 0, 0]}
                    barSize={Math.max(8, 32 / allWeeks.length)}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Detailed performance comparison table */}
          <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ ...thSg, textAlign: 'left', background: 'var(--surface)' }}>Product Line</th>
                  {allWeeks.map(w => (
                    <th key={w} style={thSg}>{w === targetWeek ? `Target W${w}` : `W${w}`}</th>
                  ))}
                  {allWeeks.length > 1 && (
                    <th style={{ ...thSg, color: 'var(--amber-light)' }}>MoM Δ%</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {chartData.map(row => {
                  const targetLabel = `W${targetWeek}`;
                  const compareWeekLabel = allWeeks.length > 1 ? `W${allWeeks[1]}` : null;
                  const targetVal = row[targetLabel] || 0;
                  const compareVal = compareWeekLabel ? (row[compareWeekLabel] || 0) : 0;
                  const wowDiff = targetVal - compareVal;
                  const wowPct = compareVal !== 0 ? (wowDiff / Math.abs(compareVal)) * 100 : 0;
                  const isFlat = Math.abs(wowDiff) < 0.001;
                  const isGood = isFlat ? null : metricConfig.isReverse ? wowDiff < 0 : wowDiff > 0;
                  const dColor = isFlat ? 'var(--text-dim)' : isGood ? '#34d399' : '#f87171';

                  return (
                    <tr key={row.name} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <td style={{ ...tdSg, textAlign: 'left', fontWeight: 800, color: '#fff' }}>{row.name}</td>
                      {allWeeks.map(w => (
                        <td key={w} style={{ ...tdSg, fontWeight: w === targetWeek ? 700 : 500, color: w === targetWeek ? 'var(--blue-light)' : 'var(--text)' }}>
                          {metricConfig.fmt(row[`W${w}`] || 0)}
                        </td>
                      ))}
                      {allWeeks.length > 1 && (
                        <td style={{ ...tdSg, fontWeight: 700, color: dColor }}>
                          {isFlat ? '—' : `${wowPct > 0 ? '+' : ''}${wowPct.toFixed(1)}%`}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Component ──
export function WeekComparePage({ f, isMasterView = false, hideFilterBar = false, isJourneyView = false }) {
  const { filteredData, rawData } = f;
  const [targetWeekState, setTargetWeek] = useState(null);
  const [compareWeeksState, setCompareWeeks] = useState(null);
  const [expandedWeeks, setExpandedWeeks] = useState([]);
  const [campSortMetric, setCampSortMetric] = useState('orders');
  const [showEmailReport, setShowEmailReport] = useState(false);
  const [copyStatus, setCopyStatus] = useState('idle');
  const [showWoWDashboard, setShowWoWDashboard] = useState(false);

  const uniqueWeeks = useMemo(() =>
    Array.from(new Set(filteredData.map(d => d.week))).filter(w => w != null).sort((a, b) => b - a),
    [filteredData]
  );

  const targetWeek = targetWeekState !== null && uniqueWeeks.includes(targetWeekState) 
    ? targetWeekState 
    : (uniqueWeeks.length > 1 ? uniqueWeeks[1] : uniqueWeeks[0] || null);

  const defaultCompareWeeks = useMemo(() => {
    if (targetWeek == null) return [];
    const list = [];
    for (let i = 1; i <= 7; i++) {
      const w = targetWeek - i;
      if (uniqueWeeks.includes(w)) {
        list.push(w);
      }
    }
    return list;
  }, [targetWeek, uniqueWeeks]);

  const compareWeeks = compareWeeksState !== null ? compareWeeksState : defaultCompareWeeks;

  // allWeeks = target + any selected comparison weeks
  const allWeeks = useMemo(() => {
    const ws = [targetWeek, ...compareWeeks].filter(w => w != null);
    return Array.from(ws).sort((a, b) => b - a);
  }, [targetWeek, compareWeeks]);

  const compWeek = useMemo(() => {
    const compWeeks = allWeeks.filter(w => w !== targetWeek);
    return compWeeks.length > 0 ? compWeeks[0] : (targetWeek != null ? targetWeek - 1 : null);
  }, [allWeeks, targetWeek]);

  // Build data map per week
  const weekMap = useMemo(() => {
    const map = {};
    const allUsedWeeks = [...allWeeks, targetWeek != null ? targetWeek - 1 : null].filter(Boolean);
    const dataPool = rawData && rawData.length > 0 ? rawData : filteredData;
    const maxWeekInDb = dataPool && dataPool.length > 0 ? Math.max(...dataPool.map(d => d.week || 0)) : null;
    const isTargetWeekPartial = targetWeek === maxWeekInDb;

    const targetRowsRawUnfiltered = dataPool.filter(d => d.week === targetWeek);
    const targetDays = new Set(targetRowsRawUnfiltered.map(d => d.Campaign_Start_Date.getDay()));

    Array.from(new Set(allUsedWeeks)).forEach(w => {
      let rows = filteredData.filter(d => d.week === w);
      
      // Comparison logic: Only include same days of week as the target week if the target week is partial/incomplete
      if (w !== targetWeek && isTargetWeekPartial && targetDays.size > 0 && targetDays.size < 7) {
        rows = rows.filter(d => targetDays.has(d.Campaign_Start_Date.getDay()));
      }

      const groupMap = {
        channel: buildGroupMap(rows, 'channel'),
        audienceType: buildGroupMap(rows, 'audienceType'),
        marketingType: buildGroupMap(rows, 'marketingType'),
        finalSegment: buildGroupMap(rows, 'finalSegment'),
        productSegment: buildGroupMap(rows, 'productSegment'),
        combinedSegment: buildGroupMap(rows, 'combinedSegment'),
        journeyName: buildGroupMap(rows, 'journeyName'),
      };
      // Product × Marketing Type
      const prodMktMap = {};
      rows.forEach(d => {
        const p = (d.productSegment || 'Unknown').trim();
        const mt = (d.marketingType || 'Unknown').trim();
        if (!prodMktMap[p]) prodMktMap[p] = {};
        if (!prodMktMap[p][mt]) prodMktMap[p][mt] = [];
        prodMktMap[p][mt].push(d);
      });
      Object.entries(prodMktMap).forEach(([p, mts]) => {
        Object.entries(mts).forEach(([mt, rs]) => { prodMktMap[p][mt] = calcMetrics(rs); });
      });
      // Product × Channel
      const prodChanMap = {};
      rows.forEach(d => {
        const p = (d.productSegment || 'Unknown').trim();
        const ch = (d.channel || 'Unknown').trim();
        if (!prodChanMap[p]) prodChanMap[p] = {};
        if (!prodChanMap[p][ch]) prodChanMap[p][ch] = [];
        prodChanMap[p][ch].push(d);
      });
      Object.entries(prodChanMap).forEach(([p, chs]) => {
        Object.entries(chs).forEach(([ch, rs]) => { prodChanMap[p][ch] = calcMetrics(rs); });
      });
      // Product × Audience Type
      const prodAudienceMap = {};
      rows.forEach(d => {
        const p = (d.productSegment || 'Unknown').trim();
        const aud = (d.audienceType || 'Unknown').trim();
        if (!prodAudienceMap[p]) prodAudienceMap[p] = {};
        if (!prodAudienceMap[p][aud]) prodAudienceMap[p][aud] = [];
        prodAudienceMap[p][aud].push(d);
      });
      Object.entries(prodAudienceMap).forEach(([p, auds]) => {
        Object.entries(auds).forEach(([aud, rs]) => { prodAudienceMap[p][aud] = calcMetrics(rs); });
      });
      // Campaign-level data
      const campMap = {};
      rows.forEach(d => {
        const cn = d.campaignName || 'Unknown';
        if (!campMap[cn]) campMap[cn] = [];
        campMap[cn].push(d);
      });
      const campaigns = Object.entries(campMap).map(([name, rs]) => ({ name, ...calcMetrics(rs) }));
      // Use the same `rows` variable (already filtered by weekday match) for accurate date range label
      const dates = rows.map(d => d.Campaign_Start_Date.getTime());
      const label = dates.length > 0 
        ? `${new Date(Math.min(...dates)).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} - ${new Date(Math.max(...dates)).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`
        : '';

      const topMetrics = calcMetrics(rows);

      map[w] = { metrics: topMetrics, label, groupMap, prodMktMap, prodChanMap, prodAudienceMap, campaigns, dailyRows: buildDailyRows(rows), rawRows: rows };
    });
    return map;
  }, [filteredData, rawData, allWeeks, targetWeek]);


  const [showWoWCharts, setShowWoWCharts] = useState(true);

  const wowChartData = useMemo(() => {
    return allWeeks.slice().reverse().map(w => {
      const rows = (weekMap[w]?.rawRows || []).filter(d => !d.isExperimental);
      const m = calcMetrics(rows);
      return {
        name: `W${w}`,
        orders: m.orders || 0,
        clicks: m.clicks || 0,
        cost: m.cost || 0,
        cpo: m.cpo || 0,
        ctr: m.ctr || 0,
        cr: m.cr || 0
      };
    });
  }, [allWeeks, weekMap]);

  const emailReportText = useMemo(() => {
    if (!targetWeek || !compWeek || !weekMap[targetWeek] || !weekMap[compWeek]) return { text: '', html: '' };

    const nonExpTargetRows = (weekMap[targetWeek]?.rawRows || []).filter(d => !d.isExperimental);
    const nonExpCompRows = (weekMap[compWeek]?.rawRows || []).filter(d => !d.isExperimental);

    const targetM = calcMetrics(nonExpTargetRows);
    const compM = calcMetrics(nonExpCompRows);

    const formatWeekDates = (rows) => {
      const dates = rows.map(d => d.Campaign_Start_Date.getTime());
      if (dates.length === 0) return '';
      const minD = new Date(Math.min(...dates));
      const maxD = new Date(Math.max(...dates));
      const pad = (n) => String(n).padStart(2, '0');
      return `${minD.getFullYear()}-${pad(minD.getMonth() + 1)}-${pad(minD.getDate())} to ${maxD.getFullYear()}-${pad(maxD.getMonth() + 1)}-${pad(maxD.getDate())}`;
    };

    const currentWeekDates = formatWeekDates(nonExpTargetRows);
    const previousWeekDates = formatWeekDates(nonExpCompRows);

    const ordersDelta = targetM.orders - compM.orders;
    const ordersPct = compM.orders ? (ordersDelta / compM.orders) * 100 : 0;
    const ordersDeltaAbs = Math.abs(ordersDelta);

    const ctrPrev = compM.ctr || 0;
    const ctrCurr = targetM.ctr || 0;
    const ctrDir = ctrCurr >= ctrPrev ? 'increased' : 'decreased';

    const crPrev = compM.cr || 0;
    const crCurr = targetM.cr || 0;
    const crDir = crCurr >= crPrev ? 'increased' : 'decreased';

    const normalizeChannelName = (ch) => {
      if (!ch) return 'Unknown';
      const c = String(ch).trim().toUpperCase();
      if (c === 'W' || c === 'WA' || c === 'WHATSAPP' || c.startsWith('W1') || c.startsWith('W2') || c === 'WO') return 'WHATSAPP';
      if (c === 'S' || c === 'SMS' || c.startsWith('S1') || c.startsWith('S2')) return 'SMS';
      if (c === 'PNS' || c.includes('PNS')) return 'PNS';
      if (c === 'PS' || c.includes('PS')) return 'PS';
      if (c === 'RCS') return 'RCS';
      return c;
    };

    const getSegMetrics = (rows, segmentName) => {
      return calcMetrics(rows.filter(r => r.productSegment === segmentName));
    };
    const getSegChanMetrics = (rows, segmentName, channelName) => {
      return calcMetrics(rows.filter(r => {
        if (segmentName && r.productSegment !== segmentName) return false;
        return normalizeChannelName(r.channel) === channelName;
      }));
    };

    const fmtM = v => `${(v / 1000000).toFixed(1)}M`;
    const fmtL = v => `₹${(v / 100000).toFixed(1)}L`;

    const sentDeltaPct = compM.sent ? ((targetM.sent - compM.sent) / compM.sent) * 100 : 0;
    const deliveredDeltaPct = compM.delivered ? ((targetM.delivered - compM.delivered) / compM.delivered) * 100 : 0;
    const costDeltaPct = compM.cost ? ((targetM.cost - compM.cost) / compM.cost) * 100 : 0;
    const ctrDeltaPct = ctrPrev ? ((ctrCurr - ctrPrev) / ctrPrev) * 100 : 0;
    const crDeltaPct = crPrev ? ((crCurr - crPrev) / crPrev) * 100 : 0;
    const cpoDeltaPct = compM.cpo ? ((targetM.cpo - compM.cpo) / compM.cpo) * 100 : 0;

    const tData = getTable1Data(targetM);
    const cData = getTable1Data(compM);

    let valuesTableText = `VALUES\t${targetWeek}\t${compWeek}\tDELTA (ABSOLUTE)\tDELTA (PERCENTAGE)\n`;
    let valuesTableHtml = `
<table style="border-collapse: collapse; width: 100%; max-width: 700px; border: 1px solid #d1d5db; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 13px; margin: 16px 0;">
  <thead>
    <tr style="background-color: #1e3a8a; color: #ffffff;">
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: left; font-weight: bold;">VALUES</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: bold;">${targetWeek}</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: bold;">${compWeek}</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: bold;">DELTA (ABSOLUTE)</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: bold;">DELTA (PERCENTAGE)</th>
    </tr>
  </thead>
  <tbody>
`;

    TABLE1_METRICS.forEach(m => {
      if (m.isBlank) {
        valuesTableText += `${m.label}\t\t\t\t\n`;
        valuesTableHtml += `
    <tr style="background-color: #f3f4f6;">
      <td colspan="5" style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: left; font-weight: 800; color: #1e3a8a;">${m.label}</td>
    </tr>
`;
      } else {
        const tv = tData[m.key] ?? 0;
        const cv = cData[m.key] ?? 0;
        const absD = tv - cv;
        const pctD = cv !== 0 ? (absD / Math.abs(cv)) * 100 : 0;
        const isFlat = Math.abs(absD) < 0.001;
        const isGood = isFlat ? null : m.isReverse ? absD < 0 : absD > 0;
        const deltaColor = isFlat ? '#6b7280' : isGood ? '#10b981' : '#ef4444';

        let absStr = m.fmt(absD);
        if (m.isPct) absStr = `${absD > 0 ? '+' : ''}${absD.toFixed(2)}%`;
        else if (absD > 0) absStr = `+${absStr}`;

        const absText = isFlat ? '—' : absStr;
        const pctText = isFlat ? '—' : `${pctD > 0 ? '+' : ''}${pctD.toFixed(2)}%`;

        valuesTableText += `${m.label}\t${m.fmt(tv)}\t${m.fmt(cv)}\t${absD === 0 ? '—' : absStr}\t${absD === 0 ? '—' : `${pctD > 0 ? '+' : ''}${pctD.toFixed(2)}%`}\n`;

        valuesTableHtml += `
    <tr>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: left; font-weight: 600; color: #374151;">${m.label}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; font-weight: bold; color: #2563eb;">${m.fmt(tv)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #4b5563;">${m.fmt(cv)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; font-weight: bold; color: ${deltaColor};">${absText}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; font-weight: bold; color: ${deltaColor};">${pctText}</td>
    </tr>
`;
      }
    });

    valuesTableHtml += `
  </tbody>
</table>
`;

    const fCPO = v => v > 0 ? v.toFixed(2) : '—';
    const fCPC = v => v > 0 ? v.toFixed(2) : '—';
    const fOrd = v => v > 0 ? v.toLocaleString('en-IN') : '—';

    const targetPivot = buildProductMarketingPivot(nonExpTargetRows);
    const comparePivot = buildProductMarketingPivot(nonExpCompRows);
    const allProds = Array.from(new Set([...Object.keys(targetPivot), ...Object.keys(comparePivot)])).sort();

    let rowLabelsTableText = `ROW LABELS\tCPO (${targetWeek})\tCPO (${compWeek})\tCPC (${targetWeek})\tCPC (${compWeek})\tORDERS (${targetWeek})\tORDERS (${compWeek})\n`;
    let rowLabelsTableHtml = `
<table style="border-collapse: collapse; width: 100%; max-width: 800px; border: 1px solid #d1d5db; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 13px; margin: 16px 0;">
  <thead>
    <tr style="background-color: #1e3a8a; color: #ffffff;">
      <th rowspan="2" style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: left; font-weight: 800; vertical-align: middle;">ROW LABELS</th>
      <th colspan="2" style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: center; font-weight: 800;">CPO</th>
      <th colspan="2" style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: center; font-weight: 800;">CPC</th>
      <th colspan="2" style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: center; font-weight: 800;">ORDERS</th>
    </tr>
    <tr style="background-color: #3b82f6; color: #ffffff;">
      <th style="border: 1px solid #d1d5db; padding: 4px 8px; text-align: right; font-weight: 700; font-size: 11px;">${targetWeek}</th>
      <th style="border: 1px solid #d1d5db; padding: 4px 8px; text-align: right; font-weight: 700; font-size: 11px;">${compWeek}</th>
      <th style="border: 1px solid #d1d5db; padding: 4px 8px; text-align: right; font-weight: 700; font-size: 11px;">${targetWeek}</th>
      <th style="border: 1px solid #d1d5db; padding: 4px 8px; text-align: right; font-weight: 700; font-size: 11px;">${compWeek}</th>
      <th style="border: 1px solid #d1d5db; padding: 4px 8px; text-align: right; font-weight: 700; font-size: 11px;">${targetWeek}</th>
      <th style="border: 1px solid #d1d5db; padding: 4px 8px; text-align: right; font-weight: 700; font-size: 11px;">${compWeek}</th>
    </tr>
  </thead>
  <tbody>
`;

    allProds.forEach(prod => {
      const tProd = targetPivot[prod] || { metrics: {}, mktgMetrics: {} };
      const cProd = comparePivot[prod] || { metrics: {}, mktgMetrics: {} };
      rowLabelsTableText += `${prod}\t${fCPO(tProd.metrics.cpo)}\t${fCPO(cProd.metrics.cpo)}\t${fCPC(tProd.metrics.cpc)}\t${fCPC(cProd.metrics.cpc)}\t${fOrd(tProd.metrics.orders)}\t${fOrd(cProd.metrics.orders)}\n`;

      rowLabelsTableHtml += `
    <tr style="background-color: #f9fafb; font-weight: bold;">
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: left; color: #1e3a8a;">${prod}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #2563eb;">${fCPO(tProd.metrics.cpo)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #4b5563;">${fCPO(cProd.metrics.cpo)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #7c3aed;">${fCPC(tProd.metrics.cpc)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #4b5563;">${fCPC(cProd.metrics.cpc)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #ea580c;">${fOrd(tProd.metrics.orders)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #4b5563;">${fOrd(cProd.metrics.orders)}</td>
    </tr>
`;

      const allMktg = Array.from(new Set([...Object.keys(tProd.mktgMetrics), ...Object.keys(cProd.mktgMetrics)])).sort();
      allMktg.forEach(mktg => {
        const tM = tProd.mktgMetrics[mktg] || {};
        const cM = cProd.mktgMetrics[mktg] || {};
        rowLabelsTableText += `  ${mktg}\t${fCPO(tM.cpo)}\t${fCPO(cM.cpo)}\t${fCPC(tM.cpc)}\t${fCPC(cM.cpc)}\t${fOrd(tM.orders)}\t${fOrd(cM.orders)}\n`;

        rowLabelsTableHtml += `
    <tr>
      <td style="border: 1px solid #d1d5db; padding: 5px 12px 5px 28px; text-align: left; color: #4b5563; font-style: italic;">${mktg}</td>
      <td style="border: 1px solid #d1d5db; padding: 5px 12px; text-align: right; color: #374151;">${fCPO(tM.cpo)}</td>
      <td style="border: 1px solid #d1d5db; padding: 5px 12px; text-align: right; color: #6b7280;">${fCPO(cM.cpo)}</td>
      <td style="border: 1px solid #d1d5db; padding: 5px 12px; text-align: right; color: #374151;">${fCPC(tM.cpc)}</td>
      <td style="border: 1px solid #d1d5db; padding: 5px 12px; text-align: right; color: #6b7280;">${fCPC(cM.cpc)}</td>
      <td style="border: 1px solid #d1d5db; padding: 5px 12px; text-align: right; color: #374151;">${fOrd(tM.orders)}</td>
      <td style="border: 1px solid #d1d5db; padding: 5px 12px; text-align: right; color: #6b7280;">${fOrd(cM.orders)}</td>
    </tr>
`;
      });
    });

    const targetGrand = calcMetrics(nonExpTargetRows);
    const compareGrand = calcMetrics(nonExpCompRows);
    rowLabelsTableText += `Grand Total\t${fCPO(targetGrand.cpo)}\t${fCPO(compareGrand.cpo)}\t${fCPC(targetGrand.cpc)}\t${fCPC(compareGrand.cpc)}\t${fOrd(targetGrand.orders)}\t${fOrd(compareGrand.orders)}\n`;

    rowLabelsTableHtml += `
    <tr style="background-color: #e5e7eb; font-weight: bold; border-top: 2px solid #3b82f6;">
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: left; color: #111827;">Grand Total</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #2563eb;">${fCPO(targetGrand.cpo)}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #4b5563;">${fCPO(compareGrand.cpo)}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #7c3aed;">${fCPC(targetGrand.cpc)}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #4b5563;">${fCPC(compareGrand.cpc)}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #ea580c;">${fOrd(targetGrand.orders)}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #4b5563;">${fOrd(compareGrand.orders)}</td>
    </tr>
  </tbody>
</table>
`;

    const chanMap = {};
    nonExpTargetRows.forEach(d => {
      const normCh = normalizeChannelName(d.channel);
      if (!chanMap[normCh]) chanMap[normCh] = [];
      chanMap[normCh].push(d);
    });
    const chanMetrics = {};
    Object.entries(chanMap).forEach(([ch, rs]) => {
      chanMetrics[ch] = calcMetrics(rs);
    });
    const allChannels = ['PNS', 'PS', 'SMS', 'RCS', 'WHATSAPP'].filter(ch => chanMetrics[ch] || chanMap[ch]);

    const getChannelDisplayName = (ch) => {
      if (ch === 'WHATSAPP') return 'W';
      if (ch === 'SMS') return 'S';
      return ch;
    };

    let channelTableText = `MODE\tCOST\tSENT\tDELIVERED\tCLICKS\tORDERS\tCTR\tCR\tCPO\n`;
    let channelTableHtml = `
<table style="border-collapse: collapse; width: 100%; max-width: 800px; border: 1px solid #d1d5db; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 13px; margin: 16px 0;">
  <thead>
    <tr style="background-color: #1e3a8a; color: #ffffff;">
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: left; font-weight: 800;">MODE</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: 800;">COST</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: 800;">SENT</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: 800;">DELIVERED</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: 800;">CLICKS</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: 800; background-color: #ea580c; color: #ffffff;">ORDERS</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: 800;">CTR</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: 800;">CR</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; font-weight: 800;">CPO</th>
    </tr>
  </thead>
  <tbody>
`;

    allChannels.forEach(ch => {
      const m = chanMetrics[ch] || {};
      channelTableText += `${getChannelDisplayName(ch)}\t${fmtN(m.cost || 0)}\t${fmtN(m.sent || 0)}\t${fmtN(m.delivered || 0)}\t${fmtN(m.clicks || 0)}\t${fmtN(m.orders || 0)}\t${m.ctr ? m.ctr.toFixed(2) + '%' : '0.00%'}\t${m.cr ? m.cr.toFixed(2) + '%' : '0.00%'}\t${m.cpo ? m.cpo.toFixed(2) : '0.00'}\n`;

      channelTableHtml += `
    <tr>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: left; font-weight: bold; color: #374151;">${getChannelDisplayName(ch)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #374151;">${fmtN(m.cost || 0)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #374151;">${fmtN(m.sent || 0)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #374151;">${fmtN(m.delivered || 0)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #374151;">${fmtN(m.clicks || 0)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; font-weight: bold; color: #ea580c; background-color: #fff7ed;">${fmtN(m.orders || 0)}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #374151;">${m.ctr ? m.ctr.toFixed(2) + '%' : '0.00%'}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #374151;">${m.cr ? m.cr.toFixed(2) + '%' : '0.00%'}</td>
      <td style="border: 1px solid #d1d5db; padding: 6px 12px; text-align: right; color: #374151;">${m.cpo ? m.cpo.toFixed(2) : '0.00'}</td>
    </tr>
`;
    });
    channelTableText += `Grand Total / कुल योग\t${fmtN(targetGrand.cost || 0)}\t${fmtN(targetGrand.sent || 0)}\t${fmtN(targetGrand.delivered || 0)}\t${fmtN(targetGrand.clicks || 0)}\t${fmtN(targetGrand.orders || 0)}\t${targetGrand.ctr ? targetGrand.ctr.toFixed(2) + '%' : '0.00%'}\t${targetGrand.cr ? targetGrand.cr.toFixed(2) + '%' : '0.00%'}\t${targetGrand.cpo ? targetGrand.cpo.toFixed(2) : '0.00'}\n`;

    channelTableHtml += `
    <tr style="background-color: #e5e7eb; font-weight: bold; border-top: 2px solid #3b82f6;">
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: left; color: #111827;">Grand Total / कुल योग</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #111827;">${fmtN(targetGrand.cost || 0)}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #111827;">${fmtN(targetGrand.sent || 0)}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #111827;">${fmtN(targetGrand.delivered || 0)}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #111827;">${fmtN(targetGrand.clicks || 0)}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #ea580c; background-color: #fff7ed;">${fmtN(targetGrand.orders || 0)}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #111827;">${targetGrand.ctr ? targetGrand.ctr.toFixed(2) + '%' : '0.00%'}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #111827;">${targetGrand.cr ? targetGrand.cr.toFixed(2) + '%' : '0.00%'}</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px; text-align: right; color: #111827;">${targetGrand.cpo ? targetGrand.cpo.toFixed(2) : '0.00'}</td>
    </tr>
  </tbody>
</table>
`;

    // Dynamic key updates generation for ALL product lines
    let keyUpdatesText = '';
    let keyUpdatesHtml = '';

    allProds.forEach(prod => {
      const prodTarget = getSegMetrics(nonExpTargetRows, prod);
      const prodComp = getSegMetrics(nonExpCompRows, prod);

      if (prodTarget.orders > 0 || prodComp.orders > 0 || prodTarget.sent > 0 || prodComp.sent > 0) {
        const prodCtrDeltaPct = prodComp.ctr ? ((prodTarget.ctr - prodComp.ctr) / prodComp.ctr) * 100 : 0;
        const prodOrdersDeltaPct = prodComp.orders ? ((prodTarget.orders - prodComp.orders) / prodComp.orders) * 100 : 0;
        const prodSmsTarget = getSegChanMetrics(nonExpTargetRows, prod, 'SMS');
        const prodSmsComp = getSegChanMetrics(nonExpCompRows, prod, 'SMS');
        const prodWaTarget = getSegChanMetrics(nonExpTargetRows, prod, 'WHATSAPP');
        const prodWaComp = getSegChanMetrics(nonExpCompRows, prod, 'WHATSAPP');

        const bullet1 = `CTR ${prodTarget.ctr >= prodComp.ctr ? 'increased' : 'decreased'} ${prodCtrDeltaPct !== 0 ? `(${prodCtrDeltaPct >= 0 ? '+' : ''}${prodCtrDeltaPct.toFixed(2)}% WoW)` : ''} (${prodComp.ctr.toFixed(2)}% --> ${prodTarget.ctr.toFixed(2)}%) but CR ${prodTarget.cr >= prodComp.cr ? 'increased' : 'dropped'} (${prodComp.cr.toFixed(2)}% --> ${prodTarget.cr.toFixed(2)}%).`;
        const bullet2 = `Orders got ${prodTarget.orders >= prodComp.orders ? 'increased' : 'decreased'} by ${prodOrdersDeltaPct >= 0 ? '+' : ''}${prodOrdersDeltaPct.toFixed(2)}% (${prodComp.orders.toLocaleString('en-IN')} --> ${prodTarget.orders.toLocaleString('en-IN')}) with CPO shift from ₹${prodComp.cpo ? prodComp.cpo.toFixed(2) : '0.00'} --> ₹${prodTarget.cpo ? prodTarget.cpo.toFixed(2) : '0.00'}.`;
        
        let channelInsights = [];
        if (prodSmsTarget.orders > 0 || prodSmsComp.orders > 0 || prodSmsTarget.sent > 0) {
          channelInsights.push(`SMS CPO ${prodSmsTarget.cpo <= prodSmsComp.cpo ? 'dropped' : 'increased'} from ₹${prodSmsComp.cpo ? prodSmsComp.cpo.toFixed(2) : '0.00'} --> ₹${prodSmsTarget.cpo ? prodSmsTarget.cpo.toFixed(2) : '0.00'} (${prodSmsTarget.orders.toLocaleString('en-IN')} orders)`);
        }
        if (prodWaTarget.orders > 0 || prodWaComp.orders > 0 || prodWaTarget.sent > 0) {
          channelInsights.push(`WhatsApp orders ${prodWaTarget.orders >= prodWaComp.orders ? 'grew' : 'changed'} (${prodWaComp.orders.toLocaleString('en-IN')} --> ${prodWaTarget.orders.toLocaleString('en-IN')})`);
        }
        const bullet3 = channelInsights.join(' | ');

        keyUpdatesText += `• ${prod}:\n  • ${bullet1}\n  • ${bullet2}\n${bullet3 ? `  • ${bullet3}\n` : ''}`;

        keyUpdatesHtml += `
    <li style="margin-bottom: 12px;"><strong>${prod}:</strong>
      <ul style="margin: 4px 0 0 0; padding-left: 20px; list-style-type: circle;">
        <li style="margin-bottom: 4px;">${bullet1}</li>
        <li style="margin-bottom: 4px;">${bullet2}</li>
        ${bullet3 ? `<li style="margin-bottom: 4px;">${bullet3}</li>` : ''}
      </ul>
    </li>`;
      }
    });

    const plainText = `Hi Team, 
I analyzed the campaign performance (excluding experimental campaigns) of Current Week (${targetWeek}: ${currentWeekDates}) vs Previous Week (${compWeek}: ${previousWeekDates}). 
 
Overall Performance:
• Overall campaign performance got ${ordersDelta >= 0 ? 'increased' : 'decreased'} this week as compared to the last week in terms of orders but CTR ${ctrDir} from ${ctrPrev.toFixed(2)}% to ${ctrCurr.toFixed(2)}% but CR ${crDir} from ${crPrev.toFixed(2)}% to ${crCurr.toFixed(2)}%
• ${ordersDeltaAbs.toLocaleString('en-IN')} orders ${ordersDelta >= 0 ? 'gained' : 'dropped'} from last week which is ${ordersDelta >= 0 ? '+' : ''}${ordersPct.toFixed(2)}% WoW, It's because we have our EOD Sale in last week.
 
Key Updates: 
${keyUpdatesText}
Operational Insights:
• Volume & Cost:
  • Messages Sent: ${fmtM(targetM.sent)} (${sentDeltaPct >= 0 ? '+' : ''}${sentDeltaPct.toFixed(2)}%)
  • Messages Delivered: ${fmtM(targetM.delivered)} (${deliveredDeltaPct >= 0 ? '+' : ''}${deliveredDeltaPct.toFixed(2)}%)
  • Total Cost: ${fmtL(targetM.cost)} (${costDeltaPct >= 0 ? '+' : ''}${costDeltaPct.toFixed(2)}%)
• Effectiveness:
  • CTR ${ctrDir} from ${ctrPrev.toFixed(2)}% --> ${ctrCurr.toFixed(2)}% (${ctrDeltaPct >= 0 ? '+' : ''}${ctrDeltaPct.toFixed(2)}% WoW)
  • CR ${crDir} from ${crPrev.toFixed(2)}% --> ${crCurr.toFixed(2)}% (${crDeltaPct >= 0 ? '+' : ''}${crDeltaPct.toFixed(2)}% WoW)
  • CPO ${targetM.cpo >= compM.cpo ? 'increased' : 'dropped'} ₹${compM.cpo?.toFixed(2)} --> ₹${targetM.cpo?.toFixed(2)} (${cpoDeltaPct >= 0 ? '+' : ''}${cpoDeltaPct.toFixed(2)}% WoW)

${valuesTableText}
${rowLabelsTableText}
Definitions:
• Activation: Campaigns specifically designed for new users.
• Active Repeat: Campaigns specifically designed for Active users (Did last transaction in 90 days). 
• Reactivation: Campaigns specifically designed for Inactive users (Last transaction before 90 days).
• Entire Repeat Base: Large campaigns covering entire repeat base for a segment
• Overall Base: Large campaigns covering entire base for a segment.
 
Channel Level Summary:
${channelTableText}
Please let me know if you need any additional information or clarification.

Thanks,
CRM Team`;

    const htmlReport = `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #333333;">
  <p style="margin: 0 0 12px 0;">Hi Team,</p>
  <p style="margin: 0 0 16px 0;">I analyzed the campaign performance (excluding experimental campaigns) of <strong>Current Week (${targetWeek}: ${currentWeekDates})</strong> vs <strong>Previous Week (${compWeek}: ${previousWeekDates})</strong>.</p>
  
  <h3 style="font-size: 16px; font-weight: 700; color: #1e3a8a; margin-top: 20px; margin-bottom: 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px;">Overall Performance:</h3>
  <ul style="margin: 0 0 16px 0; padding-left: 20px;">
    <li style="margin-bottom: 8px;">Overall campaign performance got ${ordersDelta >= 0 ? 'increased' : 'decreased'} this week as compared to the last week in terms of orders but CTR ${ctrDir} from <strong>${ctrPrev.toFixed(2)}%</strong> to <strong>${ctrCurr.toFixed(2)}%</strong> but CR ${crDir} from <strong>${crPrev.toFixed(2)}%</strong> to <strong>${crCurr.toFixed(2)}%</strong></li>
    <li style="margin-bottom: 8px;"><strong>${ordersDeltaAbs.toLocaleString('en-IN')}</strong> orders ${ordersDelta >= 0 ? 'gained' : 'dropped'} from last week which is <strong>${ordersDelta >= 0 ? '+' : ''}${ordersPct.toFixed(2)}% WoW</strong>, It's because we have our EOD Sale in last week.</li>
  </ul>
  
  <h3 style="font-size: 16px; font-weight: 700; color: #1e3a8a; margin-top: 20px; margin-bottom: 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px;">Key Updates:</h3>
  <ul style="margin: 0 0 16px 0; padding-left: 20px;">
    ${keyUpdatesHtml}
  </ul>

  <h3 style="font-size: 16px; font-weight: 700; color: #1e3a8a; margin-top: 20px; margin-bottom: 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px;">Operational Insights:</h3>
  <ul style="margin: 0 0 20px 0; padding-left: 20px;">
    <li style="margin-bottom: 12px;"><strong>Volume & Cost:</strong>
      <ul style="margin: 4px 0 0 0; padding-left: 20px; list-style-type: circle;">
        <li style="margin-bottom: 4px;">Messages Sent: ${fmtM(targetM.sent)} (${sentDeltaPct >= 0 ? '+' : ''}${sentDeltaPct.toFixed(2)}%)</li>
        <li style="margin-bottom: 4px;">Messages Delivered: ${fmtM(targetM.delivered)} (${deliveredDeltaPct >= 0 ? '+' : ''}${deliveredDeltaPct.toFixed(2)}%)</li>
        <li style="margin-bottom: 4px;">Total Cost: ${fmtL(targetM.cost)} (${costDeltaPct >= 0 ? '+' : ''}${costDeltaPct.toFixed(2)}%)</li>
      </ul>
    </li>
    <li style="margin-bottom: 12px;"><strong>Effectiveness:</strong>
      <ul style="margin: 4px 0 0 0; padding-left: 20px; list-style-type: circle;">
        <li style="margin-bottom: 4px;">CTR ${ctrDir} from ${ctrPrev.toFixed(2)}% &rarr; ${ctrCurr.toFixed(2)}% (${ctrDeltaPct >= 0 ? '+' : ''}${ctrDeltaPct.toFixed(2)}% WoW)</li>
        <li style="margin-bottom: 4px;">CR ${crDir} from ${crPrev.toFixed(2)}% &rarr; ${crCurr.toFixed(2)}% (${crDeltaPct >= 0 ? '+' : ''}${crDeltaPct.toFixed(2)}% WoW)</li>
        <li style="margin-bottom: 4px;">CPO ${targetM.cpo >= compM.cpo ? 'increased' : 'dropped'} ₹${compM.cpo?.toFixed(2)} &rarr; ₹${targetM.cpo?.toFixed(2)} (${cpoDeltaPct >= 0 ? '+' : ''}${cpoDeltaPct.toFixed(2)}% WoW)</li>
      </ul>
    </li>
  </ul>

  ${valuesTableHtml}
  ${rowLabelsTableHtml}
  
  <p style="margin: 16px 0 8px 0; font-weight: bold; color: #374151;">Definitions:</p>
  <ul style="margin: 0 0 20px 0; padding-left: 20px;">
    <li style="margin-bottom: 6px;"><strong>Activation:</strong> Campaigns specifically designed for new users.</li>
    <li style="margin-bottom: 6px;"><strong>Active Repeat:</strong> Campaigns specifically designed for Active users (Did last transaction in 90 days).</li>
    <li style="margin-bottom: 6px;"><strong>Reactivation:</strong> Campaigns specifically designed for Inactive users (Last transaction before 90 days).</li>
    <li style="margin-bottom: 6px;"><strong>Entire Repeat Base:</strong> Large campaigns covering entire repeat base for a segment.</li>
    <li style="margin-bottom: 6px;"><strong>Overall Base:</strong> Large campaigns covering entire base for a segment.</li>
  </ul>

  <h3 style="font-size: 16px; font-weight: 700; color: #1e3a8a; margin-top: 20px; margin-bottom: 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px;">Channel Level Summary:</h3>
  ${channelTableHtml}
  
  <p style="margin: 20px 0 12px 0;">Please let me know if you need any additional information or clarification.</p>
  
  <p style="margin: 0;">Thanks,<br><strong>CRM Team</strong></p>
</div>`;

    return { text: plainText, html: htmlReport };
  }, [targetWeek, compWeek, weekMap]);

  const toOpt = w => ({ value: w, label: `Week ${w}` });
  const compWeeks = allWeeks.filter(w => w !== targetWeek);

  const nonExpTargetRows = useMemo(() => {
    return (weekMap[targetWeek]?.rawRows || []).filter(d => !d.isExperimental);
  }, [weekMap, targetWeek]);

  const nonExpCompRows = useMemo(() => {
    return (weekMap[compWeek]?.rawRows || []).filter(d => !d.isExperimental);
  }, [weekMap, compWeek]);

  const nonExpTargetMetrics = useMemo(() => calcMetrics(nonExpTargetRows), [nonExpTargetRows]);
  const nonExpCompMetrics = useMemo(() => calcMetrics(nonExpCompRows), [nonExpCompRows]);

  const secTitle = { fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {!hideFilterBar && !isMasterView && <PageFilterBar filters={f} show={{ product: true, channel: true, audience: true, experimental: true, combinedSeg: true, targetDate: false, compareDate: false, compareMode: false }} />}

      {!isMasterView && (
        <div className="section-card" style={{ padding: '20px 24px', position: 'relative', zIndex: 10, overflow: 'visible' }}>
          <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ flex: '0 0 230px', minWidth: '200px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--blue-light)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>Target Week</div>
              <Sel options={uniqueWeeks.map(toOpt)} value={targetWeek != null ? toOpt(targetWeek) : null} onChange={o => setTargetWeek(o ? o.value : null)} placeholder="Select…" />
            </div>
            <div style={{ flex: 1, minWidth: '260px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--purple-light)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>Comparison Weeks (multi-select)</div>
              <Sel options={uniqueWeeks.filter(w => w !== targetWeek).map(toOpt)} value={compareWeeks.map(toOpt)} onChange={opts => setCompareWeeks(opts ? opts.map(o => o.value) : [])} placeholder="Select comparison weeks…" isMulti />
            </div>
            {targetWeek && (
              <div style={{ paddingBottom: '6px', fontSize: '0.8rem', color: 'var(--text-muted)', borderLeft: '2px solid var(--border)', paddingLeft: '14px' }}>
                <strong style={{ color: 'var(--blue-light)' }}>W{targetWeek}</strong>
                {compWeeks.length > 0 && <> vs <strong style={{ color: 'var(--purple-light)' }}>{compWeeks.map(w => `W${w}`).join(', ')}</strong></>}
                {weekMap[targetWeek - 1] && compWeeks.length === 0 && <> vs auto-prev <strong style={{ color: 'var(--purple-light)' }}>W{targetWeek - 1}</strong></>}
              </div>
            )}
          </div>
        </div>
      )}

      {targetWeek == null ? (
        <div className="section-card" style={{ padding: '60px', textAlign: 'center', background: 'var(--surface)' }}>
          <div style={{ color: 'var(--rose-light)', fontWeight: 800, fontSize: '1.2rem', marginBottom: '10px' }}>
            {!filteredData || filteredData.length === 0 ? 'No Data Found' : 'No Target Week Selected'}
          </div>
          <div style={{ color: 'var(--text-dim)', fontSize: '0.9rem', marginBottom: (!filteredData || filteredData.length === 0) ? '20px' : '0' }}>
            {!filteredData || filteredData.length === 0 
              ? 'No campaigns match your active filter selections. Please adjust your filters or click reset to restore defaults.' 
              : 'Select a Target Week to start.'}
          </div>
          {(!filteredData || filteredData.length === 0) && (
            <button 
              onClick={() => f.resetFilters && f.resetFilters()}
              style={{
                padding: '8px 16px', fontSize: '0.8rem', fontWeight: 700,
                borderRadius: '8px', border: 'none', background: 'var(--blue)', color: '#fff',
                cursor: 'pointer', transition: 'background 0.2s', outline: 'none'
              }}
            >
              Reset All Filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Three Custom Executive WoW & Channel Tables */}
          {compWeek != null && weekMap[targetWeek] && weekMap[compWeek] && (
            <div className="section-card" style={{ padding: '0', overflow: 'hidden', marginBottom: '24px' }}>
              <div 
                onClick={() => setShowWoWDashboard(prev => !prev)}
                style={{
                  padding: '14px 20px',
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  userSelect: 'none',
                  borderBottom: showWoWDashboard ? '1px solid var(--border)' : 'none',
                  background: 'var(--surface)'
                }}
              >
                <TrendingUp size={16} color="var(--purple-light)" style={{ marginRight: '10px' }} />
                Week-over-Week Executive Dashboard
                <span className="section-badge purple" style={{ marginLeft: '10px' }}>Target W{targetWeek} vs Comp W{compWeek}</span>
                <span style={{ marginLeft: 'auto', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {showWoWDashboard ? 'HIDE DASHBOARD' : 'SHOW DASHBOARD'}
                  {showWoWDashboard ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </span>
              </div>

              {showWoWDashboard && (
                <div style={{ padding: '22px 24px' }}>
                  <div style={{ ...secTitle, fontSize: '0.92rem', borderBottom: '1px solid var(--border)', paddingBottom: '12px', marginBottom: '20px', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-muted)' }}>
                      Visual charts & interactive tables comparison overview
                    </div>
                    <button
                      onClick={() => setShowWoWCharts(prev => !prev)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        borderRadius: '5px',
                        cursor: 'pointer',
                        border: '1px solid var(--border)',
                        background: showWoWCharts ? 'rgba(168, 85, 247, 0.15)' : 'var(--surface)',
                        color: showWoWCharts ? 'var(--purple-light)' : 'var(--text-muted)',
                        transition: 'all 0.2s'
                      }}
                    >
                      {showWoWCharts ? 'HIDE CHARTS' : 'SHOW CHARTS'}
                    </button>
                  </div>

              {showWoWCharts && wowChartData.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(440px, 1fr))', gap: '20px', marginBottom: '28px' }}>
                  {/* Chart 1: Orders & Clicks Conversion */}
                  <div style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--blue-light)', textTransform: 'uppercase', marginBottom: '12px', letterSpacing: '0.03em' }}>
                      Conversion Funnel (Orders & Clicks)
                    </div>
                    <div style={{ width: '100%', height: '220px' }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={wowChartData} margin={{ top: 10, right: -5, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                          <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                          <YAxis yAxisId="left" stroke="var(--text-dim)" fontSize={9} tickLine={false} tickFormatter={v => v.toLocaleString()} />
                          <YAxis yAxisId="right" orientation="right" stroke="var(--text-dim)" fontSize={9} tickLine={false} tickFormatter={v => v.toLocaleString()} />
                          <Tooltip
                            contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                            labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.7rem' }}
                            itemStyle={{ fontSize: '0.7rem', color: '#fff' }}
                          />
                          <Legend wrapperStyle={{ fontSize: 9 }} />
                          <Bar isAnimationActive={false} yAxisId="left" dataKey="clicks" name="Clicks" fill="#3b82f6" fillOpacity={0.8} radius={[4, 4, 0, 0]} barSize={20} />
                          <Line isAnimationActive={false} yAxisId="right" type="monotone" dataKey="orders" name="Orders" stroke="#fb923c" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Chart 2: Cost & CPO Trend */}
                  <div style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--purple-light)', textTransform: 'uppercase', marginBottom: '12px', letterSpacing: '0.03em' }}>
                      Cost Efficiency (Spend & CPO)
                    </div>
                    <div style={{ width: '100%', height: '220px' }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={wowChartData} margin={{ top: 10, right: -5, left: -15, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                          <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                          <YAxis yAxisId="left" stroke="var(--text-dim)" fontSize={9} tickLine={false} tickFormatter={v => `₹${v.toLocaleString()}`} />
                          <YAxis yAxisId="right" orientation="right" stroke="var(--text-dim)" fontSize={9} tickLine={false} tickFormatter={v => `₹${v}`} />
                          <Tooltip
                            contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                            labelStyle={{ color: 'var(--purple-light)', fontWeight: 800, fontSize: '0.7rem' }}
                            itemStyle={{ fontSize: '0.7rem', color: '#fff' }}
                          />
                          <Legend wrapperStyle={{ fontSize: 9 }} />
                          <Bar isAnimationActive={false} yAxisId="left" dataKey="cost" name="Spend" fill="#8b5cf6" fillOpacity={0.8} radius={[4, 4, 0, 0]} barSize={20} />
                          <Line isAnimationActive={false} yAxisId="right" type="monotone" dataKey="cpo" name="CPO" stroke="#a3e635" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {/* Collapsible Email Template Report Generator */}
              <div className="section-card" style={{ padding: '0', overflow: 'hidden', marginBottom: '28px', border: '1px solid rgba(168, 85, 247, 0.3)', background: 'rgba(168, 85, 247, 0.02)' }}>
                <div 
                  onClick={() => setShowEmailReport(prev => !prev)}
                  style={{
                    padding: '12px 20px',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    color: '#c084fc',
                    display: 'flex',
                    alignItems: 'center',
                    cursor: 'pointer',
                    userSelect: 'none',
                    background: 'rgba(168, 85, 247, 0.05)',
                    borderBottom: showEmailReport ? '1px solid var(--border)' : 'none'
                  }}
                >
                  <FileText size={15} color="#c084fc" style={{ marginRight: '10px' }} />
                  📧 Dynamic WoW Executive Email Report Generator
                  <span style={{ marginLeft: 'auto', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {showEmailReport ? 'HIDE REPORT' : 'GENERATE REPORT'}
                    {showEmailReport ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </span>
                </div>

                {showEmailReport && (
                  <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: 600 }}>
                        Auto-generated report based on target week and comparison week filters.
                      </span>
                      <button
                        onClick={async () => {
                          try {
                            const blobHtml = new Blob([emailReportText.html], { type: 'text/html' });
                            const blobText = new Blob([emailReportText.text], { type: 'text/plain' });
                            await navigator.clipboard.write([
                              new ClipboardItem({
                                'text/html': blobHtml,
                                'text/plain': blobText
                              })
                            ]);
                            setCopyStatus('copied');
                            setTimeout(() => setCopyStatus('idle'), 2000);
                          } catch (err) {
                            console.error('Copy failed', err);
                          }
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          borderRadius: '6px',
                          cursor: 'pointer',
                          border: '1px solid rgba(168, 85, 247, 0.4)',
                          background: 'rgba(168, 85, 247, 0.08)',
                          color: '#d8b4fe',
                          transition: 'all 0.2s'
                        }}
                        title="Copy entire email text and tables formatting to clipboard"
                      >
                        {copyStatus === 'copied' ? <Check size={13} color="var(--green)" /> : <Copy size={13} />}
                        {copyStatus === 'copied' ? 'COPIED!' : 'COPY REPORT'}
                      </button>
                    </div>

                    <textarea
                      readOnly
                      value={emailReportText.text}
                      style={{
                        width: '100%',
                        height: '350px',
                        background: 'var(--bg)',
                        border: '1px solid var(--border)',
                        borderRadius: '8px',
                        padding: '12px',
                        fontSize: '0.78rem',
                        fontFamily: 'Courier New, monospace, sans-serif',
                        color: 'var(--text)',
                        resize: 'vertical',
                        outline: 'none',
                        lineHeight: '1.4'
                      }}
                      onClick={e => e.target.select()}
                      title="Click anywhere inside to select all text"
                    />
                  </div>
                )}
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
                <WeekMasterWoWTable 
                  targetWeek={targetWeek} 
                  compWeek={compWeek} 
                  targetMetrics={nonExpTargetMetrics}
                  compareMetrics={nonExpCompMetrics}
                  targetYear={weekMap[targetWeek]?.rawRows?.[0]?.Campaign_Start_Date?.getFullYear() || 2026}
                  compareYear={weekMap[compWeek]?.rawRows?.[0]?.Campaign_Start_Date?.getFullYear() || 2026}
                />

                <WeekProductMarketingPivotTable 
                  targetRows={nonExpTargetRows}
                  compareRows={nonExpCompRows}
                  targetWeek={targetWeek}
                  compWeek={compWeek}
                />

                <WeekChannelPerformanceTable 
                  targetRows={nonExpTargetRows}
                  targetWeek={targetWeek}
                />
              </div>
            </div>
          )}
        </div>
      )}

          {/* Product Line Contribution Section */}
          <ProductLineContributionWeekly weekMap={weekMap} allWeeks={allWeeks} targetWeek={targetWeek} />

          {/* S1: Metric Pivot */}
          <div className="section-card" style={{ padding: '22px 24px' }}>
            <div style={secTitle}><CalendarDays size={17} color="var(--blue-light)" /> Week-over-Week Metric Comparison <span className="section-badge">W{targetWeek}{compWeeks.length ? ` vs ${compWeeks.map(w=>`W${w}`).join(', ')}` : ` vs W${targetWeek-1}`}</span></div>
            
            <MetricPivot weekMap={weekMap} allWeeks={allWeeks} targetWeek={targetWeek} metrics={MAIN_METRICS} />
          </div>

          {/* Dimension Range Views */}
          {isJourneyView && <DimensionMetricPivotGroup weekMap={weekMap} allWeeks={allWeeks} targetWeek={targetWeek} groupKey="journeyName" title="Journey-wise Performance (Detailed Range View)" icon={Layers} />}
          <DimensionMetricPivotGroup weekMap={weekMap} allWeeks={allWeeks} targetWeek={targetWeek} groupKey="channel" title="Channel-wise Performance (Detailed Range View)" icon={Radio} />
          {!isJourneyView && <DimensionMetricPivotGroup weekMap={weekMap} allWeeks={allWeeks} targetWeek={targetWeek} groupKey="audienceType" title="Audience-wise Performance (Detailed Range View)" icon={SlidersHorizontal} />}
          <DimensionMetricPivotGroup weekMap={weekMap} allWeeks={allWeeks} targetWeek={targetWeek} groupKey="productSegment" title="Product-wise Performance (Detailed Range View)" icon={Layers} />
          {!isJourneyView && <DimensionMetricPivotGroup weekMap={weekMap} allWeeks={allWeeks} targetWeek={targetWeek} groupKey="combinedSegment" title="Segment Performance" icon={Layers} />}

          {/* S4: Marketing Type Performance */}
          {!isJourneyView && <DimensionMetricPivotGroup weekMap={weekMap} allWeeks={allWeeks} targetWeek={targetWeek} groupKey="marketingType" title="Marketing Type Performance" icon={Tag} />}

          {/* S8: Delta Analysis */}
          {!isMasterView && <DeltaAnalysisSection weekMap={weekMap} allWeeks={allWeeks} targetWeek={targetWeek} isJourneyView={isJourneyView} />}

          {/* S10: Top & Bottom Campaigns */}
          {!isMasterView && weekMap[targetWeek]?.campaigns?.length > 0 && (
            <div className="section-card" style={{ padding: '22px 24px' }}>
              <div style={{ ...secTitle, marginBottom: '10px' }}>
                <Award size={17} color="var(--amber-light)" /> Top & Bottom Campaigns
                <div style={{ marginLeft: 'auto', display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 600 }}>SORT BY:</span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {['sent', 'clicks', 'orders', 'ctr', 'cr', 'cpo'].map(m => (
                      <button key={m} onClick={() => setCampSortMetric(m)} style={{
                        padding: '4px 10px', fontSize: '0.68rem', fontWeight: 700, borderRadius: '6px', cursor: 'pointer', border: 'none',
                        background: campSortMetric === m ? 'var(--blue)' : 'var(--surface2)', color: campSortMetric === m ? '#fff' : 'var(--text-muted)',
                      }}>{m.toUpperCase()}</button>
                    ))}
                  </div>
                </div>
              </div>
              <TopBottomCampaigns campaigns={weekMap[targetWeek].campaigns} sortMetric={campSortMetric} />
            </div>
          )}

          {/* S9: Daily Breakdowns */}
          {allWeeks.map(w => {
            if (!weekMap[w]?.dailyRows?.length) return null;
            const isExpanded = expandedWeeks.includes(w);
            return (
              <div key={w} className="section-card" style={{ padding: '22px 24px', transition: 'all 0.2s' }}>
                <div 
                  style={{ ...secTitle, cursor: 'pointer', userSelect: 'none', marginBottom: isExpanded ? '16px' : '0' }}
                  onClick={() => setExpandedWeeks(prev => isExpanded ? prev.filter(x => x !== w) : [...prev, w])}
                >
                  <CalendarDays size={16} color={w === targetWeek ? 'var(--blue-light)' : 'var(--purple-light)'} /> 
                  W{w} — Daily Breakdown 
                  <span style={{ marginLeft: 'auto', fontSize: '0.7rem', color: 'var(--text-muted)' }}>{isExpanded ? '▼ Hide' : '▶ Show'}</span>
                </div>
                
                {isExpanded && (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead><tr>
                        <th style={{ ...thS, textAlign: 'left' }}>Date</th>
                        {METRICS.map(m => <th key={m.key} style={thS}>{m.label}</th>)}
                      </tr></thead>
                      <tbody>
                        {weekMap[w].dailyRows.map(({ date, metrics: m }) => (
                          <tr key={date} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                            <td style={{ ...tdS, textAlign: 'left', fontWeight: 700, color: w === targetWeek ? 'var(--blue-light)' : 'var(--purple-light)' }}>{date}</td>
                            {METRICS.map(col => <td key={col.key} style={tdS}>{col.fmt(m[col.key])}</td>)}
                          </tr>
                        ))}
                        {(() => {
                          const avg = calcDailyAvg(filteredData.filter(d => d.week === w));
                          return (
                            <tr style={{ borderTop: '2px solid var(--border)', background: 'rgba(245,158,11,0.04)' }}>
                              <td style={{ ...tdS, textAlign: 'left', fontWeight: 800, color: 'var(--amber-light)' }}>DAILY AVG</td>
                              {METRICS.map(col => <td key={col.key} style={{ ...tdS, fontWeight: 700, color: 'var(--amber-light)' }}>{col.fmt(avg[col.key])}</td>)}
                            </tr>
                          );
                        })()}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}

          {/* Target Week breakdowns */}
          {weekMap[targetWeek]?.rawRows && weekMap[targetWeek].rawRows.length > 0 && (
            <>
              <DailyBreakdown rows={weekMap[targetWeek].rawRows} label={`Week ${targetWeek} (Target)`} />
              <CampaignBreakdown rows={weekMap[targetWeek].rawRows} label={`Week ${targetWeek} (Target)`} />
            </>
          )}

          {/* Segment Comparison (Combined Seg) — Week by Week */}
          {!isJourneyView && !isMasterView && (
            <WeekSegmentCompare weekMap={weekMap} targetWeek={targetWeek} allWeeks={allWeeks} combinedSegFilter={f?.combinedSeg} />
          )}


        </>
      )}
    </div>
  );
}

function buildDailyRows(rows) {
  const byDate = {};
  rows.forEach(d => {
    const dStr = d.Campaign_Start_Date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    if (!byDate[dStr]) byDate[dStr] = { rows: [], dateObj: d.Campaign_Start_Date };
    byDate[dStr].rows.push(d);
  });
  return Object.entries(byDate).map(([date, { rows, dateObj }]) => ({ date, metrics: calcMetrics(rows), dateObj })).sort((a, b) => b.dateObj - a.dateObj);
}

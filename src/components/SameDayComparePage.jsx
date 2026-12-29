import { useState, useMemo, useRef, useEffect } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';
import { CalendarDays, Radio, SlidersHorizontal, Tag, BarChart3, Layers, Award, TrendingUp, ChevronDown, ChevronUp } from 'lucide-react';
import { subMonths, subDays, startOfDay, format, isBefore } from 'date-fns';
import { calcMetrics } from '../hooks/useData';
import { ExportControls } from './ExportControls';
import { DeltaMetricsTable } from './DeltaMetricsTable';
import { MetricPivot, DimensionMetricPivotGroup, CrossDimensionMetricPivotGroup, MAIN_METRICS } from './PivotTables';
import { PageFilterBar } from './PageFilterBar';

const fmtN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtP = v => `${(v || 0).toFixed(2)}%`;
const fmtR = v => `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtC = v => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;

const METRICS = [
  { key: 'campCount',    label: 'Camps',       fmt: fmtN,  isReverse: false },
  { key: 'sent',         label: 'Sent',        fmt: fmtN,  isReverse: false },
  { key: 'delivered',    label: 'Delivered',   fmt: fmtN,  isReverse: false },
  { key: 'clicks',       label: 'Clicks',      fmt: fmtN,  isReverse: false },
  { key: 'orders',       label: 'CRM Orders',      fmt: fmtN,  isReverse: false },
  { key: 'cost',         label: 'Cost',        fmt: fmtC,  isReverse: true  },
  { key: 'deliveryRate', label: 'Del %',       fmt: fmtP,  isReverse: false },
  { key: 'ctr',          label: 'CTR',         fmt: fmtP,  isReverse: false },
  { key: 'cr',           label: 'Conv Rate',   fmt: fmtP,  isReverse: false },
  { key: 'cpc',          label: 'CPC',         fmt: fmtR,  isReverse: true  },
  { key: 'cpo',          label: 'CPO',         fmt: fmtR,  isReverse: true  },
];

function SortIcon({ col, sortConfig }) {
  if (sortConfig.key !== col) return <span style={{ opacity: 0.3, fontSize: '0.6rem', marginLeft: '3px' }}>▼</span>;
  return <span style={{ color: 'var(--blue-light)', fontSize: '0.6rem', marginLeft: '3px' }}>{sortConfig.direction === 'asc' ? '▲' : '▼'}</span>;
}


const PRODUCT_LINE_METRICS = [
  ...METRICS,
];

const thS = { padding: '4px 8px', textAlign: 'right', fontWeight: 800, fontSize: '0.62rem', color: 'var(--text-dim)', borderBottom: '2px solid var(--border)', background: 'var(--bg2)', whiteSpace: 'normal', textTransform: 'uppercase', letterSpacing: '0.04em', position: 'sticky', top: 0, zIndex: 2, lineHeight: '1.1' };
const tdS = { padding: '4px 8px', textAlign: 'right', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap', fontSize: '0.72rem', color: 'var(--text)' };

function buildGroupMap(rows, groupKey) {
  const map = {};
  rows.forEach(d => {
    const k = d[groupKey] || 'Unknown';
    if (!map[k]) map[k] = [];
    map[k].push(d);
  });
  const result = {};
  Object.entries(map).forEach(([k, rs]) => { result[k] = calcMetrics(rs); });
  return result;
}

// ── Shared Pivot Table — stacked date headers and compact delta ──


// ── Month-on-Month (MoM) Comparison ──
 
// ── Dimension Metric Pivot ──


// ── Top & Bottom Campaigns ──
function TopBottomCampaigns({ campaigns, sortMetric }) {
  const topRef = useRef(null);
  const botRef = useRef(null);
  const isReverse = ['cpo', 'cost', 'cpc'].includes(sortMetric);
  const sorted = useMemo(() => {
    const valid = campaigns.filter(c => c.sent > 0);
    return [...valid].sort((a, b) => isReverse ? (a[sortMetric] - b[sortMetric]) : (b[sortMetric] - a[sortMetric]));
  }, [campaigns, sortMetric, isReverse]);
  const top10 = sorted.slice(0, 10);
  const bot10 = sorted.slice(-10).reverse();

  const renderTable = (list, label, color, ref) => {
    const total = { name: 'TOTAL', sent: 0, delivered: 0, clicks: 0, orders: 0, cost: 0 };
    list.forEach(r => {
      total.sent += r.sent; total.delivered += r.delivered;
      total.clicks += r.clicks; total.orders += r.orders; total.cost += r.cost;
    });
    total.deliveryRate = total.sent ? (total.delivered / total.sent) * 100 : 0;
    total.ctr = total.delivered ? (total.clicks / total.delivered) * 100 : 0;
    total.cr = total.clicks ? (total.orders / total.clicks) * 100 : 0;
    total.cpc = total.clicks ? total.cost / total.clicks : 0;
    total.cpo = total.orders ? total.cost / total.orders : 0;

    return (
      <div style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color, textTransform: 'uppercase' }}>{label}</div>
          <ExportControls targetRef={ref} title={label.replace(/[^a-z0-9]/gi, '_')} />
        </div>
        <div ref={ref} style={{ overflowX: 'auto', background: 'var(--bg2)', borderRadius: '8px', border: '1px solid var(--border)' }}>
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
              {list.length > 0 && (
                <tr style={{ background: 'var(--surface)', borderTop: '2px solid var(--border)' }}>
                  <td style={{ ...tdS, textAlign: 'left', fontWeight: 800, color: 'var(--text)' }}>{total.name}</td>
                  {METRICS.map(m => <td key={m.key} style={{ ...tdS, fontWeight: 800, color: 'var(--text)' }}>{m.fmt(total[m.key])}</td>)}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };
  return <>{renderTable(top10, `🏆 Top 10 by ${sortMetric.toUpperCase()}`, '#22c55e', topRef)}{renderTable(bot10, `⚠️ Bottom 10 by ${sortMetric.toUpperCase()}`, '#ef4444', botRef)}</>;
}

// ── Daily Breakdown ── Image 1 style: flat table with DAILY AVG row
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
      const d = startOfDay(r.Campaign_Start_Date).getTime();
      if (!map[d]) map[d] = { rows: [], label: format(r.Campaign_Start_Date, 'dd MMM yyyy') };
      map[d].rows.push(r);
    });
    const days = Object.entries(map).sort(([a],[b]) => b - a).map(([k, v]) => ({
      key: k, label: v.label, metrics: calcMetrics(v.rows),
    }));
    // Daily average: average each metric across all days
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
    <div className="section-card" style={{ padding: '0', overflow: 'hidden' }}>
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

// ── Campaign Breakdown ── Image 2 style: flat table with TOTAL row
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

// ── Historical Compare Table (Interleaved) ──
function HistoricalCompareTable({ f, startDate, endDate }) {
  const [compareMonthIdx, setCompareMonthIdx] = useState(1);

  const historicalCompareData = useMemo(() => {
    if (!startDate || !endDate) return [];
    
    const days = [];
    let cur = startOfDay(startDate);
    const end = startOfDay(endDate);
    while (!isBefore(end, cur)) {
      days.push(new Date(cur));
      cur = new Date(cur);
      cur.setDate(cur.getDate() + 1);
    }

    const res = [];
    const baseData = f.filteredData;
    
    const getDayMetrics = (targetDate) => {
      const dStart = startOfDay(targetDate);
      const rows = baseData.filter(d => d.Campaign_Start_Date.getTime() === dStart.getTime());
      if (!rows.length) return null;
      const m = calcMetrics(rows);
      return {
        dateLabel: `${targetDate.getDate()}-${targetDate.toLocaleString('default', { month: 'short' })}`,
        timestamp: targetDate.getTime(),
        ...m
      };
    };

    days.forEach(d => {
      const mComp = new Date(d); mComp.setMonth(mComp.getMonth() - compareMonthIdx);
      const rComp = getDayMetrics(mComp);
      if (rComp) {
        rComp.isCompare = true;
        res.push(rComp);
      }

      const r0 = getDayMetrics(d);
      if (r0) {
        r0.isCompare = false;
        res.push(r0);
      }
    });
    
    return res;
  }, [startDate, endDate, f.filteredData, compareMonthIdx]);

  if (!historicalCompareData.length) return null;

  return (
    <div className="section-card" style={{ marginTop: '24px', padding: '22px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text)' }}>
          <CalendarDays size={17} color="var(--amber-light)" /> Date-wise Historical Compare
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 600 }}>COMPARE WITH:</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            {[1, 2, 3, 4, 5, 6].map(idx => (
              <button key={idx} onClick={() => setCompareMonthIdx(idx)} style={{
                padding: '4px 10px', fontSize: '0.68rem', fontWeight: 700, borderRadius: '6px', cursor: 'pointer', border: 'none',
                background: compareMonthIdx === idx ? 'var(--blue)' : 'var(--surface2)', color: compareMonthIdx === idx ? '#fff' : 'var(--text-muted)',
              }}>{idx}M AGO</button>
            ))}
          </div>
        </div>
      </div>
      <div style={{ overflowX: 'auto', maxHeight: '500px', background: 'var(--bg2)', borderRadius: '8px', border: '1px solid var(--border)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead style={{ position: 'sticky', top: 0, background: 'var(--bg2)', zIndex: 10 }}>
            <tr>
              <th style={{...thS, textAlign: 'left'}}>Date</th>
              <th style={{...thS, textAlign: 'right'}}>Sum of Sent</th>
              <th style={{...thS, textAlign: 'right'}}>Sum of Delivered</th>
              <th style={{...thS, textAlign: 'right'}}>Sum of Clicks</th>
              <th style={{...thS, textAlign: 'right'}}>Sum of Orders</th>
              <th style={{...thS, textAlign: 'right', color: 'var(--blue-light)'}}>CTR</th>
              <th style={{...thS, textAlign: 'right', color: 'var(--purple-light)'}}>CVR</th>
              <th style={{...thS, textAlign: 'right'}}>Delivered %</th>
            </tr>
          </thead>
          <tbody>
            {historicalCompareData.map((d, i) => {
              const bg = d.isCompare ? 'rgba(234,179,8,0.06)' : 'rgba(59,130,246,0.05)';
              const txtColor = d.isCompare ? 'var(--amber-light)' : 'var(--blue-light)';
              return (
                <tr key={i} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                  <td style={{...tdS, textAlign: 'left', fontWeight: 700, background: bg, color: txtColor}}>{d.dateLabel}</td>
                  <td style={{...tdS, textAlign: 'right'}}>{fmtN(d.sent)}</td>
                  <td style={{...tdS, textAlign: 'right'}}>{fmtN(d.delivered)}</td>
                  <td style={{...tdS, textAlign: 'right'}}>{fmtN(d.clicks)}</td>
                  <td style={{...tdS, textAlign: 'right'}}>{fmtN(d.orders)}</td>
                  <td style={{...tdS, textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)'}}>{fmtP(d.ctr)}</td>
                  <td style={{...tdS, textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)'}}>{fmtP(d.cr)}</td>
                  <td style={{...tdS, textAlign: 'right'}}>{fmtP(d.deliveryRate)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Segment Comparison (Combined Seg) ──


function ProductLineContributionSameDay({ rangeMap }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeMetric, setActiveMetric] = useState('orders');
  const tableRef = useRef(null);

  const productLines = useMemo(() => {
    const s = new Set();
    ['target', 'c1', 'c2', 'c3'].forEach(k => {
      const gMap = rangeMap[k]?.groupMap?.productSegment || {};
      Object.keys(gMap).forEach(p => {
        if (p && p !== 'Unknown') s.add(p);
      });
    });
    return Array.from(s).sort();
  }, [rangeMap]);

  const metricConfig = PRODUCT_LINE_METRICS.find(m => m.key === activeMetric) || PRODUCT_LINE_METRICS[4]; // default orders

  const chartData = useMemo(() => {
    return productLines.map(prod => {
      const displayName = prod;
const getVal = (key) => {
        const m = rangeMap[key]?.groupMap?.productSegment?.[prod];
        if (!m) return 0;
        if (activeMetric === 'cr') return m.cr || 0;
        if (activeMetric === 'deliveryRate') return m.deliveryRate || 0;
        return m[activeMetric] || 0;
      };

      return {
        name: displayName,
        'Target': getVal('target'),
        '1M Ago': getVal('c1'),
        '2M Ago': getVal('c2'),
        '3M Ago': getVal('c3'),
      };
    });
  }, [productLines, rangeMap, activeMetric]);

  
  const thSg = { padding: '5px 10px', fontWeight: 800, fontSize: '0.62rem', color: 'var(--text-dim)', borderBottom: '2px solid var(--border)', background: 'var(--surface)', whiteSpace: 'nowrap', textTransform: 'uppercase', textAlign: 'right' };
  const tdSg = { padding: '6px 10px', borderBottom: '1px solid var(--border)', fontSize: '0.73rem', textAlign: 'right', whiteSpace: 'nowrap' };

  return (
    <div className="section-card" style={{ padding: '0', overflow: 'hidden', marginBottom: '24px' }}>
      <div
        style={{ padding: '14px 20px', fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', cursor: 'pointer', userSelect: 'none', borderBottom: isOpen ? '1px solid var(--border)' : 'none', background: 'var(--surface)' }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <BarChart3 size={16} color="var(--purple-light)" style={{ marginRight: '10px' }} />
        Product Line Contribution (Same Day Comparison)
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>{isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
        </span>
      </div>

      {isOpen && (
        <div style={{ padding: '22px 24px' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
            <ExportControls targetRef={tableRef} title={`Product-Line-Contribution-SameDay-${activeMetric}`} />
          </div>

          {/* Metric selection pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '20px', background: 'rgba(10,15,28,0.5)', padding: '4px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
            {METRICS.map(m => {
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
                <Bar isAnimationActive={false} dataKey="Target" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={16} />
                <Bar isAnimationActive={false} dataKey="1M Ago" fill="#a855f7" radius={[4, 4, 0, 0]} barSize={16} />
                <Bar isAnimationActive={false} dataKey="2M Ago" fill="#fb923c" radius={[4, 4, 0, 0]} barSize={16} />
                <Bar isAnimationActive={false} dataKey="3M Ago" fill="#a3e635" radius={[4, 4, 0, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Detailed performance comparison table */}
          <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ ...thSg, textAlign: 'left', background: 'var(--surface)' }}>Product Line</th>
                  <th style={thSg}>Target</th>
                  <th style={thSg}>1M Ago</th>
                  <th style={thSg}>2M Ago</th>
                  <th style={thSg}>3M Ago</th>
                  <th style={{ ...thSg, color: 'var(--amber-light)' }}>MoM Δ%</th>
                </tr>
              </thead>
              <tbody>
                {chartData.map(row => {
                  const targetVal = row['Target'];
                  const m1Val = row['1M Ago'];
                  const momDiff = targetVal - m1Val;
                  const momPct = m1Val !== 0 ? (momDiff / Math.abs(m1Val)) * 100 : 0;
                  const isFlat = Math.abs(momDiff) < 0.001;
                  const isGood = isFlat ? null : metricConfig.isReverse ? momDiff < 0 : momDiff > 0;
                  const dColor = isFlat ? 'var(--text-dim)' : isGood ? '#34d399' : '#f87171';

                  return (
                    <tr key={row.name} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <td style={{ ...tdSg, textAlign: 'left', fontWeight: 800, color: '#fff' }}>{row.name}</td>
                      <td style={{ ...tdSg, fontWeight: 700, color: 'var(--blue-light)' }}>{metricConfig.fmt(targetVal)}</td>
                      <td style={tdSg}>{metricConfig.fmt(m1Val)}</td>
                      <td style={tdSg}>{metricConfig.fmt(row['2M Ago'])}</td>
                      <td style={tdSg}>{metricConfig.fmt(row['3M Ago'])}</td>
                      <td style={{ ...tdSg, fontWeight: 700, color: dColor }}>
                        {isFlat ? '—' : `${momPct > 0 ? '+' : ''}${momPct.toFixed(1)}%`}
                      </td>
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

export function SameDayComparePage({ f, showTargetDate = false, isRecurring = false, hideFilterBar = false, isJourneyView = false }) {
  const { filteredData } = f;
  const [sT, setST] = useState(null);
  const [eT, setET] = useState(null);
  const [sC1, setSC1] = useState(null); const [eC1, setEC1] = useState(null);
  const [sC2, setSC2] = useState(null); const [eC2, setEC2] = useState(null);
  const [sC3, setSC3] = useState(null); const [eC3, setEC3] = useState(null);
  const [sC4, setSC4] = useState(null); const [eC4, setEC4] = useState(null);
  const [sC5, setSC5] = useState(null); const [eC5, setEC5] = useState(null);
  const [sC6, setSC6] = useState(null); const [eC6, setEC6] = useState(null);

  const [campSortMetric, setCampSortMetric] = useState('orders');
  const [deltaCompareIdx, setDeltaCompareIdx] = useState(1);
  const [showDeltaSection, setShowDeltaSection] = useState(false);
  const defaultRange = useMemo(() => {
    const today = new Date();
    const end = subDays(today, 3);
    let start;
    if (today.getDate() > 3) {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
    } else {
      start = subMonths(new Date(today.getFullYear(), today.getMonth(), 1), 1);
    }
    return {
      start: startOfDay(start),
      end: startOfDay(end)
    };
  }, []);

  const targetStart = sT || defaultRange.start;
  const targetEnd   = eT || defaultRange.end;
  const diff = (targetStart && targetEnd) ? Math.round((targetEnd.getTime() - targetStart.getTime()) / 86400000) : 0;
  const calcEnd = (s) => s ? new Date(s.getTime() + diff * 86400000) : null;

  const start1 = sC1 || (targetStart ? subMonths(targetStart, 1) : null); const end1 = eC1 || calcEnd(start1);
  const start2 = sC2 || (targetStart ? subMonths(targetStart, 2) : null); const end2 = eC2 || calcEnd(start2);
  const start3 = sC3 || (targetStart ? subMonths(targetStart, 3) : null); const end3 = eC3 || calcEnd(start3);
  const start4 = sC4 || (targetStart ? subMonths(targetStart, 4) : null); const end4 = eC4 || calcEnd(start4);
  const start5 = sC5 || (targetStart ? subMonths(targetStart, 5) : null); const end5 = eC5 || calcEnd(start5);
  const start6 = sC6 || (targetStart ? subMonths(targetStart, 6) : null); const end6 = eC6 || calcEnd(start6);

  const ranges = useMemo(() => {
    if (!targetStart || !targetEnd) return [];
    return [
      { key: 'target', label: `Target (${format(targetStart, 'dd MMM')}-${format(targetEnd, 'dd MMM')})`, s: targetStart, e: targetEnd },
      { key: 'c1', label: `1M Ago (${start1 ? format(start1, 'dd MMM') : ''})`, s: start1, e: end1 },
      { key: 'c2', label: `2M Ago (${start2 ? format(start2, 'dd MMM') : ''})`, s: start2, e: end2 },
      { key: 'c3', label: `3M Ago (${start3 ? format(start3, 'dd MMM') : ''})`, s: start3, e: end3 },
      { key: 'c4', label: `4M Ago (${start4 ? format(start4, 'dd MMM') : ''})`, s: start4, e: end4 },
      { key: 'c5', label: `5M Ago (${start5 ? format(start5, 'dd MMM') : ''})`, s: start5, e: end5 },
      { key: 'c6', label: `6M Ago (${start6 ? format(start6, 'dd MMM') : ''})`, s: start6, e: end6 },
    ];
  }, [targetStart, targetEnd, start1, end1, start2, end2, start3, end3, start4, end4, start5, end5, start6, end6]);

  const rangeMap = useMemo(() => {
    const map = {};
    ranges.forEach(r => {
      const fromMs = r.s ? startOfDay(r.s).getTime() : null;
      const toMs = r.e ? startOfDay(r.e).getTime() : null;
      const rows = fromMs == null || toMs == null ? [] : filteredData.filter(d => {
        const t = d.dateMs ?? startOfDay(d.Campaign_Start_Date).getTime();
        return t >= fromMs && t <= toMs;
      });

      const campMap = {};
      rows.forEach(d => {
        const cn = d.campaignName || 'Unknown';
        if (!campMap[cn]) campMap[cn] = [];
        campMap[cn].push(d);
      });
      const campaigns = Object.entries(campMap).map(([name, rs]) => ({ name, ...calcMetrics(rs) }));

      const topMetrics = calcMetrics(rows);

      const groupMap = {
        channel: buildGroupMap(rows, 'channel'),
        audienceType: buildGroupMap(rows, 'audienceType'),
        marketingType: buildGroupMap(rows, 'marketingType'),
        finalSegment: buildGroupMap(rows, 'finalSegment'),
        productSegment: buildGroupMap(rows, 'productSegment'),
        combinedSegment: buildGroupMap(rows, 'combinedSegment'),
        journeyName: buildGroupMap(rows, 'journeyName'),
      };

      map[r.key] = {
        metrics: topMetrics,
        groupMap,
        campaigns,
        rawRows: rows,
      };
    });
    return map;
  }, [ranges, filteredData]);


  const secTitle = { fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' };

  const isNoData = !filteredData || filteredData.length === 0;
  if (!targetStart || isNoData) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {!hideFilterBar && <PageFilterBar filters={f} show={{ product: true, channel: true, audience: true, experimental: true, combinedSeg: true, targetDate: showTargetDate, compareDate: false, compareMode: false }} />}
        <div className="section-card" style={{ padding: '60px', textAlign: 'center', background: 'var(--surface)' }}>
          <div style={{ color: 'var(--rose-light)', fontWeight: 800, fontSize: '1.2rem', marginBottom: '10px' }}>
            {isNoData ? 'No Data Found' : 'No Target Date Selected'}
          </div>
          <div style={{ color: 'var(--text-dim)', fontSize: '0.9rem', marginBottom: isNoData ? '20px' : '0' }}>
            {isNoData 
              ? 'No campaigns match your active filter selections. Please adjust your filters or click reset to restore defaults.' 
              : 'Please select a date in the Master page or above.'}
          </div>
          {isNoData && (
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
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {!hideFilterBar && <PageFilterBar filters={f} show={{ product: true, channel: true, audience: true, experimental: true, combinedSeg: true, targetDate: showTargetDate, compareDate: false, compareMode: false }} />}

      {/* S1: Metric Pivot with embedded date headers */}
      <div className="section-card" style={{ padding: '22px 24px' }}>
        <div style={{ ...secTitle, marginBottom: '20px' }}><CalendarDays size={17} color="var(--blue-light)" /> Metric Range Comparison</div>
        <MetricPivot 
          dataMap={rangeMap} 
          colKeys={ranges.map(r => r.key)} 
          targetKey={ranges[0]?.key}
          metrics={MAIN_METRICS}
          colLabels={ranges.map((r, i) => {
            const dateSetters = [
              { setS: setST, setE: setET },
              { setS: setSC1, setE: setEC1 },
              { setS: setSC2, setE: setEC2 },
              { setS: setSC3, setE: setEC3 },
              { setS: setSC4, setE: setEC4 },
              { setS: setSC5, setE: setEC5 },
              { setS: setSC6, setE: setEC6 },
            ];
            const dpIn = { background: 'var(--surface2)', border: '1px solid var(--border2)', borderRadius: '4px', color: 'var(--text)', padding: '2px 4px', fontSize: '0.6rem', fontFamily: 'inherit', width: '80px', outline: 'none', cursor: 'pointer', textAlign: 'center', fontWeight: 600, marginTop: '4px' };
            return (
              <div key={r.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span style={{ color: i === 0 ? 'var(--blue-light)' : 'var(--purple-light)', fontWeight: 900, fontSize: '0.68rem', letterSpacing: '0.04em' }}>{r.label.split(' (')[0]}</span>
                {dateSetters[i] && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'center', marginTop: '4px' }}>
                    <DatePicker selected={r.s} onChange={d => dateSetters[i].setS(d)} dateFormat="dd MMM yy" customInput={<input style={dpIn} readOnly />} portalId="portal-root" />
                    <DatePicker selected={r.e} onChange={d => dateSetters[i].setE(d)} dateFormat="dd MMM yy" customInput={<input style={dpIn} readOnly />} portalId="portal-root" />
                  </div>
                )}
              </div>
            );
          })}
        />
      </div>

      {/* Product Line Contribution Section */}
      <ProductLineContributionSameDay rangeMap={rangeMap} ranges={ranges} />

      {/* Dimension Range Views */}
      {isJourneyView && <DimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label.split(' (')[0])} targetKey={ranges[0]?.key} groupKey="journeyName" title="Journey-wise Performance" icon={Layers} />}
      {!isRecurring && <DimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label.split(' (')[0])} targetKey={ranges[0]?.key} groupKey="channel" title="Channel-wise Performance" icon={Radio} />}
      {!isJourneyView && <DimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label.split(' (')[0])} targetKey={ranges[0]?.key} groupKey="audienceType" title="Audience-wise Performance" icon={SlidersHorizontal} />}
      <DimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label.split(' (')[0])} targetKey={ranges[0]?.key} groupKey="productSegment" title="Product-wise Performance" icon={Layers} />
      {!isJourneyView && <DimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label.split(' (')[0])} targetKey={ranges[0]?.key} groupKey="combinedSegment" title="Segment Performance" icon={Layers} />}

      {/* S4: Marketing Type */}
      {!isJourneyView && !isRecurring && (
        <DimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label.split(' (')[0])} targetKey={ranges[0]?.key} groupKey="marketingType" title="Marketing Type Performance" icon={Tag} />
      )}

      {/* S5: Product × Marketing Type */}
      {!isJourneyView && (
        <CrossDimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label.split(' (')[0])} targetKey={ranges[0]?.key} primaryKey="productSegment" secondaryKey="marketingType" title="Product × Mktg Type Performance" icon={Layers} />
      )}

      {/* S5b: Product × Audience */}
      {!isJourneyView && (
        <CrossDimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label.split(' (')[0])} targetKey={ranges[0]?.key} primaryKey="productSegment" secondaryKey="audienceType" title="Product × Audience Performance" icon={Layers} />
      )}

      {/* S5c: Product × Channel */}
      {!isJourneyView && (
        <CrossDimensionMetricPivotGroup dataMap={rangeMap} colKeys={ranges.map(r=>r.key)} colLabels={ranges.map(r=>r.label.split(' (')[0])} targetKey={ranges[0]?.key} primaryKey="productSegment" secondaryKey="channel" title="Product × Channel Performance" icon={Radio} />
      )}

      {/* S6: Delta Analysis */}
      {!isRecurring && !isJourneyView && (
        <div className="section-card" style={{ padding: '22px 24px' }}>
          <div style={{ ...secTitle, marginBottom: '10px', cursor: 'pointer' }} onClick={() => setShowDeltaSection(!showDeltaSection)}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <TrendingUp size={17} color="var(--blue-light)" /> Delta Analysis <span className="section-badge">Target vs {deltaCompareIdx}M Ago</span>
              <span style={{ fontSize: '0.7rem', color: 'var(--blue)', background: 'rgba(59,130,246,0.1)', padding: '2px 6px', borderRadius: '4px' }}>
                {showDeltaSection ? 'Hide' : 'Show'}
              </span>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: '6px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 600 }}>COMPARE WITH:</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                {[1, 2, 3, 4, 5, 6].map(idx => (
                  <button key={idx} onClick={() => setDeltaCompareIdx(idx)} style={{
                    padding: '4px 10px', fontSize: '0.68rem', fontWeight: 700, borderRadius: '6px', cursor: 'pointer', border: 'none',
                    background: deltaCompareIdx === idx ? 'var(--blue)' : 'var(--surface2)', color: deltaCompareIdx === idx ? '#fff' : 'var(--text-muted)',
                  }}>{idx}M AGO</button>
                ))}
              </div>
            </div>
          </div>
          {showDeltaSection && (() => {
            const currRows = rangeMap.target.rawRows || [];
            const prevRows = rangeMap[ranges[deltaCompareIdx]?.key]?.rawRows || [];
            if (!currRows.length) return <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>No data for target range.</div>;
            return (
              <>
                {isJourneyView ? (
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
                )}
              </>
            );
          })()}
        </div>
      )}

      {/* S6.5: Daily & Campaign Breakdown */}
      {(() => {
        const rows = rangeMap.target.rawRows || [];
        const tLabel = ranges[0]?.label?.split(' (')[0] || 'Target';
        if (!rows.length) return null;
        return (
          <>
            <DailyBreakdown rows={rows} label={tLabel} />
            <CampaignBreakdown rows={rows} label={tLabel} />
          </>
        );
      })()}

      {/* S6.6: Date-wise Historical Compare */}
      {!isRecurring && !isJourneyView && <HistoricalCompareTable f={f} startDate={targetStart} endDate={targetEnd} />}

      {/* S7: Top/Bottom Campaigns */}

      <div className="section-card" style={{ padding: '22px 24px' }}>
        <div style={{ ...secTitle, marginBottom: '10px' }}>
          <Award size={17} color="var(--amber-light)" /> Top & Bottom 10 Campaigns (Target Range)
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            {['sent', 'clicks', 'orders', 'ctr', 'cr', 'cpo'].map(m => (
              <button key={m} onClick={() => setCampSortMetric(m)} style={{ padding: '4px 10px', fontSize: '0.68rem', fontWeight: 700, borderRadius: '6px', cursor: 'pointer', border: 'none', background: campSortMetric === m ? 'var(--blue)' : 'var(--surface2)', color: campSortMetric === m ? '#fff' : 'var(--text-muted)' }}>{m.toUpperCase()}</button>
            ))}
          </div>
        </div>
        <TopBottomCampaigns campaigns={rangeMap.target.campaigns} sortMetric={campSortMetric} />
      </div>
    </div>
  );
}


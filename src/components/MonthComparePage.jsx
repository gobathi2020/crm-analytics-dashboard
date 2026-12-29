import { useState, useMemo, useRef, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';
import { calcMetrics } from '../hooks/useData';
import { usePageFilters } from '../hooks/usePageFilters';
import { PageFilterBar, Sel } from './PageFilterBar';
import { MetricPivot, DimensionMetricPivotGroup, CrossDimensionMetricPivotGroup } from './PivotTables';
import { CalendarDays, Radio, Users, SlidersHorizontal, Layers, Award, ChevronDown, ChevronUp, BarChart3 } from 'lucide-react';
import { format, startOfDay } from 'date-fns';
import { ExportControls } from './ExportControls';

function SortIcon({ col, sortConfig }) {
  if (sortConfig.key !== col) return <span style={{ opacity: 0.3, fontSize: '0.6rem', marginLeft: '3px' }}>▼</span>;
  return <span style={{ color: 'var(--blue-light)', fontSize: '0.6rem', marginLeft: '3px' }}>{sortConfig.direction === 'asc' ? '▲' : '▼'}</span>;
}


const fmtN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtP = v => `${(v || 0).toFixed(2)}%`;
const fmtR = v => `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtC = v => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;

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


function buildGroupMap(rows, groupKey) {
  const map = {};
  rows.forEach(d => {
    const rawVal = d[groupKey];
    const k = typeof rawVal === 'string' ? rawVal.trim() : (rawVal || 'Unknown');
    if (!map[k]) map[k] = [];
    map[k].push(d);
  });
  const result = {};
  Object.entries(map).forEach(([k, rs]) => {
    result[k] = calcMetrics(rs);
  });
  return result;
}

const MONTHLY_CHART_METRICS = [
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

function ProductLineContributionMonthly({ dataMap, selectedMonths, targetMonth }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeMetric, setActiveMetric] = useState('orders');
  const tableRef = useRef(null);

  const productLines = useMemo(() => {
    const s = new Set();
    selectedMonths.forEach(m => {
      const gMap = dataMap[m.key]?.groupMap?.productSegment || {};
      Object.keys(gMap).forEach(p => {
        if (p && p !== 'Unknown') s.add(p);
      });
    });
    return Array.from(s).sort();
  }, [selectedMonths, dataMap]);

  const metricConfig = MONTHLY_CHART_METRICS.find(m => m.key === activeMetric) || MONTHLY_CHART_METRICS[3]; // default orders

  const chartData = useMemo(() => {
    return productLines.map(prod => {
      const displayName = prod;
const row = { name: displayName };
      selectedMonths.forEach(m => {
        const item = dataMap[m.key]?.groupMap?.productSegment?.[prod];
        let val = 0;
        if (item) {
          if (activeMetric === 'cr') val = item.cr || 0;
          else if (activeMetric === 'ctr') val = item.ctr || 0;
          else if (activeMetric === 'dr') val = item.deliveryRate || 0;
          else val = item[activeMetric] || 0;
        }
        row[m.label] = val;
      });
      return row;
    });
  }, [productLines, selectedMonths, dataMap, activeMetric]);

  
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
        Product Line Contribution (Month-onMonth Comparison)
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>{isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
        </span>
      </div>

      {isOpen && (
        <div style={{ padding: '22px 24px' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
            <ExportControls targetRef={tableRef} title={`Product-Line-Contribution-Monthly-${activeMetric}`} />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '20px', background: 'rgba(10,15,28,0.5)', padding: '4px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
            {MONTHLY_CHART_METRICS.map(m => {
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
                {selectedMonths.map((m, idx) => (
                  <Bar isAnimationActive={false}
                    key={m.key}
                    dataKey={m.label}
                    name={m.key === targetMonth ? `Target ${m.label}` : m.label}
                    fill={colors[idx % colors.length]}
                    radius={[4, 4, 0, 0]}
                    barSize={Math.max(8, 32 / selectedMonths.length)}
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
                  {selectedMonths.map(m => (
                    <th key={m.key} style={thSg}>{m.key === targetMonth ? `Target ${m.label}` : m.label}</th>
                  ))}
                  {selectedMonths.length > 1 && (
                    <th style={{ ...thSg, color: 'var(--amber-light)' }}>MoM Δ%</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {chartData.map(row => {
                  const targetLabel = selectedMonths[0]?.label;
                  const compareLabel = selectedMonths.length > 1 ? selectedMonths[1]?.label : null;
                  const targetVal = targetLabel ? (row[targetLabel] || 0) : 0;
                  const compareVal = compareLabel ? (row[compareLabel] || 0) : 0;
                  const momDiff = targetVal - compareVal;
                  const momPct = compareVal !== 0 ? (momDiff / Math.abs(compareVal)) * 100 : 0;
                  const isFlat = Math.abs(momDiff) < 0.001;
                  const isGood = isFlat ? null : metricConfig.isReverse ? momDiff < 0 : momDiff > 0;
                  const dColor = isFlat ? 'var(--text-dim)' : isGood ? '#34d399' : '#f87171';

                  return (
                    <tr key={row.name} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <td style={{ ...tdSg, textAlign: 'left', fontWeight: 800, color: '#fff' }}>{row.name}</td>
                      {selectedMonths.map(m => (
                        <td key={m.key} style={{ ...tdSg, fontWeight: m.key === targetMonth ? 700 : 500, color: m.key === targetMonth ? 'var(--blue-light)' : 'var(--text)' }}>
                          {metricConfig.fmt(row[m.label] || 0)}
                        </td>
                      ))}
                      {selectedMonths.length > 1 && (
                        <td style={{ ...tdSg, fontWeight: 700, color: dColor }}>
                          {isFlat ? '—' : `${momPct > 0 ? '+' : ''}${momPct.toFixed(1)}%`}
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

export function MonthComparePage({ rawData }) {
  const filters = usePageFilters(rawData, { pageKey: 'month_compare' });
  const { filteredData } = filters;

  const [lookback, setLookback] = useState(5);
  const [targetMonth, setTargetMonth] = useState(() => {
    const s = new Set();
    rawData.forEach(d => {
      if (d.monthKey) s.add(d.monthKey);
    });
    return Array.from(s).sort((a, b) => b.localeCompare(a))[0] || '';
  });

  // 1. Gather all unique months present in rawData
  const allMonths = useMemo(() => {
    const s = new Set();
    const map = {};
    rawData.forEach(d => {
      if (d.monthKey) {
        s.add(d.monthKey);
        map[d.monthKey] = d.monthLabel;
      }
    });
    return Array.from(s)
      .sort((a, b) => b.localeCompare(a))
      .map(k => ({ key: k, label: map[k] }));
  }, [rawData]);

  // 2. Select lookback months starting from targetMonth
  const selectedMonths = useMemo(() => {
    if (!targetMonth || !allMonths.length) return [];
    const idx = allMonths.findIndex(m => m.key === targetMonth);
    if (idx === -1) return [];
    return allMonths.slice(idx, idx + (lookback === 'all' ? allMonths.length : lookback));
  }, [targetMonth, allMonths, lookback]);

  const colKeys = useMemo(() => selectedMonths.map(m => m.key), [selectedMonths]);
  const colLabels = useMemo(() => selectedMonths.map(m => m.label), [selectedMonths]);

  // 3. Build aggregated dataMap for the selected months
  const dataMap = useMemo(() => {
    const map = {};
    selectedMonths.forEach(m => {
      const monthRows = filteredData.filter(d => d.monthKey === m.key);
      const topMetrics = calcMetrics(monthRows);

      const groupMap = {
        channel: buildGroupMap(monthRows, 'channel'),
        audienceType: buildGroupMap(monthRows, 'audienceType'),
        productSegment: buildGroupMap(monthRows, 'productSegment'),
        combinedSegment: buildGroupMap(monthRows, 'combinedSegment'),
      };

      map[m.key] = {
        metrics: topMetrics,
        groupMap,
        rawRows: monthRows,
      };
    });
    return map;
  }, [filteredData, selectedMonths]);

  if (!targetMonth) {
    return <div style={{ color: 'var(--text-muted)', padding: '20px' }}>Loading months...</div>;
  }


  const secTitle = { 
    fontSize: '0.88rem', 
    fontWeight: 800, 
    color: 'var(--text)', 
    marginBottom: '16px', 
    display: 'flex', 
    alignItems: 'center', 
    gap: '10px', 
    flexWrap: 'wrap' 
  };

  const toOpt = m => ({ value: m.key, label: m.label });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Target selector and lookback buttons */}
      <div className="section-card" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'center', position: 'relative', zIndex: 30 }}>
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: '200px' }}>
          <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
            Target Month
          </div>
          <Sel 
            options={allMonths.map(toOpt)} 
            value={allMonths.map(toOpt).find(o => o.value === targetMonth) || null}
            onChange={opt => setTargetMonth(opt ? opt.value : '')}
            placeholder="Select target month..."
            isClearable={false}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
            Months to Display
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {[3, 5, 6, 12, 'all'].map(n => (
              <button
                key={n}
                onClick={() => setLookback(n)}
                style={{
                  padding: '5px 14px',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  borderRadius: '6px',
                  cursor: 'pointer',
                  border: 'none',
                  background: lookback === n ? 'var(--blue)' : 'var(--surface2)',
                  color: lookback === n ? '#fff' : 'var(--text-muted)',
                  transition: 'all 0.15s ease',
                }}
              >
                {n === 'all' ? 'All Months' : `${n} Months`}
                {n === 5 && ' (Recommended)'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Dynamic Filters */}
      <PageFilterBar 
        filters={filters} 
        show={{ 
          product: true, 
          channel: true, 
          audience: true, 
          experimental: true, 
          combinedSeg: true, 
          targetDate: false, 
          compareDate: false, 
          compareMode: false 
        }} 
      />

      {(!filteredData || filteredData.length === 0) ? (
        <div className="section-card" style={{ padding: '60px', textAlign: 'center', background: 'var(--surface)', marginTop: '20px' }}>
          <div style={{ color: 'var(--rose-light)', fontWeight: 800, fontSize: '1.2rem', marginBottom: '10px' }}>No Data Found</div>
          <div style={{ color: 'var(--text-dim)', fontSize: '0.9rem', marginBottom: '20px' }}>
            No campaigns match your active filter selections. Please adjust your filters or click reset to restore defaults.
          </div>
          <button 
            onClick={() => filters.resetFilters && filters.resetFilters()}
            style={{
              padding: '8px 16px', fontSize: '0.8rem', fontWeight: 700,
              borderRadius: '8px', border: 'none', background: 'var(--blue)', color: '#fff',
              cursor: 'pointer', transition: 'background 0.2s', outline: 'none'
            }}
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <>
          {/* Product Line Contribution Section */}
          <ProductLineContributionMonthly dataMap={dataMap} selectedMonths={selectedMonths} targetMonth={targetMonth} />

          {/* Master Metric Pivot Section */}
          <div className="section-card" style={{ padding: '22px 24px' }}>
            <div style={{ ...secTitle, marginBottom: '20px' }}>
              <CalendarDays size={17} color="var(--blue-light)" /> Month-on-Month Master Performance
            </div>
            {colKeys.length > 0 ? (
              <MetricPivot 
                dataMap={dataMap} 
                colKeys={colKeys} 
                colLabels={colLabels} 
                targetKey={targetMonth} 
                title="Month-on-Month-Master"
              />
            ) : (
              <div style={{ color: 'var(--text-muted)' }}>No data to compare.</div>
            )}
          </div>

          {/* Collapsible Dimension Sections */}
          <DimensionMetricPivotGroup 
            dataMap={dataMap} 
            colKeys={colKeys} 
            colLabels={colLabels.map(l => l.replace('20', ''))} 
            targetKey={targetMonth} 
            isDelta={false}
            groupKey="channel" 
            title="Channel-wise Month-on-Month Performance" 
            icon={Radio} 
          />

          <DimensionMetricPivotGroup 
            dataMap={dataMap} 
            colKeys={colKeys} 
            colLabels={colLabels} 
            targetKey={targetMonth} 
            groupKey="audienceType" 
            title="Audience-wise Month-on-Month Performance" 
            icon={Users} 
          />

          <DimensionMetricPivotGroup 
            dataMap={dataMap} 
            colKeys={colKeys} 
            colLabels={colLabels} 
            targetKey={targetMonth} 
            groupKey="productSegment" 
            title="Product Line Month-on-Month Performance" 
            icon={Award} 
          />

          <DimensionMetricPivotGroup 
            dataMap={dataMap} 
            colKeys={colKeys} 
            colLabels={colLabels} 
            targetKey={targetMonth} 
            groupKey="combinedSegment" 
            title="Segment Month-on-Month Performance" 
            icon={SlidersHorizontal} 
          />

          <CrossDimensionMetricPivotGroup 
            dataMap={dataMap} 
            colKeys={colKeys} 
            colLabels={colLabels} 
            targetKey={targetMonth} 
            primaryKey="productSegment" 
            secondaryKey="channel" 
            title="Product × Channel Month-on-Month Performance" 
            icon={Layers} 
          />

          {/* Target Month breakdowns */}
          {dataMap[targetMonth]?.rawRows && dataMap[targetMonth].rawRows.length > 0 && (
            <>
              <DailyBreakdown rows={dataMap[targetMonth].rawRows} label={`${colLabels[0] || 'Target Month'}`} />
              <CampaignBreakdown rows={dataMap[targetMonth].rawRows} label={`${colLabels[0] || 'Target Month'}`} />
            </>
          )}
        </>
      )}

    </div>
  );
}

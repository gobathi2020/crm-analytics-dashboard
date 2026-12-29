import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useJourneyData } from '../hooks/useJourneyData';
import { usePageFilters } from '../hooks/usePageFilters';
import { ExportControls } from './ExportControls';
import { PageFilterBar } from './PageFilterBar';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import {
  LayoutDashboard, Table2, CalendarDays, Clock,
  TrendingUp, Radio, Search, ChevronRight, ChevronDown, ChevronUp, Layers, Award, Minus, TrendingDown,
  ArrowUpDown, CalendarRange,
  Send, CheckCircle, MousePointerClick, ShoppingCart, Target, Activity, DollarSign, Zap, Filter
} from 'lucide-react';
import { startOfDay, subDays, format } from 'date-fns';
import { SameDayComparePage } from './SameDayComparePage';
import { WeekComparePage } from './WeekComparePage';
import { BarChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ComposedChart } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';

const fmtInt = v => Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtPct = v => `${(v || 0).toFixed(2)}%`;
const fmtCurr = v => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtCost = v => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const thStyle = {
  padding: '8px 10px',
  fontSize: '0.68rem',
  color: 'var(--text-dim)',
  background: 'rgba(10,15,28,0.95)',
  fontWeight: 800,
  borderBottom: '2px solid var(--border)',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  lineHeight: '1.2'
};

const tdStyle = {
  padding: '8px 10px',
  fontSize: '0.72rem',
  color: 'var(--text)',
  borderBottom: '1px solid var(--border)',
  whiteSpace: 'nowrap'
};

// Common formats & styles

const dpInputStyle = {
  background: 'rgba(10,15,28,0.95)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '7px',
  color: '#fff',
  padding: '4px 9px',
  fontSize: '0.79rem',
  fontFamily: 'Montserrat, sans-serif',
  width: '120px',
  outline: 'none',
  cursor: 'pointer',
};

// Calculate Journey Performance Metrics
function calcJourneyMetrics(rows) {
  if (!rows || !rows.length) return {
    journeys: 0,
    channels: 0,
    campaigns: 0,
    sent: 0,
    delivered: 0,
    clicks: 0,
    deliveryRate: 0,
    ctr: 0,
    cr: 0,
    orders: 0,
    cost: 0,
    avgCostPerSent: 0,
    avgCostPerOrder: 0
  };

  const sent = rows.reduce((s, r) => s + (r.sent || 0), 0);
  const delivered = rows.reduce((s, r) => s + (r.delivered || 0), 0);
  const clicks = rows.reduce((s, r) => s + (r.clicks || 0), 0);
  const orders = rows.reduce((s, r) => s + (r.orders || 0), 0);
  const cost = rows.reduce((s, r) => s + (r.cost || 0), 0);
  const campaigns = rows.reduce((s, r) => s + (r.totalCampaigns || 0), 0);

  const uniqueJourneys = new Set(rows.map(r => r.journeyName || r.journeyId).filter(Boolean)).size;
  const uniqueChannels = new Set(rows.map(r => r.channel).filter(Boolean)).size;

  return {
    journeys: uniqueJourneys,
    channels: uniqueChannels,
    campaigns,
    sent,
    delivered,
    clicks,
    orders,
    cost,
    deliveryRate: sent ? (delivered / sent) * 100 : 0,
    ctr: delivered ? (clicks / delivered) * 100 : 0,
    cr: clicks ? (orders / clicks) * 100 : 0,
    avgCostPerSent: sent ? cost / sent : 0,
    avgCostPerOrder: orders ? cost / orders : 0
  };
}

export function JourneyDashboard() {
  const { rawData, loading, error } = useJourneyData();

  // Mapping rawData to handle segment mapping cleanly
  const journeyRawData = useMemo(() => {
    return rawData.map(d => ({
      ...d,
      combinedSegment: d.audienceType && d.productSegment ? `${d.audienceType}-${d.productSegment}` : d.audienceType || 'Overall'
    }));
  }, [rawData]);

  const f = usePageFilters(journeyRawData, { pageKey: 'journey', ignoreDateFilters: true });
  const [activeSubTab, setActiveSubTab] = useState('overview');

  const SUB_TABS = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'same-day', label: 'Same Day Comparison', icon: Clock },
    { id: 'week-compare', label: 'Week by Week WoW', icon: CalendarDays },
    { id: 'journey-wise', label: 'Journey Catalog', icon: Table2 },
    { id: 'deep-dive', label: 'Journey Deep Dive', icon: TrendingUp },
  ];

  // Set default date range to last 30 days of journey data based on maxDate in raw data
  const { maxDate, minDate } = useMemo(() => {
    if (!journeyRawData.length) return { maxDate: new Date(), minDate: new Date() };
    let maxT = 0;
    let minT = Infinity;
    journeyRawData.forEach(d => {
      const t = d.Campaign_Start_Date.getTime();
      if (t > maxT) maxT = t;
      if (t < minT) minT = t;
    });
    return { maxDate: new Date(maxT), minDate: new Date(minT) };
  }, [journeyRawData]);

  // All date ranges are now isolated inside each sub-tab component.
  // The parent only computes and passes maxDate and minDate.

  if (loading) return <div className="loading-screen"><div className="loader"></div><p>Syncing Journey Dashboard Data...</p></div>;
  if (error) return <div className="loading-screen"><p style={{ color: 'var(--red)' }}>Error: {error}</p></div>;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px', background: 'rgba(15,23,42,0.4)', padding: '16px 20px', borderRadius: '16px', border: '1px solid var(--border)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.5px', color: 'var(--text)' }}>Journey Campaigns Dashboard</h1>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px' }}>Performance insights derived from journey_data.csv schema</div>
        </div>
      </div>

      {/* Dedicated Journey Filter Bar */}
      <PageFilterBar 
        filters={f} 
        show={{ 
          product: true, 
          campaignType: true, 
          campaignTypeLabel: "Journey Type", 
          channel: true, 
          audience: true, 
          marketingType: true, 
          experimental: false, 
          pushCost: true, 
          waTemplate: true, 
          segment: true,
          targetDate: false, 
          compareMode: false, 
          compareDate: false 
        }} 
      />

      {(!f.filteredData || f.filteredData.length === 0) ? (
        <div className="section-card" style={{ padding: '60px', textAlign: 'center', background: 'var(--surface)', marginTop: '20px' }}>
          <div style={{ color: 'var(--rose-light)', fontWeight: 800, fontSize: '1.2rem', marginBottom: '10px' }}>No Data Found</div>
          <div style={{ color: 'var(--text-dim)', fontSize: '0.9rem', marginBottom: '20px' }}>
            No journey campaigns match your active filter selections. Please adjust your filters or click reset to restore defaults.
          </div>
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
        </div>
      ) : (
        <>
          {/* Sub-tabs Navigation */}
          <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '12px', marginBottom: '22px' }}>
            {SUB_TABS.map(t => (
              <button key={t.id} onClick={() => setActiveSubTab(t.id)} style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', borderRadius: '8px',
                fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', border: 'none',
                background: activeSubTab === t.id ? 'var(--blue)' : 'var(--surface)',
                color: activeSubTab === t.id ? '#fff' : 'var(--text-muted)',
                transition: 'all 0.2s'
              }}>
                <t.icon size={14} />
                {t.label}
              </button>
            ))}
          </div>

          {/* Sub-tab Renders */}
          {activeSubTab === 'overview' && (
            <OverviewTab filteredData={f.filteredData} f={f} />
          )}

          {activeSubTab === 'same-day' && (
            <SameDayComparePage f={f} showTargetDate={false} hideFilterBar={true} isJourneyView={true} />
          )}

          {activeSubTab === 'week-compare' && (
            <WeekComparePage f={f} isMasterView={false} hideFilterBar={true} isJourneyView={true} />
          )}

          {activeSubTab === 'journey-wise' && (
            <JourneyWiseTab filteredData={f.filteredData} maxDate={maxDate} minDate={minDate} />
          )}

          {activeSubTab === 'deep-dive' && (
            <JourneyDeepDiveTab allData={f.filteredData} maxDate={maxDate} minDate={minDate} />
          )}
        </>
      )}
    </div>
  );
}

function JourneyLifecycleInsights({ filteredData }) {
  const topJourneysData = useMemo(() => {
    const map = {};
    filteredData.forEach(r => {
      const k = r.journeyName || r.journeyId || 'Unknown';
      if (!map[k]) {
        map[k] = { name: k, sent: 0, delivered: 0, clicks: 0, orders: 0, cost: 0 };
      }
      map[k].sent += r.sent || 0;
      map[k].delivered += r.delivered || 0;
      map[k].clicks += r.clicks || 0;
      map[k].orders += r.orders || 0;
      map[k].cost += r.cost || 0;
    });

    return Object.values(map)
      .sort((a, b) => b.orders - a.orders)
      .slice(0, 8)
      .map(j => {
        const cpo = j.orders > 0 ? j.cost / j.orders : 0;
        const cr = j.clicks > 0 ? (j.orders / j.clicks) * 100 : 0;
        return {
          name: j.name.length > 35 ? j.name.slice(0, 32) + '...' : j.name,
          fullName: j.name,
          orders: j.orders,
          cpo: Number(cpo.toFixed(0)),
          cr: Number(cr.toFixed(2)),
        };
      });
  }, [filteredData]);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(450px, 1fr))', gap: '20px' }}>
      
      {/* Left: CR % */}
      <div className="section-card" style={{ padding: '20px' }}>
        <h2 className="section-title" style={{ margin: '0 0 14px 0', fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--green-light)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Award size={15} /> Top Journeys: Conversion Rate (%)
        </h2>
        <div style={{ width: '100%', height: '260px', background: 'rgba(10,15,28,0.2)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border)' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topJourneysData} layout="vertical" margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
              <XAxis type="number" stroke="var(--text-dim)" fontSize={9} tickLine={false} tickFormatter={v => `${v}%`} />
              <YAxis dataKey="name" type="category" stroke="var(--text-dim)" fontSize={9} tickLine={false} width={180} />
              <Tooltip
                contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.74rem' }}
                itemStyle={{ fontSize: '0.72rem' }}
                formatter={(val) => [`${val}%`, 'Conversion Rate']}
              />
              <Bar isAnimationActive={false} dataKey="cr" fill="#10b981" radius={[0, 4, 4, 0]} barSize={12} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Right: CPO */}
      <div className="section-card" style={{ padding: '20px' }}>
        <h2 className="section-title" style={{ margin: '0 0 14px 0', fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--red-light)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <TrendingDown size={15} /> Top Journeys: Cost Per Order (CPO)
        </h2>
        <div style={{ width: '100%', height: '260px', background: 'rgba(10,15,28,0.2)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border)' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topJourneysData} layout="vertical" margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
              <XAxis type="number" stroke="var(--text-dim)" fontSize={9} tickLine={false} tickFormatter={v => `₹${v}`} />
              <YAxis dataKey="name" type="category" stroke="var(--text-dim)" fontSize={9} tickLine={false} width={180} />
              <Tooltip
                contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.74rem' }}
                itemStyle={{ fontSize: '0.72rem' }}
                formatter={(val) => [`₹${val}`, 'CPO']}
              />
              <Bar isAnimationActive={false} dataKey="cpo" fill="#ef4444" radius={[0, 4, 4, 0]} barSize={12} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

    </div>
  );
}

const MOM_METRICS = [
  { key: 'campaigns',       label: 'Camps',       fmt: fmtInt,  isReverse: false },
  { key: 'sent',            label: 'Sent',        fmt: fmtInt,  isReverse: false },
  { key: 'delivered',       label: 'Delivered',   fmt: fmtInt,  isReverse: false },
  { key: 'clicks',          label: 'Clicks',      fmt: fmtInt,  isReverse: false },
  { key: 'orders',          label: 'Orders',      fmt: fmtInt,  isReverse: false },
  { key: 'cost',            label: 'Cost',        fmt: fmtCost, isReverse: true  },
  { key: 'deliveryRate',    label: 'Del %',       fmt: fmtPct,  isReverse: false },
  { key: 'ctr',             label: 'CTR',         fmt: fmtPct,  isReverse: false },
  { key: 'cr',              label: 'Conv Rate',   fmt: fmtPct,  isReverse: false },
  { key: 'avgCostPerSent',  label: 'Cost/Sent',   fmt: fmtCurr, isReverse: true  },
  { key: 'avgCostPerOrder', label: 'CPO',         fmt: fmtCurr, isReverse: true  },
];

function delta(curr, prev) {
  const d = curr - prev;
  const pct = prev !== 0 ? (d / Math.abs(prev)) * 100 : 0;
  return { d, pct };
}

function DeltaPct({ curr, prev, isReverse }) {
  if (curr == null || prev == null) return <span style={{ color: 'var(--text-dim)' }}>—</span>;
  const { d, pct } = delta(curr, prev);
  const isFlat = Math.abs(d) < 0.001;
  const isGood = isFlat ? null : isReverse ? d < 0 : d > 0;
  const color = isFlat ? 'var(--text-dim)' : isGood ? 'var(--green)' : 'var(--red)';
  const Icon = isFlat ? Minus : isGood ? TrendingUp : TrendingDown;
  return (
    <span style={{ color, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.72rem' }}>
      <Icon size={11} />{pct > 0 ? '+' : ''}{pct.toFixed(1)}%
    </span>
  );
}

function MonthMoMPivot({ filteredData }) {
  const tableRef = useRef(null);
  const monthMap = useMemo(() => {
    const map = {};
    filteredData.forEach(d => {
      const mk = d.monthKey;
      if (!map[mk]) map[mk] = { rows: [], label: d.monthLabel };
      map[mk].rows.push(d);
    });
    const result = {};
    Object.entries(map).forEach(([mk, data]) => {
      result[mk] = { metrics: calcJourneyMetrics(data.rows), label: data.label };
    });
    return result;
  }, [filteredData]);

  const last5Months = useMemo(() => Object.keys(monthMap).sort().reverse().slice(0, 5), [monthMap]);
  if (!last5Months.length) return null;

  return (
    <div className="section-card" style={{ padding: '22px 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CalendarRange size={16} /> Month-on-Month Comparison <span className="section-badge">Last 5 Months</span>
        </h2>
        <ExportControls targetRef={tableRef} title="Journey-Month-MoM-Comparison" />
      </div>
      <div style={{ overflowX: 'auto', background: 'var(--bg2)', borderRadius: '8px', border: '1px solid var(--border)' }}>
        <table ref={tableRef} style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={{ ...thStyle, textAlign: 'left', background: 'rgba(10,15,28,0.95)' }}>Metric</th>
            {last5Months.map(mk => <th key={mk} style={{ ...thStyle, color: 'var(--blue-light)', textAlign: 'right' }}>{monthMap[mk].label}</th>)}
            {last5Months.length > 1 && <th style={{ ...thStyle, color: 'var(--amber-light)', textAlign: 'right' }}>MoM Δ%</th>}
          </tr>
        </thead>
        <tbody>
          {MOM_METRICS.map(m => {
            const currVal = monthMap[last5Months[0]]?.metrics?.[m.key] ?? 0;
            const prevVal = monthMap[last5Months[1]]?.metrics?.[m.key] ?? 0;
            return (
              <tr key={m.key} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 700, background: 'var(--bg2)', position: 'sticky', left: 0 }}>{m.label}</td>
                {last5Months.map(mk => <td key={mk} style={{ ...tdStyle, textAlign: 'right' }}>{m.fmt(monthMap[mk].metrics[m.key] ?? 0)}</td>)}
                {last5Months.length > 1 && <td style={{ ...tdStyle, textAlign: 'right' }}><DeltaPct curr={currVal} prev={prevVal} isReverse={m.isReverse} /></td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </div>
  );
}

function OverviewTab({ filteredData, f }) {
  const channelTableRef = useRef(null);
  
  const dailyTableRef = useRef(null);

  const activeFiltersLabel = useMemo(() => {
    if (!f) return 'All Data';
    const parts = [];
    if (f.productFilter?.length > 0) parts.push(`Product: ${f.productFilter.join(', ')}`);
    if (f.channelFilter?.length > 0) parts.push(`Channel: ${f.channelFilter.join(', ')}`);
    if (f.campaignTypeFilter?.length > 0) parts.push(`Type: ${f.campaignTypeFilter.join(', ')}`);
    if (f.marketingTypeFilter?.length > 0) parts.push(`Mktg: ${f.marketingTypeFilter.join(', ')}`);
    return parts.length > 0 ? parts.join(' | ') : 'All Data';
  }, [f]);

  const targetMetrics = useMemo(() => calcJourneyMetrics(filteredData), [filteredData]);

  const channelGroups = useMemo(() => {
    const groups = {};
    filteredData.forEach(r => {
      const ch = r.channel || 'Unknown';
      if (!groups[ch]) groups[ch] = [];
      groups[ch].push(r);
    });
    return Object.entries(groups).map(([name, rows]) => ({
      name,
      metrics: calcJourneyMetrics(rows)
    })).sort((a, b) => b.metrics.sent - a.metrics.sent);
  }, [filteredData]);

  

  const dailyGroups = useMemo(() => {
    const groups = {};
    filteredData.forEach(r => {
      const d = startOfDay(r.Campaign_Start_Date).getTime();
      if (!groups[d]) groups[d] = [];
      groups[d].push(r);
    });
    return Object.entries(groups).map(([t, rows]) => ({
      timestamp: Number(t),
      label: format(new Date(Number(t)), 'yyyy-MM-dd'),
      metrics: calcJourneyMetrics(rows)
    })).sort((a, b) => b.timestamp - a.timestamp);
  }, [filteredData]);

  const chartData = useMemo(() => {
    return [...dailyGroups].slice(0, 30).reverse().map(d => ({
      name: format(new Date(d.timestamp), 'dd MMM'),
      sent: d.metrics.sent,
      orders: d.metrics.orders,
      ctr: d.metrics.ctr,
      cpo: d.metrics.avgCostPerOrder
    }));
  }, [dailyGroups]);

  const funnelData = useMemo(() => {
    return [
      { name: 'Sent', value: targetMetrics.sent, fill: '#3b82f6', rate: '100%' },
      { name: 'Delivered', value: targetMetrics.delivered, fill: '#10b981', rate: targetMetrics.sent ? `${((targetMetrics.delivered/targetMetrics.sent)*100).toFixed(1)}%` : '0%' },
      { name: 'Clicks', value: targetMetrics.clicks, fill: '#f59e0b', rate: targetMetrics.delivered ? `${((targetMetrics.clicks/targetMetrics.delivered)*100).toFixed(1)}%` : '0%' },
      { name: 'Orders', value: targetMetrics.orders, fill: '#14b8a6', rate: targetMetrics.clicks ? `${((targetMetrics.orders/targetMetrics.clicks)*100).toFixed(1)}%` : '0%' }
    ];
  }, [targetMetrics]);

  const KPI_CARDS = [
    { label: 'Journeys Active', value: targetMetrics.journeys, fmt: fmtInt, color: '#3b82f6', icon: Activity, bg: 'linear-gradient(135deg, rgba(59,130,246,0.15) 0%, rgba(59,130,246,0.05) 100%)' },
    { label: 'Total Camps', value: targetMetrics.campaigns, fmt: fmtInt, color: '#6366f1', icon: Layers, bg: 'linear-gradient(135deg, rgba(99,102,241,0.15) 0%, rgba(99,102,241,0.05) 100%)' },
    { label: 'Sent Volume', value: targetMetrics.sent, fmt: fmtInt, color: '#8b5cf6', icon: Send, bg: 'linear-gradient(135deg, rgba(139,92,246,0.15) 0%, rgba(139,92,246,0.05) 100%)' },
    { label: 'Delivered', value: targetMetrics.delivered, fmt: fmtInt, color: '#10b981', icon: CheckCircle, bg: 'linear-gradient(135deg, rgba(16,185,129,0.15) 0%, rgba(16,185,129,0.05) 100%)' },
    { label: 'Total Clicks', value: targetMetrics.clicks, fmt: fmtInt, color: '#f59e0b', icon: MousePointerClick, bg: 'linear-gradient(135deg, rgba(245,158,11,0.15) 0%, rgba(245,158,11,0.05) 100%)' },
    { label: 'Journey Orders', value: targetMetrics.orders, fmt: fmtInt, color: '#14b8a6', icon: ShoppingCart, bg: 'linear-gradient(135deg, rgba(20,184,166,0.15) 0%, rgba(20,184,166,0.05) 100%)' },
    { label: 'Click Rate (CTR)', value: targetMetrics.ctr, fmt: fmtPct, color: targetMetrics.ctr >= 1 ? '#10b981' : '#f59e0b', icon: Target, bg: 'rgba(10,15,28,0.5)' },
    { label: 'Conversion Rate', value: targetMetrics.cr, fmt: fmtPct, color: targetMetrics.cr >= 10 ? '#10b981' : '#f59e0b', icon: Zap, bg: 'rgba(10,15,28,0.5)' },
    { label: 'Cost Per Order (CPO)', value: targetMetrics.avgCostPerOrder, fmt: fmtCurr, color: targetMetrics.avgCostPerOrder > 50 ? '#ef4444' : '#10b981', icon: DollarSign, bg: 'rgba(10,15,28,0.5)' },
    { label: 'Total Spend', value: targetMetrics.cost, fmt: fmtCost, color: '#ef4444', icon: DollarSign, bg: 'rgba(10,15,28,0.5)' }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
        {KPI_CARDS.map((card, i) => (
          <div key={i} className="section-card animate-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px', background: card.bg, border: '1px solid var(--border)', transition: 'transform 0.2s, box-shadow 0.2s', borderRadius: '12px', position: 'relative', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ padding: '6px', background: 'rgba(0,0,0,0.2)', borderRadius: '6px', color: card.color }}>
                <card.icon size={14} />
              </div>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{card.label}</span>
            </div>
            <span style={{ fontSize: '1.4rem', fontWeight: 900, color: card.color, marginTop: '4px' }}>{card.fmt(card.value)}</span>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
        <div className="section-card" style={{ padding: '22px 24px' }}>
          <h2 className="section-title" style={{ margin: '0 0 4px 0', fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Filter size={16} /> Journey Conversion Funnel
          </h2>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginBottom: '16px' }}>Drop-off analysis | {activeFiltersLabel}</div>
          <div style={{ width: '100%', height: '300px', background: 'rgba(10,15,28,0.2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={funnelData} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(255,255,255,0.04)" />
                <XAxis type="number" stroke="var(--text-dim)" fontSize={10} tickLine={false} tickFormatter={v => v.toLocaleString('en-IN', { notation: 'compact' })} />
                <YAxis type="category" dataKey="name" stroke="var(--text-dim)" fontSize={11} tickLine={false} fontWeight={700} />
                <Tooltip
                  contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                  labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.74rem' }}
                  itemStyle={{ fontSize: '0.72rem', color: '#fff' }}
                  formatter={(value, name, props) => [`${value.toLocaleString()} (${props.payload.rate})`, name]}
                />
                <Bar isAnimationActive={false} dataKey="value" barSize={32} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="section-card" style={{ padding: '22px 24px' }}>
          <h2 className="section-title" style={{ margin: '0 0 4px 0', fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--amber-light)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <TrendingUp size={16} /> Volume vs CPO Trend (30 Days)
          </h2>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginBottom: '16px' }}>Dual-axis correlation | {activeFiltersLabel}</div>
          <div style={{ width: '100%', height: '300px', background: 'rgba(10,15,28,0.2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)' }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                <YAxis yAxisId="left" stroke="var(--text-dim)" fontSize={10} tickLine={false} tickFormatter={v => v.toLocaleString('en-IN', { notation: 'compact' })} />
                <YAxis yAxisId="right" orientation="right" stroke="var(--text-dim)" fontSize={10} tickLine={false} tickFormatter={v => `₹${v}`} />
                <Tooltip
                  contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                  labelStyle={{ color: 'var(--amber-light)', fontWeight: 800, fontSize: '0.74rem' }}
                  itemStyle={{ fontSize: '0.72rem', color: '#fff' }}
                  formatter={(value, name) => [name === 'CPO' ? `₹${value.toLocaleString()}` : value.toLocaleString(), name]}
                />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar isAnimationActive={false} yAxisId="left" dataKey="sent" name="Sent" fill="#3b82f6" fillOpacity={0.8} radius={[4, 4, 0, 0]} barSize={12} />
                <Bar isAnimationActive={false} yAxisId="left" dataKey="orders" name="Orders" fill="#14b8a6" fillOpacity={0.9} radius={[4, 4, 0, 0]} barSize={12} />
                <Line isAnimationActive={false} yAxisId="right" type="monotone" dataKey="cpo" name="CPO" stroke="#ef4444" strokeWidth={2.5} dot={{ r: 2, fill: '#ef4444' }} activeDot={{ r: 5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <JourneyLifecycleInsights filteredData={filteredData} />

      <div className="section-card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
              Performance by Channel
            </h2>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '4px' }}>Overview segment breakdown | {activeFiltersLabel}</div>
          </div>
          <ExportControls targetRef={channelTableRef} title="Channel-Overview" />
        </div>
        <div ref={channelTableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, textPadding: '6px 8px', textAlign: 'left' }}>Channel</th>
                <th style={{ ...thStyle, textPadding: '6px 8px', textAlign: 'right' }}>Camps</th>
                <th style={{ ...thStyle, textPadding: '6px 8px', textAlign: 'right' }}>Sent</th>
                <th style={{ ...thStyle, textPadding: '6px 8px', textAlign: 'right' }}>CTR</th>
                <th style={{ ...thStyle, textPadding: '6px 8px', textAlign: 'right' }}>Orders</th>
                <th style={{ ...thStyle, textPadding: '6px 8px', textAlign: 'right' }}>Cost</th>
                <th style={{ ...thStyle, textPadding: '6px 8px', textAlign: 'right' }}>CPO</th>
              </tr>
            </thead>
            <tbody>
              {channelGroups.map((g, i) => (
                <tr key={i} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                  <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 800, color: '#fff' }}>{g.name}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtInt(g.metrics.campaigns)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtInt(g.metrics.sent)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)' }}>{fmtPct(g.metrics.ctr)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--green-light)' }}>{fmtInt(g.metrics.orders)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtCurr(g.metrics.cost)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtCurr(g.metrics.avgCostPerOrder)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <MonthMoMPivot filteredData={filteredData} />
      <div className="section-card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
              Daily Performance Trend
            </h2>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '4px' }}>Chronological performance list | {activeFiltersLabel}</div>
          </div>
          <ExportControls targetRef={dailyTableRef} title="Daily-Overview" />
        </div>
        <div style={{ overflowX: 'auto', maxHeight: '380px', overflowY: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
          <table ref={dailyTableRef} style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead style={{ position: 'sticky', top: 0, zIndex: 10, background: 'rgba(10,15,28,0.95)' }}>
              <tr>
                <th style={{ ...thStyle, textAlign: 'left', position: 'sticky', left: 0, background: 'rgba(10,15,28,0.95)', zIndex: 12 }}>Date</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Camps</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Sent</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Delivered</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Clicks</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Del %</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>CTR</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Orders</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Cost</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Cost/Sent</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>CPO</th>
              </tr>
            </thead>
            <tbody>
              {dailyGroups.map((g, i) => (
                <tr key={i} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                  <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 800, color: 'var(--blue-light)', position: 'sticky', left: 0, background: 'var(--bg2)', zIndex: 2 }}>{g.label}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtInt(g.metrics.campaigns)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtInt(g.metrics.sent)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtInt(g.metrics.delivered)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtInt(g.metrics.clicks)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)' }}>{fmtPct(g.metrics.deliveryRate)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)' }}>{fmtPct(g.metrics.ctr)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtInt(g.metrics.orders)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtCurr(g.metrics.cost)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtCurr(g.metrics.avgCostPerSent)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtCurr(g.metrics.avgCostPerOrder)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}


// ── TAB 3: JOURNEY CATALOG (Scroll-free grid with short column headers) ──
function JourneyWiseTab({ filteredData, maxDate }) {
  const tableRef = useRef(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState(() => subDays(maxDate, 30));
  const [endDate, setEndDate] = useState(() => maxDate);

  // Collapsible panels states
  const [expandedJourneys, setExpandedJourneys] = useState({});
  const [showDailyForJourney, setShowDailyForJourney] = useState({});
  const [sortState, setSortState] = useState({ key: 'sent', asc: false });

  const toggleExpand = (jKey) => {
    setExpandedJourneys(prev => ({
      ...prev,
      [jKey]: !prev[jKey]
    }));
  };

  const toggleDaily = (jKey) => {
    setShowDailyForJourney(prev => ({
      ...prev,
      [jKey]: !prev[jKey]
    }));
  };

  // local date filtering
  const dateFilteredData = useMemo(() => {
    const startMs = startDate ? startOfDay(startDate).getTime() : null;
    const endMs = endDate ? startOfDay(endDate).getTime() : null;
    return filteredData.filter(d => {
      const dateMs = d.dateMs;
      if (startMs && dateMs < startMs) return false;
      if (endMs && dateMs > endMs) return false;
      return true;
    });
  }, [filteredData, startDate, endDate]);

  // Group by unique Journey Name & ID based on dateFilteredData
  const journeyList = useMemo(() => {
    const map = {};
    dateFilteredData.forEach(r => {
      const k = `${r.journeyName || 'Unknown'}||${r.journeyId || ''}||${r.campaignType || 'Other'}`;
      if (!map[k]) map[k] = [];
      map[k].push(r);
    });

    return Object.entries(map).map(([k, rows]) => {
      const [name, id, type] = k.split('||');
      return {
        name,
        id,
        type,
        metrics: calcJourneyMetrics(rows),
        rows
      };
    });
  }, [dateFilteredData]);

  // Filter based on Search query and apply sorting dynamically
  const filteredJourneys = useMemo(() => {
    let list = journeyList;
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      list = list.filter(j => 
        j.name.toLowerCase().includes(term) ||
        j.id.toLowerCase().includes(term) ||
        j.type.toLowerCase().includes(term)
      );
    }

    const { key, asc } = sortState;
    return [...list].sort((a, b) => {
      let valA, valB;
      if (['name', 'id', 'type'].includes(key)) {
        valA = a[key] || '';
        valB = b[key] || '';
        return asc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      } else {
        valA = a.metrics[key] ?? 0;
        valB = b.metrics[key] ?? 0;
        return asc ? valA - valB : valB - valA;
      }
    });
  }, [journeyList, searchTerm, sortState]);

  const totalAll = useMemo(() => calcJourneyMetrics(dateFilteredData), [dateFilteredData]);

  const renderSortableHeader = (fieldKey, label, isRight = true, width = null) => {
    const isSorted = sortState.key === fieldKey;
    const handleSort = () => {
      if (isSorted) {
        setSortState({ key: fieldKey, asc: !sortState.asc });
      } else {
        setSortState({ key: fieldKey, asc: ['name', 'id', 'type'].includes(fieldKey) });
      }
    };

    return (
      <th 
        onClick={handleSort}
        style={{ 
          ...thStyle, 
          textAlign: isRight ? 'right' : 'left', 
          cursor: 'pointer', 
          userSelect: 'none',
          width: width || 'auto',
        }}
        onMouseEnter={e => e.currentTarget.style.color = '#fff'}
        onMouseLeave={e => e.currentTarget.style.color = 'var(--text-dim)'}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: isRight ? 'flex-end' : 'flex-start', gap: '4px' }}>
          <span>{label}</span>
          {isSorted ? (
            sortState.asc ? <ChevronUp size={10} style={{ color: 'var(--blue-light)', flexShrink: 0 }} /> : <ChevronDown size={10} style={{ color: 'var(--blue-light)', flexShrink: 0 }} />
          ) : (
            <ArrowUpDown size={10} style={{ opacity: 0.3, flexShrink: 0 }} />
          )}
        </div>
      </th>
    );
  };

  return (
    <div className="section-card" style={{ padding: '20px' }}>
      <div className="section-header" style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
        <div>
          <h2 className="section-title" style={{ fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
            Journey Performance Summary
          </h2>
          <span className="section-badge" style={{ marginTop: '4px', display: 'inline-block' }}>Scroll-Free catalog of all Journey Campaigns</span>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Local Date Range Pickers */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', padding: '4px 9px' }}>
            <CalendarDays size={14} color="var(--blue-light)" />
            <DatePicker selected={startDate} onChange={setStartDate}
              dateFormat="dd MMM yyyy" customInput={<input style={dpInputStyle} />}
              placeholderText="Pick start" selectStart startDate={startDate} endDate={endDate}
              portalId="portal-root"
            />
            <span style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}>to</span>
            <DatePicker selected={endDate} onChange={setEndDate}
              dateFormat="dd MMM yyyy" customInput={<input style={dpInputStyle} />}
              placeholderText="Pick end" selectEnd startDate={startDate} endDate={endDate} minDate={startDate}
              portalId="portal-root"
            />
          </div>

          {/* Search Bar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', padding: '4px 9px' }}>
            <Search size={14} color="var(--text-dim)" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search journey name..."
              style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '0.78rem', outline: 'none', width: '160px', fontFamily: 'Montserrat, sans-serif' }}
            />
          </div>
          <ExportControls targetRef={tableRef} title="Journey-Performance-Summary-All" />
        </div>
      </div>

      <div ref={tableRef} style={{ overflowX: 'hidden', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <thead>
            <tr>
              {renderSortableHeader('name', 'Journey Name', false, '18%')}
              {renderSortableHeader('id', 'ID', false, '7%')}
              {renderSortableHeader('type', 'Type', false, '9%')}
              {renderSortableHeader('campaigns', 'Camps', true, '5%')}
              {renderSortableHeader('sent', 'Sent', true, '8%')}
              {renderSortableHeader('delivered', 'Delivered', true, '8%')}
              {renderSortableHeader('clicks', 'Clicks', true, '6%')}
              {renderSortableHeader('deliveryRate', 'Del %', true, '6%')}
              {renderSortableHeader('ctr', 'CTR', true, '6%')}
              {renderSortableHeader('orders', 'Orders', true, '6%')}
              {renderSortableHeader('cost', 'Cost', true, '8%')}
              {renderSortableHeader('avgCostPerSent', 'Cost/Sent', true, '7%')}
              {renderSortableHeader('avgCostPerOrder', 'CPO', true, '6%')}
            </tr>
          </thead>
          <tbody>
            {filteredJourneys.map((j, i) => {
              const jKey = `${j.name}-${j.id}`;
              const isExpanded = expandedJourneys[jKey];
              const showDaily = showDailyForJourney[jKey];
              
              return (
                <React.Fragment key={i}>
                  <tr 
                    onClick={() => toggleExpand(jKey)}
                    style={{ cursor: 'pointer', background: isExpanded ? 'var(--surface)' : '' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} 
                    onMouseLeave={e => e.currentTarget.style.background = isExpanded ? 'var(--surface)' : ''}
                  >
                    <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 800, color: '#fff', whiteSpace: 'normal', wordBreak: 'break-all', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '6px', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }} title={j.name}>
                      {isExpanded ? <ChevronDown size={14} color="var(--purple-light)" style={{ flexShrink: 0 }} /> : <ChevronRight size={14} color="var(--text-dim)" style={{ flexShrink: 0 }} />}
                      <span>{j.name}</span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.72rem', whiteSpace: 'normal', wordBreak: 'break-all', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{j.id}</td>
                    <td style={{ ...tdStyle, textAlign: 'left', color: 'var(--blue-light)', fontWeight: 600, fontSize: '0.72rem', whiteSpace: 'normal', wordBreak: 'break-word', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{j.type}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{fmtInt(j.metrics.campaigns)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{fmtInt(j.metrics.sent)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{fmtInt(j.metrics.delivered)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{fmtInt(j.metrics.clicks)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)', fontSize: '0.72rem', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{fmtPct(j.metrics.deliveryRate)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)', fontSize: '0.72rem', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{fmtPct(j.metrics.ctr)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{fmtInt(j.metrics.orders)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{fmtCurr(j.metrics.cost)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{fmtCurr(j.metrics.avgCostPerSent)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem', borderBottom: isExpanded ? 'none' : '1px solid var(--border)' }}>{fmtCurr(j.metrics.avgCostPerOrder)}</td>
                  </tr>

                  {isExpanded && (
                    <tr style={{ background: 'rgba(10,15,28,0.2)' }}>
                      <td colSpan={13} style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                          
                          {/* Channel Breakdown Sub-Table */}
                          <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px' }}>
                            <h4 style={{ margin: '0 0 10px 0', fontSize: '0.74rem', fontWeight: 800, color: 'var(--purple-light)', textTransform: 'uppercase', letterSpacing: '0.03em', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Radio size={13} /> Channel Breakdown for {j.name}
                            </h4>
                            <div style={{ overflowX: 'auto' }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                                    <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px' }}>Channel</th>
                                    <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Sent</th>
                                    <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Delivered</th>
                                    <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Clicks</th>
                                    <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Del %</th>
                                    <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>CTR</th>
                                    <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Orders</th>
                                    <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Cost</th>
                                    <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>CPO</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(() => {
                                    const chGroups = {};
                                    j.rows.forEach(r => {
                                      const ch = r.channel || 'Unknown';
                                      if (!chGroups[ch]) chGroups[ch] = [];
                                      chGroups[ch].push(r);
                                    });
                                    return Object.entries(chGroups).map(([chName, chRows]) => {
                                      const chMetrics = calcJourneyMetrics(chRows);
                                      return (
                                        <tr key={chName} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                                          <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', color: '#fff', fontWeight: 700 }}>{chName}</td>
                                          <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right' }}>{fmtInt(chMetrics.sent)}</td>
                                          <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right' }}>{fmtInt(chMetrics.delivered)}</td>
                                          <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right' }}>{fmtInt(chMetrics.clicks)}</td>
                                          <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)' }}>{fmtPct(chMetrics.deliveryRate)}</td>
                                          <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)' }}>{fmtPct(chMetrics.ctr)}</td>
                                          <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--green-light)' }}>{fmtInt(chMetrics.orders)}</td>
                                          <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right' }}>{fmtCurr(chMetrics.cost)}</td>
                                          <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--amber-light)' }}>{fmtCurr(chMetrics.avgCostPerOrder)}</td>
                                        </tr>
                                      );
                                    });
                                  })()}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Toggle Daily Performance Button */}
                          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleDaily(jKey);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '6px 12px',
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                borderRadius: '6px',
                                cursor: 'pointer',
                                border: '1px solid var(--border)',
                                background: showDaily ? 'rgba(234,179,8,0.15)' : 'var(--surface)',
                                color: showDaily ? 'var(--amber-light)' : 'var(--text-muted)',
                                transition: 'all 0.2s'
                              }}
                            >
                              <Clock size={12} />
                              {showDaily ? 'HIDE DAILY PERFORMANCE' : 'VIEW DAILY PERFORMANCE'}
                            </button>
                          </div>

                          {/* Collapsible Daily performance table */}
                          {showDaily && (
                            <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px' }}>
                              <h4 style={{ margin: '0 0 10px 0', fontSize: '0.74rem', fontWeight: 800, color: 'var(--amber-light)', textTransform: 'uppercase', letterSpacing: '0.03em', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <CalendarDays size={13} /> Daily Performance Trend for {j.name}
                              </h4>
                              <div style={{ overflowX: 'auto', maxHeight: '250px' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                  <thead style={{ position: 'sticky', top: 0, background: 'var(--bg)', zIndex: 5 }}>
                                    <tr style={{ borderBottom: '1px solid var(--border)' }}>
                                      <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'left' }}>Date</th>
                                      <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Sent</th>
                                      <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Delivered</th>
                                      <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Clicks</th>
                                      <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Del %</th>
                                      <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>CTR</th>
                                      <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Orders</th>
                                      <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>Cost</th>
                                      <th style={{ ...thStyle, fontSize: '0.62rem', background: 'transparent', padding: '6px 8px', textAlign: 'right' }}>CPO</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {(() => {
                                      const dailyGroups = {};
                                      j.rows.forEach(r => {
                                        const d = startOfDay(r.Campaign_Start_Date).getTime();
                                        if (!dailyGroups[d]) dailyGroups[d] = [];
                                        dailyGroups[d].push(r);
                                      });
                                      return Object.entries(dailyGroups)
                                        .sort(([a], [b]) => b - a)
                                        .map(([t, dRows]) => {
                                          const dMetrics = calcJourneyMetrics(dRows);
                                          const dLabel = format(new Date(Number(t)), 'dd MMM yyyy');
                                          return (
                                            <tr key={t} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                                              <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', color: 'var(--blue-light)', fontWeight: 800 }}>{dLabel}</td>
                                              <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right' }}>{fmtInt(dMetrics.sent)}</td>
                                              <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right' }}>{fmtInt(dMetrics.delivered)}</td>
                                              <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right' }}>{fmtInt(dMetrics.clicks)}</td>
                                              <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)' }}>{fmtPct(dMetrics.deliveryRate)}</td>
                                              <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)' }}>{fmtPct(dMetrics.ctr)}</td>
                                              <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--green-light)' }}>{fmtInt(dMetrics.orders)}</td>
                                              <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right' }}>{fmtCurr(dMetrics.cost)}</td>
                                              <td style={{ ...tdStyle, fontSize: '0.7rem', padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--amber-light)' }}>{fmtCurr(dMetrics.avgCostPerOrder)}</td>
                                            </tr>
                                          );
                                        });
                                    })()}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}

                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {filteredJourneys.length === 0 && (
              <tr>
                <td colSpan={13} style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-dim)', padding: '30px' }}>No journeys found matching your search.</td>
              </tr>
            )}
            <tr style={{ background: 'var(--surface)', borderTop: '2px solid var(--border)', position: 'sticky', bottom: 0, zIndex: 8 }}>
              <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 900, color: 'var(--amber-light)', fontSize: '0.72rem' }} colSpan={3}>TOTAL</td>
              <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--amber-light)', fontSize: '0.72rem' }}>{fmtInt(totalAll.campaigns)}</td>
              <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--amber-light)', fontSize: '0.72rem' }}>{fmtInt(totalAll.sent)}</td>
              <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--amber-light)', fontSize: '0.72rem' }}>{fmtInt(totalAll.delivered)}</td>
              <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--amber-light)', fontSize: '0.72rem' }}>{fmtInt(totalAll.clicks)}</td>
              <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', fontSize: '0.72rem' }}>{fmtPct(totalAll.deliveryRate)}</td>
              <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--purple-light)', fontSize: '0.72rem' }}>{fmtPct(totalAll.ctr)}</td>
              <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--amber-light)', fontSize: '0.72rem' }}>{fmtInt(totalAll.orders)}</td>
              <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--amber-light)', fontSize: '0.72rem' }}>{fmtCurr(totalAll.cost)}</td>
              <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--amber-light)', fontSize: '0.72rem' }}>{fmtCurr(totalAll.avgCostPerSent)}</td>
              <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--amber-light)', fontSize: '0.72rem' }}>{fmtCurr(totalAll.avgCostPerOrder)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── TAB 4: JOURNEY DEEP DIVE (Select single journey to view full daily/weekly/monthly/channel drilldown) ──
function JourneyDeepDiveTab({ allData, maxDate }) {
  const channelRef = useRef(null);
  const dailyRef = useRef(null);
  const weeklyRef = useRef(null);
  const monthlyRef = useRef(null);

  const [startDate, setStartDate] = useState(() => subDays(maxDate, 30));
  const [endDate, setEndDate] = useState(() => maxDate);

  // Extract all unique journey names in the database matching dashboard filters
  const journeysList = useMemo(() => {
    const names = new Set();
    allData.forEach(r => {
      const name = r.journeyName || r.journeyId;
      if (name) names.add(name);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [allData]);

  const [selectedJourney, setSelectedJourney] = useState('');

  // Auto-select first journey if none selected or if list changes
  useEffect(() => {
    if (journeysList.length > 0) {
      if (!selectedJourney || !journeysList.includes(selectedJourney)) {
        setTimeout(() => {
          setSelectedJourney(journeysList[0]);
        }, 0);
      }
    } else {
      setTimeout(() => {
        setSelectedJourney('');
      }, 0);
    }
  }, [journeysList, selectedJourney]);

  // local date filtering
  const dateFilteredData = useMemo(() => {
    const startMs = startDate ? startOfDay(startDate).getTime() : null;
    const endMs = endDate ? startOfDay(endDate).getTime() : null;
    return allData.filter(d => {
      const dateMs = d.dateMs;
      if (startMs && dateMs < startMs) return false;
      if (endMs && dateMs > endMs) return false;
      return true;
    });
  }, [allData, startDate, endDate]);

  // Filter current active dateFilteredData to the selected journey
  const journeyData = useMemo(() => {
    if (!selectedJourney) return [];
    return dateFilteredData.filter(r => (r.journeyName || r.journeyId) === selectedJourney);
  }, [dateFilteredData, selectedJourney]);

  // Calculate metrics for selected journey
  const metrics = useMemo(() => calcJourneyMetrics(journeyData), [journeyData]);

  // KPI cards definition
  const KPI_CARDS = [
    { label: 'Camps', value: metrics.campaigns, fmt: fmtInt, color: 'var(--amber-light)' },
    { label: 'Sent', value: metrics.sent, fmt: fmtInt, color: '#fff' },
    { label: 'Delivered', value: metrics.delivered, fmt: fmtInt, color: '#fff' },
    { label: 'Del %', value: metrics.deliveryRate, fmt: fmtPct, color: 'var(--blue-light)' },
    { label: 'Clicks', value: metrics.clicks, fmt: fmtInt, color: '#fff' },
    { label: 'CTR', value: metrics.ctr, fmt: fmtPct, color: 'var(--purple-light)' },
    { label: 'Orders', value: metrics.orders, fmt: fmtInt, color: 'var(--green-light)' },
    { label: 'Click-to-Order %', value: metrics.cr, fmt: fmtPct, color: 'var(--amber-light)' },
    { label: 'Cost', value: metrics.cost, fmt: fmtCurr, color: '#fff' },
    { label: 'Cost/Sent', value: metrics.avgCostPerSent, fmt: fmtCurr, color: 'var(--text-dim)' },
    { label: 'CPO', value: metrics.avgCostPerOrder, fmt: fmtCurr, color: 'var(--red-light)' }
  ];

  const [channelSort, setChannelSort] = useState({ key: 'sent', asc: false });
  const [monthlySort, setMonthlySort] = useState({ key: 'key', asc: true });
  const [weeklySort, setWeeklySort] = useState({ key: 'key', asc: false });
  const [dailySort, setDailySort] = useState({ key: 'timestamp', asc: false });

  const renderSortableHeader = (tableSort, setTableSort, fieldKey, label, isRight = true, width = null, extraStyle = {}) => {
    const isSorted = tableSort.key === fieldKey;
    const handleSort = () => {
      if (isSorted) {
        setTableSort({ key: fieldKey, asc: !tableSort.asc });
      } else {
        setTableSort({ key: fieldKey, asc: fieldKey === 'name' || fieldKey === 'key' || fieldKey === 'timestamp' });
      }
    };

    return (
      <th 
        onClick={handleSort}
        style={{ 
          ...thStyle, 
          textAlign: isRight ? 'right' : 'left', 
          cursor: 'pointer', 
          userSelect: 'none',
          width: width || 'auto',
          ...extraStyle
        }}
        onMouseEnter={e => e.currentTarget.style.color = '#fff'}
        onMouseLeave={e => e.currentTarget.style.color = 'var(--text-dim)'}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: isRight ? 'flex-end' : 'flex-start', gap: '4px' }}>
          {label}
          {isSorted ? (
            tableSort.asc ? <ChevronUp size={10} style={{ color: 'var(--blue-light)' }} /> : <ChevronDown size={10} style={{ color: 'var(--blue-light)' }} />
          ) : (
            <ArrowUpDown size={10} style={{ opacity: 0.3 }} />
          )}
        </div>
      </th>
    );
  };

  // Group by channel
  const channelBreakdown = useMemo(() => {
    const groups = {};
    journeyData.forEach(r => {
      const ch = r.channel || 'Unknown';
      if (!groups[ch]) groups[ch] = [];
      groups[ch].push(r);
    });
    const list = Object.entries(groups).map(([name, rows]) => ({
      name,
      metrics: calcJourneyMetrics(rows)
    }));
    list.sort((a, b) => {
      let valA, valB;
      if (channelSort.key === 'name') {
        valA = a.name;
        valB = b.name;
      } else {
        valA = a.metrics[channelSort.key] ?? 0;
        valB = b.metrics[channelSort.key] ?? 0;
      }
      if (valA < valB) return channelSort.asc ? -1 : 1;
      if (valA > valB) return channelSort.asc ? 1 : -1;
      return 0;
    });
    return list;
  }, [journeyData, channelSort]);

  // Group by day (latest first)
  const dailyTrend = useMemo(() => {
    const groups = {};
    journeyData.forEach(r => {
      const d = startOfDay(r.Campaign_Start_Date).getTime();
      if (!groups[d]) groups[d] = [];
      groups[d].push(r);
    });
    const list = Object.entries(groups).map(([t, rows]) => ({
      timestamp: Number(t),
      label: format(new Date(Number(t)), 'yyyy-MM-dd'),
      metrics: calcJourneyMetrics(rows)
    }));
    list.sort((a, b) => {
      let valA, valB;
      if (dailySort.key === 'timestamp') {
        valA = a.timestamp;
        valB = b.timestamp;
      } else {
        valA = a.metrics[dailySort.key] ?? 0;
        valB = b.metrics[dailySort.key] ?? 0;
      }
      if (valA < valB) return dailySort.asc ? -1 : 1;
      if (valA > valB) return dailySort.asc ? 1 : -1;
      return 0;
    });
    return list;
  }, [journeyData, dailySort]);

  // Group by week (latest first)
  const weeklyTrend = useMemo(() => {
    const groups = {};
    journeyData.forEach(r => {
      if (r.week != null && r.Campaign_Start_Date) {
         const yr = r.Campaign_Start_Date.getFullYear();
         const k = `${yr}-W${String(r.week).padStart(2, '0')}`;
         if (!groups[k]) groups[k] = { week: r.week, year: yr, label: `Week ${r.week} (${yr})`, rows: [] };
         groups[k].rows.push(r);
      }
    });
    const list = Object.entries(groups).map(([key, val]) => ({
      key,
      label: val.label,
      metrics: calcJourneyMetrics(val.rows)
    }));
    list.sort((a, b) => {
      let valA, valB;
      if (weeklySort.key === 'key') {
        valA = a.key;
        valB = b.key;
      } else {
        valA = a.metrics[weeklySort.key] ?? 0;
        valB = b.metrics[weeklySort.key] ?? 0;
      }
      if (valA < valB) return weeklySort.asc ? -1 : 1;
      if (valA > valB) return weeklySort.asc ? 1 : -1;
      return 0;
    });
    return list;
  }, [journeyData, weeklySort]);

  // Group by month (chronological ascending)
  const monthlyTrend = useMemo(() => {
    const groups = {};
    journeyData.forEach(r => {
      const mk = r.monthKey;
      if (!groups[mk]) groups[mk] = { label: r.monthLabel, rows: [] };
      groups[mk].rows.push(r);
    });
    const list = Object.entries(groups).map(([mk, val]) => ({
      key: mk,
      label: val.label,
      metrics: calcJourneyMetrics(val.rows)
    }));
    list.sort((a, b) => {
      let valA, valB;
      if (monthlySort.key === 'key') {
        valA = a.key;
        valB = b.key;
      } else {
        valA = a.metrics[monthlySort.key] ?? 0;
        valB = b.metrics[monthlySort.key] ?? 0;
      }
      if (valA < valB) return monthlySort.asc ? -1 : 1;
      if (valA > valB) return monthlySort.asc ? 1 : -1;
      return 0;
    });
    return list;
  }, [journeyData, monthlySort]);

  if (journeysList.length === 0) {
    return (
      <div className="section-card" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-dim)' }}>
        No journeys found matching current filters. Please relax your filters to view Journey Deep Dive.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Selector Card */}
      <div className="section-card" style={{ padding: '20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px', justifyContent: 'space-between' }}>
        <div>
          <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
            Select Journey for Deep Dive
          </h2>
          <span className="section-badge" style={{ marginTop: '4px', display: 'inline-block' }}>
            Currently drilling down: <strong style={{ color: '#fff' }}>{selectedJourney}</strong>
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          {/* Local Date Range Pickers */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', padding: '4px 9px' }}>
            <CalendarDays size={14} color="var(--blue-light)" />
            <DatePicker selected={startDate} onChange={setStartDate}
              dateFormat="dd MMM yyyy" customInput={<input style={dpInputStyle} />}
              placeholderText="Pick start" selectStart startDate={startDate} endDate={endDate}
              portalId="portal-root"
            />
            <span style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}>to</span>
            <DatePicker selected={endDate} onChange={setEndDate}
              dateFormat="dd MMM yyyy" customInput={<input style={dpInputStyle} />}
              placeholderText="Pick end" selectEnd startDate={startDate} endDate={endDate} minDate={startDate}
              portalId="portal-root"
            />
          </div>

          <select
            value={selectedJourney}
            onChange={e => setSelectedJourney(e.target.value)}
            style={{
              background: 'rgba(10,15,28,0.95)',
              border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: '8px',
              color: '#fff',
              padding: '8px 14px',
              fontSize: '0.82rem',
              fontFamily: 'Montserrat, sans-serif',
              minWidth: '280px',
              outline: 'none',
              cursor: 'pointer',
              fontWeight: 700
            }}
          >
            {journeysList.map(name => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
      </div>

      {journeyData.length === 0 ? (
        <div className="section-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)' }}>
          No performance records found for <strong>{selectedJourney}</strong> in the selected timeframe / dashboard filters.
        </div>
      ) : (
        <>
          {/* KPI Cards Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '12px' }}>
            {KPI_CARDS.map((card, i) => (
              <div key={i} className="section-card" style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '4px', background: 'rgba(15,23,42,0.3)', border: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.62rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{card.label}</span>
                <span style={{ fontSize: '1.1rem', fontWeight: 800, color: card.color }}>{card.fmt(card.value)}</span>
              </div>
            ))}
          </div>

          {/* Channel Level breakdown */}
          <div className="section-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 className="section-title" style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
                Channel Performance Breakdown
              </h2>
              <ExportControls targetRef={channelRef} title={`Channel-Breakdown-${selectedJourney.replace(/\s+/g, '_')}`} />
            </div>
            <div ref={channelRef} style={{ overflowX: 'hidden', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                <thead>
                  <tr>
                    {renderSortableHeader(channelSort, setChannelSort, 'name', 'Channel', false, '20%')}
                    {renderSortableHeader(channelSort, setChannelSort, 'campaigns', 'Camps', true, '8%')}
                    {renderSortableHeader(channelSort, setChannelSort, 'sent', 'Sent', true, '10%')}
                    {renderSortableHeader(channelSort, setChannelSort, 'delivered', 'Delivered', true, '10%')}
                    {renderSortableHeader(channelSort, setChannelSort, 'clicks', 'Clicks', true, '10%')}
                    {renderSortableHeader(channelSort, setChannelSort, 'deliveryRate', 'Del %', true, '8%')}
                    {renderSortableHeader(channelSort, setChannelSort, 'ctr', 'CTR', true, '8%')}
                    {renderSortableHeader(channelSort, setChannelSort, 'orders', 'Orders', true, '8%')}
                    {renderSortableHeader(channelSort, setChannelSort, 'cost', 'Cost', true, '10%')}
                    {renderSortableHeader(channelSort, setChannelSort, 'avgCostPerOrder', 'CPO', true, '8%')}
                  </tr>
                </thead>
                <tbody>
                  {channelBreakdown.map((g, i) => (
                    <tr key={i} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 800, color: '#fff', fontSize: '0.72rem' }}>{g.name}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.campaigns)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.sent)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.delivered)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.clicks)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)', fontSize: '0.72rem' }}>{fmtPct(g.metrics.deliveryRate)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)', fontSize: '0.72rem' }}>{fmtPct(g.metrics.ctr)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.orders)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtCurr(g.metrics.cost)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtCurr(g.metrics.avgCostPerOrder)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Month-on-Month Trend */}
          <div className="section-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 className="section-title" style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
                Month-on-Month Performance Trend
              </h2>
              <ExportControls targetRef={monthlyRef} title={`Monthly-Trend-${selectedJourney.replace(/\s+/g, '_')}`} />
            </div>
            <div ref={monthlyRef} style={{ overflowX: 'hidden', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                <thead>
                  <tr>
                    {renderSortableHeader(monthlySort, setMonthlySort, 'key', 'Month', false, '20%')}
                    {renderSortableHeader(monthlySort, setMonthlySort, 'campaigns', 'Camps', true, '8%')}
                    {renderSortableHeader(monthlySort, setMonthlySort, 'sent', 'Sent', true, '10%')}
                    {renderSortableHeader(monthlySort, setMonthlySort, 'delivered', 'Delivered', true, '10%')}
                    {renderSortableHeader(monthlySort, setMonthlySort, 'clicks', 'Clicks', true, '10%')}
                    {renderSortableHeader(monthlySort, setMonthlySort, 'deliveryRate', 'Del %', true, '8%')}
                    {renderSortableHeader(monthlySort, setMonthlySort, 'ctr', 'CTR', true, '8%')}
                    {renderSortableHeader(monthlySort, setMonthlySort, 'orders', 'Orders', true, '8%')}
                    {renderSortableHeader(monthlySort, setMonthlySort, 'cost', 'Cost', true, '10%')}
                    {renderSortableHeader(monthlySort, setMonthlySort, 'avgCostPerOrder', 'CPO', true, '8%')}
                  </tr>
                </thead>
                <tbody>
                  {monthlyTrend.map((g, i) => (
                    <tr key={i} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 800, color: '#fff', fontSize: '0.72rem' }}>{g.label}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.campaigns)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.sent)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.delivered)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.clicks)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)', fontSize: '0.72rem' }}>{fmtPct(g.metrics.deliveryRate)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)', fontSize: '0.72rem' }}>{fmtPct(g.metrics.ctr)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.orders)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtCurr(g.metrics.cost)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtCurr(g.metrics.avgCostPerOrder)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Week-on-Week Trend */}
          <div className="section-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 className="section-title" style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
                Week-on-Week Performance Trend
              </h2>
              <ExportControls targetRef={weeklyRef} title={`Weekly-Trend-${selectedJourney.replace(/\s+/g, '_')}`} />
            </div>
            <div ref={weeklyRef} style={{ overflowX: 'hidden', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                <thead>
                  <tr>
                    {renderSortableHeader(weeklySort, setWeeklySort, 'key', 'Week', false, '20%')}
                    {renderSortableHeader(weeklySort, setWeeklySort, 'campaigns', 'Camps', true, '8%')}
                    {renderSortableHeader(weeklySort, setWeeklySort, 'sent', 'Sent', true, '10%')}
                    {renderSortableHeader(weeklySort, setWeeklySort, 'delivered', 'Delivered', true, '10%')}
                    {renderSortableHeader(weeklySort, setWeeklySort, 'clicks', 'Clicks', true, '10%')}
                    {renderSortableHeader(weeklySort, setWeeklySort, 'deliveryRate', 'Del %', true, '8%')}
                    {renderSortableHeader(weeklySort, setWeeklySort, 'ctr', 'CTR', true, '8%')}
                    {renderSortableHeader(weeklySort, setWeeklySort, 'orders', 'Orders', true, '8%')}
                    {renderSortableHeader(weeklySort, setWeeklySort, 'cost', 'Cost', true, '10%')}
                    {renderSortableHeader(weeklySort, setWeeklySort, 'avgCostPerOrder', 'CPO', true, '8%')}
                  </tr>
                </thead>
                <tbody>
                  {weeklyTrend.map((g, i) => (
                    <tr key={i} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 800, color: '#fff', fontSize: '0.72rem' }}>{g.label}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.campaigns)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.sent)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.delivered)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.clicks)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)', fontSize: '0.72rem' }}>{fmtPct(g.metrics.deliveryRate)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)', fontSize: '0.72rem' }}>{fmtPct(g.metrics.ctr)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.orders)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtCurr(g.metrics.cost)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtCurr(g.metrics.avgCostPerOrder)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Day-on-Day Trend */}
          <div className="section-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 className="section-title" style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
                Day-on-Day Performance Trend
              </h2>
              <ExportControls targetRef={dailyRef} title={`Daily-Trend-${selectedJourney.replace(/\s+/g, '_')}`} />
            </div>
            <div style={{ overflowX: 'hidden', maxHeight: '350px', overflowY: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
              <table ref={dailyRef} style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                <thead style={{ position: 'sticky', top: 0, zIndex: 10, background: 'rgba(10,15,28,0.95)' }}>
                  <tr>
                    {renderSortableHeader(dailySort, setDailySort, 'timestamp', 'Date', false, '20%', { position: 'sticky', left: 0, background: 'rgba(10,15,28,0.95)', zIndex: 12 })}
                    {renderSortableHeader(dailySort, setDailySort, 'campaigns', 'Camps', true, '8%')}
                    {renderSortableHeader(dailySort, setDailySort, 'sent', 'Sent', true, '10%')}
                    {renderSortableHeader(dailySort, setDailySort, 'delivered', 'Delivered', true, '10%')}
                    {renderSortableHeader(dailySort, setDailySort, 'clicks', 'Clicks', true, '10%')}
                    {renderSortableHeader(dailySort, setDailySort, 'deliveryRate', 'Del %', true, '8%')}
                    {renderSortableHeader(dailySort, setDailySort, 'ctr', 'CTR', true, '8%')}
                    {renderSortableHeader(dailySort, setDailySort, 'orders', 'Orders', true, '8%')}
                    {renderSortableHeader(dailySort, setDailySort, 'cost', 'Cost', true, '10%')}
                    {renderSortableHeader(dailySort, setDailySort, 'avgCostPerOrder', 'CPO', true, '8%')}
                  </tr>
                </thead>
                <tbody>
                  {dailyTrend.map((g, i) => (
                    <tr key={i} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 800, color: 'var(--blue-light)', fontSize: '0.72rem', position: 'sticky', left: 0, background: 'var(--bg2)', zIndex: 2 }}>{g.label}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.campaigns)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.sent)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.delivered)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.clicks)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)', fontSize: '0.72rem' }}>{fmtPct(g.metrics.deliveryRate)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--purple-light)', fontSize: '0.72rem' }}>{fmtPct(g.metrics.ctr)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtInt(g.metrics.orders)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtCurr(g.metrics.cost)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: '0.72rem' }}>{fmtCurr(g.metrics.avgCostPerOrder)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ── TAB 5: SAME DAY COMPARISON (drilldown for same calendar date range across last 5 months + 4 weeks) ──

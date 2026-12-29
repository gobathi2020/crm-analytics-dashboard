import React, { useState, useMemo } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { PageFilterBar } from './PageFilterBar';
import { ExportControls } from './ExportControls';
import { format, subDays, startOfDay } from 'date-fns';
import { Calendar, Search, BarChart2, ChevronDown, ChevronUp, Radio } from 'lucide-react';
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';

const DateInputBtn = React.forwardRef(({ value, onClick, placeholder }, ref) => (
  <button
    type="button"
    onClick={onClick}
    ref={ref}
    style={{
      background: 'rgba(15, 23, 42, 0.9)',
      border: '1px solid rgba(59, 130, 246, 0.5)',
      borderRadius: '8px',
      color: value ? '#60a5fa' : '#9ca3af',
      padding: '6px 14px',
      fontSize: '0.8rem',
      fontFamily: 'Montserrat, sans-serif',
      fontWeight: '700',
      minWidth: '130px',
      outline: 'none',
      cursor: 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
      transition: 'all 0.15s ease'
    }}
  >
    {value || placeholder || 'Select Date'}
  </button>
));

const CHART_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f43f5e', '#84cc16', '#a3e635', '#fb923c'];
const selectStyle = {
  background: 'var(--bg2)',
  border: '1px solid var(--border)',
  borderRadius: '7px',
  color: 'var(--text)',
  padding: '5px 10px',
  fontSize: '0.75rem',
  fontFamily: 'Montserrat, sans-serif',
  fontWeight: 600,
  outline: 'none',
  width: '100%'
};

function SegmentSentChart({ colKeys, colLabels, pivotData, sortedRowKeys, rowMeta, viewMode }) {
  const [showChart, setShowChart] = useState(true);
  const [chartType, setChartType] = useState('line'); // 'line' | 'area'
  const [hiddenSeries, setHiddenSeries] = useState(new Set());

  // Top 8 active segments for clear chart visualization
  const topRowKeys = useMemo(() => sortedRowKeys.slice(0, 8), [sortedRowKeys]);

  // Construct chart data points ordered chronologically (oldest to newest for timeline chart)
  const chartData = useMemo(() => {
    if (!colKeys.length || !topRowKeys.length) return [];
    
    const chronoKeys = [...colKeys].sort();

    return chronoKeys.map(colKey => {
      let label = colKey;
      const labelIdx = colKeys.indexOf(colKey);
      if (labelIdx !== -1 && colLabels[labelIdx]) {
        label = colLabels[labelIdx].replace(/^Day \d+ \((.*)\)$/, '$1');
      }

      const point = { label };
      topRowKeys.forEach(k => {
        const meta = rowMeta[k] || {};
        const seriesName = `${meta.product} - ${meta.segment}`;
        point[seriesName] = pivotData[k]?.[colKey] || 0;
      });

      return point;
    });
  }, [colKeys, colLabels, pivotData, topRowKeys, rowMeta]);

  const seriesNames = useMemo(() => {
    return topRowKeys.map(k => {
      const meta = rowMeta[k] || {};
      return `${meta.product} - ${meta.segment}`;
    });
  }, [topRowKeys, rowMeta]);

  const toggleSeries = (name) => {
    const next = new Set(hiddenSeries);
    if (next.has(name)) next.delete(name); else next.add(name);
    setHiddenSeries(next);
  };

  const fmtN = v => (v || 0).toLocaleString('en-IN');

  if (!topRowKeys.length) return null;

  return (
    <div className="section-card" style={{ marginTop: '20px' }}>
      <div className="section-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BarChart2 size={16} color="var(--blue-light)" />
          <h2 className="section-title">Sent Volume Trend ({viewMode.toUpperCase()})</h2>
          <span className="section-badge">Top 8 Segments</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {showChart && (
            <div style={{ display: 'flex', background: 'var(--bg2)', padding: '3px', borderRadius: '6px', border: '1px solid var(--border)' }}>
              {['line', 'area'].map(type => (
                <button
                  key={type}
                  onClick={() => setChartType(type)}
                  style={{
                    padding: '3px 10px', fontSize: '0.7rem', fontWeight: 600,
                    borderRadius: '4px', border: 'none',
                    background: chartType === type ? 'var(--blue)' : 'transparent',
                    color: chartType === type ? '#fff' : 'var(--text-dim)',
                    cursor: 'pointer', textTransform: 'capitalize'
                  }}
                >
                  {type} Chart
                </button>
              ))}
            </div>
          )}

          <button
            onClick={() => setShowChart(prev => !prev)}
            style={{
              padding: '4px 10px', fontSize: '0.72rem', fontWeight: 700,
              borderRadius: '6px', border: '1px solid var(--border)',
              background: 'var(--surface2)', color: 'var(--blue-light)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '4px'
            }}
          >
            {showChart ? <><ChevronUp size={14} /> Hide Graph</> : <><ChevronDown size={14} /> Show Graph</>}
          </button>
        </div>
      </div>

      {showChart && (
        <div style={{ width: '100%', height: 340, marginTop: '16px' }}>
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'area' ? (
              <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                <defs>
                  {seriesNames.map((name, idx) => (
                    <linearGradient key={name} id={`grad_${idx}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CHART_COLORS[idx % CHART_COLORS.length]} stopOpacity={0.4}/>
                      <stop offset="95%" stopColor={CHART_COLORS[idx % CHART_COLORS.length]} stopOpacity={0.0}/>
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={11} tickMargin={8} axisLine={false} tickLine={false} />
                <YAxis stroke="var(--text-muted)" fontSize={11} axisLine={false} tickLine={false} tickFormatter={fmtN} />
                <Tooltip contentStyle={{ background: '#0d1220', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text)', fontSize: '0.75rem' }} formatter={(val, name) => [fmtN(val), name]} />
                <Legend wrapperStyle={{ fontSize: '0.72rem', paddingTop: '10px' }} onClick={e => toggleSeries(e.dataKey)} formatter={(val) => (
                  <span style={{ color: hiddenSeries.has(val) ? 'var(--text-dim)' : 'var(--text)', textDecoration: hiddenSeries.has(val) ? 'line-through' : 'none', cursor: 'pointer', fontWeight: 600 }}>
                    {val}
                  </span>
                )}/>
                {seriesNames.map((name, idx) => {
                  if (hiddenSeries.has(name)) return null;
                  return (
                    <Area isAnimationActive={false} key={name} type="monotone" dataKey={name} stroke={CHART_COLORS[idx % CHART_COLORS.length]} fillOpacity={1} fill={`url(#grad_${idx})`} strokeWidth={2} />
                  );
                })}
              </AreaChart>
            ) : (
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={11} tickMargin={8} axisLine={false} tickLine={false} />
                <YAxis stroke="var(--text-muted)" fontSize={11} axisLine={false} tickLine={false} tickFormatter={fmtN} />
                <Tooltip contentStyle={{ background: '#0d1220', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text)', fontSize: '0.75rem' }} formatter={(val, name) => [fmtN(val), name]} />
                <Legend wrapperStyle={{ fontSize: '0.72rem', paddingTop: '10px' }} onClick={e => toggleSeries(e.dataKey)} formatter={(val) => (
                  <span style={{ color: hiddenSeries.has(val) ? 'var(--text-dim)' : 'var(--text)', textDecoration: hiddenSeries.has(val) ? 'line-through' : 'none', cursor: 'pointer', fontWeight: 600 }}>
                    {val}
                  </span>
                )}/>
                {seriesNames.map((name, idx) => {
                  if (hiddenSeries.has(name)) return null;
                  return (
                    <Line isAnimationActive={false} key={name} type="monotone" dataKey={name} stroke={CHART_COLORS[idx % CHART_COLORS.length]} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 6 }} connectNulls={true} />
                  );
                })}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function SegmentChannelPerformanceSection({ rangeFilteredData, colKeys, colLabels, daysCount }) {
  const [selectedSegKey, setSelectedSegKey] = useState('All');
  const [selectedChannel, setSelectedChannel] = useState('All');
  const [chartMetric, setChartMetric] = useState('ctr'); // 'sent' | 'clicks' | 'ctr' | 'orders'
  const [chartType, setChartType] = useState('line'); // 'line' | 'area'
  const [searchQuery, setSearchQuery] = useState('');
  const [showChart, setShowChart] = useState(true);

  // Group data by Product + Segment + Channel
  const { channelStats, uniqueSegKeys, uniqueChannels } = useMemo(() => {
    if (!rangeFilteredData || rangeFilteredData.length === 0) {
      return { channelStats: [], uniqueSegKeys: [], uniqueChannels: [] };
    }

    const grouped = {};
    const segSet = new Set();
    const chanSet = new Set();

    rangeFilteredData.forEach(d => {
      const prod = d.productSegment || 'All';
      const seg = d.combinedSegment || d.audienceType || 'Unknown';
      const chan = d.channel || 'Unknown';

      const segKey = `${prod} — ${seg}`;
      segSet.add(segKey);
      chanSet.add(chan);

      const itemKey = `${prod}___${seg}___${chan}`;
      if (!grouped[itemKey]) {
        grouped[itemKey] = {
          product: prod,
          segment: seg,
          segKey,
          channel: chan,
          sent: 0,
          delivered: 0,
          clicks: 0,
          orders: 0,
          byDate: {}
        };
      }

      grouped[itemKey].sent += (d.sent || 0);
      grouped[itemKey].delivered += (d.delivered || 0);
      grouped[itemKey].clicks += (d.clicks || 0);
      grouped[itemKey].orders += (d.orders || 0);
      
      if (d.dateStr) {
        if (!grouped[itemKey].byDate[d.dateStr]) {
          grouped[itemKey].byDate[d.dateStr] = { sent: 0, delivered: 0, clicks: 0, orders: 0 };
        }
        grouped[itemKey].byDate[d.dateStr].sent += (d.sent || 0);
        grouped[itemKey].byDate[d.dateStr].delivered += (d.delivered || 0);
        grouped[itemKey].byDate[d.dateStr].clicks += (d.clicks || 0);
        grouped[itemKey].byDate[d.dateStr].orders += (d.orders || 0);
      }
    });

    const activeDays = Math.max(1, daysCount || 1);

    const stats = Object.values(grouped).map(item => {
      const avgSent = Math.round(item.sent / activeDays);
      const avgClicks = Math.round(item.clicks / activeDays);
      const delRate = item.sent > 0 ? (item.delivered / item.sent) * 100 : 0;
      const ctr = item.delivered > 0 ? (item.clicks / item.delivered) * 100 : (item.sent > 0 ? (item.clicks / item.sent) * 100 : 0);
      const cr = item.clicks > 0 ? (item.orders / item.clicks) * 100 : 0;

      return {
        ...item,
        avgSent,
        avgClicks,
        delRate,
        ctr,
        cr
      };
    });

    // Sort by Sent Volume descending
    stats.sort((a, b) => b.sent - a.sent);

    return {
      channelStats: stats,
      uniqueSegKeys: Array.from(segSet).sort(),
      uniqueChannels: Array.from(chanSet).sort()
    };
  }, [rangeFilteredData, daysCount]);

  // Filter stats by selected segment, channel, and search query
  const filteredChannelStats = useMemo(() => {
    return channelStats.filter(item => {
      if (selectedSegKey !== 'All' && item.segKey !== selectedSegKey) return false;
      if (selectedChannel !== 'All' && item.channel !== selectedChannel) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesSeg = item.segKey.toLowerCase().includes(q);
        const matchesChan = item.channel.toLowerCase().includes(q);
        if (!matchesSeg && !matchesChan) return false;
      }
      return true;
    });
  }, [channelStats, selectedSegKey, selectedChannel, searchQuery]);

  // Chart data computation (Timeline trend by channel/segment)
  const chartData = useMemo(() => {
    if (!colKeys.length || !filteredChannelStats.length) return { points: [], seriesList: [] };

    const chronoKeys = [...colKeys].sort();
    const topStats = filteredChannelStats.slice(0, 8); // Top 8 series for clear visibility

    const seriesList = topStats.map(s => `${s.segKey} (${s.channel})`);

    const points = chronoKeys.map(colKey => {
      let label = colKey;
      const labelIdx = colKeys.indexOf(colKey);
      if (labelIdx !== -1 && colLabels[labelIdx]) {
        label = colLabels[labelIdx].replace(/^Day \d+ \((.*)\)$/, '$1');
      }

      const point = { label };
      topStats.forEach(s => {
        const seriesName = `${s.segKey} (${s.channel})`;
        const dateData = s.byDate[colKey] || { sent: 0, delivered: 0, clicks: 0, orders: 0 };
        
        let val = 0;
        if (chartMetric === 'sent') val = dateData.sent;
        else if (chartMetric === 'clicks') val = dateData.clicks;
        else if (chartMetric === 'ctr') {
          val = dateData.delivered > 0 ? (dateData.clicks / dateData.delivered) * 100 : (dateData.sent > 0 ? (dateData.clicks / dateData.sent) * 100 : 0);
        } else if (chartMetric === 'orders') val = dateData.orders;

        point[seriesName] = val;
      });

      return point;
    });

    return { points, seriesList };
  }, [colKeys, colLabels, filteredChannelStats, chartMetric]);

  const fmtN = v => (v || 0).toLocaleString('en-IN');
  const fmtP = v => `${(v || 0).toFixed(2)}%`;

  const metricLabels = {
    sent: 'Average Sent Volume',
    clicks: 'Clicks Volume',
    ctr: 'Click-Through Rate (%)',
    orders: 'CRM Orders'
  };

  const getChannelColor = (ch) => {
    const c = (ch || '').toUpperCase();
    if (c === 'PNS') return '#3b82f6';
    if (c === 'PS') return '#10b981';
    if (c.startsWith('W')) return '#25d366';
    if (c === 'SMS') return '#f59e0b';
    if (c === 'RCS') return '#8b5cf6';
    if (c === 'EMAIL') return '#ec4899';
    return '#60a5fa';
  };

  return (
    <div className="section-card" style={{ marginTop: '24px' }}>
      <div className="section-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 className="section-title">Channel Performance & Metrics breakdown per Segment</h2>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
            Detailed breakdown of Sent Volume, Clicks, CTR %, and Orders across channels for each segment
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Segment Selector */}
          <div style={{ minWidth: '180px' }}>
            <select
              value={selectedSegKey}
              onChange={e => setSelectedSegKey(e.target.value)}
              style={selectStyle}
            >
              <option value="All">All Segments</option>
              {uniqueSegKeys.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Channel Selector */}
          <div style={{ minWidth: '130px' }}>
            <select
              value={selectedChannel}
              onChange={e => setSelectedChannel(e.target.value)}
              style={selectStyle}
            >
              <option value="All">All Channels</option>
              {uniqueChannels.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Search Box */}
          <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px', padding: '4px 10px', width: '180px' }}>
            <Search size={14} color="var(--text-dim)" style={{ marginRight: '6px' }} />
            <input
              type="text"
              placeholder="Search segment/channel..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ background: 'transparent', border: 'none', outline: 'none', color: 'var(--text)', fontSize: '0.75rem', width: '100%' }}
            />
          </div>

          <ExportControls
            data={filteredChannelStats.map(s => ({
              Product: s.product,
              Segment_Value: s.segment,
              Channel: s.channel,
              Total_Sent: s.sent,
              Avg_Sent: s.avgSent,
              Delivered: s.delivered,
              Clicks: s.clicks,
              Avg_Clicks: s.avgClicks,
              CTR_Percent: s.ctr.toFixed(2),
              Orders: s.orders,
              Conv_Rate_Percent: s.cr.toFixed(2)
            }))}
            filename="segment_channel_performance"
          />
        </div>
      </div>

      {/* Trend Graph */}
      {chartData.points.length > 0 && (
        <div style={{ marginTop: '16px', padding: '16px', background: 'var(--bg2)', borderRadius: '12px', border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Radio size={15} color="var(--blue-light)" />
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text)' }}>
                {metricLabels[chartMetric]} Trend
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {/* Metric Selector */}
              <div style={{ display: 'flex', background: 'var(--surface2)', padding: '2px', borderRadius: '6px', border: '1px solid var(--border)' }}>
                {[
                  { id: 'sent', label: 'Avg Sent' },
                  { id: 'clicks', label: 'Clicks' },
                  { id: 'ctr', label: 'CTR %' },
                  { id: 'orders', label: 'Orders' },
                ].map(m => (
                  <button
                    key={m.id}
                    onClick={() => setChartMetric(m.id)}
                    style={{
                      padding: '3px 9px', fontSize: '0.7rem', fontWeight: 600,
                      borderRadius: '4px', border: 'none',
                      background: chartMetric === m.id ? 'var(--blue)' : 'transparent',
                      color: chartMetric === m.id ? '#fff' : 'var(--text-dim)',
                      cursor: 'pointer'
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Chart Type Selector */}
              <div style={{ display: 'flex', background: 'var(--surface2)', padding: '2px', borderRadius: '6px', border: '1px solid var(--border)' }}>
                {['line', 'area'].map(type => (
                  <button
                    key={type}
                    onClick={() => setChartType(type)}
                    style={{
                      padding: '3px 9px', fontSize: '0.7rem', fontWeight: 600,
                      borderRadius: '4px', border: 'none',
                      background: chartType === type ? 'var(--purple)' : 'transparent',
                      color: chartType === type ? '#fff' : 'var(--text-dim)',
                      cursor: 'pointer', textTransform: 'capitalize'
                    }}
                  >
                    {type}
                  </button>
                ))}
              </div>

              <button
                onClick={() => setShowChart(p => !p)}
                style={{
                  padding: '3px 8px', fontSize: '0.7rem', fontWeight: 600,
                  borderRadius: '5px', border: '1px solid var(--border)',
                  background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer'
                }}
              >
                {showChart ? 'Hide Trend' : 'Show Trend'}
              </button>
            </div>
          </div>

          {showChart && (
            <div style={{ width: '100%', height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                {chartType === 'area' ? (
                  <AreaChart data={chartData.points} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={11} tickMargin={8} axisLine={false} tickLine={false} />
                    <YAxis stroke="var(--text-muted)" fontSize={11} axisLine={false} tickLine={false} tickFormatter={v => chartMetric === 'ctr' ? `${v.toFixed(1)}%` : fmtN(v)} />
                    <Tooltip contentStyle={{ background: '#0d1220', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text)', fontSize: '0.75rem' }} formatter={(val, name) => [chartMetric === 'ctr' ? fmtP(val) : fmtN(val), name]} />
                    <Legend wrapperStyle={{ fontSize: '0.72rem', paddingTop: '10px' }} />
                    {chartData.seriesList.map((name, idx) => (
                      <Area isAnimationActive={false} key={name} type="monotone" dataKey={name} stroke={CHART_COLORS[idx % CHART_COLORS.length]} fill={CHART_COLORS[idx % CHART_COLORS.length]} fillOpacity={0.15} strokeWidth={2} />
                    ))}
                  </AreaChart>
                ) : (
                  <LineChart data={chartData.points} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={11} tickMargin={8} axisLine={false} tickLine={false} />
                    <YAxis stroke="var(--text-muted)" fontSize={11} axisLine={false} tickLine={false} tickFormatter={v => chartMetric === 'ctr' ? `${v.toFixed(1)}%` : fmtN(v)} />
                    <Tooltip contentStyle={{ background: '#0d1220', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text)', fontSize: '0.75rem' }} formatter={(val, name) => [chartMetric === 'ctr' ? fmtP(val) : fmtN(val), name]} />
                    <Legend wrapperStyle={{ fontSize: '0.72rem', paddingTop: '10px' }} />
                    {chartData.seriesList.map((name, idx) => (
                      <Line isAnimationActive={false} key={name} type="monotone" dataKey={name} stroke={CHART_COLORS[idx % CHART_COLORS.length]} strokeWidth={2.2} dot={{ r: 3 }} connectNulls={true} />
                    ))}
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* Metrics Table */}
      <div className="table-container" style={{ maxHeight: '550px', overflow: 'auto', marginTop: '16px' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ position: 'sticky', top: 0, left: 0, background: '#0d1220', zIndex: 20, textAlign: 'left', minWidth: '90px' }}>Product</th>
              <th style={{ position: 'sticky', top: 0, left: '90px', background: '#0d1220', zIndex: 20, textAlign: 'left', minWidth: '180px' }}>Segment Value</th>
              <th style={{ position: 'sticky', top: 0, background: '#0d1220', zIndex: 10, textAlign: 'center', minWidth: '90px' }}>Channel</th>
              <th style={{ position: 'sticky', top: 0, background: '#142240', zIndex: 10, textAlign: 'right', color: 'var(--blue-light)', fontWeight: 800 }}>Total Sent</th>
              <th style={{ position: 'sticky', top: 0, background: '#242010', zIndex: 10, textAlign: 'right', color: 'var(--amber-light)', fontWeight: 800 }}>Avg Sent / Day</th>
              <th style={{ position: 'sticky', top: 0, background: '#0d1220', zIndex: 10, textAlign: 'right' }}>Delivered</th>
              <th style={{ position: 'sticky', top: 0, background: '#0d1220', zIndex: 10, textAlign: 'right' }}>Delivery %</th>
              <th style={{ position: 'sticky', top: 0, background: 'rgba(16,185,129,0.15)', zIndex: 10, textAlign: 'right', color: 'var(--green-light)', fontWeight: 800 }}>Clicks</th>
              <th style={{ position: 'sticky', top: 0, background: 'rgba(16,185,129,0.2)', zIndex: 10, textAlign: 'right', color: 'var(--green-light)', fontWeight: 800 }}>CTR %</th>
              <th style={{ position: 'sticky', top: 0, background: '#0d1220', zIndex: 10, textAlign: 'right' }}>Orders</th>
              <th style={{ position: 'sticky', top: 0, background: '#0d1220', zIndex: 10, textAlign: 'right' }}>Conv Rate %</th>
            </tr>
          </thead>
          <tbody>
            {filteredChannelStats.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-dim)' }}>
                  No channel metrics found for the selected segment or filters.
                </td>
              </tr>
            ) : (
              filteredChannelStats.map((item, idx) => (
                <tr key={`${item.segKey}___${item.channel}___${idx}`}>
                  <td style={{ position: 'sticky', left: 0, background: '#0d1220', zIndex: 5, fontWeight: 700, color: 'var(--blue-light)' }}>
                    <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(37,99,235,0.15)', fontSize: '0.72rem' }}>
                      {item.product}
                    </span>
                  </td>
                  <td style={{ position: 'sticky', left: '90px', background: '#0d1220', zIndex: 5, fontWeight: 600 }}>{item.segment}</td>
                  <td style={{ textAlign: 'center' }}>
                    <span style={{
                      padding: '2px 8px', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 700,
                      background: `${getChannelColor(item.channel)}22`,
                      color: getChannelColor(item.channel),
                      border: `1px solid ${getChannelColor(item.channel)}44`
                    }}>
                      {item.channel}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.06)' }}>{fmtN(item.sent)}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--amber-light)', background: 'rgba(234,179,8,0.06)' }}>{fmtN(item.avgSent)}</td>
                  <td style={{ textAlign: 'right' }}>{fmtN(item.delivered)}</td>
                  <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{fmtP(item.delRate)}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--green-light)', background: 'rgba(16,185,129,0.06)' }}>{fmtN(item.clicks)}</td>
                  <td style={{ textAlign: 'right', fontWeight: 800, color: 'var(--green-light)', background: 'rgba(16,185,129,0.12)' }}>{fmtP(item.ctr)}</td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtN(item.orders)}</td>
                  <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{fmtP(item.cr)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export const SegmentSentPage = React.memo(({ f }) => {
  const [viewMode, setViewMode] = useState('daily'); // 'daily' | 'weekly' | 'monthly'
  const [segSearch, setSegSearch] = useState('');

  // Determine latest date in filteredData up to yesterday
  const maxYesterday = useMemo(() => {
    const yesterday = startOfDay(subDays(new Date(), 1));
    if (!f.filteredData || f.filteredData.length === 0) return yesterday;
    
    let maxMs = 0;
    f.filteredData.forEach(d => {
      if (d.dateMs && d.dateMs <= yesterday.getTime() && d.dateMs > maxMs) {
        maxMs = d.dateMs;
      }
    });
    return maxMs > 0 ? new Date(maxMs) : yesterday;
  }, [f.filteredData]);

  // Date Range state default: last 14 days up to yesterday
  const [startDate, setStartDate] = useState(() => subDays(maxYesterday, 13));
  const [endDate, setEndDate] = useState(() => maxYesterday);

  // Sync default range when maxYesterday updates if user hasn't touched it
  React.useEffect(() => {
    if (maxYesterday) {
      setEndDate(maxYesterday);
      setStartDate(subDays(maxYesterday, 13));
    }
  }, [maxYesterday]);

  const handlePreset = (days) => {
    if (days === 'all') {
      setStartDate(null);
      setEndDate(null);
    } else {
      const end = maxYesterday || subDays(new Date(), 1);
      setEndDate(end);
      setStartDate(subDays(end, days - 1));
    }
  };

  // Filter rows within selected date range
  const rangeFilteredData = useMemo(() => {
    if (!f.filteredData) return [];
    const startMs = startDate ? startOfDay(startDate).getTime() : 0;
    const endMs = endDate ? startOfDay(endDate).getTime() : Infinity;

    return f.filteredData.filter(d => {
      const t = d.dateMs;
      return t >= startMs && t <= endMs;
    });
  }, [f.filteredData, startDate, endDate]);

  // Pivot computation depending on viewMode (daily / weekly / monthly)
  const { pivotData, colKeys, colLabels, rowMeta } = useMemo(() => {
    if (!rangeFilteredData || rangeFilteredData.length === 0) {
      return { pivotData: {}, colKeys: [], colLabels: [], rowMeta: {} };
    }

    const grouped = {};
    const meta = {};
    const keysSet = new Set();
    const keyToLabelMap = {};

    rangeFilteredData.forEach(d => {
      const segName = d.combinedSegment || d.audienceType || 'Unknown';
      const prodName = d.productSegment || 'All';
      
      const rowKey = `${prodName}___${segName}`;
      let colKey = d.dateStr;
      let colLabel = d.dateStr;

      if (viewMode === 'weekly') {
        colKey = d.weeklyKey || `${d.Campaign_Start_Date.getFullYear()}-W${d.week}`;
        colLabel = `W${d.week % 100} (${d.Campaign_Start_Date.getFullYear()})`;
      } else if (viewMode === 'monthly') {
        colKey = d.monthKey || `${d.Campaign_Start_Date.getFullYear()}-${d.Campaign_Start_Date.getMonth()+1}`;
        colLabel = d.monthLabel || d.monthKey;
      }

      if (!grouped[rowKey]) grouped[rowKey] = {};
      if (!grouped[rowKey][colKey]) grouped[rowKey][colKey] = 0;

      grouped[rowKey][colKey] += (d.sent || 0);
      keysSet.add(colKey);
      keyToLabelMap[colKey] = colLabel;

      if (!meta[rowKey]) {
        meta[rowKey] = {
          product: prodName,
          segment: segName,
          latestDateMs: d.dateMs || 0
        };
      } else {
        if (d.dateMs > meta[rowKey].latestDateMs) {
          meta[rowKey].latestDateMs = d.dateMs;
        }
      }
    });

    const sortedKeys = Array.from(keysSet).sort((a, b) => (a < b ? 1 : -1));

    const labels = sortedKeys.map((key, index) => {
      if (viewMode === 'daily') {
        try {
          const parts = key.split('-');
          const dObj = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
          const fmtStr = format(dObj, 'MMM dd, yyyy');
          return index === 0 ? `Day 1 (${fmtStr})` : `Day ${index + 1} (${fmtStr})`;
        } catch {
          return key;
        }
      }
      return keyToLabelMap[key] || key;
    });

    return {
      pivotData: grouped,
      colKeys: sortedKeys,
      colLabels: labels,
      rowMeta: meta
    };
  }, [rangeFilteredData, viewMode]);

  // Compute segment totals & averages
  const { rowStats, grandTotalSent, grandAvgSent } = useMemo(() => {
    const stats = {};
    let total = 0;

    Object.keys(pivotData).forEach(rowKey => {
      let sum = 0;
      colKeys.forEach(k => {
        sum += (pivotData[rowKey][k] || 0);
      });
      const periodCount = colKeys.length || 1;
      stats[rowKey] = {
        totalSent: sum,
        avgSent: Math.round(sum / periodCount)
      };
      total += sum;
    });

    const periodCount = colKeys.length || 1;
    const overallAvg = Math.round(total / periodCount);

    return {
      rowStats: stats,
      grandTotalSent: total,
      grandAvgSent: overallAvg
    };
  }, [pivotData, colKeys]);

  // Sort rows: Recent available segments first!
  const sortedRowKeys = useMemo(() => {
    const keys = Object.keys(pivotData);

    keys.sort((a, b) => {
      const metaA = rowMeta[a] || {};
      const metaB = rowMeta[b] || {};
      const statA = rowStats[a] || {};
      const statB = rowStats[b] || {};

      if ((metaB.latestDateMs || 0) !== (metaA.latestDateMs || 0)) {
        return (metaB.latestDateMs || 0) - (metaA.latestDateMs || 0);
      }
      if ((statB.totalSent || 0) !== (statA.totalSent || 0)) {
        return (statB.totalSent || 0) - (statA.totalSent || 0);
      }
      return a.localeCompare(b);
    });

    if (!segSearch.trim()) return keys;
    const query = segSearch.toLowerCase().trim();
    return keys.filter(k => {
      const meta = rowMeta[k];
      return (meta?.segment?.toLowerCase().includes(query) || meta?.product?.toLowerCase().includes(query));
    });
  }, [pivotData, rowMeta, rowStats, segSearch]);

  const fmtN = v => (v || 0).toLocaleString('en-IN');

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px', background: 'rgba(15,23,42,0.4)', padding: '16px 20px', borderRadius: '16px', border: '1px solid var(--border)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.5px', color: 'var(--text)' }}>Segment Sent Volume & Averages</h1>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px' }}>Combined segment analysis with separate product lines and recent activity ordering</div>
        </div>
      </div>
      
      <PageFilterBar filters={f} show={{ product: true, channel: true, audience: true, seg1234: true, experimental: true, combinedSeg: true, targetDate: false, compareDate: false, compareMode: false }} />

      {/* Date Range & Controls Bar */}
      <div className="section-card" style={{ marginTop: '20px', padding: '16px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
          
          {/* Date Range Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700, color: 'var(--blue-light)' }}>
              <Calendar size={16} /> Date Range:
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <DatePicker
                selected={startDate}
                onChange={date => setStartDate(date)}
                selectsStart
                startDate={startDate}
                endDate={endDate}
                dateFormat="dd MMM yyyy"
                portalId="portal-root"
                popperPlacement="bottom-start"
                customInput={<DateInputBtn />}
              />
              <span style={{ color: 'var(--text-dim)', fontSize: '0.8rem', fontWeight: 600 }}>to</span>
              <DatePicker
                selected={endDate}
                onChange={date => setEndDate(date)}
                selectsEnd
                startDate={startDate}
                endDate={endDate}
                minDate={startDate}
                dateFormat="dd MMM yyyy"
                portalId="portal-root"
                popperPlacement="bottom-start"
                customInput={<DateInputBtn />}
              />
            </div>

            {/* Quick Range Presets */}
            <div style={{ display: 'flex', gap: '6px' }}>
              {[
                { label: '7D', days: 7 },
                { label: '14D', days: 14 },
                { label: '30D', days: 30 },
                { label: '3M', days: 90 },
                { label: 'All', days: 'all' },
              ].map(p => (
                <button
                  key={p.label}
                  onClick={() => handlePreset(p.days)}
                  style={{
                    padding: '4px 10px', fontSize: '0.72rem', fontWeight: 700,
                    borderRadius: '6px', border: '1px solid var(--border)',
                    background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer',
                    transition: 'all 0.15s'
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* View Switcher (Daily / Weekly / Monthly) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>View:</div>
            <div style={{ display: 'flex', background: 'var(--bg2)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border)' }}>
              {[
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setViewMode(tab.id)}
                  style={{
                    padding: '5px 14px', fontSize: '0.75rem', fontWeight: 700,
                    borderRadius: '6px', border: 'none',
                    background: viewMode === tab.id ? 'var(--blue)' : 'transparent',
                    color: viewMode === tab.id ? '#fff' : 'var(--text-dim)',
                    cursor: 'pointer', transition: 'all 0.15s'
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Sent Volume Graph */}
      <SegmentSentChart
        colKeys={colKeys}
        colLabels={colLabels}
        pivotData={pivotData}
        sortedRowKeys={sortedRowKeys}
        rowMeta={rowMeta}
        viewMode={viewMode}
      />

      {/* Main Pivot Table Card */}
      <div className="section-card" style={{ marginTop: '16px' }}>
        <div className="section-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <h2 className="section-title">Sent Volume Matrix ({viewMode.toUpperCase()})</h2>
            <span className="section-badge">{sortedRowKeys.length} Segments</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {/* Search Input */}
            <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px', padding: '4px 10px', width: '220px' }}>
              <Search size={14} color="var(--text-dim)" style={{ marginRight: '6px' }} />
              <input
                type="text"
                placeholder="Search segment/product..."
                value={segSearch}
                onChange={e => setSegSearch(e.target.value)}
                style={{ background: 'transparent', border: 'none', outline: 'none', color: 'var(--text)', fontSize: '0.75rem', width: '100%' }}
              />
            </div>

            {/* CSV Export */}
            <ExportControls data={sortedRowKeys.map(k => {
              const meta = rowMeta[k] || {};
              const stat = rowStats[k] || {};
              const row = {
                Product_Line: meta.product,
                Segment_Value: meta.segment,
                Total_Sent: stat.totalSent || 0,
                Average_Sent: stat.avgSent || 0
              };
              colKeys.forEach((colKey, i) => {
                row[colLabels[i]] = pivotData[k][colKey] || 0;
              });
              return row;
            })} filename={`segment_sent_${viewMode}`} />
          </div>
        </div>
        
        {sortedRowKeys.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)' }}>No segment data matches the active filters or date range.</div>
        ) : (
          <div className="table-container" style={{ maxHeight: '650px', overflow: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ position: 'sticky', top: 0, left: 0, background: '#0d1220', zIndex: 30, textAlign: 'left', minWidth: '90px', width: '90px', borderBottom: '2px solid var(--border2)' }}>Product</th>
                  <th style={{ position: 'sticky', top: 0, left: '90px', background: '#0d1220', zIndex: 30, textAlign: 'left', minWidth: '180px', borderBottom: '2px solid var(--border2)' }}>Segment Value</th>
                  <th style={{ position: 'sticky', top: 0, background: '#142240', zIndex: 20, textAlign: 'right', color: 'var(--blue-light)', fontWeight: 800, borderBottom: '2px solid var(--blue)', minWidth: '120px' }}>
                    <div style={{ fontSize: '0.68rem', letterSpacing: '0.05em' }}>TOTAL SENT</div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 800, marginTop: '2px' }}>{fmtN(grandTotalSent)}</div>
                  </th>
                  <th style={{ position: 'sticky', top: 0, background: '#242010', zIndex: 20, textAlign: 'right', color: 'var(--amber-light)', fontWeight: 800, borderBottom: '2px solid var(--amber)', minWidth: '120px' }}>
                    <div style={{ fontSize: '0.68rem', letterSpacing: '0.05em' }}>{viewMode === 'daily' ? 'DAILY AVG' : viewMode === 'weekly' ? 'WEEKLY AVG' : 'MONTHLY AVG'}</div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 800, marginTop: '2px' }}>{fmtN(grandAvgSent)}</div>
                  </th>
                  {colLabels.map((label, i) => (
                    <th key={colKeys[i]} style={{ position: 'sticky', top: 0, background: '#0d1220', zIndex: 20, textAlign: 'right', whiteSpace: 'nowrap', borderBottom: '2px solid var(--border2)' }}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedRowKeys.map(k => {
                  const meta = rowMeta[k] || { product: 'All', segment: 'Unknown' };
                  const stat = rowStats[k] || { totalSent: 0, avgSent: 0 };
                  return (
                    <tr key={k}>
                      <td style={{ position: 'sticky', left: 0, background: '#0d1220', zIndex: 10, fontWeight: 700, color: 'var(--blue-light)', width: '90px', minWidth: '90px' }}>
                        <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(37,99,235,0.15)', fontSize: '0.72rem' }}>
                          {meta.product}
                        </span>
                      </td>
                      <td style={{ position: 'sticky', left: '90px', background: '#0d1220', zIndex: 10, fontWeight: 600, minWidth: '180px' }}>{meta.segment}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.08)' }}>{fmtN(stat.totalSent)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--amber-light)', background: 'rgba(234,179,8,0.08)' }}>{fmtN(stat.avgSent)}</td>
                      {colKeys.map(colKey => {
                        const val = pivotData[k][colKey] || 0;
                        return (
                          <td key={colKey} style={{ textAlign: 'right' }}>
                            {val > 0 ? fmtN(val) : '-'}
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

      {/* NEW SECTION: Segment Channel Performance & Multi-Channel Breakdown */}
      <SegmentChannelPerformanceSection
        rangeFilteredData={rangeFilteredData}
        colKeys={colKeys}
        colLabels={colLabels}
        daysCount={colKeys.length}
      />
    </div>
  );
});

import React, { useCallback, useMemo, useState } from 'react';
import { startOfDay, format, subDays } from 'date-fns';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';
import { BarChart3, Search, Calendar, ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';
import { Sel } from './PageFilterBar';

const STABLE_COLORS = {
  SHP: '#3b82f6',
  GRO: '#10b981',
  MIN: '#ec4899',
  TRP: '#fbbf24',
  GFT: '#f97316',
  SPC: '#8b5cf6',
  
  PNS: '#3b82f6',
  PS: '#ec4899',
  S: '#fbbf24',
  W: '#10b981',
  E: '#06b6d4',
  
  AZ: '#3b82f6',
  IL: '#ec4899',
  LU: '#8b5cf6',
  NU: '#fbbf24',
  OU: '#10b981',
  RU: '#06b6d4',
  
  Other: '#6b7280'
};

const COLOR_PALETTE = ['#3b82f6', '#ec4899', '#8b5cf6', '#fbbf24', '#10b981', '#06b6d4', '#ef4444', '#f97316', '#d946ef', '#84cc16'];

const getSegmentColor = (seg) => {
  if (STABLE_COLORS[seg]) return STABLE_COLORS[seg];
  let hash = 0;
  for (let i = 0; i < seg.length; i++) {
    hash = seg.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash) % COLOR_PALETTE.length;
  return COLOR_PALETTE[idx];
};

const fmtN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtCost = v => `₹${(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const fmtP = v => `${(v || 0).toFixed(1)}%`;

const METRICS_MAP = {
  sent: { label: 'Sent Volume', key: 'sent', fmt: fmtN },
  delivered: { label: 'Delivered Volume', key: 'delivered', fmt: fmtN },
  clicks: { label: 'Clicks', key: 'clicks', fmt: fmtN },
  orders: { label: 'Orders', key: 'orders', fmt: fmtN },
  cost: { label: 'Total Cost', key: 'cost', fmt: fmtCost }
};

export function SpikeInvestigator({ rawData, targetDate, filters }) {
  const [activeMetric, setActiveMetric] = useState('sent');
  const [breakdownKey, setBreakdownKey] = useState('productSegment');
  const [selectedDate, setSelectedDate] = useState(targetDate || new Date());
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('compare'); // 'compare' or 'list'

  const activeFmt = METRICS_MAP[activeMetric].fmt;
  const activeLabel = METRICS_MAP[activeMetric].label;

  // Sync selectedDate with targetDate when targetDate changes externally
  React.useEffect(() => {
    if (targetDate) setSelectedDate(targetDate);
  }, [targetDate]);

  // 1. Get unique sorted calendar dates that have data
  const uniqueDates = useMemo(() => {
    if (!rawData || !rawData.length) return [];
    const s = new Set();
    rawData.forEach(d => {
      s.add((d.dateMs ?? startOfDay(d.Campaign_Start_Date).getTime()));
    });
    return Array.from(s).sort((a, b) => a - b).map(t => new Date(t));
  }, [rawData]);

  // 2. Display the last 30 campaign dates for a dense trend
  const chartDates = useMemo(() => {
    return uniqueDates.slice(-30);
  }, [uniqueDates]);

  // 3. Group and structure data points for the trend chart
  const { chartData, segments } = useMemo(() => {
    if (!chartDates.length || !rawData || !rawData.length) return { chartData: [], segments: [] };

    // Apply all filters EXCEPT targetDate/compareDate
    const filtered = rawData.filter(d => {
      if (filters.product && filters.product.length && !filters.product.includes(d.productSegment)) return false;
      if (filters.channelFilter?.length && !filters.channelFilter.includes(d.channel)) return false;
      if (filters.audienceFilter?.length && !filters.audienceFilter.includes(d.audienceType)) return false;
      if (filters.marketingTypeFilter?.length && !filters.marketingTypeFilter.includes(d.marketingType)) return false;
      if (filters.experimentalFilter !== 'All') {
        const isExp = filters.experimentalFilter === 'Yes';
        if (d.isExperimental !== isExp) return false;
      }
      if (filters.combinedSegmentFilter?.length && !filters.combinedSegmentFilter.includes(d.combinedSegment)) return false;
      return true;
    });

    // Group by timestamp ms
    const dateGroups = {};
    filtered.forEach(d => {
      const ms = (d.dateMs ?? startOfDay(d.Campaign_Start_Date).getTime());
      if (!dateGroups[ms]) dateGroups[ms] = [];
      dateGroups[ms].push(d);
    });

    // Segment totals to identify Top 7 and stack the rest in 'Other'
    const segmentSentTotals = {};
    filtered.forEach(d => {
      const seg = d[breakdownKey] || 'Other';
      segmentSentTotals[seg] = (segmentSentTotals[seg] || 0) + (d[activeMetric] || 0);
    });

    const sortedSegs = Object.entries(segmentSentTotals)
      .sort((a, b) => b[1] - a[1])
      .map(entry => entry[0]);

    const topSegs = sortedSegs.slice(0, 7);
    const hasOthers = sortedSegs.length > 7;

    const dataPoints = chartDates.map(date => {
      const ms = date.getTime();
      const rows = dateGroups[ms] || [];
      const dp = {
        dateStr: format(date, 'dd MMM'),
        dateObj: date,
        total: 0
      };

      topSegs.forEach(s => { dp[s] = 0; });
      if (hasOthers) dp['Other'] = 0;

      rows.forEach(r => {
        const seg = r[breakdownKey] || 'Other';
        const val = Math.max(0, Number(r[activeMetric] || 0));
        if (topSegs.includes(seg)) {
          dp[seg] = (dp[seg] || 0) + val;
        } else {
          dp['Other'] = (dp['Other'] || 0) + val;
        }
        dp.total += val;
      });

      return dp;
    });

    return {
      chartData: dataPoints,
      segments: hasOthers ? [...topSegs, 'Other'] : topSegs
    };
  }, [rawData, chartDates, breakdownKey, activeMetric, filters]);

  // 4. Yesterday's Date
  const yesterdayDate = useMemo(() => {
    return subDays(selectedDate, 1);
  }, [selectedDate]);

  // Helper to filter data for a specific date
  const getFilteredDayRows = useCallback((date) => {
    if (!date || !rawData || !rawData.length) return [];
    const dayMs = startOfDay(date).getTime();
    return rawData.filter(d => {
      if ((d.dateMs ?? startOfDay(d.Campaign_Start_Date).getTime()) !== dayMs) return false;
      if (filters.product && filters.product.length && !filters.product.includes(d.productSegment)) return false;
      if (filters.channelFilter?.length && !filters.channelFilter.includes(d.channel)) return false;
      if (filters.audienceFilter?.length && !filters.audienceFilter.includes(d.audienceType)) return false;
      if (filters.marketingTypeFilter?.length && !filters.marketingTypeFilter.includes(d.marketingType)) return false;
      if (filters.experimentalFilter !== 'All') {
        const isExp = filters.experimentalFilter === 'Yes';
        if (d.isExperimental !== isExp) return false;
      }
      if (filters.combinedSegmentFilter?.length && !filters.combinedSegmentFilter.includes(d.combinedSegment)) return false;
      return true;
    });
  }, [rawData, filters]);

  // 5. Calculate data for Yesterday Comparison & Single Day List
  const targetDayRows = useMemo(() => getFilteredDayRows(selectedDate), [getFilteredDayRows, selectedDate]);
  const yesterdayDayRows = useMemo(() => getFilteredDayRows(yesterdayDate), [getFilteredDayRows, yesterdayDate]);

  // Totals
  const targetTotalVal = useMemo(() => {
    return targetDayRows.reduce((sum, r) => sum + Math.max(0, Number(r[activeMetric] || 0)), 0);
  }, [targetDayRows, activeMetric]);

  const yesterdayTotalVal = useMemo(() => {
    return yesterdayDayRows.reduce((sum, r) => sum + Math.max(0, Number(r[activeMetric] || 0)), 0);
  }, [yesterdayDayRows, activeMetric]);

  const overallDelta = targetTotalVal - yesterdayTotalVal;
  const overallPctChange = yesterdayTotalVal > 0 ? (overallDelta / yesterdayTotalVal) * 100 : 0;

  // Single Day List mapped campaigns
  const singleDayCampaigns = useMemo(() => {
    const mapped = targetDayRows.map(r => ({
      name: r.campaignName,
      val: Math.max(0, Number(r[activeMetric] || 0)),
      product: r.productSegment,
      channel: r.channel,
      audience: r.audienceType,
      share: targetTotalVal > 0 ? (Math.max(0, Number(r[activeMetric] || 0)) / targetTotalVal) * 100 : 0
    }));
    mapped.sort((a, b) => b.val - a.val);
    return mapped;
  }, [targetDayRows, targetTotalVal, activeMetric]);

  // Yesterday Comparison mapped campaigns (D0 vs D1)
  const comparisonCampaigns = useMemo(() => {
    const campaignMap = {};

    targetDayRows.forEach(r => {
      const name = r.campaignName;
      if (!campaignMap[name]) {
        campaignMap[name] = {
          name,
          product: r.productSegment,
          channel: r.channel,
          audience: r.audienceType,
          yesterdayVal: 0,
          targetVal: 0
        };
      }
      campaignMap[name].targetVal += Math.max(0, Number(r[activeMetric] || 0));
    });

    yesterdayDayRows.forEach(r => {
      const name = r.campaignName;
      if (!campaignMap[name]) {
        campaignMap[name] = {
          name,
          product: r.productSegment,
          channel: r.channel,
          audience: r.audienceType,
          yesterdayVal: 0,
          targetVal: 0
        };
      }
      campaignMap[name].yesterdayVal += Math.max(0, Number(r[activeMetric] || 0));
    });

    const list = Object.values(campaignMap).map(c => {
      const delta = c.targetVal - c.yesterdayVal;
      const pctChange = c.yesterdayVal > 0 ? (delta / c.yesterdayVal) * 100 : Infinity;
      return {
        ...c,
        delta,
        pctChange
      };
    });

    // Sort by delta descending (biggest increases first)
    list.sort((a, b) => b.delta - a.delta);
    return list;
  }, [targetDayRows, yesterdayDayRows, activeMetric]);

  // Search filtering
  const filteredSingleDay = useMemo(() => {
    if (!searchQuery.trim()) return singleDayCampaigns;
    const q = searchQuery.toLowerCase();
    return singleDayCampaigns.filter(c => c.name.toLowerCase().includes(q) || c.product.toLowerCase().includes(q) || c.channel.toLowerCase().includes(q) || c.audience.toLowerCase().includes(q));
  }, [singleDayCampaigns, searchQuery]);

  const filteredComparison = useMemo(() => {
    if (!searchQuery.trim()) return comparisonCampaigns;
    const q = searchQuery.toLowerCase();
    return comparisonCampaigns.filter(c => c.name.toLowerCase().includes(q) || c.product.toLowerCase().includes(q) || c.channel.toLowerCase().includes(q) || c.audience.toLowerCase().includes(q));
  }, [comparisonCampaigns, searchQuery]);

  const handleChartClick = (data) => {
    if (data && data.activePayload && data.activePayload.length) {
      const clickedDate = data.activePayload[0].payload.dateObj;
      setSelectedDate(clickedDate);
    }
  };

  const formattedSelectedDate = format(selectedDate, 'dd MMM yyyy');
  const formattedYesterdayDate = format(yesterdayDate, 'dd MMM yyyy');

  // Available dates for local date dropdown selector
  const selectDatesOptions = useMemo(() => {
    return chartDates.map(d => ({
      value: d.toISOString(),
      label: format(d, 'dd MMM yyyy')
    })).reverse();
  }, [chartDates]);

  return (
    <div className="section-card" style={{ marginTop: '24px' }}>
      <div className="section-header" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BarChart3 size={16} color="var(--blue-light)" /> Spike Investigator (Target vs Yesterday Comparison)
          </h2>
          <span style={{ fontSize: '0.66rem', color: 'var(--text-dim)', marginTop: '2px' }}>
            * Analyze metric changes over the last 30 campaign days. Click any chart node to see Campaign-level details comparing Today vs Yesterday.
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          {/* Metric Selector Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Metric:</span>
            <div style={{ minWidth: '150px', zIndex: 10 }}>
              <Sel
                options={METRICS_MAP && Object.keys(METRICS_MAP).map(k => ({ value: k, label: METRICS_MAP[k].label }))}
                value={{ value: activeMetric, label: activeLabel }}
                onChange={opt => setActiveMetric(opt.value)}
                isClearable={false}
              />
            </div>
          </div>
          
          {/* Breakdown Segment Selector Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Breakdown:</span>
            <div style={{ minWidth: '155px', zIndex: 9 }}>
              <Sel
                options={[
                  { value: 'productSegment', label: 'Product Segment' },
                  { value: 'channel', label: 'Channel' },
                  { value: 'audienceType', label: 'Audience Type' },
                  { value: 'marketingType', label: 'Marketing Type' }
                ]}
                value={{
                  value: breakdownKey,
                  label: breakdownKey === 'productSegment' ? 'Product Segment' :
                         breakdownKey === 'channel' ? 'Channel' :
                         breakdownKey === 'audienceType' ? 'Audience Type' : 'Marketing Type'
                }}
                onChange={opt => setBreakdownKey(opt.value)}
                isClearable={false}
              />
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px', alignItems: 'start' }}>
        
        {/* Left Panel: Trend Area Chart + Summary KPI Stats */}
        <div style={{ background: 'var(--bg2)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border)', minHeight: '410px', display: 'flex', flexDirection: 'column' }}>
          
          {/* Overall Change Summary Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Overall Change ({formattedYesterdayDate} vs {formattedSelectedDate})
              </span>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '2px' }}>
                <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fff' }}>
                  {activeFmt(targetTotalVal)}
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                  vs {activeFmt(yesterdayTotalVal)} yesterday
                </span>
              </div>
            </div>

            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 10px',
              borderRadius: '6px',
              background: overallDelta >= 0 ? 'rgba(16,185,129,0.06)' : 'rgba(239,68,68,0.06)',
              border: `1px solid ${overallDelta >= 0 ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)'}`,
              color: overallDelta >= 0 ? 'var(--green-light)' : 'var(--red-light)',
              fontWeight: 800,
              fontSize: '0.78rem'
            }}>
              {overallDelta >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
              <span>{overallDelta >= 0 ? '+' : ''}{activeFmt(overallDelta)} ({overallPctChange >= 0 ? '+' : ''}{overallPctChange.toFixed(1)}%)</span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--blue-light)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {activeLabel} Stacked Trend (Last 30 Days)
            </div>
            <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
              Click on chart node to change date
            </div>
          </div>

          <div style={{ width: '100%', height: '240px', flexGrow: 1 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                onClick={handleChartClick}
                style={{ cursor: 'pointer' }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.3} />
                <XAxis 
                  dataKey="dateStr" 
                  stroke="var(--text-dim)" 
                  tick={{ fontSize: '0.64rem', fontFamily: 'Montserrat, sans-serif' }}
                  tickLine={false}
                />
                <YAxis 
                  stroke="var(--text-dim)" 
                  tickFormatter={v => v >= 1000000 ? `${(v/1000000).toFixed(1)}M` : v.toLocaleString()}
                  tick={{ fontSize: '0.64rem', fontFamily: 'Montserrat, sans-serif' }}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                  itemStyle={{ fontSize: '0.68rem', fontFamily: 'Montserrat, sans-serif' }}
                  labelStyle={{ fontSize: '0.74rem', fontWeight: 700, color: '#fff', marginBottom: '4px', fontFamily: 'Montserrat, sans-serif' }}
                  formatter={(val, name) => [activeFmt(val), name]}
                />
                <Legend 
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '0.66rem', fontFamily: 'Montserrat, sans-serif', marginTop: '8px' }}
                />
                {segments.map((seg) => (
                  <Area isAnimationActive={false}
                    key={seg}
                    type="monotone"
                    dataKey={seg}
                    stackId="1"
                    stroke={getSegmentColor(seg)}
                    fill={getSegmentColor(seg)}
                    fillOpacity={0.6}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Panel: Interactive Drill-Down campaign lists */}
        <div style={{ background: 'var(--bg2)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border)', minHeight: '410px', display: 'flex', flexDirection: 'column' }}>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--purple-light)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Diagnostic Drill-Down
              </div>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#fff', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Calendar size={12} color="var(--purple-light)" /> {formattedSelectedDate}
              </div>
            </div>
            
            {/* Quick dropdown select to change selected date */}
            <div style={{ minWidth: '150px', zIndex: 8 }}>
              <Sel
                options={selectDatesOptions}
                value={selectDatesOptions.find(o => o.value === selectedDate.toISOString())}
                onChange={opt => setSelectedDate(new Date(opt.value))}
                isClearable={false}
                placeholder="Choose campaign date..."
              />
            </div>
          </div>

          {/* Sub-navigation tabs for Yesterday Comparison (default) vs Single Day List */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <button 
              onClick={() => setActiveTab('compare')}
              style={{
                padding: '5px 12px',
                fontSize: '0.68rem',
                fontWeight: 700,
                borderRadius: '6px',
                cursor: 'pointer',
                border: 'none',
                background: activeTab === 'compare' ? 'var(--blue)' : 'var(--surface2)',
                color: activeTab === 'compare' ? '#fff' : 'var(--text-muted)',
                transition: 'all 0.15s ease'
              }}
            >
              Yesterday Comparison (D0 vs D1)
            </button>
            <button 
              onClick={() => setActiveTab('list')}
              style={{
                padding: '5px 12px',
                fontSize: '0.68rem',
                fontWeight: 700,
                borderRadius: '6px',
                cursor: 'pointer',
                border: 'none',
                background: activeTab === 'list' ? 'var(--blue)' : 'var(--surface2)',
                color: activeTab === 'list' ? '#fff' : 'var(--text-muted)',
                transition: 'all 0.15s ease'
              }}
            >
              Single Day List (D0)
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--surface2)', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border)', marginBottom: '12px' }}>
            <Search size={12} color="var(--text-dim)" />
            <input
              type="text"
              placeholder="Search campaigns, products, channels..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ background: 'none', border: 'none', color: '#fff', fontSize: '0.72rem', width: '100%', outline: 'none', fontFamily: 'Montserrat, sans-serif' }}
            />
          </div>

          {/* Scrollable table grid with column widths adjusted to let the Campaign Name be fully visible without truncation */}
          <div style={{ flexGrow: 1, overflowY: 'auto', maxHeight: '220px', border: '1px solid var(--border)', borderRadius: '6px' }}>
            {activeTab === 'compare' ? (
              // TAB 1: YESTERDAY COMPARISON
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.68rem', tableLayout: 'auto' }}>
                <thead>
                  <tr style={{ background: 'rgba(10,15,28,0.95)', borderBottom: '1px solid var(--border)', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.02em', position: 'sticky', top: 0, zIndex: 1 }}>
                    <th style={{ padding: '8px 10px', textAlign: 'left' }}>Campaign (Full Name)</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '80px', whiteSpace: 'nowrap' }}>Seg</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '75px', whiteSpace: 'nowrap' }}>Yesterday</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '75px', whiteSpace: 'nowrap' }}>Target</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '75px', whiteSpace: 'nowrap' }}>Delta</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '65px', whiteSpace: 'nowrap' }}>% Chg</th>
                  </tr>
                </thead>
                <tbody>
                  {!filteredComparison.length ? (
                    <tr>
                      <td colSpan="6" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        No campaigns found for the comparison.
                      </td>
                    </tr>
                  ) : (
                    filteredComparison.map((c, idx) => {
                      const isPlus = c.delta > 0;
                      const isZero = Math.abs(c.delta) < 0.01;
                      const isNew = c.yesterdayVal === 0 && c.targetVal > 0;
                      
                      const badgeColor = isNew ? 'var(--blue-light)' : isZero ? 'var(--text-dim)' : isPlus ? 'var(--green-light)' : 'var(--red-light)';
                      const badgeBg = isNew ? 'rgba(59,130,246,0.06)' : isZero ? 'rgba(255,255,255,0.02)' : isPlus ? 'rgba(16,185,129,0.06)' : 'rgba(239,68,68,0.06)';
                      const badgeBorder = isNew ? 'rgba(59,130,246,0.15)' : isZero ? 'rgba(255,255,255,0.05)' : isPlus ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)';
                      const Icon = isNew ? ArrowUpRight : isZero ? Minus : isPlus ? ArrowUpRight : ArrowDownRight;

                      return (
                        <tr 
                          key={idx} 
                          style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.15s ease' }}
                          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                          onMouseLeave={e => { e.currentTarget.style.background = ''; }}
                        >
                          {/* Campaign name allows normal wrapping to display fully */}
                          <td style={{ padding: '8px 10px', fontWeight: 600, color: '#fff', wordBreak: 'break-word', whiteSpace: 'normal', verticalAlign: 'middle' }}>
                            {c.name}
                          </td>
                          <td style={{ padding: '8px 10px', color: 'var(--text-muted)', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ display: 'inline-block', padding: '1px 4px', borderRadius: '3px', background: 'rgba(255,255,255,0.05)', fontSize: '0.56rem', textAlign: 'center' }}>
                                {c.product}
                              </span>
                              <span style={{ display: 'inline-block', padding: '1px 4px', borderRadius: '3px', background: 'rgba(255,255,255,0.05)', fontSize: '0.56rem', textAlign: 'center' }}>
                                {c.channel}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', color: 'var(--text-dim)', verticalAlign: 'middle' }}>
                            {activeFmt(c.yesterdayVal)}
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600, color: '#fff', verticalAlign: 'middle' }}>
                            {activeFmt(c.targetVal)}
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: c.delta > 0 ? 'var(--green-light)' : c.delta < 0 ? 'var(--red-light)' : 'var(--text-muted)', verticalAlign: 'middle' }}>
                            {c.delta > 0 ? `+${activeFmt(c.delta)}` : c.delta < 0 ? `-${activeFmt(Math.abs(c.delta))}` : '—'}
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', verticalAlign: 'middle' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '1px', padding: '1px 4px', borderRadius: '3px', background: badgeBg, border: `1px solid ${badgeBorder}`, color: badgeColor, fontWeight: 700, fontSize: '0.6rem' }}>
                              <Icon size={8} />
                              <span>{isNew ? 'NEW' : isZero ? '0%' : `${isPlus ? '+' : ''}${c.pctChange.toFixed(0)}%`}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              // TAB 2: SINGLE DAY LIST
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.68rem', tableLayout: 'auto' }}>
                <thead>
                  <tr style={{ background: 'rgba(10,15,28,0.95)', borderBottom: '1px solid var(--border)', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.02em', position: 'sticky', top: 0, zIndex: 1 }}>
                    <th style={{ padding: '8px 10px', textAlign: 'left' }}>Campaign (Full Name)</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '80px', whiteSpace: 'nowrap' }}>Seg</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '85px', whiteSpace: 'nowrap' }}>Volume</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '65px', whiteSpace: 'nowrap' }}>Share</th>
                  </tr>
                </thead>
                <tbody>
                  {!filteredSingleDay.length ? (
                    <tr>
                      <td colSpan="4" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        No campaign records match filters on this date.
                      </td>
                    </tr>
                  ) : (
                    filteredSingleDay.map((c, idx) => (
                      <tr 
                        key={idx} 
                        style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.15s ease' }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = ''; }}
                      >
                        {/* Campaign name allows normal wrapping to display fully */}
                        <td style={{ padding: '8px 10px', fontWeight: 600, color: '#fff', wordBreak: 'break-word', whiteSpace: 'normal', verticalAlign: 'middle' }}>
                          {c.name}
                        </td>
                        <td style={{ padding: '8px 10px', color: 'var(--text-muted)', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ display: 'inline-block', padding: '1px 4px', borderRadius: '3px', background: 'rgba(255,255,255,0.05)', fontSize: '0.56rem', textAlign: 'center' }}>
                              {c.product}
                            </span>
                            <span style={{ display: 'inline-block', padding: '1px 4px', borderRadius: '3px', background: 'rgba(255,255,255,0.05)', fontSize: '0.56rem', textAlign: 'center' }}>
                              {c.channel}
                            </span>
                          </div>
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, verticalAlign: 'middle' }}>
                          {activeFmt(c.val)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', color: 'var(--green-light)', fontWeight: 600, verticalAlign: 'middle' }}>
                          {fmtP(c.share)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
          
          <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', color: 'var(--text-dim)', borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
            <span>Total {activeLabel} on D0:</span>
            <span style={{ fontWeight: 800, color: '#fff', fontSize: '0.74rem' }}>{activeFmt(targetTotalVal)}</span>
          </div>

        </div>

      </div>
    </div>
  );
}

import  { useMemo, useRef, useState } from 'react';
import { startOfDay, format } from 'date-fns';
import { PieChart, Pie, Cell, Tooltip } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';
import { ArrowUpRight, ArrowDownRight, Minus, PieChart as PieIcon } from 'lucide-react';
import { ExportControls } from './ExportControls';
import { Sel } from './PageFilterBar';

const METRIC_OPTIONS = [
  { value: 'orders', label: 'Orders' },
  { value: 'sent', label: 'Sent' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'clicks', label: 'Clicks' },
  { value: 'cost', label: 'Total Cost' }
];

const PROD_COLORS = {
  SHP: '#3b82f6',
  GRO: '#10b981',
  MIN: '#ec4899',
  TRP: '#fbbf24',
  GFT: '#f97316',
  SPC: '#8b5cf6',
  ALL: '#6b7280',     // Neutral Slate/Gray
  '#NAME?': '#ef4444', // Red fallback
  LU: '#2563eb',      // Alternate Blue
  IP: '#7c3aed',      // Alternate Purple
  A2: '#059669',      // Alternate Green
  NU: '#d97706',      // Alternate Amber
  IC: '#db2777',      // Alternate Pink
  AC: '#0d9488',      // Alternate Teal
  A1: '#dc2626',      // Alternate Red
  Other: '#6b7280'    // Gray fallback
};

const COLOR_PALETTE = ['#3b82f6', '#ec4899', '#8b5cf6', '#fbbf24', '#10b981', '#06b6d4', '#ef4444', '#f97316', '#d946ef', '#84cc16'];

const fmtN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtCost = v => `₹${(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const fmtP = v => `${(v || 0).toFixed(1)}%`;

const METRICS_MAP = {
  orders: { label: 'Orders', key: 'orders', fmt: fmtN },
  sent: { label: 'Sent', key: 'sent', fmt: fmtN },
  delivered: { label: 'Delivered', key: 'delivered', fmt: fmtN },
  clicks: { label: 'Clicks', key: 'clicks', fmt: fmtN },
  cost: { label: 'Total Cost', key: 'cost', fmt: fmtCost },
};

export function OrderContributionCompare({ rawData, targetDate, compareDate, filters }) {
  const widgetRef = useRef(null);
  const [activeMetric, setActiveMetric] = useState('orders');

  const availableMetrics = METRIC_OPTIONS;

  // If activeMetric is no longer available due to filter changes, fallback to orders
  const validActiveMetric = availableMetrics.find(m => m.value === activeMetric) ? activeMetric : 'orders';

  const activeFmt = METRICS_MAP[validActiveMetric].fmt;
  const activeLabel = METRICS_MAP[validActiveMetric].label;

  // 1. Get unique product segment list
  const allProducts = useMemo(() => {
    if (!rawData || !rawData.length) return [];
    const s = new Set();
    rawData.forEach(d => {
      if (d.productSegment) s.add(d.productSegment);
    });
    return Array.from(s).sort();
  }, [rawData]);

  // 2. Filter target date rows (ignoring product segment filter)
  const targetRows = useMemo(() => {
    if (!targetDate) return [];
    if (!rawData || !rawData.length) return [];
    const targetMs = startOfDay(targetDate).getTime();
    return rawData.filter(d => {
      if ((d.dateMs ?? startOfDay(d.Campaign_Start_Date).getTime()) !== targetMs) return false;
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
  }, [rawData, targetDate, filters.channelFilter, filters.audienceFilter, filters.marketingTypeFilter, filters.experimentalFilter, filters.combinedSegmentFilter]);

  // 3. Filter compare date rows (ignoring product segment filter)
  const compareRows = useMemo(() => {
    if (!compareDate) return [];
    if (!rawData || !rawData.length) return [];
    const compareMs = startOfDay(compareDate).getTime();
    return rawData.filter(d => {
      if ((d.dateMs ?? startOfDay(d.Campaign_Start_Date).getTime()) !== compareMs) return false;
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
  }, [rawData, compareDate, filters.channelFilter, filters.audienceFilter, filters.marketingTypeFilter, filters.experimentalFilter, filters.combinedSegmentFilter]);

  // 4. Summarize and compute contributions
  const { rows, totalTargetOrders, totalCompareOrders, hasData } = useMemo(() => {
    const targetMap = {};
    const compareMap = {};
    
    allProducts.forEach(p => {
      targetMap[p] = 0;
      compareMap[p] = 0;
    });

    let totalT = 0;
    let totalC = 0;

    targetRows.forEach(r => {
      const p = r.productSegment || 'Other';
      const o = Math.max(0, Number(r[validActiveMetric] || 0));
      targetMap[p] = (targetMap[p] || 0) + o;
      totalT += o;
    });

    compareRows.forEach(r => {
      const p = r.productSegment || 'Other';
      const o = Math.max(0, Number(r[validActiveMetric] || 0));
      compareMap[p] = (compareMap[p] || 0) + o;
      totalC += o;
    });

    const items = allProducts.map((p, idx) => {
      const tOrders = targetMap[p] || 0;
      const cOrders = compareMap[p] || 0;
      const tShare = totalT > 0 ? (tOrders / totalT) * 100 : 0;
      const cShare = totalC > 0 ? (cOrders / totalC) * 100 : 0;
      const shareDelta = tShare - cShare;
      const volumeDelta = tOrders - cOrders;
      
      const color = PROD_COLORS[p] || COLOR_PALETTE[idx % COLOR_PALETTE.length];

      return {
        name: p,
        targetOrders: tOrders,
        targetShare: tShare,
        compareOrders: cOrders,
        compareShare: cShare,
        shareDelta,
        volumeDelta,
        color
      };
    });

    // Keep only segments that have orders on either date
    const activeItems = items.filter(item => item.targetOrders > 0 || item.compareOrders > 0);
    activeItems.sort((a, b) => b.targetOrders - a.targetOrders);

    return {
      rows: activeItems,
      totalTargetOrders: totalT,
      totalCompareOrders: totalC,
      hasData: totalT > 0 || totalC > 0
    };
  }, [allProducts, targetRows, compareRows, validActiveMetric]);

  // Format chart data
  const targetPieData = useMemo(() => {
    return rows
      .filter(r => r.targetOrders > 0)
      .map(r => ({ name: r.name, value: r.targetOrders, pct: r.targetShare, color: r.color }));
  }, [rows]);

  const comparePieData = useMemo(() => {
    return rows
      .filter(r => r.compareOrders > 0)
      .map(r => ({ name: r.name, value: r.compareOrders, pct: r.compareShare, color: r.color }));
  }, [rows]);

  if (!targetDate || !compareDate) return null;

  const thStyle = {
    padding: '10px 12px',
    fontSize: '0.66rem',
    fontWeight: 700,
    color: 'var(--text-dim)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    borderBottom: '1px solid var(--border)',
    background: 'rgba(10,15,28,0.95)',
    textAlign: 'right'
  };

  const tdStyle = {
    padding: '10px 12px',
    fontSize: '0.74rem',
    borderBottom: '1px solid var(--border)',
    textAlign: 'right',
    color: 'var(--text)'
  };

  return (
    <div className="section-card" style={{ marginTop: '24px' }}>
      <div className="section-header" style={{ marginBottom: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <PieIcon size={16} color="var(--blue-light)" /> Product Line {activeLabel} Contribution
          </h2>
          <span style={{ fontSize: '0.66rem', color: 'var(--text-dim)', marginTop: '2px' }}>
            * This comparison ignores the global Product Segment filter to show relative contribution share.
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ maxWidth: '200px' }}>
            <Sel options={availableMetrics} value={availableMetrics.find(o => o.value === validActiveMetric)} onChange={opt => setActiveMetric(opt.value)} />
          </div>
          <ExportControls targetRef={widgetRef} title={`Product_${activeLabel}_Contribution_Comparison`} />
        </div>
      </div>

      {!hasData ? (
        <div style={{ color: 'var(--text-muted)', padding: '32px', textAlign: 'center', fontSize: '0.8rem', background: 'var(--bg2)', borderRadius: '10px', border: '1px dashed var(--border)' }}>
          No campaign order data available on the selected Target Date ({format(targetDate, 'dd MMM yyyy')}) or Compare Date ({format(compareDate, 'dd MMM yyyy')}).
        </div>
      ) : (
        <div ref={widgetRef} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px', alignItems: 'start' }}>
          
          {/* Visual Presentation (Donuts side by side) */}
          <div style={{ background: 'var(--bg2)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '340px', justifyContent: 'center' }}>
            
            <div style={{ display: 'flex', justifyContent: 'space-around', flexWrap: 'wrap', gap: '20px' }}>
              
              {/* Compare Date Donut */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--purple-light)', marginBottom: '8px', textTransform: 'uppercase' }}>
                  Compare: {format(compareDate, 'dd MMM')}
                </div>
                {totalCompareOrders > 0 ? (
                  <div style={{ width: '135px', height: '135px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie isAnimationActive={false}
                          data={comparePieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={38}
                          outerRadius={55}
                          paddingAngle={2}
                          dataKey="value"
                        >
                          {comparePieData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                          itemStyle={{ fontSize: '0.68rem', color: '#fff' }}
                          formatter={(val, name, props) => [`${activeFmt(val)} (${fmtP(props.payload.pct)})`, name]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div style={{ width: '135px', height: '135px', borderRadius: '50%', border: '1px dashed var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.64rem', color: 'var(--text-dim)' }}>
                    No {activeLabel}
                  </div>
                )}
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#fff', marginTop: '6px' }}>
                  {activeFmt(totalCompareOrders)} {activeLabel}
                </div>
              </div>

              {/* Target Date Donut */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--blue-light)', marginBottom: '8px', textTransform: 'uppercase' }}>
                  Target: {format(targetDate, 'dd MMM')}
                </div>
                {totalTargetOrders > 0 ? (
                  <div style={{ width: '135px', height: '135px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie isAnimationActive={false}
                          data={targetPieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={38}
                          outerRadius={55}
                          paddingAngle={2}
                          dataKey="value"
                        >
                          {targetPieData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                          itemStyle={{ fontSize: '0.68rem', color: '#fff' }}
                          formatter={(val, name, props) => [`${activeFmt(val)} (${fmtP(props.payload.pct)})`, name]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div style={{ width: '135px', height: '135px', borderRadius: '50%', border: '1px dashed var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.64rem', color: 'var(--text-dim)' }}>
                    No {activeLabel}
                  </div>
                )}
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#fff', marginTop: '6px' }}>
                  {activeFmt(totalTargetOrders)} {activeLabel}
                </div>
              </div>

            </div>

            {/* Custom Legend */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 16px', justifyContent: 'center', borderTop: '1px solid var(--border)', paddingTop: '12px', marginTop: '4px' }}>
              {rows.map(row => (
                <div key={row.name} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.68rem' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: row.color, display: 'inline-block' }}></span>
                  <span style={{ fontWeight: 700, color: 'var(--text)' }}>{row.name}</span>
                </div>
              ))}
            </div>

          </div>

          {/* Tabular Performance Comparison Grid */}
          <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ ...thStyle, textAlign: 'left', position: 'sticky', left: 0, zIndex: 5, borderRight: '1px solid var(--border)' }}>Product</th>
                  <th style={{ ...thStyle, color: 'var(--purple-light)' }}>Compare ({format(compareDate, 'dd MMM')})</th>
                  <th style={{ ...thStyle, color: 'var(--blue-light)' }}>Target ({format(targetDate, 'dd MMM')})</th>
                  <th style={{ ...thStyle, background: 'rgba(37,99,235,0.06)', borderLeft: '1px solid var(--border)' }}>Share Delta</th>
                  <th style={{ ...thStyle, background: 'rgba(16,185,129,0.06)' }}>{activeMetric === 'cost' ? 'Cost Delta' : 'Vol Delta'}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => {
                  const isPlus = row.shareDelta > 0;
                  const isZero = Math.abs(row.shareDelta) < 0.05;
                  const badgeColor = isZero ? 'var(--text-dim)' : isPlus ? 'var(--green-light)' : 'var(--red-light)';
                  const badgeBg = isZero ? 'rgba(255,255,255,0.02)' : isPlus ? 'rgba(16,185,129,0.06)' : 'rgba(239,68,68,0.06)';
                  const badgeBorder = isZero ? 'rgba(255,255,255,0.05)' : isPlus ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)';
                  const Icon = isZero ? Minus : isPlus ? ArrowUpRight : ArrowDownRight;

                  return (
                    <tr
                      key={row.name}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = ''; }}
                      style={{ transition: 'background 0.15s ease' }}
                    >
                      <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 700, color: '#fff', position: 'sticky', left: 0, background: 'var(--bg2)', zIndex: 2, borderRight: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ width: '4px', height: '14px', borderRadius: '2px', background: row.color }}></span>
                          {row.name}
                        </div>
                      </td>
                      <td style={{ ...tdStyle }}>
                        <div style={{ fontWeight: 600 }}>{activeFmt(row.compareOrders)}</div>
                        <div style={{ fontSize: '0.64rem', color: 'var(--text-dim)' }}>{fmtP(row.compareShare)} share</div>
                      </td>
                      <td style={{ ...tdStyle }}>
                        <div style={{ fontWeight: 700, color: '#fff' }}>{activeFmt(row.targetOrders)}</div>
                        <div style={{ fontSize: '0.64rem', color: 'var(--text-dim)' }}>{fmtP(row.targetShare)} share</div>
                      </td>
                      
                      {/* Share Delta Badge */}
                      <td style={{ ...tdStyle, background: 'rgba(37,99,235,0.01)', borderLeft: '1px solid var(--border)' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '2px 6px', borderRadius: '4px', background: badgeBg, border: `1px solid ${badgeBorder}`, color: badgeColor, fontWeight: 700, fontSize: '0.68rem' }}>
                          <Icon size={10} />
                          <span>{isZero ? '0.0%' : `${isPlus ? '+' : ''}${row.shareDelta.toFixed(1)}%`}</span>
                        </div>
                      </td>

                      {/* Volume / Cost Delta */}
                      <td style={{ ...tdStyle, background: 'rgba(16,185,129,0.01)' }}>
                        <span style={{ fontWeight: 700, color: row.volumeDelta > 0 ? 'var(--green-light)' : row.volumeDelta < 0 ? 'var(--red-light)' : 'var(--text-muted)' }}>
                          {row.volumeDelta > 0 ? `+${activeFmt(row.volumeDelta)}` : row.volumeDelta < 0 ? `-${activeFmt(Math.abs(row.volumeDelta))}` : '—'}
                        </span>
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

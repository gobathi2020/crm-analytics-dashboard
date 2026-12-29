import  { useMemo, useRef, useState } from 'react';
import { subDays, subMonths, startOfDay, format, getISOWeek } from 'date-fns';
import { calcMetrics, calcDailyAvg } from '../hooks/useData';
import { CalendarDays, ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';
import { ExportControls } from './ExportControls';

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

// Formatters
const fmtN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtP = v => `${(v || 0).toFixed(2)}%`;
const fmtRInt = v => `₹${(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const fmtR = v => `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const METRICS_CONFIG = [
  { label: 'Campaigns',       key: 'campCount',      fmt: fmtN },
  { label: 'Sent',            key: 'sent',           fmt: fmtN },
  { label: 'Delivered',       key: 'delivered',      fmt: fmtN },
  { label: 'Delivery %',      key: 'deliveryRate',   fmt: fmtP },
  { label: 'Clicks',          key: 'clicks',         fmt: fmtN },
  { label: 'CTR',             key: 'ctr',            fmt: fmtP },
  { label: 'Orders',          key: 'orders',         fmt: fmtN },
  { label: 'CR',              key: 'cr',             fmt: fmtP },
  { label: 'Total Cost',      key: 'cost',           fmt: fmtRInt, isReverse: true },
  { label: 'CPC',             key: 'cpc',            fmt: fmtR, isReverse: true },
  { label: 'CPO',             key: 'cpo',            fmt: fmtR, isReverse: true },
];

export function ChronologicalPerformanceTable({ filteredData, targetDate }) {
  const tableRef = useRef(null);
  const [selectedProduct, setSelectedProduct] = useState('All');

  // Derive unique product segments present in filteredData on that targetDate
  const productLines = useMemo(() => {
    if (!targetDate || !filteredData || !filteredData.length) return [];
    const s = new Set();
    const targetMs = startOfDay(targetDate).getTime();
    filteredData.forEach(d => {
      if (d.productSegment && d.dateMs === targetMs) {
        s.add(d.productSegment);
      }
    });
    return Array.from(s).sort();
  }, [filteredData, targetDate]);

  // Ensure current selection is valid, else fallback to 'All'
  const activeProduct = productLines.includes(selectedProduct) ? selectedProduct : 'All';

  // Filter rows locally for table computations
  const activeData = useMemo(() => {
    if (activeProduct === 'All') return filteredData;
    return filteredData.filter(d => d.productSegment === activeProduct);
  }, [filteredData, activeProduct]);

  const cols = useMemo(() => {
    if (!targetDate || !activeData || !activeData.length) return [];

    const prevWeekVal = getWeekVal(subDays(targetDate, 7));
    
    

    const colSpecs = [
      { id: 'd7', type: 'date', date: subDays(targetDate, 7), label: 'D7' },
      { id: 'd6', type: 'date', date: subDays(targetDate, 6), label: 'D6' },
      { id: 'd5', type: 'date', date: subDays(targetDate, 5), label: 'D5' },
      { id: 'd4', type: 'date', date: subDays(targetDate, 4), label: 'D4' },
      { id: 'd3', type: 'date', date: subDays(targetDate, 3), label: 'D3' },
      { id: 'd2', type: 'date', date: subDays(targetDate, 2), label: 'D2' },
      { id: 'd1', type: 'date', date: subDays(targetDate, 1), label: 'D1' },
      { id: 'change', type: 'change', label: 'D0 vs D1 % Change' },
      { id: 'd0', type: 'date', date: targetDate, label: 'Target' },
      
      { id: 'm1', type: 'date', date: subMonths(targetDate, 1), label: 'M1' },
      { id: 'm2', type: 'date', date: subMonths(targetDate, 2), label: 'M2' },
      { id: 'm3', type: 'date', date: subMonths(targetDate, 3), label: 'M3' },
      
      // Averages (at the end)
      { id: 'm0_avg', type: 'month_avg', date: targetDate, label: 'M0 Avg' },
      { id: 'm1_avg', type: 'month_avg', date: subMonths(targetDate, 1), label: 'M1 Avg' },
      { id: 'm2_avg', type: 'month_avg', date: subMonths(targetDate, 2), label: 'M2 Avg' },
      { id: 'm3_avg', type: 'month_avg', date: subMonths(targetDate, 3), label: 'M3 Avg' },
      { id: 'last_week_avg', type: 'week_avg', date: subDays(targetDate, 7), label: `${prevWeekVal} Avg` },
      { id: 'ytd_avg', type: 'ytd_avg', date: targetDate, label: 'YTD Avg' },
    ];

    return colSpecs.map(spec => {
      if (spec.type === 'change') return spec;

      let periodRows = [];
      let metrics = {};

      if (spec.type === 'date') {
        const specMs = startOfDay(spec.date).getTime();
        periodRows = activeData.filter(d => d.dateMs === specMs);
        metrics = calcMetrics(periodRows);
      } else if (spec.type === 'week_avg') {
        periodRows = activeData.filter(d => d.week === prevWeekVal);
        metrics = calcDailyAvg(periodRows);
      } else if (spec.type === 'month_avg' || spec.type === 'last_month_avg') {
        const mDate = spec.date;
        periodRows = activeData.filter(d => 
          d.Campaign_Start_Date.getMonth() === mDate.getMonth() && 
          d.Campaign_Start_Date.getFullYear() === mDate.getFullYear()
        );
        metrics = calcDailyAvg(periodRows);
      } else if (spec.type === 'ytd_avg') {
        const targetYear = targetDate.getFullYear();
        periodRows = activeData.filter(d => d.Campaign_Start_Date.getFullYear() === targetYear);
        metrics = calcDailyAvg(periodRows);
      }

      return {
        ...spec,
        metrics,
        hasCampaigns: periodRows.length > 0,
      };
    });
  }, [activeData, targetDate]);

  if (!targetDate || !cols.length) {
    return (
      <div style={{ color: 'var(--text-muted)', padding: '24px', textAlign: 'center', fontSize: '0.85rem' }}>
        No data available for the selected target date.
      </div>
    );
  }

  const renderCell = (col, metric) => {
    if (col.type === 'change') {
      const d0 = cols.find(c => c.id === 'd0');
      const d1 = cols.find(c => c.id === 'd1');
      const d0HasData = d0?.hasCampaigns;
      const d1HasData = d1?.hasCampaigns;
      if (!d0 || !d1 || !d0HasData || !d1HasData) {
        return <span style={{ color: 'var(--text-dim)', opacity: 0.5 }}>—</span>;
      }
      const v0 = d0.metrics[metric.key];
      const v1 = d1.metrics[metric.key];
      if (!v1 || v1 === 0) return <span style={{ color: 'var(--text-dim)', opacity: 0.5 }}>—</span>;
      
      const change = ((v0 - v1) / v1) * 100;
      const isFlat = Math.abs(change) < 0.1;
      const isGood = metric.isReverse ? change < 0 : change > 0;
      const color = isFlat ? 'var(--text-dim)' : isGood ? 'var(--green)' : 'var(--red)';
      const Icon = isFlat ? Minus : isGood ? ArrowUpRight : ArrowDownRight;
      const bg = isFlat ? 'rgba(255,255,255,0.02)' : isGood ? 'rgba(16,185,129,0.06)' : 'rgba(239,68,68,0.06)';
      const border = isFlat ? 'rgba(255,255,255,0.05)' : isGood ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)';

      return (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '2px 6px', borderRadius: '4px', background: bg, border: `1px solid ${border}`, color, fontWeight: 700, fontSize: '0.68rem' }}>
          <Icon size={10} />
          <span>{change > 0 ? '+' : ''}{change.toFixed(1)}%</span>
        </div>
      );
    }

    const hasData = col.hasCampaigns;
    if (!hasData) {
      return <span style={{ color: 'var(--text-muted)', opacity: 0.4 }}>—</span>;
    }

    const val = col.metrics[metric.key];
    const isTarget = col.id === 'd0';
    const isAvg = ['week_avg', 'month_avg', 'last_month_avg', 'ytd_avg'].includes(col.type);
    return (
      <span style={{
        color: isTarget ? '#fff' : 'var(--text)',
        fontWeight: isTarget ? 800 : isAvg ? 700 : 500,
        fontSize: isTarget ? '0.79rem' : '0.74rem'
      }}>
        {metric.fmt(val)}
      </span>
    );
  };

  const getColStyle = (col, isHeader = false) => {
    const isTarget = col.id === 'd0';
    const isChange = col.type === 'change';
    const isAvg = ['week_avg', 'month_avg', 'last_month_avg', 'ytd_avg'].includes(col.type);
    
    let base = {
      padding: isHeader ? '8px 12px' : '9px 12px',
      textAlign: 'right',
      whiteSpace: 'nowrap',
      fontFamily: 'Montserrat, sans-serif',
      transition: 'all 0.15s ease',
    };

    if (isTarget) {
      base.background = isHeader ? 'rgba(37,99,235,0.15)' : 'rgba(37,99,235,0.06)';
      base.borderLeft = '1px solid rgba(37,99,235,0.25)';
      base.borderRight = '1px solid rgba(37,99,235,0.25)';
      if (isHeader) {
        base.fontWeight = 800;
        base.color = 'var(--blue-light)';
      }
    } else if (isChange) {
      base.background = 'rgba(255,255,255,0.01)';
      base.borderLeft = '1px dashed rgba(255,255,255,0.05)';
      base.borderRight = '1px dashed rgba(255,255,255,0.05)';
      if (isHeader) {
        base.color = 'var(--purple-light)';
        base.fontSize = '0.64rem';
      }
    } else if (isAvg) {
      base.background = isHeader ? 'rgba(139,92,246,0.08)' : 'rgba(139,92,246,0.02)';
      base.borderLeft = '1px dashed rgba(139,92,246,0.15)';
      base.borderRight = '1px dashed rgba(139,92,246,0.15)';
      if (isHeader) {
        base.color = 'var(--purple-light)';
        base.fontWeight = 800;
      }
    }

    if (isHeader) {
      base.fontWeight = base.fontWeight || 700;
      base.fontSize = base.fontSize || '0.68rem';
      base.color = base.color || 'var(--text-dim)';
      base.borderBottom = '1px solid var(--border)';
      base.letterSpacing = '0.04em';
      base.background = base.background || 'rgba(10,15,28,0.95)';
    } else {
      base.borderBottom = '1px solid var(--border)';
    }

    return base;
  };

  return (
    <div className="section-card" style={{ marginTop: '24px' }}>
      <div className="section-header" style={{ marginBottom: '14px' }}>
        <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CalendarDays size={16} color="var(--blue-light)" /> Chronological Performance Matrix
          {activeProduct !== 'All' && (
            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--blue-light)', background: 'var(--blue-dim)', padding: '2px 8px', borderRadius: '4px', textTransform: 'uppercase', border: '1px solid rgba(96,165,250,0.2)' }}>
              {activeProduct}
            </span>
          )}
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className="section-badge" style={{ background: 'var(--blue-dim)', color: 'var(--blue-light)', border: '1px solid rgba(37,99,235,0.25)', fontSize: '0.68rem', fontWeight: 700 }}>
            {format(targetDate, 'dd MMM yyyy')}
          </span>
          <ExportControls targetRef={tableRef} title={`Chronological_Performance_Matrix_${activeProduct}`} />
        </div>
      </div>

      {/* Product-line local tabs switcher */}
      {productLines.length > 1 && (
        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '10px', marginBottom: '16px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
          {['All', ...productLines].map(prod => {
            const isActive = activeProduct === prod;
            return (
              <button
                key={prod}
                onClick={() => setSelectedProduct(prod)}
                style={{
                  padding: '6px 14px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  borderRadius: '6px',
                  cursor: 'pointer',
                  background: isActive ? 'var(--blue)' : 'var(--surface2)',
                  color: isActive ? '#fff' : 'var(--text-muted)',
                  border: `1px solid ${isActive ? 'var(--blue)' : 'var(--border)'}`,
                  transition: 'all 0.15s ease',
                  textTransform: 'uppercase'
                }}
              >
                {prod === 'All' ? 'All Segments' : `${prod} Segment`}
              </button>
            );
          })}
        </div>
      )}

      <div ref={tableRef} style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '1000px' }}>
          <thead>
            <tr>
              <th style={{
                padding: '10px 14px',
                textAlign: 'left',
                fontWeight: 700,
                fontSize: '0.68rem',
                color: 'var(--text-dim)',
                borderBottom: '1px solid var(--border)',
                background: 'rgba(10,15,28,0.95)',
                whiteSpace: 'nowrap',
                position: 'sticky',
                left: 0,
                zIndex: 10,
                letterSpacing: '0.04em',
              }}>
                METRIC
              </th>
              {cols.map(c => {
                let subLabel = '';
                if (c.type === 'date') {
                  subLabel = c.date ? format(c.date, 'dd MMM') : '';
                } else if (c.type === 'week_avg') {
                  subLabel = 'WEEKLY AVG';
                } else if (c.type === 'month_avg' || c.type === 'last_month_avg') {
                  subLabel = c.date ? format(c.date, 'MMMM').toUpperCase() : 'MONTH AVG';
                } else if (c.type === 'ytd_avg') {
                  subLabel = 'YTD AVG';
                }

                return (
                  <th key={c.id} style={getColStyle(c, true)}>
                    <div style={{ fontWeight: 800 }}>{c.label}</div>
                    {subLabel && <div style={{ fontSize: '0.58rem', opacity: 0.6, fontWeight: 500, marginTop: '1px' }}>{subLabel}</div>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {METRICS_CONFIG.map((metric) => (
              <tr key={metric.key}
                onMouseEnter={e => {
                  e.currentTarget.style.background = 'rgba(255,255,255,0.02)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = '';
                }}
                style={{
                  transition: 'background 0.15s ease'
                }}
              >
                <td style={{
                  padding: '9px 14px',
                  textAlign: 'left',
                  fontWeight: 700,
                  fontSize: '0.74rem',
                  color: 'var(--text)',
                  borderBottom: '1px solid var(--border)',
                  background: 'var(--bg2)',
                  position: 'sticky',
                  left: 0,
                  zIndex: 5,
                  whiteSpace: 'nowrap',
                }}>
                  {metric.label}
                </td>
                {cols.map(col => (
                  <td key={col.id} style={getColStyle(col, false)}>
                    {renderCell(col, metric)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

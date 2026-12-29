import  { useMemo, useRef } from 'react';
import { calcMetrics } from '../hooks/useData';
import { ExportControls } from './ExportControls';

const fmtN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const fmtR = v => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;
const fmtPct = v => v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;

const DELTA_COLS = [
  { key: 'campCount',label: 'Camps',    fmt: fmtN,  isReverse: false },
  { key: 'cost',     label: 'Cost',     fmt: fmtR,  isReverse: true  },
  { key: 'sent',     label: 'Sent',     fmt: fmtN,  isReverse: false },
  { key: 'delivered',label: 'Delivered',fmt: fmtN,  isReverse: false },
  { key: 'clicks',   label: 'Clicks',   fmt: fmtN,  isReverse: false },
  { key: 'orders',   label: 'CRM Orders',   fmt: fmtN,  isReverse: false },
  { key: 'ctr',      label: 'CTR',      fmt: v => `${(v||0).toFixed(2)}%`, isReverse: false },
  { key: 'cr',       label: 'CR',       fmt: v => `${(v||0).toFixed(2)}%`, isReverse: false },
  { key: 'cpo',      label: 'CPO',      fmt: v => `₹${(v||0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, isReverse: true },
];

const thS = {
  padding: '4px 8px', textAlign: 'right', fontWeight: 700, fontSize: '0.62rem',
  color: 'var(--text-dim)', borderBottom: '2px solid var(--border)',
  background: 'var(--bg2)', whiteSpace: 'normal', textTransform: 'uppercase',
  letterSpacing: '0.04em', position: 'sticky', top: 0, zIndex: 2,
  lineHeight: '1.1', minWidth: '70px',
};
const tdS = {
  padding: '3px 8px', textAlign: 'right', borderBottom: '1px solid var(--border)',
  whiteSpace: 'nowrap', fontSize: '0.72rem', color: 'var(--text)',
};

function getColor(val, isReverse) {
  if (val == null || val === 0) return 'var(--text-dim)';
  const good = isReverse ? val < 0 : val > 0;
  return good ? 'var(--green)' : 'var(--red)';
}

/**
 * DeltaMetricsTable
 * currData: array of raw data rows for the "current" period
 * prevData: array of raw data rows for the "previous" period
 * groupKey: the field to group by (e.g., 'channel', 'audienceType', 'productSegment')
 * title: label for the groupKey column
 */
export function DeltaMetricsTable({ currData, prevData, groupKey, title = 'Group', sectionLabel = '' }) {
  const absRef = useRef(null);
  const pctRef = useRef(null);
  const contRef = useRef(null);

  const { groups, currMap, prevMap } = useMemo(() => {
    const buildMap = (rows) => {
      const m = {};
      rows.forEach(r => {
        const k = r[groupKey] || 'Unknown';
        if (!m[k]) m[k] = [];
        m[k].push(r);
      });
      const result = {};
      Object.keys(m).forEach(k => { result[k] = calcMetrics(m[k]); });
      return result;
    };
    
    const currMap = buildMap(currData);
    const prevMap = buildMap(prevData);
    const allKeys = new Set([...Object.keys(currMap), ...Object.keys(prevMap)]);
    return { groups: Array.from(allKeys).sort(), currMap, prevMap };
  }, [currData, prevData, groupKey]);

  const totalCurr = useMemo(() => calcMetrics(currData), [currData]);
  
  const totalPrev = useMemo(() => calcMetrics(prevData), [prevData]);

  // Pre-compute absolute deltas for contribution
  const absDeltaTotal = useMemo(() => {
    const obj = {};
    DELTA_COLS.forEach(col => {
      obj[col.key] = (totalCurr[col.key] || 0) - (totalPrev[col.key] || 0);
    });
    return obj;
  }, [totalCurr, totalPrev]);

  if (!groups.length) return (
    <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: '16px' }}>
      No data available for delta comparison.
    </div>
  );

  const renderRows = (type) =>
    [...groups, '__TOTAL__'].map(g => {
      const isTotal = g === '__TOTAL__';
      const curr = isTotal ? totalCurr : (currMap[g] || {});
      const prev = isTotal ? totalPrev : (prevMap[g] || {});
      const label = isTotal ? 'Total' : g;
      return (
        <tr key={g}
          style={isTotal ? { background: 'rgba(59,130,246,0.07)', borderTop: '2px solid var(--border)' } : {}}
          onMouseEnter={e => !isTotal && (e.currentTarget.style.background = 'var(--surface2)')}
          onMouseLeave={e => !isTotal && (e.currentTarget.style.background = '')}
        >
          <td style={{ ...tdS, textAlign: 'left', fontWeight: isTotal ? 900 : 700, color: isTotal ? 'var(--blue-light)' : 'var(--text)', background: 'var(--bg2)', position: 'sticky', left: 0 }}>
            {label}
          </td>
          {DELTA_COLS.map(col => {
            const c = curr[col.key] ?? 0;
            const p = prev[col.key] ?? 0;

            if (type === 'absolute') {
              const abs = (c === 'NA' || p === 'NA') ? 'NA' : c - p;
              return (
                <td key={col.key} style={{ ...tdS, color: getColor(abs, col.isReverse), fontWeight: 600 }}>
                  {abs === 'NA' || c === 'NA' || p === 'NA' ? 'NA' : (abs > 0 ? '+' : '') + (col.key === 'cpo' || col.key === 'cost' ? fmtR(abs) : fmtN(abs))}
                </td>
              );
            }
            if (type === 'pctDelta') {
              if (c === 'NA' || p === 'NA') return <td key={col.key} style={{ ...tdS, color: 'var(--text-dim)' }}>NA</td>;
              if (p === 0 && c === 0) return <td key={col.key} style={{ ...tdS, color: 'var(--text-dim)' }}>—</td>;
              if (p === 0) return <td key={col.key} style={{ ...tdS, color: '#22c55e' }}>New</td>;
              const pct = ((c - p) / Math.abs(p)) * 100;
              return (
                <td key={col.key} style={{ ...tdS, color: getColor(pct, col.isReverse), fontWeight: 600 }}>
                  {fmtPct(pct)}
                </td>
              );
            }
            if (type === 'contribution') {
              if (c === 'NA' || p === 'NA') return <td key={col.key} style={{ ...tdS, color: 'var(--text-dim)' }}>NA</td>;
              const abs = c - p;
              const totalAbs = absDeltaTotal[col.key];
              if (totalAbs === 0 || totalAbs === 'NA') return <td key={col.key} style={{ ...tdS, color: 'var(--text-dim)' }}>—</td>;
              const contrib = (abs / Math.abs(totalAbs)) * 100;
              return (
                <td key={col.key} style={{ ...tdS, color: 'var(--text)', fontWeight: 600 }}>
                  {fmtPct(contrib)}
                </td>
              );
            }
            return null;
          })}
        </tr>
      );
    });

  const tableHeader = (
    <thead>
      <tr>
        <th style={{ ...thS, textAlign: 'left', width: '100px' }}>{title}</th>
        {DELTA_COLS.map(col => (
          <th key={col.key} style={thS}>{col.label}</th>
        ))}
      </tr>
    </thead>
  );

  const subCard = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', overflow: 'hidden', marginBottom: '12px' };
  const subHead = { padding: '8px 14px', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-dim)', background: 'var(--bg2)', borderBottom: '1px solid var(--border)', textTransform: 'uppercase', letterSpacing: '0.06em' };

  return (
    <div>
      {sectionLabel && <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '14px', letterSpacing: '0.03em' }}>{sectionLabel}</div>}
      
      {/* Absolute Delta */}
      <div style={{ position: 'relative', marginBottom: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
          <ExportControls targetRef={absRef} title={`${title}-Absolute-Delta`} />
        </div>
        <div ref={absRef} style={subCard}>
          <div style={subHead}>Absolute Delta (Current − Previous)</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', background: 'var(--bg2)' }}>
              {tableHeader}
              <tbody>{renderRows('absolute')}</tbody>
            </table>
          </div>
        </div>
      </div>

      {/* % Delta */}
      <div style={{ position: 'relative', marginBottom: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
          <ExportControls targetRef={pctRef} title={`${title}-Percent-Delta`} />
        </div>
        <div ref={pctRef} style={subCard}>
          <div style={subHead}>% Delta ((Current − Previous) / Previous)</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', background: 'var(--bg2)' }}>
              {tableHeader}
              <tbody>{renderRows('pctDelta')}</tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Contribution to Delta */}
      <div style={{ position: 'relative', marginBottom: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
          <ExportControls targetRef={contRef} title={`${title}-Contribution-Delta`} />
        </div>
        <div ref={contRef} style={subCard}>
          <div style={subHead}>Contribution to Delta (Group Δ / Total Δ)</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', background: 'var(--bg2)' }}>
              {tableHeader}
              <tbody>{renderRows('contribution')}</tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

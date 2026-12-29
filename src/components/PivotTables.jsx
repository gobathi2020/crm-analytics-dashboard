
import  { useState, useRef, useMemo } from 'react';
import { ExportControls } from './ExportControls';
import { Minus, TrendingUp, TrendingDown, ChevronDown, ChevronUp } from 'lucide-react';
import { calcMetrics, calcDailyAvg } from '../hooks/useData';

const fmtN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtP = v => `${(v || 0).toFixed(2)}%`;
const fmtR = v => `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtC = v => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;

export const METRICS = [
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

export const MAIN_METRICS = [...METRICS];

const labelS = { padding: '3px 8px', textAlign: 'left', borderBottom: '1px solid var(--border)', fontSize: '0.68rem', color: 'var(--text-dim)', background: 'var(--bg2)', width: '120px', position: 'sticky', left: 0, zIndex: 5, fontWeight: 700 };
const cellS = { padding: '3px 8px', textAlign: 'center', borderBottom: '1px solid var(--border)', fontSize: '0.75rem', verticalAlign: 'top' };
const hdrS = { padding: '6px 8px', textAlign: 'center', borderBottom: '2px solid var(--border)', verticalAlign: 'top', minWidth: '110px', background: 'var(--surface)' };
const avgHdrS = { ...hdrS, background: 'rgba(234,179,8,0.08)', color: 'var(--amber-light)', borderLeft: '2px solid var(--amber-dim)' };

const getDateRangeStr = (rows) => {
  if (!rows || !rows.length) return '';
  const dates = rows
    .map(r => {
      const dVal = r.Campaign_Start_Date || r.d;
      return dVal instanceof Date ? dVal : dVal ? new Date(dVal) : null;
    })
    .filter(d => d && !isNaN(d.getTime()));
  if (!dates.length) return '';
  const minDate = new Date(Math.min(...dates));
  const maxDate = new Date(Math.max(...dates));
  
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtD = (d) => {
    const day = String(d.getDate()).padStart(2, '0');
    const month = MONTHS[d.getMonth()];
    return `${day} ${month}`;
  };
  
  if (minDate.toDateString() === maxDate.toDateString()) {
    return fmtD(minDate);
  }
  return `${fmtD(minDate)} - ${fmtD(maxDate)}`;
};

function renderDeltaCell(tv, cv, m) {
  const d = tv - cv;
  const pct = cv !== 0 ? (d / Math.abs(cv)) * 100 : 0;
  const isFlat = Math.abs(d) < 0.001;
  const isGood = isFlat ? null : m.isReverse ? d < 0 : d > 0;
  const dColor = isFlat ? 'var(--text-dim)' : isGood ? 'var(--green)' : 'var(--red)';
  const Icon = isFlat ? Minus : isGood ? TrendingUp : TrendingDown;

  if (isFlat) return <div style={{ color: 'var(--text-dim)', fontSize: '0.68rem', fontWeight: 600 }}>—</div>;

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
      <span style={{ fontSize: '0.68rem', color: dColor, fontWeight: 700, display: 'flex', alignItems: 'center', gap: '2px', whiteSpace: 'nowrap' }}>
        <Icon size={10} />{pct > 0 ? '+' : ''}{pct.toFixed(1)}%
      </span>
      <span style={{ fontSize: '0.62rem', color: dColor, opacity: 0.8, fontWeight: 600, whiteSpace: 'nowrap' }}>
        ({d > 0 ? '+' : ''}{m.fmt(d)})
      </span>
    </div>
  );
}

// ── 1. MetricPivot ──
export function MetricPivot({ dataMap, colKeys, colLabels, targetKey, title = "Metric Pivot", metrics = MAIN_METRICS }) {
  const [showDelta, setShowDelta] = useState(false);
  const tableRef = useRef(null);
  const deltaTableRef = useRef(null);

  const avgLabel = useMemo(() => {
    const firstComp = colLabels[1] || '';
    if (typeof firstComp === 'string') {
      if (firstComp.startsWith('D')) return '5D AVG';
      if (firstComp.includes('Avg') || firstComp.includes('AVG')) return 'COMPARE AVG';
    }
    return '6M AVG';
  }, [colLabels]);

  // after all hooks (returning before a hook crashes React when colKeys becomes empty)
  if (!colKeys || !colKeys.length) return null;
  const tData = dataMap[targetKey]?.metrics || {};
  const compKeys = colKeys.filter(k => k !== targetKey);

  const getAvg = (mKey) => {
    let sum = 0;
    let count = 0;
    compKeys.forEach(k => {
      const val = dataMap[k]?.metrics?.[mKey];
      if (val != null) { sum += val; count++; }
    });
    return count > 0 ? sum / count : 0;
  };

  const renderTable = (isDelta) => (
    <div ref={isDelta ? deltaTableRef : tableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)', marginTop: isDelta ? '16px' : '0' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: 'var(--surface)' }}>
            <th style={{ ...labelS, background: 'var(--surface)', borderBottom: '2px solid var(--border)', zIndex: 10 }}>METRIC</th>
            <th style={{ ...hdrS }}>
              <div style={{ color: 'var(--blue-light)', fontWeight: 900, fontSize: '0.68rem', letterSpacing: '0.04em' }}>{colLabels[0]}</div>
              {(() => {
                const rangeStr = getDateRangeStr(dataMap[colKeys[0]]?.rawRows);
                if (rangeStr) {
                  return (
                    <div style={{ fontSize: '0.55rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '2px', textTransform: 'uppercase' }}>
                      {rangeStr}
                    </div>
                  );
                }
                return null;
              })()}
            </th>
            {colLabels.slice(1).map((lbl, i) => {
              const k = colKeys[i + 1];
              return (
                <th key={i} style={{ ...hdrS, borderLeft: '1px solid var(--border)' }}>
                  <div style={{ color: 'var(--purple-light)', fontWeight: 900, fontSize: '0.68rem', letterSpacing: '0.04em' }}>{lbl}</div>
                  {(() => {
                    const rangeStr = getDateRangeStr(dataMap[k]?.rawRows);
                    if (rangeStr) {
                      return (
                        <div style={{ fontSize: '0.55rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '2px', textTransform: 'uppercase' }}>
                          {rangeStr}
                        </div>
                      );
                    }
                    return null;
                  })()}
                </th>
              );
            })}
            {!isDelta && (
              <th style={avgHdrS}>
                <div style={{ fontWeight: 900, fontSize: '0.68rem', letterSpacing: '0.04em' }}>{avgLabel}</div>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {metrics.map(m => {
            const tv = tData[m.key] ?? 0;
            return (
              <tr key={m.key} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                <td style={labelS}>{m.label}</td>
                <td style={{ ...cellS, fontWeight: 500, color: isDelta ? 'var(--text-dim)' : 'var(--blue-light)', fontSize: '0.75rem' }}>
                  {isDelta ? '—' : m.fmt(tv)}
                </td>
                {compKeys.map(k => {
                  const cv = dataMap[k]?.metrics?.[m.key] ?? 0;
                  return (
                    <td key={k} style={{ ...cellS, borderLeft: '1px solid var(--border)' }}>
                      {isDelta ? renderDeltaCell(tv, cv, m, true) : <span style={{ fontWeight: 500, color: '#fff' }}>{m.fmt(cv)}</span>}
                    </td>
                  );
                })}
                {!isDelta && (
                  <td style={{ ...cellS, borderLeft: '2px solid var(--amber-dim)', background: 'rgba(234,179,8,0.03)', color: 'var(--amber-light)', fontWeight: 700 }}>
                    {m.fmt(getAvg(m.key))}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ position: 'absolute', right: '0', top: '-35px', display: 'flex', gap: '8px', zIndex: 20 }}>
        <ExportControls targetRef={tableRef} title={title} />
        {showDelta && <ExportControls targetRef={deltaTableRef} title={`${title}-Deltas`} />}
        <button 
          onClick={() => setShowDelta(!showDelta)}
          style={{ padding: '3px 10px', fontSize: '0.62rem', borderRadius: '4px', border: '1px solid var(--border)', background: showDelta ? 'var(--blue-dim)' : 'var(--bg2)', color: showDelta ? 'var(--blue-light)' : 'var(--text-muted)', cursor: 'pointer', fontWeight: 700 }}
        >
          {showDelta ? 'HIDE DELTA TABLE' : 'SHOW DELTA TABLE'}
        </button>
      </div>
      {renderTable(false)}
      {showDelta && (
        <div style={{ marginTop: '16px' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--blue-light)', marginBottom: '8px' }}>Delta Analysis (vs Target)</div>
          {renderTable(true)}
        </div>
      )}
    </div>
  );
}

// Helper to resolve metrics from a group map entry whether it is wrapped in an object with a .metrics property or flat.
const getMetrics = (gVal) => {
  if (!gVal) return {};
  return gVal.metrics ? gVal.metrics : gVal;
};

// ── 2. DimensionMetricPivot ──
function DimensionMetricPivot({ dataMap, colKeys, colLabels, targetKey, groupKey, groupValue, metrics = METRICS }) {
  const [showDelta, setShowDelta] = useState(false);
  const tableRef = useRef(null);
  const deltaTableRef = useRef(null);

  const tData = getMetrics(dataMap[targetKey]?.groupMap?.[groupKey]?.[groupValue]);
  const compKeys = colKeys.filter(k => k !== targetKey);

  const avgLabel = useMemo(() => {
    const firstComp = colLabels[1] || '';
    if (typeof firstComp === 'string') {
      if (firstComp.startsWith('D')) return '5D AVG';
      if (firstComp.includes('Avg') || firstComp.includes('AVG')) return 'COMPARE AVG';
    }
    return '6M AVG';
  }, [colLabels]);

  const getAvg = (mKey) => {
    let sum = 0;
    let count = 0;
    compKeys.forEach(k => {
      const val = getMetrics(dataMap[k]?.groupMap?.[groupKey]?.[groupValue])?.[mKey];
      if (val != null) { sum += val; count++; }
    });
    return count > 0 ? sum / count : 0;
  };

  const renderTable = (isDelta) => (
    <div ref={isDelta ? deltaTableRef : tableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)', marginTop: isDelta ? '12px' : '0' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: 'var(--surface)' }}>
            <th style={{ ...labelS, background: 'var(--surface)', borderBottom: '2px solid var(--border)', zIndex: 10 }}>METRIC</th>
            <th style={{ ...hdrS }}>
              <div style={{ color: 'var(--blue-light)', fontWeight: 900, fontSize: '0.68rem', letterSpacing: '0.04em' }}>{colLabels[0]}</div>
              {(() => {
                const rangeStr = getDateRangeStr(dataMap[colKeys[0]]?.rawRows);
                if (rangeStr) {
                  return (
                    <div style={{ fontSize: '0.55rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '2px', textTransform: 'uppercase' }}>
                      {rangeStr}
                    </div>
                  );
                }
                return null;
              })()}
            </th>
            {colLabels.slice(1).map((lbl, i) => {
              const k = colKeys[i + 1];
              return (
                <th key={i} style={{ ...hdrS, borderLeft: '1px solid var(--border)' }}>
                  <div style={{ color: 'var(--purple-light)', fontWeight: 900, fontSize: '0.68rem', letterSpacing: '0.04em' }}>{lbl}</div>
                  {(() => {
                    const rangeStr = getDateRangeStr(dataMap[k]?.rawRows);
                    if (rangeStr) {
                      return (
                        <div style={{ fontSize: '0.55rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '2px', textTransform: 'uppercase' }}>
                          {rangeStr}
                        </div>
                      );
                    }
                    return null;
                  })()}
                </th>
              );
            })}
            {!isDelta && (
              <th style={avgHdrS}>
                <div style={{ fontWeight: 900, fontSize: '0.68rem', letterSpacing: '0.04em' }}>{avgLabel}</div>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {metrics.map(m => {
            const tv = tData[m.key] ?? 0;
            return (
              <tr key={m.key} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                <td style={labelS}>{m.label}</td>
                <td style={{ ...cellS, fontWeight: 500, color: isDelta ? 'var(--text-dim)' : 'var(--blue-light)', fontSize: '0.75rem' }}>
                  {isDelta ? '—' : m.fmt(tv)}
                </td>
                {compKeys.map(k => {
                  const cv = getMetrics(dataMap[k]?.groupMap?.[groupKey]?.[groupValue])?.[m.key] ?? 0;
                  return (
                    <td key={k} style={{ ...cellS, borderLeft: '1px solid var(--border)' }}>
                      {isDelta ? renderDeltaCell(tv, cv, m, true) : <span style={{ fontWeight: 500, color: '#fff' }}>{m.fmt(cv)}</span>}
                    </td>
                  );
                })}
                {!isDelta && (
                  <td style={{ ...cellS, borderLeft: '2px solid var(--amber-dim)', background: 'rgba(234,179,8,0.03)', color: 'var(--amber-light)', fontWeight: 700 }}>
                    {m.fmt(getAvg(m.key))}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div style={{ marginBottom: '24px', position: 'relative' }}>
      <div style={{ padding: '8px 12px', background: 'var(--surface2)', borderRadius: '8px 8px 0 0', display: 'flex', alignItems: 'center', border: '1px solid var(--border)', borderBottom: 'none' }}>
        <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--blue-light)', textTransform: 'uppercase' }}>{groupValue}</span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
          <ExportControls targetRef={tableRef} title={`${groupValue}-Perf`} />
          <button 
            onClick={() => setShowDelta(!showDelta)}
            style={{ padding: '2px 8px', fontSize: '0.62rem', borderRadius: '4px', border: '1px solid var(--border)', background: showDelta ? 'var(--blue-dim)' : 'var(--bg2)', color: showDelta ? 'var(--blue-light)' : 'var(--text-muted)', cursor: 'pointer', fontWeight: 700 }}
          >
            {showDelta ? 'HIDE DELTA TABLE' : 'SHOW DELTA TABLE'}
          </button>
        </div>
      </div>
      {renderTable(false)}
      {showDelta && (
        <div style={{ marginTop: '12px' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-dim)', marginBottom: '8px', paddingLeft: '8px' }}>Deltas vs Target</div>
          {renderTable(true)}
        </div>
      )}
    </div>
  );
}

// ── 3. DimensionMetricPivotGroup ──
export function DimensionMetricPivotGroup({ dataMap, colKeys, colLabels, targetKey, groupKey, title, icon: Icon }) {
  const [isOpen, setIsOpen] = useState(false);
  const groups = useMemo(() => {
    const all = new Set();
    colKeys.forEach(k => { 
      const gMap = dataMap[k]?.groupMap?.[groupKey];
      if (gMap) Object.keys(gMap).forEach(key => all.add(key)); 
    });
    return Array.from(all).sort();
  }, [dataMap, colKeys, groupKey]);

  return (
    <div className="section-card" style={{ padding: '0', overflow: 'hidden', marginBottom: '24px' }}>
      <div
        style={{ padding: '14px 20px', fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', cursor: 'pointer', userSelect: 'none', borderBottom: isOpen ? '1px solid var(--border)' : 'none', background: 'var(--surface)' }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Icon size={16} color="var(--purple-light)" style={{ marginRight: '10px' }} />
        {title}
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
                <DimensionMetricPivot key={g} dataMap={dataMap} colKeys={colKeys} colLabels={colLabels} targetKey={targetKey} groupKey={groupKey} groupValue={g} />
             ))
          )}
        </div>
      )}
    </div>
  );
}

// ── 4. CrossDimensionMetricPivotGroup ──
export function CrossDimensionMetricPivotGroup({ dataMap, colKeys, colLabels, targetKey, primaryKey, secondaryKey, title, icon: Icon }) {
  
  
  // Reconstruct a virtual groupMap for the cross-dimensions!
  const crossDataMap = useMemo(() => {
    const map = {};
    colKeys.forEach(k => {
      const type = dataMap[k]?.type || 'date';
      const rows = dataMap[k]?.rawRows || [];
      const cMap = {};
      rows.forEach(d => {
        const p = d[primaryKey] || 'Unknown';
        const s = d[secondaryKey] || 'Unknown';
        const key = `${p} × ${s}`;
        if (!cMap[key]) cMap[key] = [];
        cMap[key].push(d);
      });
      const groupMap = {};
      Object.entries(cMap).forEach(([key, rs]) => {
        groupMap[key] = { metrics: type === 'date' ? calcMetrics(rs) : calcDailyAvg(rs) };
      });
      map[k] = { type, groupMap: { cross: groupMap } };
    });
    return map;
  }, [dataMap, colKeys, primaryKey, secondaryKey]);

  return <DimensionMetricPivotGroup dataMap={crossDataMap} colKeys={colKeys} colLabels={colLabels} targetKey={targetKey} groupKey="cross" title={title} icon={Icon} />;
}

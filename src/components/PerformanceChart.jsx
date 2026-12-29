import  { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';
import { startOfDay, format, isBefore, subDays, subMonths } from 'date-fns';
import { calcMetrics } from '../hooks/useData';
import { BarChart2, ChevronDown, ChevronUp } from 'lucide-react';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f43f5e', '#84cc16', '#a3e635', '#fb923c'];

// Use the actual latest date in the dataset rather than hardcoded date
function getLatestDate(data) {
  if (!data.length) return new Date();
  return data.reduce((max, d) => d.Campaign_Start_Date > max ? d.Campaign_Start_Date : max, data[0].Campaign_Start_Date);
}

export function PerformanceChart({ data, seriesKey, title, defaultHidden = true }) {
  const [timeRange, setTimeRange] = useState('1M');
  const [metric, setMetric] = useState('cr');
  const [hiddenSeries, setHiddenSeries] = useState(new Set());
  const [collapsed, setCollapsed] = useState(defaultHidden); // collapsed by default when defaultHidden=true

  const chartData = useMemo(() => {
    if (!data.length) return { plotData: [], uniqueSeries: [] };

    const now = startOfDay(getLatestDate(data));
    let filtered = data;
    if (timeRange === '1W') filtered = data.filter(d => !isBefore(d.Campaign_Start_Date, subDays(now, 7)));
    else if (timeRange === '1M') filtered = data.filter(d => !isBefore(d.Campaign_Start_Date, subMonths(now, 1)));
    else if (timeRange === 'YTD') filtered = data.filter(d => d.Campaign_Start_Date.getFullYear() === now.getFullYear());

    const byDate = {};
    filtered.forEach(d => {
      const dk = d.dateMs ?? startOfDay(d.Campaign_Start_Date).getTime();
      if (!byDate[dk]) byDate[dk] = { date: d.Campaign_Start_Date, rows: [] };
      byDate[dk].rows.push(d);
    });

    const dates = Object.keys(byDate).map(Number).sort((a, b) => a - b);
    const seriesSet = new Set();
    if (seriesKey) filtered.forEach(d => { if (d[seriesKey]) seriesSet.add(d[seriesKey]); });
    const uniqueSeries = seriesKey ? Array.from(seriesSet).sort() : ['All'];

    const plotData = dates.map(dk => {
      const point = { date: format(byDate[dk].date, 'dd MMM') };

      if (!seriesKey) {
        const m = calcMetrics(byDate[dk].rows);
        // cr and ctr are already percentages from calcMetrics (e.g. 4.5 = 4.5%)
        point['All'] = m[metric] ?? 0;
      } else {
        uniqueSeries.forEach(seriesVal => {
          const sRows = byDate[dk].rows.filter(r => r[seriesKey] === seriesVal);
          if (sRows.length) {
            const m = calcMetrics(sRows);
            point[seriesVal] = m[metric] ?? 0;
          } else {
            point[seriesVal] = null;
          }
        });
      }
      return point;
    });

    return { plotData, uniqueSeries };
  }, [data, seriesKey, timeRange, metric]);

  const toggleSeries = (s) => {
    const next = new Set(hiddenSeries);
    if (next.has(s)) next.delete(s); else next.add(s);
    setHiddenSeries(next);
  };

  const metricLabels = {
    cr:     'Conversion Rate (%)',
    orders: 'Total Orders',
    cpo:    'Cost Per Order (₹)',
    ctr:    'Click-Through Rate (%)',
    sent:   'Total Sent',
  };

  const formatter = (value) => {
    if (value == null) return '—';
    if (metric === 'cr' || metric === 'ctr') return `${(+value).toFixed(2)}%`;
    if (metric === 'cpo') return `₹${(+value).toFixed(0)}`;
    return (+value).toLocaleString();
  };

  const selectStyle = {
    background: 'var(--surface2)',
    border: '1px solid var(--border)',
    borderRadius: '6px',
    color: '#e2e8f0',
    padding: '4px 28px 4px 10px',
    fontSize: '0.72rem',
    fontFamily: 'Montserrat, sans-serif',
    fontWeight: 600,
    outline: 'none',
    cursor: 'pointer',
    appearance: 'none',
    WebkitAppearance: 'none',
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%236b7280'/%3E%3C/svg%3E")`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'right 8px center',
    minWidth: '170px',
  };

  return (
    <div className="section-card" style={{ marginBottom: '24px' }}>
      <div className="section-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <BarChart2 size={15} color="var(--blue-light)" /> {title || 'Performance Trend'}
        </h2>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          {!collapsed && (
            <>
              <select value={metric} onChange={e => setMetric(e.target.value)} style={selectStyle}>
                {Object.entries(metricLabels).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ display: 'flex', background: 'var(--surface2)', borderRadius: '6px', padding: '2px' }}>
                  {['1W', '1M', 'YTD', 'ALL'].map(tr => (
                    <button key={tr} onClick={() => setTimeRange(tr)}
                      style={{
                        padding: '4px 10px', fontSize: '0.65rem', fontWeight: 600,
                        background: timeRange === tr ? 'var(--blue)' : 'transparent',
                        color: timeRange === tr ? '#fff' : 'var(--text-dim)',
                        border: 'none', borderRadius: '4px', cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}>{tr}</button>
                  ))}
                </div>
              </div>
            </>
          )}

          <button onClick={() => setCollapsed(c => !c)}
            style={{
              display: 'flex', alignItems: 'center', gap: '4px',
              background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.25)',
              borderRadius: '6px', padding: '4px 10px', cursor: 'pointer',
              color: 'var(--blue-light)', fontSize: '0.7rem', fontWeight: 600,
            }}>
            {collapsed ? <><ChevronDown size={12} /> Show Chart</> : <><ChevronUp size={12} /> Hide Chart</>}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          {!chartData.plotData.length
            ? <div style={{ padding: '20px', color: 'var(--text-muted)', textAlign: 'center' }}>No chart data for this period.</div>
            : (
              <div style={{ width: '100%', height: 320, marginTop: '16px' }}>
                <ResponsiveContainer>
                  <LineChart data={chartData.plotData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="date" stroke="var(--text-muted)" fontSize={11} tickMargin={10} axisLine={false} tickLine={false} />
                    <YAxis stroke="var(--text-muted)" fontSize={11} axisLine={false} tickLine={false} tickFormatter={formatter} />
                    <Tooltip
                      contentStyle={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text)', fontSize: '0.8rem' }}
                      itemStyle={{ color: 'var(--text)' }}
                      formatter={(value, name) => [formatter(value), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: '0.75rem', paddingTop: '10px' }}
                      onClick={(e) => toggleSeries(e.dataKey)}
                      formatter={(val, entry) => (
                        <div key={val} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                          <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: entry.color, opacity: hiddenSeries.has(val) ? 0.3 : 1 }} />
                          <span style={{ color: hiddenSeries.has(val) ? 'var(--text-muted)' : 'var(--text)', textDecoration: hiddenSeries.has(val) ? 'line-through' : 'none', cursor: 'pointer' }}>
                            {val}
                          </span>
                        </div>
                      )}
                    />
                    {chartData.uniqueSeries.map((s, idx) => {
                      if (hiddenSeries.has(s)) return null;
                      return (
                        <Line isAnimationActive={false} key={s} type="monotone" dataKey={s} stroke={COLORS[idx % COLORS.length]} strokeWidth={2.5}
                          dot={{ r: 3, fill: 'var(--bg-dark)' }} activeDot={{ r: 6 }} connectNulls={true} />
                      );
                    })}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )
          }
        </>
      )}
    </div>
  );
}

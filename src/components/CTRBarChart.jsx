import { useState } from 'react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';

export const CTRBarChart = ({ data, targetLabel = "Target Range", compareLabel = "Compare Range" }) => {
  const [chartType, setChartType] = useState('graph'); // 'graph' or 'bar'

  if (!data || !data.length) return null;

  return (
    <div style={{
      width: '100%',
      height: '240px',
      background: 'rgba(30,41,59,0.5)',
      borderRadius: '8px',
      padding: '16px',
      marginBottom: '16px',
      boxSizing: 'border-box',
      border: '1px solid var(--border)'
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '12px'
      }}>
        <div style={{
          fontSize: '0.72rem',
          fontWeight: 800,
          color: 'var(--text-dim)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em'
        }}>
          CTR Comparative Chart (%)
        </div>
        <div style={{ display: 'flex', background: 'rgba(10,15,28,0.6)', borderRadius: '6px', padding: '2px', border: '1px solid var(--border)' }}>
          <button
            onClick={() => setChartType('graph')}
            style={{
              padding: '3px 8px',
              fontSize: '0.62rem',
              fontWeight: 700,
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              background: chartType === 'graph' ? 'var(--blue)' : 'transparent',
              color: chartType === 'graph' ? '#fff' : 'var(--text-dim)',
              transition: 'all 0.15s'
            }}
          >
            GRAPH
          </button>
          <button
            onClick={() => setChartType('bar')}
            style={{
              padding: '3px 8px',
              fontSize: '0.62rem',
              fontWeight: 700,
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              background: chartType === 'bar' ? 'var(--blue)' : 'transparent',
              color: chartType === 'bar' ? '#fff' : 'var(--text-dim)',
              transition: 'all 0.15s'
            }}
          >
            BARS
          </button>
        </div>
      </div>
      <ResponsiveContainer width="100%" height="80%">
        {chartType === 'graph' ? (
          <AreaChart
            data={data}
            margin={{ top: 5, right: 20, left: -20, bottom: 5 }}
          >
            <defs>
              <linearGradient id="grad-target" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--green-light)" stopOpacity={0.25} />
                <stop offset="95%" stopColor="var(--green-light)" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="grad-compare" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--red-light)" stopOpacity={0.25} />
                <stop offset="95%" stopColor="var(--red-light)" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
            <XAxis
              dataKey="name"
              stroke="var(--text-muted)"
              fontSize={8}
              tickLine={false}
              height={45}
              interval={0}
              angle={-15}
              textAnchor="end"
            />
            <YAxis
              stroke="var(--text-muted)"
              fontSize={9}
              tickLine={false}
              tickFormatter={(v) => `${v.toFixed(1)}%`}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--bg)',
                borderColor: 'var(--border)',
                borderRadius: '6px',
                fontSize: '0.7rem'
              }}
              formatter={(value) => [`${value.toFixed(2)}%`]}
            />
            <Legend
              verticalAlign="top"
              height={24}
              iconSize={8}
              wrapperStyle={{ fontSize: '0.65rem' }}
            />
            <Area isAnimationActive={false}
              name={targetLabel}
              dataKey="Target"
              type="monotone"
              stroke="var(--green-light)"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#grad-target)"
              dot={{ fill: 'var(--green-light)', strokeWidth: 1, r: 3 }}
            />
            <Area isAnimationActive={false}
              name={compareLabel}
              dataKey="Compare"
              type="monotone"
              stroke="var(--red-light)"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#grad-compare)"
              dot={{ fill: 'var(--red-light)', strokeWidth: 1, r: 3 }}
            />
          </AreaChart>
        ) : (
          <BarChart
            data={data}
            margin={{ top: 5, right: 20, left: -20, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
            <XAxis
              dataKey="name"
              stroke="var(--text-muted)"
              fontSize={8}
              tickLine={false}
              height={45}
              interval={0}
              angle={-15}
              textAnchor="end"
            />
            <YAxis
              stroke="var(--text-muted)"
              fontSize={9}
              tickLine={false}
              tickFormatter={(v) => `${v.toFixed(1)}%`}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--bg)',
                borderColor: 'var(--border)',
                borderRadius: '6px',
                fontSize: '0.7rem'
              }}
              formatter={(value) => [`${value.toFixed(2)}%`]}
            />
            <Legend
              verticalAlign="top"
              height={24}
              iconSize={8}
              wrapperStyle={{ fontSize: '0.65rem' }}
            />
            <Bar isAnimationActive={false} name={targetLabel} dataKey="Target" fill="var(--green-light)" radius={[4, 4, 0, 0]} />
            <Bar isAnimationActive={false} name={compareLabel} dataKey="Compare" fill="var(--red-light)" radius={[4, 4, 0, 0]} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
};

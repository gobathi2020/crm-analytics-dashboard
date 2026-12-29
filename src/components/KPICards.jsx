import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

function pctChange(curr, prev) {
  if (!prev || prev === 0) return 0;
  return ((curr - prev) / prev) * 100;
}

function formatValue(key, value) {
  const k = key.toLowerCase();
  if (['sent', 'delivered', 'clicks', 'orders', 'campcount'].includes(k))
    return new Intl.NumberFormat('en-IN').format(Math.round(value || 0));
  if (['cost', 'cpc', 'cpo'].includes(k))
    return `₹${(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  if (['ctr', 'cr', 'deliveryrate'].includes(k))
    return `${(value || 0).toFixed(2)}%`;
  return value || 0;
}

function getDeltaColor(key, delta) {
  if (Math.abs(delta) < 0.5) return 'text-gray';
  const isPositiveGood = !['cost', 'cpc', 'cpo'].includes(key.toLowerCase());
  if (delta > 0) return isPositiveGood ? 'text-green' : 'text-red';
  return isPositiveGood ? 'text-red' : 'text-green';
}

function DeltaBadge({ delta, keyName }) {
  if (Math.abs(delta) < 0.1) return <div className="kpi-delta text-gray"><Minus size={13} /><span>–</span></div>;
  const colorClass = getDeltaColor(keyName, delta);
  const Icon = delta > 0 ? TrendingUp : TrendingDown;
  return (
    <div className={`kpi-delta ${colorClass}`}>
      <Icon size={13} />
      <span>{Math.abs(delta).toFixed(1)}%</span>
    </div>
  );
}

export function KPICards({ current, compare, compareType, compareMode, compareLabel, allTimeAvg, ytdAvg }) {
  const metrics = [
    { label: 'Campaigns',  key: 'campCount' },
    { label: 'Sent',       key: 'sent' },
    { label: 'Delivered',  key: 'delivered' },
    { label: 'Delivery %', key: 'deliveryRate' },
    { label: 'Clicks',     key: 'clicks' },
    { label: 'CRM Orders',     key: 'orders' },
    { label: 'Total Cost', key: 'cost' },
    { label: 'CTR',        key: 'ctr' },
    { label: 'CR',         key: 'cr' },
    { label: 'CPC',        key: 'cpc' },
    { label: 'CPO',        key: 'cpo' },
  ];

  const compLabel = compareMode === 'YTD' || compareMode === 'YTD (AVG)' ? 'YTD Avg'
    : compareMode === 'Last Week' || compareMode === 'Last Week (AVG)'    ? '7-Day Avg'
    : compareMode === 'Last Month' || compareMode === 'Last Month (AVG)'   ? '30-Day Avg'
    : compareMode === 'Yesterday'                                          ? `Yesterday (${compareLabel})`
    : compareMode === 'M1'                                                 ? `M1 (${compareLabel})`
    : compareMode === 'M2'                                                 ? `M2 (${compareLabel})`
    : compareLabel || compareType || 'Previous';

  return (
    <div className="kpi-grid">
      {metrics.map(({ label, key }) => {
        const currData = current;
        const compData = compare;
        const allTimeData = allTimeAvg;
        const ytdData = ytdAvg;

        const currVal = currData?.[key] ?? 0;
        const prevVal = compareMode === 'YTD' || compareMode === 'YTD (AVG)' ? (ytdData?.[key] ?? 0) : (compData?.[key] ?? 0);
        const allVal  = allTimeData?.[key] ?? 0;
        const delta   = pctChange(currVal, prevVal);

        return (
          <div key={key} className="kpi-card">
            <div className="kpi-title">{label}</div>
            <div className="kpi-value">{formatValue(key, currVal)}</div>
            <DeltaBadge delta={delta} keyName={key} />
            <div className="kpi-compare">vs {compLabel}: {formatValue(key, prevVal)}</div>
            {allTimeAvg && (
              <div className="kpi-compare" style={{ marginTop: '2px', color: 'var(--text-dim)' }}>
                All-Time Avg: {formatValue(key, allVal)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

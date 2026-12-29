import React, { useState, useMemo, useEffect } from 'react';
import { usePageFilters } from '../hooks/usePageFilters';
import {  Sel } from './PageFilterBar';
import { ExportControls } from './ExportControls';
import { calcMetrics } from '../hooks/useData';
import { SameDayComparePage } from './SameDayComparePage';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { Table2, Search, CalendarDays } from 'lucide-react';
import { startOfDay, isBefore, isAfter, subDays } from 'date-fns';

const CAMPAIGN_COLS = [
  { key: 'Campaign_Start_Date', label: 'Date', fmt: v => v instanceof Date ? v.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : String(v) },
  { key: 'channel', label: 'Channel', fmt: v => v },
  { key: 'sent', label: 'Sent', fmt: v => Number(v || 0).toLocaleString('en-IN') },
  { key: 'delivered', label: 'Delivered', fmt: v => Number(v || 0).toLocaleString('en-IN') },
  { key: 'deliveryRate', label: 'Del%', fmt: v => `${(v || 0).toFixed(2)}%` },
  { key: 'clicks', label: 'Clicks', fmt: v => Number(v || 0).toLocaleString('en-IN') },
  { key: 'ctr', label: 'CTR', fmt: v => `${(v || 0).toFixed(2)}%` },
  { key: 'orders', label: 'Orders', fmt: v => Number(v || 0).toLocaleString('en-IN') },
  { key: 'cr', label: 'CR', fmt: v => `${(v || 0).toFixed(2)}%` },
  { key: 'cost', label: 'Cost', fmt: v => `₹${Math.round(Number(v || 0)).toLocaleString('en-IN')}` },
  { key: 'cpc', label: 'CPC', fmt: v => `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
  { key: 'cpo', label: 'CPO', fmt: v => `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
];

const toOpt = v => ({ value: v, label: v });

const thStyle = {
  padding: '6px 10px',
  textAlign: 'center',
  borderBottom: '2px solid var(--border)',
  fontSize: '0.66rem',
  color: 'var(--text-dim)',
  background: 'rgba(10,15,28,0.95)',
  fontWeight: 800,
  whiteSpace: 'nowrap'
};

const tdStyle = {
  padding: '6px 10px',
  textAlign: 'center',
  borderBottom: '1px solid var(--border)',
  fontSize: '0.74rem',
  whiteSpace: 'nowrap'
};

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

const getRowMetrics = (r) => {
  const sent = Number(r.sent) || 0;
  const delivered = Number(r.delivered) || 0;
  const clicks = Number(r.clicks) || 0;
  const orders = Number(r.orders) || 0;
  const cost = Number(r.cost) || 0;
  
  return {
    ...r,
    deliveryRate: sent ? Math.min(100, (delivered / sent) * 100) : 0,
    ctr: delivered ? Math.min(100, (clicks / delivered) * 100) : 0,
    cr: clicks ? Math.min(100, (orders / clicks) * 100) : 0,
    cpc: clicks ? cost / clicks : 0,
    cpo: orders ? cost / orders : 0,
  };
};

export function RecurringDashboard({ rawData }) {
  // Filter the main rawData specifically for campaignType === 'CR'
  const recurringRawData = useMemo(() => {
    return rawData.filter(d => d.campaignType === 'CR');
  }, [rawData]);

  const f = usePageFilters(recurringRawData, { pageKey: 'recurring' });

  // Custom Campaign-Wise Deep Dive Filter States
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [experimentalFilter, setExperimentalFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  // Rendering every campaign table at once (hundreds of tables) froze the page for seconds
  const CAMPAIGNS_PER_PAGE = 15;
  const [campaignLimit, setCampaignLimit] = useState(CAMPAIGNS_PER_PAGE);
  
  // Set default date range to last 30 days of recurring data
  const { defaultStartDate, defaultEndDate } = useMemo(() => {
    if (!recurringRawData.length) return { defaultStartDate: null, defaultEndDate: null };
    let maxT = 0;
    recurringRawData.forEach(d => {
      const t = d.Campaign_Start_Date.getTime();
      if (t > maxT) maxT = t;
    });
    const maxDate = new Date(maxT);
    const minDate = subDays(maxDate, 30);
    return { defaultStartDate: minDate, defaultEndDate: maxDate };
  }, [recurringRawData]);

  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  useEffect(() => { setCampaignLimit(CAMPAIGNS_PER_PAGE); }, [selectedProducts, experimentalFilter, searchQuery, startDate, endDate]);

  // Initialize date picker range once defaultStartDate/EndDate are computed
  useEffect(() => {
    if (defaultStartDate && defaultEndDate && !startDate && !endDate) {
      setStartDate(defaultStartDate);
      setEndDate(defaultEndDate);
    }
  }, [defaultStartDate, defaultEndDate, startDate, endDate]);

  // Unique product options strictly from CR campaigns
  const uniqueProducts = useMemo(() => {
    const s = new Set(recurringRawData.map(d => d.productSegment).filter(Boolean));
    return Array.from(s).sort();
  }, [recurringRawData]);

  // Filtered campaigns for the deep-dive table
  const campaignWiseRows = useMemo(() => {
    return recurringRawData.filter(d => {
      // Product Segment Filter
      const matchesProduct = selectedProducts.length === 0 || selectedProducts.includes(d.productSegment);
      
      // Date Range Filter
      const date = startOfDay(d.Campaign_Start_Date);
      const matchesStart = !startDate || !isBefore(date, startOfDay(startDate));
      const matchesEnd = !endDate || !isAfter(date, startOfDay(endDate));
      
      // Experimental Filter
      const matchesExperimental = experimentalFilter === 'All' || 
        (experimentalFilter === 'Yes' && d.isExperimental) ||
        (experimentalFilter === 'No' && !d.isExperimental);
      
      // Search Query
      const matchesSearch = !searchQuery || 
        (d.campaignName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (d.campaign_id || '').toLowerCase().includes(searchQuery.toLowerCase());

      return matchesProduct && matchesStart && matchesEnd && matchesExperimental && matchesSearch;
    });
  }, [recurringRawData, selectedProducts, startDate, endDate, experimentalFilter, searchQuery]);

  // Group filtered campaignWiseRows by campaignName
  const groupedCampaigns = useMemo(() => {
    const groups = {};
    campaignWiseRows.forEach(r => {
      const name = r.campaignName || 'Unknown Campaign';
      if (!groups[name]) groups[name] = [];
      groups[name].push(r);
    });

    return Object.entries(groups).map(([name, rows]) => {
      const sortedRows = [...rows].sort((a, b) => b.Campaign_Start_Date.getTime() - a.Campaign_Start_Date.getTime());
      const totalMetrics = calcMetrics(sortedRows);
      
      return {
        name,
        rows: sortedRows.map(getRowMetrics),
        totals: {
          Campaign_Start_Date: 'TOTAL',
          channel: '-',
          ...totalMetrics
        }
      };
    });
  }, [campaignWiseRows]);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px', background: 'rgba(15,23,42,0.4)', padding: '16px 20px', borderRadius: '16px', border: '1px solid var(--border)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.5px', color: 'var(--text)' }}>Recurring Campaigns Dashboard</h1>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px' }}>Isolated deep-dive into recurring performance metrics (Campaign Type: CR)</div>
        </div>
      </div>

      <SameDayComparePage rawData={recurringRawData} f={f} showTargetDate={false} isRecurring={true} />

      {f.filteredData && f.filteredData.length > 0 && (
        <div className="section-card" style={{ marginTop: '24px' }}>
          <div className="section-header" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <div>
              <h2 className="section-title"><Table2 size={15} color="var(--blue-light)" /> Campaign-Wise Performance</h2>
              <span className="section-badge">Grouped by campaign with Date as first column</span>
            </div>
          </div>

          <div style={{
            display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end',
            background: 'rgba(10,15,28,0.4)', borderRadius: '8px', padding: '12px 16px', margin: '0 20px 20px 20px', border: '1px solid var(--border)'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: '150px' }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Product Line</div>
              <Sel options={uniqueProducts.map(toOpt)} value={selectedProducts.map(toOpt)}
                onChange={opts => setSelectedProducts(opts ? opts.map(o => o.value) : [])}
                placeholder="All products..." isMulti />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: '120px' }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Experimental</div>
              <Sel options={['All', 'Yes', 'No'].map(toOpt)} value={toOpt(experimentalFilter)}
                onChange={o => setExperimentalFilter(o?.value || 'All')}
                isClearable={false} placeholder="" />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: '130px' }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Start Date</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CalendarDays size={13} color="var(--blue-light)" />
                <DatePicker selected={startDate} onChange={d => setStartDate(d)}
                  dateFormat="dd MMM yyyy" customInput={<input style={dpInputStyle} />}
                  placeholderText="Pick start" selectStart startDate={startDate} endDate={endDate}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: '130px' }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>End Date</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CalendarDays size={13} color="var(--blue-light)" />
                <DatePicker selected={endDate} onChange={d => setEndDate(d)}
                  dateFormat="dd MMM yyyy" customInput={<input style={dpInputStyle} />}
                  placeholderText="Pick end" selectEnd startDate={startDate} endDate={endDate} minDate={startDate}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: '200px', flex: 1 }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Search Campaign</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', padding: '4px 9px' }}>
                <Search size={14} color="var(--text-dim)" />
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search by name or id..."
                  style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '0.79rem', outline: 'none', width: '100%', fontFamily: 'Montserrat, sans-serif' }}
                />
              </div>
            </div>
          </div>

          <div style={{ padding: '0 20px 20px 20px' }}>
            {groupedCampaigns.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-dim)', padding: '24px', border: '1px dashed var(--border)', borderRadius: '10px' }}>
                No campaigns found matching filter criteria.
              </div>
            ) : (
              groupedCampaigns.slice(0, campaignLimit).map((camp, idx) => {
                const localTableRef = React.createRef();
                return (
                  <div key={idx} style={{ marginBottom: '32px', borderBottom: idx < groupedCampaigns.length - 1 ? '1px solid var(--border)' : 'none', paddingBottom: '20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ width: '4px', height: '16px', background: 'var(--blue)', borderRadius: '2px' }} />
                        <h3 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, color: '#fff', wordBreak: 'break-all' }}>
                          Campaign: <span style={{ color: 'var(--blue-light)' }}>{camp.name}</span>
                        </h3>
                      </div>
                      <ExportControls targetRef={localTableRef} title={`Campaign-${camp.name.replace(/\s+/g, '_')}`} />
                    </div>

                    <div ref={localTableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr>
                            {CAMPAIGN_COLS.map(c => (
                              <th key={c.key} style={c.key === 'Campaign_Start_Date' ? { ...thStyle, textAlign: 'left', position: 'sticky', left: 0, zIndex: 10 } : thStyle}>
                                {c.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {camp.rows.map((r, i) => (
                            <tr key={i} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                              {CAMPAIGN_COLS.map(c => {
                                const val = r[c.key];
                                return (
                                  <td key={c.key} style={c.key === 'Campaign_Start_Date' ? { ...tdStyle, textAlign: 'left', fontWeight: 600, color: '#fff', position: 'sticky', left: 0, zIndex: 5, background: 'var(--bg2)' } : tdStyle}>
                                    {c.fmt(val)}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                          <tr style={{ background: 'var(--surface)', borderTop: '2px solid var(--border)' }}>
                            {CAMPAIGN_COLS.map(c => {
                              const val = camp.totals[c.key];
                              return (
                                <td key={c.key} style={c.key === 'Campaign_Start_Date' ? { ...tdStyle, textAlign: 'left', fontWeight: 800, color: 'var(--amber-light)', position: 'sticky', left: 0, zIndex: 5, background: 'var(--surface)' } : { ...tdStyle, fontWeight: 800, color: 'var(--amber-light)' }}>
                                  {c.fmt(val)}
                                </td>
                              );
                            })}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })
            )}
            {groupedCampaigns.length > campaignLimit && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                <span>Showing {campaignLimit} of {groupedCampaigns.length} campaigns</span>
                <button className="btn btn-ghost" onClick={() => setCampaignLimit((n) => n + CAMPAIGNS_PER_PAGE)}>Show {Math.min(CAMPAIGNS_PER_PAGE, groupedCampaigns.length - campaignLimit)} more</button>
                <button className="btn btn-ghost" onClick={() => setCampaignLimit(groupedCampaigns.length)}>Show all</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState, useMemo } from 'react';
import { useCommsData } from '../hooks/useCommsData';
import { calcMetrics } from '../hooks/useData';
import { ExportControls } from './ExportControls';
import {  Sel } from './PageFilterBar';
import DatePicker from 'react-datepicker';
import {  ChevronUp, ChevronDown } from 'lucide-react';
import { CTRBarChart } from './CTRBarChart';
import { startOfDay, subDays, endOfDay } from 'date-fns';


const fmtN = v => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtP = v => `${(v || 0).toFixed(2)}%`;
const fmtR = v => `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const thS = { padding: '8px 12px', borderBottom: '2px solid var(--border)', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'normal' };
const tdS = { padding: '8px 12px', borderBottom: '1px solid var(--border)', fontSize: '0.85rem', wordBreak: 'break-all', wordWrap: 'break-word', overflow: 'hidden', whiteSpace: 'normal' };

export const CommsPerformancePage = React.memo(({ rawData, f }) => {
  const { commsMap, loading: commsLoading } = useCommsData('/comms.csv');
  
  // Default date range is last 30 days, ending today-3 days
  const defaultEnd = subDays(new Date(), 3);
  const defaultStart = subDays(defaultEnd, 29);
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  
  // Week state
  const [selectedWeek, setSelectedWeek] = useState('All');
  const [showEntireTable, setShowEntireTable] = useState(false);
  const [showTopBottom, setShowTopBottom] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showOverallTopBottom, setShowOverallTopBottom] = useState(false);
  const [activeOverallProductTab, setActiveOverallProductTab] = useState('');
  const overallTableRef = React.useRef(null);
  const entireTableRef = React.useRef(null);

  // Filter rawData by the page filters, date range, and week
  const filteredCampaigns = useMemo(() => {
    if (!rawData) return [];
    
    // First apply base filters from the `f` context (Product, Channel, Audience, Segment)
    let data = f.filteredData;
    
    // Apply Date Range
    if (startDate && endDate) {
      const startMs = startOfDay(startDate).getTime();
      const endMs = endOfDay(endDate).getTime();
      data = data.filter(d => d.dateMs >= startMs && d.dateMs <= endMs);
    }

    // Apply Week
    if (selectedWeek !== 'All') {
      data = data.filter(d => d.week === parseInt(selectedWeek, 10));
    }

    // Extract from campaign row (directly from co_data, cr_data, journey_data) or commsMap
    return data.map(d => {
      const comms = commsMap.get(d.campaign_id) || {};
      return {
        ...d,
        layout: (d.layout && d.layout !== 'Unknown') ? d.layout : (comms.layout || 'Unknown'),
        title: d.title || comms.title || '',
        message: d.message || comms.message || '',
        variation: d.variation || comms.variation || '',
        image: d.image || comms.image || '',
        keyValuePairs: d.keyValuePairs || comms.keyValuePairs || '',
        channelCsv: d.channelCsv || comms.channel || d.Channel || d.channel || ''
      };
    });
  }, [rawData, f.filteredData, startDate, endDate, selectedWeek, commsMap]);

  // Overall Layout Compare states
  const [compareMonthIdxOverall, setCompareMonthIdxOverall] = useState(1);
  const [showValuesOverall, setShowValuesOverall] = useState(false);
  const [compareModeOverall, setCompareModeOverall] = useState('preset'); // 'preset' or 'custom'
  const [compareStartDateOverall, setCompareStartDateOverall] = useState(null);
  const [compareEndDateOverall, setCompareEndDateOverall] = useState(null);

  // Sync custom comparison dates when preset or active ranges change
  React.useEffect(() => {
    if (startDate && endDate) {
      const sC = new Date(startDate); sC.setMonth(sC.getMonth() - compareMonthIdxOverall);
      const eC = new Date(endDate); eC.setMonth(eC.getMonth() - compareMonthIdxOverall);
      setCompareStartDateOverall(sC);
      setCompareEndDateOverall(eC);
    }
  }, [startDate, endDate, compareMonthIdxOverall]);

  const compareCampaignsOverall = useMemo(() => {
    if (!startDate || !endDate) return [];
    
    let sC, eC;
    if (compareModeOverall === 'preset') {
      sC = new Date(startDate); sC.setMonth(sC.getMonth() - compareMonthIdxOverall);
      eC = new Date(endDate); eC.setMonth(eC.getMonth() - compareMonthIdxOverall);
    } else {
      sC = compareStartDateOverall || new Date(startDate);
      eC = compareEndDateOverall || new Date(endDate);
    }
    
    const startMs = startOfDay(sC).getTime();
    const endMs = endOfDay(eC).getTime();
    let data = f.filteredData.filter(d => d.dateMs >= startMs && d.dateMs <= endMs);
    
    if (selectedWeek !== 'All') {
      data = data.filter(d => d.week === parseInt(selectedWeek, 10));
    }
    
    return data.map(d => {
      const comms = commsMap.get(d.campaign_id) || {};
      return {
        ...d,
        layout: (d.layout && d.layout !== 'Unknown') ? d.layout : (comms.layout || 'Unknown'),
        title: d.title || comms.title || '',
        message: d.message || comms.message || '',
        variation: d.variation || comms.variation || '',
        image: d.image || comms.image || '',
        keyValuePairs: d.keyValuePairs || comms.keyValuePairs || '',
        channelCsv: d.channelCsv || comms.channel || d.Channel || d.channel || ''
      };
    });
  }, [f.filteredData, startDate, endDate, selectedWeek, commsMap, compareMonthIdxOverall, compareModeOverall, compareStartDateOverall, compareEndDateOverall]);

  const uniqueWeeks = useMemo(() => {
    const wks = new Set(rawData.map(d => d.week));
    return Array.from(wks).sort((a,b) => b-a).filter(Boolean);
  }, [rawData]);

  const overallProductSegments = useMemo(() => {
    const segments = new Set();
    filteredCampaigns.forEach(c => {
      if (c.productSegment && c.productSegment !== 'Unknown') {
        segments.add(c.productSegment);
      }
    });
    return Array.from(segments).sort();
  }, [filteredCampaigns]);

  React.useEffect(() => {
    if (overallProductSegments.length > 0) {
      if (!activeOverallProductTab || !overallProductSegments.includes(activeOverallProductTab)) {
        setActiveOverallProductTab(overallProductSegments[0]);
      }
    } else {
      setActiveOverallProductTab('');
    }
  }, [overallProductSegments, activeOverallProductTab]);

  const overallProductCampaigns = useMemo(() => {
    if (!activeOverallProductTab) return [];
    return filteredCampaigns.filter(c => c.productSegment === activeOverallProductTab);
  }, [filteredCampaigns, activeOverallProductTab]);

  const overallTop10 = useMemo(() => {
    const list = [...overallProductCampaigns].filter(c => c.sent > 0);
    list.sort((a, b) => {
      const ctrA = a.delivered ? (a.clicks / a.delivered) * 100 : 0;
      const ctrB = b.delivered ? (b.clicks / b.delivered) * 100 : 0;
      return ctrB - ctrA;
    });
    return list.slice(0, 10);
  }, [overallProductCampaigns]);

  const overallBottom10 = useMemo(() => {
    const list = [...overallProductCampaigns].filter(c => c.sent > 0);
    list.sort((a, b) => {
      const ctrA = a.delivered ? (a.clicks / a.delivered) * 100 : 0;
      const ctrB = b.delivered ? (b.clicks / b.delivered) * 100 : 0;
      return ctrA - ctrB;
    });
    return list.slice(0, 10);
  }, [overallProductCampaigns]);

  const overallMetrics = useMemo(() => calcMetrics(filteredCampaigns), [filteredCampaigns]);
  const overallCompareMetrics = useMemo(() => calcMetrics(compareCampaignsOverall), [compareCampaignsOverall]);

  // Aggregate by Layout with Target vs Compare
  const layoutAgg = useMemo(() => {
    const map = {};
    [...filteredCampaigns, ...compareCampaignsOverall].forEach(c => {
      const l = c.layout || 'Unknown';
      if (!map[l]) map[l] = { targetRows: [], compareRows: [] };
    });
    
    filteredCampaigns.forEach(c => {
      const l = c.layout || 'Unknown';
      map[l].targetRows.push(c);
    });
    
    compareCampaignsOverall.forEach(c => {
      const l = c.layout || 'Unknown';
      map[l].compareRows.push(c);
    });

    const res = Object.entries(map).map(([layout, data]) => {
      return {
        layout,
        t: calcMetrics(data.targetRows),
        c: calcMetrics(data.compareRows)
      };
    });
    res.sort((a, b) => b.t.ctr - a.t.ctr);
    return res;
  }, [filteredCampaigns, compareCampaignsOverall]);

  const overallCompareLabelText = useMemo(() => {
    if (compareModeOverall === 'preset') return `${compareMonthIdxOverall}M Ago`;
    if (!compareStartDateOverall || !compareEndDateOverall) return 'Compare';
    return `${compareStartDateOverall.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} - ${compareEndDateOverall.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`;
  }, [compareModeOverall, compareMonthIdxOverall, compareStartDateOverall, compareEndDateOverall]);

  const overallChartData = useMemo(() => {
    return layoutAgg.map(l => ({
      name: l.layout,
      Target: l.t.ctr ?? 0,
      Compare: l.c.ctr ?? 0
    })).sort((a, b) => b.Target - a.Target).slice(0, 15);
  }, [layoutAgg]);

  // Aggregate by Layout + Audience
  

  // Aggregate by Layout + Product
  

  // Top / Bottom by Layout
  const topBottomByLayout = useMemo(() => {
    const map = {};
    const layouts = Array.from(new Set(filteredCampaigns.map(c => c.layout)));
    
    layouts.forEach(l => {
      const camps = filteredCampaigns.filter(c => c.layout === l && c.sent > 0);
      camps.sort((a, b) => {
        const ctrA = a.delivered ? (a.clicks / a.delivered) * 100 : 0;
        const ctrB = b.delivered ? (b.clicks / b.delivered) * 100 : 0;
        return ctrB - ctrA;
      });
      map[l] = {
        top: camps.slice(0, 20),
        bottom: camps.slice().reverse().slice(0, 20)
      };
    });
    return map;
  }, [filteredCampaigns]);

  // (Historical Compare Data removed per request)

  const [entireSort, setEntireSort] = useState({ key: 'ctr', dir: 'desc' });
  const sortedEntire = useMemo(() => {
    return [...filteredCampaigns].filter(c => c.sent > 0).sort((a, b) => {
      
      
      
      // Compute CTR or CR dynamically for sorting if needed, but they are precalculated in calcMetrics... wait, they are not on individual campaigns unless mapped.
      let aV = a.delivered ? (a.clicks / a.delivered) * 100 : 0;
      let bV = b.delivered ? (b.clicks / b.delivered) * 100 : 0;
      
      if (entireSort.key === 'ctr') {
         // use calculated
      } else if (entireSort.key === 'clicks') {
         aV = a.clicks; bV = b.clicks;
      } else if (entireSort.key === 'sent') {
         aV = a.sent; bV = b.sent;
      } else if (entireSort.key === 'cr') {
         aV = a.clicks ? (a.orders / a.clicks) * 100 : 0;
         bV = b.clicks ? (b.orders / b.clicks) * 100 : 0;
      } else if (entireSort.key === 'delivered') {
         aV = a.delivered; bV = b.delivered;
      }

      return entireSort.dir === 'desc' ? bV - aV : aV - bV;
    });
  }, [filteredCampaigns, entireSort]);

  if (commsLoading) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>Loading Comms Data (this may take a moment)...</div>;
  }

  const renderSortHeader = (label, key) => (
    <th 
      style={{ ...thS, cursor: 'pointer', userSelect: 'none' }}
      onClick={() => setEntireSort(p => ({ key, dir: p.key === key && p.dir === 'desc' ? 'asc' : 'desc' }))}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        {label}
        {entireSort.key === key && (
          <span style={{ color: 'var(--blue-light)' }}>{entireSort.dir === 'desc' ? '↓' : '↑'}</span>
        )}
      </div>
    </th>
  );

  const {
    product, setProduct,
    channelFilter, setChannelFilter,
    audienceFilter, setAudienceFilter,
    experimentalFilter, setExperimentalFilter,
    globalSegKey, setGlobalSegKey, globalSegVals, setGlobalSegVals, uniqueGlobalSegVals,
    pushCostFilter, setPushCostFilter,
    waTemplateFilter, setWaTemplateFilter,
    uniqueProducts, uniqueChannels, uniqueAudiences
  } = f;

  const toOpt = v => ({ value: v, label: v });

  return (
    <div>
      {/* Unified Premium High-Density Filter Panel */}
      <div className="section-card" style={{ padding: '20px', borderRadius: '16px', background: 'rgba(15,23,42,0.4)', border: '1px solid var(--border)', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '16px', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, letterSpacing: '-0.5px', color: 'var(--text)' }}>Comms Performance</h1>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px' }}>Analyze push copies, layouts, and creatives</div>
          </div>
          <button 
            className="btn btn-ghost" 
            onClick={() => setShowAdvancedFilters(p => !p)}
            style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--blue-light)', border: '1px solid var(--border)', background: 'var(--surface)', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', transition: 'all 0.2s' }}
          >
            {showAdvancedFilters ? 'HIDE ADVANCED FILTERS' : 'SHOW ADVANCED FILTERS'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', alignItems: 'end' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.05em' }}>Date Range</span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <DatePicker selected={startDate} onChange={d => setStartDate(d)} dateFormat="dd MMM yy" portalId="portal-root" customInput={<input className="date-input" style={{ width: '100%', padding: '6px 10px', borderRadius: '7px', background: 'var(--surface2)', border: '1px solid var(--border2)', color: 'var(--text)', fontSize: '0.8rem', fontFamily: 'Montserrat, sans-serif' }} />} />
              <span style={{ color: 'var(--text-dim)' }}>-</span>
              <DatePicker selected={endDate} onChange={d => setEndDate(d)} dateFormat="dd MMM yy" portalId="portal-root" customInput={<input className="date-input" style={{ width: '100%', padding: '6px 10px', borderRadius: '7px', background: 'var(--surface2)', border: '1px solid var(--border2)', color: 'var(--text)', fontSize: '0.8rem', fontFamily: 'Montserrat, sans-serif' }} />} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.05em' }}>Week</span>
            <Sel options={[{value: 'All', label: 'All'}, ...uniqueWeeks.map(w => ({value: w, label: `Week ${w}`}))]} value={{value: selectedWeek, label: selectedWeek === 'All' ? 'All' : `Week ${selectedWeek}`}} onChange={o => setSelectedWeek(o.value)} isClearable={false} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.05em' }}>Product Line</span>
            <Sel options={uniqueProducts.map(toOpt)} value={product.map(toOpt)} onChange={opts => setProduct(opts ? opts.map(o => o.value) : [])} placeholder="All products..." isMulti />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.05em' }}>Channel</span>
            <Sel options={uniqueChannels.map(toOpt)} value={channelFilter.map(toOpt)} onChange={opts => setChannelFilter(opts ? opts.map(o => o.value) : [])} placeholder="All channels..." isMulti />
          </div>
        </div>

        {showAdvancedFilters && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginTop: '20px', paddingTop: '20px', borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.05em' }}>Audience Type</span>
              <Sel options={uniqueAudiences.map(toOpt)} value={audienceFilter.map(toOpt)} onChange={opts => setAudienceFilter(opts ? opts.map(o => o.value) : [])} placeholder="All audiences..." isMulti />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.05em' }}>WA Template</span>
              <Sel options={[{value: 'All', label: 'All'}, {value: 'Utility', label: 'Utility'}, {value: 'Marketing', label: 'Marketing'}]} value={{value: waTemplateFilter || 'All', label: waTemplateFilter || 'All'}} onChange={o => setWaTemplateFilter(o?.value || 'All')} isClearable={false} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.05em' }}>Push Cost</span>
              <Sel options={[{value: 'Default', label: 'Default'}, {value: '0', label: '0'}]} value={{value: pushCostFilter || 'Default', label: pushCostFilter || 'Default'}} onChange={o => setPushCostFilter(o?.value || 'Default')} isClearable={false} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.05em' }}>Experimental</span>
              <Sel options={[{value: 'All', label: 'All'}, {value: 'Yes', label: 'Yes'}, {value: 'No', label: 'No'}]} value={{value: experimentalFilter || 'All', label: experimentalFilter || 'All'}} onChange={o => setExperimentalFilter(o?.value || 'All')} isClearable={false} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.05em' }}>Segment Key</span>
              <Sel 
                options={[
                  {value: 'combinedSegment', label: 'Combined Seg'},
                  {value: 'seg1', label: 'Seg 1'},
                  {value: 'seg2', label: 'Seg 2'},
                  {value: 'seg3', label: 'Seg 3'},
                  {value: 'seg4', label: 'Seg 4'},
                  {value: 'anySeg', label: 'Any Seg (1-4)'}
                ]}
                value={{value: globalSegKey, label: globalSegKey === 'anySeg' ? 'Any Seg (1-4)' : globalSegKey.replace('Segment', ' Seg').replace('seg', 'Seg ')}}
                onChange={o => { setGlobalSegKey(o.value); setGlobalSegVals([]); }}
                isClearable={false}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.05em' }}>Segment Value</span>
              <Sel 
                options={uniqueGlobalSegVals.map(toOpt)} 
                value={globalSegVals.map(toOpt)} 
                onChange={opts => setGlobalSegVals(opts ? opts.map(o => o.value) : [])} 
                placeholder="All (Multi-select)..."
                isMulti
                isClearable
              />
            </div>
          </div>
        )}
      </div>

      {/* Overall Top & Bottom 10 Comms Section moved below */}

      <div className="section-card" style={{ marginTop: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <h2 className="section-title" style={{ margin: 0 }}>Overall Layout Performance</h2>
          
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase' }}>COMPARE:</span>
              {[1, 2, 3, 4].map(m => (
                <button
                  key={m}
                  onClick={() => { setCompareModeOverall('preset'); setCompareMonthIdxOverall(m); }}
                  style={{
                    background: compareModeOverall === 'preset' && compareMonthIdxOverall === m ? 'var(--blue-main)' : 'rgba(15,23,42,0.6)',
                    color: compareModeOverall === 'preset' && compareMonthIdxOverall === m ? '#fff' : 'var(--text-dim)',
                    border: compareModeOverall === 'preset' && compareMonthIdxOverall === m ? '1px solid var(--blue-main)' : '1px solid var(--border)',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {m}M Ago
                </button>
              ))}
              <button
                onClick={() => setCompareModeOverall('custom')}
                style={{
                  background: compareModeOverall === 'custom' ? 'var(--blue-main)' : 'rgba(15,23,42,0.6)',
                  color: compareModeOverall === 'custom' ? '#fff' : 'var(--text-dim)',
                  border: compareModeOverall === 'custom' ? '1px solid var(--blue-main)' : '1px solid var(--border)',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                Custom Range
              </button>

              {compareModeOverall === 'custom' && (
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginLeft: '4px', background: 'rgba(15,23,42,0.4)', padding: '2px 8px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                  <DatePicker
                    selected={compareStartDateOverall}
                    onChange={d => setCompareStartDateOverall(d)}
                    dateFormat="dd MMM yy"
                    portalId="portal-root"
                    customInput={<input className="date-input" style={{ width: '75px', padding: '2px 4px', borderRadius: '4px', background: 'var(--bg2)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.68rem', textAlign: 'center' }} />}
                  />
                  <span style={{ color: 'var(--text-dim)', fontSize: '0.65rem' }}>to</span>
                  <DatePicker
                    selected={compareEndDateOverall}
                    onChange={d => setCompareEndDateOverall(d)}
                    dateFormat="dd MMM yy"
                    portalId="portal-root"
                    customInput={<input className="date-input" style={{ width: '75px', padding: '2px 4px', borderRadius: '4px', background: 'var(--bg2)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.68rem', textAlign: 'center' }} />}
                  />
                </div>
              )}

              <div style={{ width: '1px', height: '16px', background: 'var(--border)', margin: '0 4px' }} />
              <button
                onClick={() => setShowValuesOverall(p => !p)}
                style={{
                  background: showValuesOverall ? 'rgba(59,130,246,0.1)' : 'rgba(15,23,42,0.6)',
                  color: showValuesOverall ? 'var(--blue-light)' : 'var(--text-dim)',
                  border: showValuesOverall ? '1px solid var(--blue-main)' : '1px solid var(--border)',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                SHOW VALUES
              </button>
            </div>
            <ExportControls targetRef={overallTableRef} title="OverallLayoutPerformance" />
          </div>
        </div>

        <div ref={overallTableRef} style={{ overflowX: 'auto' }}>
          <CTRBarChart data={overallChartData} compareLabel={overallCompareLabelText} />
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '16px' }}>
            <thead>
              <tr style={{ background: 'var(--bg2)' }}>
                <th style={{...thS, textAlign: 'left'}}>Layout Name</th>
                <th style={{...thS, textAlign: 'center'}}>Campaigns</th>
                <th style={{...thS, textAlign: 'center'}}>Sent</th>
                <th style={{...thS, textAlign: 'center'}}>Delivered</th>
                <th style={{...thS, textAlign: 'center'}}>Clicks</th>
                <th style={{...thS, textAlign: 'center', color: 'var(--blue-light)'}}>CTR</th>
                <th style={{...thS, textAlign: 'center'}}>Orders</th>
                <th style={{...thS, textAlign: 'center', color: 'var(--purple-light)'}}>CR</th>
              </tr>
            </thead>
            <tbody>
              {layoutAgg.map(l => {
                const renderMetricCell = (tv, cv, fmt, isReverse = false) => {
                  const d = tv - cv;
                  const pct = cv !== 0 ? (d / Math.abs(cv)) * 100 : (tv > 0 ? 100 : 0);
                  const isFlat = Math.abs(d) < 0.001;
                  const isGood = isFlat ? null : isReverse ? d < 0 : d > 0;
                  
                  let deltaBg = 'rgba(255,255,255,0.03)';
                  let deltaBorder = '1px solid rgba(255,255,255,0.06)';
                  let deltaText = 'var(--text-dim)';
                  
                  if (!isFlat) {
                    if (isGood) {
                      deltaBg = 'rgba(16, 185, 129, 0.12)';
                      deltaText = '#34d399';
                      deltaBorder = '1px solid rgba(16, 185, 129, 0.2)';
                    } else {
                      deltaBg = 'rgba(239, 68, 68, 0.12)';
                      deltaText = '#f87171';
                      deltaBorder = '1px solid rgba(239, 68, 68, 0.2)';
                    }
                  }

                  return (
                    <td style={{...tdS, textAlign: 'center', verticalAlign: 'middle'}}>
                      <div style={{ fontWeight: 800, color: 'var(--text)' }}>{fmt(tv)}</div>
                      <div style={{ fontSize: '0.62rem', marginTop: '4px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                        {showValuesOverall && !isFlat && <span style={{ color: 'var(--amber-light)', fontSize: '0.62rem' }}>{fmt(cv)}</span>}
                        <span style={{
                          display: 'inline-block',
                          padding: '1px 6px',
                          borderRadius: '4px',
                          fontSize: '0.62rem',
                          fontWeight: 700,
                          background: deltaBg,
                          color: deltaText,
                          border: deltaBorder
                        }}>
                          {isFlat ? '—' : `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`}
                        </span>
                      </div>
                    </td>
                  );
                };

                return (
                  <tr key={l.layout} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                    <td style={{...tdS, fontWeight: 700, color: 'var(--blue-light)'}}>{l.layout}</td>
                    {renderMetricCell(l.t.campCount, l.c.campCount, fmtN)}
                    {renderMetricCell(l.t.sent, l.c.sent, fmtN)}
                    {renderMetricCell(l.t.delivered, l.c.delivered, fmtN)}
                    {renderMetricCell(l.t.clicks, l.c.clicks, fmtN)}
                    {renderMetricCell(l.t.ctr, l.c.ctr, fmtP)}
                    {renderMetricCell(l.t.orders, l.c.orders, fmtN)}
                    {renderMetricCell(l.t.cr, l.c.cr, fmtP)}
                  </tr>
                );
              })}
              <tr style={{ background: 'var(--surface2)', borderTop: '2px solid var(--border)' }}>
                <td style={{...tdS, fontWeight: 900}}>TOTAL</td>
                {[
                  { t: overallMetrics.campCount, c: overallCompareMetrics.campCount, fmt: fmtN },
                  { t: overallMetrics.sent, c: overallCompareMetrics.sent, fmt: fmtN },
                  { t: overallMetrics.delivered, c: overallCompareMetrics.delivered, fmt: fmtN },
                  { t: overallMetrics.clicks, c: overallCompareMetrics.clicks, fmt: fmtN },
                  { t: overallMetrics.ctr, c: overallCompareMetrics.ctr, fmt: fmtP },
                  { t: overallMetrics.orders, c: overallCompareMetrics.orders, fmt: fmtN },
                  { t: overallMetrics.cr, c: overallCompareMetrics.cr, fmt: fmtP },
                ].map((col, idx) => {
                  const tv = col.t;
                  const cv = col.c;
                  const d = tv - cv;
                  const pct = cv !== 0 ? (d / Math.abs(cv)) * 100 : (tv > 0 ? 100 : 0);
                  const isFlat = Math.abs(d) < 0.001;
                  
                  let deltaBg = 'rgba(255,255,255,0.03)';
                  let deltaBorder = '1px solid rgba(255,255,255,0.06)';
                  let deltaText = 'var(--text-dim)';
                  
                  if (!isFlat) {
                    if (d > 0) {
                      deltaBg = 'rgba(16, 185, 129, 0.12)';
                      deltaText = '#34d399';
                      deltaBorder = '1px solid rgba(16, 185, 129, 0.2)';
                    } else {
                      deltaBg = 'rgba(239, 68, 68, 0.12)';
                      deltaText = '#f87171';
                      deltaBorder = '1px solid rgba(239, 68, 68, 0.2)';
                    }
                  }

                  return (
                    <td key={idx} style={{...tdS, textAlign: 'center', fontWeight: 800}}>
                      <div style={{ color: idx === 4 ? 'var(--blue-light)' : idx === 6 ? 'var(--purple-light)' : 'var(--text)' }}>{col.fmt(tv)}</div>
                      <div style={{ fontSize: '0.62rem', marginTop: '4px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                        {showValuesOverall && !isFlat && <span style={{ color: 'var(--amber-light)', fontSize: '0.62rem' }}>{col.fmt(cv)}</span>}
                        <span style={{
                          display: 'inline-block',
                          padding: '1px 6px',
                          borderRadius: '4px',
                          fontSize: '0.62rem',
                          fontWeight: 700,
                          background: deltaBg,
                          color: deltaText,
                          border: deltaBorder
                        }}>
                          {isFlat ? '—' : `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`}
                        </span>
                      </div>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="section-card" style={{ marginTop: '24px' }}>
        <h2 className="section-title">Layout × Audience Performance</h2>
        <CommsCrossTable targetData={filteredCampaigns} baseData={f.filteredData} startDate={startDate} endDate={endDate} selectedWeek={selectedWeek} commsMap={commsMap} primaryKey="audienceType" secondaryKey="layout" primaryLabel="AUDIENCE" secondaryLabel="LAYOUT" />
      </div>

      <div className="section-card" style={{ marginTop: '24px' }}>
        <h2 className="section-title">Layout × Product Performance</h2>
        <CommsCrossTable targetData={filteredCampaigns} baseData={f.filteredData} startDate={startDate} endDate={endDate} selectedWeek={selectedWeek} commsMap={commsMap} primaryKey="productSegment" secondaryKey="layout" primaryLabel="PRODUCT" secondaryLabel="LAYOUT" />
      </div>

      <div className="section-card" style={{ marginTop: '24px' }}>
        <h2 className="section-title">Layout × Channel Performance</h2>
        <CommsCrossTable targetData={filteredCampaigns} baseData={f.filteredData} startDate={startDate} endDate={endDate} selectedWeek={selectedWeek} commsMap={commsMap} primaryKey="channel" secondaryKey="layout" primaryLabel="CHANNEL" secondaryLabel="LAYOUT" />
      </div>

      {/* Overall Top & Bottom 10 Comms Section (CTR based, product grouped, collapsible) */}
      <div className="section-card" style={{ marginTop: '24px' }}>
        <div 
          onClick={() => setShowOverallTopBottom(p => !p)}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h2 className="section-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              🌟 Best & Worst Performing Comms (Overall)
            </h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 700 }}>
              {showOverallTopBottom ? 'Click to Hide' : 'Click to Expand'}
              {showOverallTopBottom ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </div>
          </div>
        </div>
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px', marginBottom: showOverallTopBottom ? '16px' : 0 }}>
          Ranked by CTR across product lines and channels based on active global filters
        </p>

        {showOverallTopBottom && (
          <div style={{ marginTop: '20px' }}>
            {/* Horizontal tabs for Product Lines */}
            <div style={{ display: 'flex', gap: '6px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center', background: 'rgba(15,23,42,0.2)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Product Line:</span>
              {overallProductSegments.length === 0 ? (
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>No Product Lines Found</span>
              ) : (
                overallProductSegments.map(seg => (
                  <button
                    key={seg}
                    onClick={() => setActiveOverallProductTab(seg)}
                    style={{
                      background: activeOverallProductTab === seg ? 'rgba(59, 130, 246, 0.18)' : 'rgba(15,23,42,0.4)',
                      color: activeOverallProductTab === seg ? 'var(--blue-light)' : 'var(--text-dim)',
                      border: activeOverallProductTab === seg ? '1px solid rgba(59, 130, 246, 0.4)' : '1px solid var(--border)',
                      padding: '4px 12px',
                      borderRadius: '20px',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {seg}
                  </button>
                ))
              )}
            </div>

            {activeOverallProductTab ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
                <div>
                  <div style={{ padding: '10px 16px', background: 'rgba(16,185,129,0.1)', color: '#34d399', fontSize: '0.8rem', fontWeight: 800, border: '1px solid var(--border)', borderRadius: '8px 8px 0 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>🏆 TOP 10 PERFORMING COPIES (BY CTR) — {activeOverallProductTab}</span>
                  </div>
                  <PremiumCampaignTable campaigns={overallTop10} type="top" />
                </div>

                <div>
                  <div style={{ padding: '10px 16px', background: 'rgba(239,68,68,0.1)', color: '#f87171', fontSize: '0.8rem', fontWeight: 800, border: '1px solid var(--border)', borderRadius: '8px 8px 0 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>⚠️ BOTTOM 10 PERFORMING COPIES (BY CTR) — {activeOverallProductTab}</span>
                  </div>
                  <PremiumCampaignTable campaigns={overallBottom10} type="bottom" />
                </div>
              </div>
            ) : (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)', fontStyle: 'italic' }}>
                Select a product line to display performance.
              </div>
            )}
          </div>
        )}
      </div>

      <SegmentCommsPerformance campaigns={filteredCampaigns} commsMap={commsMap} />

      <div className="section-card" style={{ marginTop: '24px' }}>
        <div 
          onClick={() => setShowTopBottom(p => !p)}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h2 className="section-title" style={{ margin: 0 }}>Top & Bottom Comms By Layout</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 700 }}>
              {showTopBottom ? 'Click to Hide' : 'Click to Expand'}
              {showTopBottom ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </div>
          </div>
        </div>
        
        {showTopBottom && (
           <div style={{ marginTop: '20px' }}>
             {Object.entries(topBottomByLayout).map(([layout, data]) => {
                if (!data.top.length) return null;
                return (
                  <div key={layout} style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px', marginBottom: '24px' }}>
                     <div style={{ border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
                        <div style={{ padding: '10px 16px', background: 'rgba(16,185,129,0.1)', color: 'var(--green)', fontSize: '0.8rem', fontWeight: 800, borderBottom: '1px solid var(--border)' }}>Top 20 {layout} Comms (by CTR)</div>
                        <CampaignMiniTable campaigns={data.top} />
                     </div>
                     <div style={{ border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
                        <div style={{ padding: '10px 16px', background: 'rgba(239,68,68,0.1)', color: 'var(--red)', fontSize: '0.8rem', fontWeight: 800, borderBottom: '1px solid var(--border)' }}>Bottom 20 {layout} Comms (by CTR)</div>
                        <CampaignMiniTable campaigns={data.bottom} />
                     </div>
                  </div>
                );
             })}
           </div>
        )}
      </div>

      <div className="section-card" style={{ marginTop: '24px' }}>
        <div 
          onClick={() => setShowEntireTable(p => !p)}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h2 className="section-title" style={{ margin: 0 }}>Entire Performance Table</h2>
            <span style={{
              display: 'inline-block',
              padding: '2px 8px',
              borderRadius: '6px',
              fontSize: '0.68rem',
              fontWeight: 800,
              background: 'rgba(59, 130, 246, 0.15)',
              color: 'var(--blue-light)',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              textTransform: 'uppercase',
              letterSpacing: '0.03em'
            }}>
              {sortedEntire.length} Campaigns
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 700 }}>
              {showEntireTable ? 'Click to Hide' : 'Click to Expand'}
              {showEntireTable ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </div>
            {showEntireTable && (
              <div onClick={e => e.stopPropagation()}>
                <ExportControls targetRef={entireTableRef} title="EntirePerformanceTable" />
              </div>
            )}
          </div>
        </div>
        
        {showEntireTable && (
          <div ref={entireTableRef} style={{ width: '100%', maxWidth: '100%', overflowX: 'auto', maxHeight: '600px', marginTop: '16px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
              <thead style={{ position: 'sticky', top: 0, background: 'var(--bg2)', zIndex: 10 }}>
                <tr>
                  <th style={{...thS, textAlign: 'left', width: '10%'}}>Layout</th>
                  <th style={{...thS, textAlign: 'left', width: '40%'}}>Title & Message</th>
                  {renderSortHeader('CTR', 'ctr')}
                  {renderSortHeader('Sent', 'sent')}
                  {renderSortHeader('Delivered', 'delivered')}
                  {renderSortHeader('Clicks', 'clicks')}
                  {renderSortHeader('CR', 'cr')}
                  <th style={{...thS, textAlign: 'left', width: '15%'}}>Campaign</th>
                </tr>
              </thead>
              <tbody>
                {sortedEntire.map((c, i) => {
                   const ctr = c.delivered ? (c.clicks / c.delivered) * 100 : 0;
                   const cr = c.clicks ? (c.orders / c.clicks) * 100 : 0;
                   return (
                    <tr key={`${c.campaign_id}-${i}`} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <td style={tdS}>{c.layout}</td>
                      <td style={tdS}>
                        <CampaignCopyRenderer c={c} />
                      </td>
                      <td style={{...tdS, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)'}}>{fmtP(ctr)}</td>
                      <td style={{...tdS, textAlign: 'right'}}>{fmtN(c.sent)}</td>
                      <td style={{...tdS, textAlign: 'right'}}>{fmtN(c.delivered)}</td>
                      <td style={{...tdS, textAlign: 'right'}}>{fmtN(c.clicks)}</td>
                      <td style={{...tdS, textAlign: 'right', fontWeight: 800, color: 'var(--purple-light)'}}>{fmtP(cr)}</td>
                      <td style={{...tdS, color: 'var(--blue-light)', fontSize: '0.75rem', wordBreak: 'break-all'}}>{c.campaignName}</td>
                    </tr>
                   );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
});


// Helper functions for parsing and rendering dynamic copy formats (WhatsApp variables, RCS rich cards, Push banners)
function parseRcsMessage(messageStr) {
  if (!messageStr) return null;
  const str = messageStr.trim();
  if (str.includes('fields=') && str.includes('url=')) {
    let url = '';
    const urlMatch = str.match(/url\s*=\s*([^\s,}]+)/);
    if (urlMatch && urlMatch[1]) {
      url = urlMatch[1].trim();
    }
    let text = '';
    const textMatch = str.match(/text\s*=\s*([^,}]+)/);
    if (textMatch && textMatch[1]) {
      text = textMatch[1].trim();
    }
    if (url || text) {
      return { isRcs: true, url, text };
    }
  }
  return null;
}

function parseWhatsAppVariables(kvStr) {
  if (!kvStr) return {};
  const vars = {};
  let str = kvStr.trim();
  if (str.startsWith('{')) str = str.slice(1);
  if (str.endsWith('}')) str = str.slice(0, -1);
  
  // Regex to match variableX=value
  const regex = /variable(\d+)\s*=\s*(.*?)(?=\s*,\s*variable\d+\s*=| \s*$|$)/gs;
  let match;
  while ((match = regex.exec(str)) !== null) {
    const num = match[1];
    let val = match[2].trim();
    
    if (val.startsWith('"') && val.endsWith('"')) {
      val = val.slice(1, -1);
    }
    val = val.replace(/""/g, '"');
    
    // Remove the template placeholder prefix if present like `*{{user["system"]["first_name"]}}*, `
    val = val.replace(/\{\{user.*?\}\}\s*(?:or\s*""?[^"']*""?)?,?\s*/gi, '');
    if (val.startsWith('*') && val.endsWith('*')) {
      val = val.slice(1, -1);
    }
    vars[num] = val;
  }
  return vars;
}

function renderWhatsAppMessage(template, kvStr) {
  if (!template) return '';
  const vars = parseWhatsAppVariables(kvStr);
  let rendered = template;
  Object.entries(vars).forEach(([key, val]) => {
    const placeholder = `{{${key}}}`;
    rendered = rendered.replaceAll(placeholder, val);
  });
  rendered = rendered.replace(/""/g, '"');
  return rendered;
}

function getChannelType(c) {
  const ch = (c.Channel || c.channel || c.channelCsv || '').trim().toUpperCase();
  if (ch.startsWith('W')) return 'whatsapp';
  if (ch.startsWith('P')) return 'push';
  if (ch.startsWith('S')) return 'sms';
  if (ch.startsWith('R')) return 'rcs';
  if (ch.startsWith('E')) return 'email';
  
  const chl = ch.toLowerCase();
  if (chl.includes('whatsapp') || chl.includes('wa')) return 'whatsapp';
  if (chl.includes('push')) return 'push';
  if (chl.includes('sms')) return 'sms';
  if (chl.includes('rcs')) return 'rcs';
  if (chl.includes('email')) return 'email';
  
  return 'unknown';
}

function cleanSmsMessage(messageStr) {
  if (!messageStr) return '';
  return messageStr.replace(/\s*https?:\/\/[^\s]+(?=\s*$|$)/gi, '').trim();
}

function renderFormattedText(text, isSmall = false) {
  if (!text) return '';
  const parts = text.split(/\*(.*?)\*/g);
  return parts.map((part, index) => {
    if (index % 2 === 1) {
      return <strong key={index} style={{ fontWeight: isSmall ? 600 : 700, color: 'inherit' }}>{part}</strong>;
    }
    return part;
  });
}

function CampaignCopyRenderer({ c, isMini = false }) {
  const activeChannel = getChannelType(c);
  const [showTemplateRef, setShowTemplateRef] = useState(false);
  
  // 1. WhatsApp Channel
  if (activeChannel === 'whatsapp') {
    const renderedMsg = renderWhatsAppMessage(c.message, c.keyValuePairs);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', maxWidth: '100%' }}>
        {/* Resolved Preview (Final Mapped Message) */}
        {renderedMsg ? (
          <div style={{
            background: 'rgba(7, 94, 84, 0.45)', // semi-transparent WhatsApp green
            border: '1px solid rgba(37, 211, 102, 0.4)',
            borderRadius: '10px',
            padding: isMini ? '6px 10px' : '10px 14px',
            color: '#f1f5f9',
            width: '100%',
            maxWidth: '100%',
            boxShadow: '0 4px 10px rgba(0,0,0,0.15)'
          }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 800, color: '#25d366', textTransform: 'uppercase', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px', letterSpacing: '0.05em' }}>
              <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: '#25d366' }}></span> 
              Final Received WhatsApp Copy (Resolved Variables)
            </div>
            <div style={{ fontSize: isMini ? '0.7rem' : '0.78rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'break-word', lineHeight: '1.45' }}>
              {renderFormattedText(renderedMsg, isMini || false)}
            </div>
          </div>
        ) : null}

        {/* Original Template Reference Toggle */}
        <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
          <button
            type="button"
            onClick={() => setShowTemplateRef(p => !p)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--blue-light)',
              fontSize: '0.68rem',
              fontWeight: 700,
              cursor: 'pointer',
              padding: '2px 0',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              textDecoration: 'underline'
            }}
          >
            {showTemplateRef ? 'Hide Template Reference' : 'Show Template Reference'}
          </button>
        </div>

        {showTemplateRef && (
          /* Original Template Reference */
          <div style={{ background: 'rgba(10,15,28,0.25)', padding: isMini ? '4px 8px' : '6px 10px', borderRadius: '8px', border: '1px solid var(--border)', width: '100%' }}>
            <div style={{ fontSize: '0.58rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '4px', letterSpacing: '0.03em' }}>WhatsApp Template Ref</div>
            <div style={{ fontSize: isMini ? '0.65rem' : '0.7rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'break-word', color: 'var(--text-muted)' }}>
              {renderFormattedText(c.message, true)}
            </div>
          </div>
        )}
      </div>
    );
  }
  
  // 2. RCS Channel
  const rcsData = parseRcsMessage(c.message);
  if (rcsData) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%', maxWidth: '100%' }}>
        <div style={{ fontSize: '0.62rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>RCS Rich Card Mobile Mockup</div>
        <div style={{
          width: isMini ? '100%' : '260px',
          background: 'rgba(15,23,42,0.6)',
          borderRadius: '12px',
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '0 4px 10px rgba(0,0,0,0.2)',
          fontFamily: 'Montserrat, sans-serif'
        }}>
          {rcsData.url && (
            <div style={{ width: '100%', height: 'auto', overflow: 'hidden', background: '#0a0f1c', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
              <img 
                src={rcsData.url} 
                alt="RCS Media" 
                style={{ width: '100%', height: 'auto', display: 'block', objectFit: 'contain' }} 
                onError={(e) => e.target.style.display = 'none'} 
              />
            </div>
          )}
          <div style={{ padding: '10px' }}>
            <div style={{ fontSize: isMini ? '0.68rem' : '0.72rem', color: '#fff', fontWeight: 600, lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
              {renderFormattedText(rcsData.text || 'RCS Content', isMini || false)}
            </div>
          </div>
        </div>
      </div>
    );
  }
  
  // 3. Push Channel (with Banner Images check)
  const isBannerLayout = c.layout && c.layout.toLowerCase().includes('banner');
  if (activeChannel === 'push' && isBannerLayout && c.image && /^(https?:|\/)/.test(c.image)) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%', maxWidth: '100%' }}>
        <div style={{ background: 'rgba(30, 41, 59, 0.45)', padding: isMini ? '4px 8px' : '8px 12px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)', width: '100%' }}>
          <div style={{ fontSize: '0.58rem', fontWeight: 800, color: 'var(--amber-light)', textTransform: 'uppercase', marginBottom: '4px', letterSpacing: '0.03em' }}>Push Banner Template</div>
          {c.title && (
            <div style={{ fontWeight: 800, fontSize: isMini ? '0.74rem' : '0.78rem', color: '#fff', marginBottom: '4px', lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
              {renderFormattedText(c.title, isMini || false)}
            </div>
          )}
          <div style={{ fontSize: isMini ? '0.68rem' : '0.72rem', color: '#cbd5e1', lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
            {c.message ? renderFormattedText(c.message, isMini || false) : <span style={{ color: 'rgba(255, 255, 255, 0.4)' }}>(No Message Copy)</span>}
          </div>
          {/* Push Banner Embed */}
          <div style={{ marginTop: '8px', borderRadius: '6px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.06)', background: '#000', maxWidth: isMini ? '100%' : '300px' }}>
            <img src={c.image} alt="Push Banner" style={{ width: '100%', height: 'auto', display: 'block', maxHeight: '150px', objectFit: 'contain' }} onError={(e) => e.target.style.display = 'none'} />
          </div>
        </div>
      </div>
    );
  }
  
  // 4. Default SMS Copy (Cleans trailing URL and bolds markdown)
  if (activeChannel === 'sms') {
    const cleanedMsg = cleanSmsMessage(c.message);
    return (
      <div style={{ background: 'rgba(30, 41, 59, 0.45)', padding: isMini ? '4px 8px' : '8px 12px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)', width: '100%' }}>
        {c.title && (
          <div style={{ fontWeight: 800, fontSize: isMini ? '0.74rem' : '0.78rem', color: '#fff', marginBottom: '4px', lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
            {renderFormattedText(c.title, isMini || false)}
          </div>
        )}
        <div style={{ fontSize: isMini ? '0.68rem' : '0.72rem', color: '#cbd5e1', lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
          {cleanedMsg ? renderFormattedText(cleanedMsg, isMini || false) : <span style={{ color: 'rgba(255, 255, 255, 0.4)' }}>(No Message Copy)</span>}
        </div>
      </div>
    );
  }

  // 5. Default Fallback Copy (Push without banner, other formats)
  return (
    <div style={{ background: 'rgba(30, 41, 59, 0.45)', padding: isMini ? '4px 8px' : '8px 12px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)', width: '100%' }}>
      {c.title && (
        <div style={{ fontWeight: 800, fontSize: isMini ? '0.74rem' : '0.78rem', color: '#fff', marginBottom: '4px', lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
          {renderFormattedText(c.title, isMini || false)}
        </div>
      )}
      <div style={{ fontSize: isMini ? '0.68rem' : '0.72rem', color: '#cbd5e1', lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
        {c.message ? renderFormattedText(c.message, isMini || false) : <span style={{ color: 'rgba(255, 255, 255, 0.4)' }}>(No Message Copy)</span>}
      </div>
    </div>
  );
}


function PremiumCampaignTable({ campaigns }) {
  if (!campaigns || !campaigns.length) {
    return <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-dim)' }}>No campaign data matching active filters.</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '12px', width: '100%', maxWidth: '100%' }}>
      {campaigns.map((c, i) => {
        const ctr = c.delivered ? (c.clicks / c.delivered) * 100 : 0;
        const cvr = c.clicks ? (c.orders / c.clicks) * 100 : 0;
        const cpo = c.orders ? c.cost / c.orders : 0;
        const cpc = c.clicks ? c.cost / c.clicks : 0;
        const formattedDate = c.Campaign_Start_Date ? new Date(c.Campaign_Start_Date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

        return (
          <div key={i} style={{
            background: 'rgba(15, 23, 42, 0.45)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            width: '100%',
            maxWidth: '100%',
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
            backdropFilter: 'blur(8px)'
          }}>
            {/* Header: Full-width Campaign Info */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
              paddingBottom: '10px',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              {/* Campaign ID/Name (Single Line) */}
              <div style={{
                fontWeight: 600,
                fontSize: '0.85rem',
                color: '#fff',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '65%',
                letterSpacing: '0.02em'
              }} title={c.campaignName}>
                {c.campaignName || 'Unknown Campaign'}
              </div>

              {/* Tags & Metadata */}
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{
                  padding: '2px 8px', borderRadius: '4px', fontSize: '0.62rem', fontWeight: 800,
                  background: 'rgba(59,130,246,0.12)', color: 'var(--blue-light)', border: '1px solid rgba(59,130,246,0.2)'
                }}>
                  {c.layout || 'No Layout'}
                </span>
                {c.productSegment && c.productSegment !== 'All' && (
                  <span style={{
                    padding: '2px 8px', borderRadius: '4px', fontSize: '0.62rem', fontWeight: 800,
                    background: 'rgba(167,139,250,0.12)', color: 'var(--purple-light)', border: '1px solid rgba(167,139,250,0.2)'
                  }}>
                    {c.productSegment}
                  </span>
                )}
                {formattedDate && (
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, marginLeft: '4px' }}>
                    📅 {formattedDate}
                  </span>
                )}
              </div>
            </div>

            {/* Body: Side-by-Side Comms (60%) vs Metrics (40%) */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1.2fr 0.8fr',
              gap: '20px',
              alignItems: 'start'
            }}>
              {/* Left Side: Comms Template Renderer */}
              <div style={{ minWidth: 0, width: '100%' }}>
                <CampaignCopyRenderer c={c} />
              </div>

              {/* Right Side: Performance Metrics Dashboard */}
              <div style={{
                background: 'rgba(30, 41, 59, 0.25)',
                border: '1px solid rgba(255, 255, 255, 0.05)',
                borderRadius: '10px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                justifyContent: 'center'
              }}>
                {/* Row 1: Delivery status */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '10px' }}>
                  <div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '2px' }}>Sent</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text)' }}>{fmtN(c.sent)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '2px' }}>Delivered</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-dim)' }}>{fmtN(c.delivered)}</div>
                  </div>
                </div>

                {/* Row 2: Performance rates */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '10px' }}>
                  <div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--blue-light)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '2px' }}>CTR</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 900, color: 'var(--blue-light)' }}>{fmtP(ctr)}</div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: '2px' }}>{fmtN(c.clicks)} clicks</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--purple-light)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '2px' }}>CVR</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 900, color: 'var(--purple-light)' }}>{fmtP(cvr)}</div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: '2px' }}>{fmtN(c.orders)} orders</div>
                  </div>
                </div>

                {/* Row 3: Spend & CPO/CPC */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--amber-light)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '2px' }}>Spend</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--amber-light)' }}>{fmtR(c.cost)}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>CPO: <strong style={{ color: 'var(--text)' }}>{cpo > 0 ? fmtR(cpo) : '—'}</strong></div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>CPC: <strong style={{ color: 'var(--text)' }}>{cpc > 0 ? fmtR(cpc) : '—'}</strong></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CampaignMiniTable({ campaigns }) {
  return (
    <div style={{ width: '100%', maxWidth: '100%', overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: 'var(--surface2)' }}>
            <th style={{...thS, textAlign: 'left'}}>Title & Message</th>
            <th style={{...thS, textAlign: 'right', width: '60px'}}>Sent</th>
            <th style={{...thS, textAlign: 'right', width: '60px'}}>CTR</th>
          </tr>
        </thead>
        <tbody>
          {campaigns.map((c, i) => {
             const ctr = c.delivered ? (c.clicks / c.delivered) * 100 : 0;
             return (
              <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{...tdS, maxWidth: '300px'}}>
                  <CampaignCopyRenderer c={c} isMini={true} />
                </td>
                <td style={{...tdS, textAlign: 'right', fontSize: '0.75rem', width: '60px', paddingLeft: '4px', paddingRight: '4px'}}>{fmtN(c.sent)}</td>
                <td style={{...tdS, textAlign: 'right', fontWeight: 700, fontSize: '0.75rem', color: 'var(--blue-light)', width: '60px', paddingLeft: '4px', paddingRight: '4px'}}>{fmtP(ctr)}</td>
              </tr>
             );
          })}
        </tbody>
      </table>
    </div>
  );
}

const CommsCrossTable = React.memo(({ targetData, baseData, startDate, endDate, selectedWeek, commsMap, primaryKey, secondaryKey, primaryLabel, secondaryLabel }) => {
  const tableRef = React.useRef(null);
  const [compareMonthIdx, setCompareMonthIdx] = useState(1);
  const [showValues, setShowValues] = useState(false);
  const [activeLayoutTab, setActiveLayoutTab] = useState('All');
  
  // Custom Comparison Range State
  const [compareMode, setCompareMode] = useState('preset'); // 'preset' or 'custom'
  const [compareStartDate, setCompareStartDate] = useState(null);
  const [compareEndDate, setCompareEndDate] = useState(null);

  // Sync custom comparison dates when preset or active ranges change
  React.useEffect(() => {
    if (startDate && endDate) {
      const sC = new Date(startDate); sC.setMonth(sC.getMonth() - compareMonthIdx);
      const eC = new Date(endDate); eC.setMonth(eC.getMonth() - compareMonthIdx);
      setCompareStartDate(sC);
      setCompareEndDate(eC);
    }
  }, [startDate, endDate, compareMonthIdx]);

  const compareData = useMemo(() => {
    if (!startDate || !endDate) return [];
    
    let sC, eC;
    if (compareMode === 'preset') {
      sC = new Date(startDate); sC.setMonth(sC.getMonth() - compareMonthIdx);
      eC = new Date(endDate); eC.setMonth(eC.getMonth() - compareMonthIdx);
    } else {
      sC = compareStartDate || new Date(startDate);
      eC = compareEndDate || new Date(endDate);
    }
    
    const startMs = startOfDay(sC).getTime();
    const endMs = endOfDay(eC).getTime();
    let data = baseData.filter(d => d.dateMs >= startMs && d.dateMs <= endMs);
    
    if (selectedWeek !== 'All') {
      data = data.filter(d => d.week === parseInt(selectedWeek, 10));
    }
    
    return data.map(d => {
      const comms = commsMap.get(d.campaign_id) || {};
      return {
        ...d,
        layout: (d.layout && d.layout !== 'Unknown') ? d.layout : (comms.layout || 'Unknown'),
      };
    });
  }, [baseData, startDate, endDate, selectedWeek, commsMap, compareMonthIdx, compareMode, compareStartDate, compareEndDate]);

  const groups = useMemo(() => {
    const map = {};
    [...targetData, ...compareData].forEach(d => {
      const p = d[primaryKey] || 'Unknown';
      const s = d[secondaryKey] || 'Unknown';
      if (!map[p]) map[p] = {};
      if (!map[p][s]) map[p][s] = { targetRows: [], compareRows: [] };
    });
    
    targetData.forEach(d => {
      const p = d[primaryKey] || 'Unknown';
      const s = d[secondaryKey] || 'Unknown';
      map[p][s].targetRows.push(d);
    });
    
    compareData.forEach(d => {
      const p = d[primaryKey] || 'Unknown';
      const s = d[secondaryKey] || 'Unknown';
      map[p][s].compareRows.push(d);
    });

    const res = Object.entries(map).map(([pKey, sMap]) => {
      const subItems = Object.entries(sMap).map(([sKey, data]) => {
        return {
          label: sKey,
          t: calcMetrics(data.targetRows),
          c: calcMetrics(data.compareRows)
        };
      });
      subItems.sort((a, b) => b.t.ctr - a.t.ctr);
      return { label: pKey, subItems };
    });
    res.sort((a, b) => a.label.localeCompare(b.label));
    return res;
  }, [targetData, compareData, primaryKey, secondaryKey]);

  // Extract unique layouts from data for chart tabs
  const uniqueLayouts = useMemo(() => {
    const set = new Set();
    groups.forEach(g => {
      g.subItems.forEach(s => {
        if (s.label) set.add(s.label);
      });
    });
    return ['All', ...Array.from(set).sort()];
  }, [groups]);

  const compareLabelText = useMemo(() => {
    if (compareMode === 'preset') return `${compareMonthIdx}M Ago`;
    if (!compareStartDate || !compareEndDate) return 'Compare';
    return `${compareStartDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} - ${compareEndDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`;
  }, [compareMode, compareMonthIdx, compareStartDate, compareEndDate]);

  const C = [
    { key: 'campCount', label: 'CAMPS', fmt: fmtN, isReverse: false },
    { key: 'sent', label: 'SENT', fmt: fmtN, isReverse: false },
    { key: 'delivered', label: 'DELIVERED', fmt: fmtN, isReverse: false },
    { key: 'clicks', label: 'CLICKS', fmt: fmtN, isReverse: false },
    { key: 'orders', label: 'ORDERS', fmt: fmtN, isReverse: false },
    { key: 'ctr', label: 'CTR', fmt: fmtP, isReverse: false },
    { key: 'cr', label: 'CR', fmt: fmtP, isReverse: false }
  ];

  const crossTdS = { ...tdS, padding: '8px 12px' };

  // Filtered chart data based on active layout tab
  const chartData = React.useMemo(() => {
    const arr = [];
    groups.forEach(g => {
      g.subItems.forEach(s => {
        if (activeLayoutTab === 'All' || s.label === activeLayoutTab) {
          arr.push({
            name: activeLayoutTab === 'All' ? `${g.label} × ${s.label}` : g.label,
            Target: s.t.ctr ?? 0,
            Compare: s.c.ctr ?? 0
          });
        }
      });
    });
    return arr.sort((a,b) => b.Target - a.Target).slice(0, 15);
  }, [groups, activeLayoutTab]);

  // Must come after every hook above (an early return before a hook crashes React
  // when the selection changes from "has data" to "no data")
  if (!groups.length) return null;

  return (
    <div style={{ position: 'relative', marginTop: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase' }}>COMPARE:</span>
          {[1, 2, 3, 4].map(m => (
            <button
              key={m}
              onClick={() => { setCompareMode('preset'); setCompareMonthIdx(m); }}
              style={{
                background: compareMode === 'preset' && compareMonthIdx === m ? 'var(--blue-main)' : 'rgba(15,23,42,0.6)',
                color: compareMode === 'preset' && compareMonthIdx === m ? '#fff' : 'var(--text-dim)',
                border: compareMode === 'preset' && compareMonthIdx === m ? '1px solid var(--blue-main)' : '1px solid var(--border)',
                padding: '4px 10px',
                borderRadius: '6px',
                fontSize: '0.7rem',
                fontWeight: 800,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {m}M Ago
            </button>
          ))}
          <button
            onClick={() => setCompareMode('custom')}
            style={{
              background: compareMode === 'custom' ? 'var(--blue-main)' : 'rgba(15,23,42,0.6)',
              color: compareMode === 'custom' ? '#fff' : 'var(--text-dim)',
              border: compareMode === 'custom' ? '1px solid var(--blue-main)' : '1px solid var(--border)',
              padding: '4px 10px',
              borderRadius: '6px',
              fontSize: '0.7rem',
              fontWeight: 800,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            Custom Range
          </button>
          
          {compareMode === 'custom' && (
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginLeft: '4px', background: 'rgba(15,23,42,0.4)', padding: '2px 8px', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <DatePicker
                selected={compareStartDate}
                onChange={d => setCompareStartDate(d)}
                dateFormat="dd MMM yy"
                portalId="portal-root"
                customInput={<input className="date-input" style={{ width: '75px', padding: '2px 4px', borderRadius: '4px', background: 'var(--bg2)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.68rem', textAlign: 'center' }} />}
              />
              <span style={{ color: 'var(--text-dim)', fontSize: '0.65rem' }}>to</span>
              <DatePicker
                selected={compareEndDate}
                onChange={d => setCompareEndDate(d)}
                dateFormat="dd MMM yy"
                portalId="portal-root"
                customInput={<input className="date-input" style={{ width: '75px', padding: '2px 4px', borderRadius: '4px', background: 'var(--bg2)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.68rem', textAlign: 'center' }} />}
              />
            </div>
          )}

          <div style={{ width: '1px', height: '16px', background: 'var(--border)', margin: '0 4px' }} />
          <button
            onClick={() => setShowValues(p => !p)}
            style={{
              background: showValues ? 'rgba(59,130,246,0.1)' : 'rgba(15,23,42,0.6)',
              color: showValues ? 'var(--blue-light)' : 'var(--text-dim)',
              border: showValues ? '1px solid var(--blue-main)' : '1px solid var(--border)',
              padding: '4px 10px',
              borderRadius: '6px',
              fontSize: '0.7rem',
              fontWeight: 800,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            SHOW VALUES
          </button>
        </div>
        <ExportControls targetRef={tableRef} title={`Comms-${primaryLabel}x${secondaryLabel}`} />
      </div>

      {/* Chart Layout Filtering Tabs */}
      <div style={{ display: 'flex', gap: '6px', marginBottom: '12px', flexWrap: 'wrap', alignItems: 'center', background: 'rgba(15,23,42,0.2)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
        <span style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Filter Chart Layout:</span>
        {uniqueLayouts.map(lay => (
          <button
            key={lay}
            onClick={() => setActiveLayoutTab(lay)}
            style={{
              background: activeLayoutTab === lay ? 'rgba(59, 130, 246, 0.18)' : 'rgba(15,23,42,0.4)',
              color: activeLayoutTab === lay ? 'var(--blue-light)' : 'var(--text-dim)',
              border: activeLayoutTab === lay ? '1px solid rgba(59, 130, 246, 0.4)' : '1px solid var(--border)',
              padding: '3px 10px',
              borderRadius: '20px',
              fontSize: '0.68rem',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            {lay}
          </button>
        ))}
      </div>

      <div ref={tableRef} style={{ width: '100%', maxWidth: '100%', overflowX: 'auto', maxHeight: '500px', background: 'var(--bg2)', borderRadius: '8px', border: '1px solid var(--border)' }}>
        <CTRBarChart data={chartData} compareLabel={compareLabelText} />
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.72rem' }}>
          <thead style={{ position: 'sticky', top: 0, background: 'var(--bg2)', zIndex: 10 }}>
            <tr style={{ borderBottom: '2px solid var(--border)' }}>
              <th style={{...thS, textAlign: 'left', width: '150px'}}>{primaryLabel}</th>
              <th style={{...thS, textAlign: 'left', width: '150px'}}>{secondaryLabel}</th>
              {C.map(c => <th key={c.key} style={{...thS, textAlign: 'center'}}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <React.Fragment key={g.label}>
                {g.subItems.map((sub, j) => (
                  <tr key={`${g.label}-${sub.label}`} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                    {j === 0 ? (
                      <td rowSpan={g.subItems.length} style={{...crossTdS, textAlign: 'left', fontWeight: 900, color: 'var(--amber-light)', verticalAlign: 'top', borderRight: '1px solid var(--border)', background: 'var(--bg2)'}}>
                        {g.label}
                      </td>
                    ) : null}
                    <td style={{...crossTdS, textAlign: 'left', fontWeight: 700, color: 'var(--blue-light)'}}>{sub.label}</td>
                    {C.map(c => {
                      const tv = sub.t[c.key] ?? 0;
                      const cv = sub.c[c.key] ?? 0;
                      const d = tv - cv;
                      const pct = cv !== 0 ? (d / Math.abs(cv)) * 100 : (tv > 0 ? 100 : 0);
                      const isFlat = Math.abs(d) < 0.001;
                      const isGood = isFlat ? null : c.isReverse ? d < 0 : d > 0;
                      
                      let deltaBg = 'rgba(255,255,255,0.03)';
                      let deltaBorder = '1px solid rgba(255,255,255,0.06)';
                      let deltaText = 'var(--text-dim)';
                      
                      if (!isFlat) {
                        if (isGood) {
                          deltaBg = 'rgba(16, 185, 129, 0.12)';
                          deltaText = '#34d399';
                          deltaBorder = '1px solid rgba(16, 185, 129, 0.2)';
                        } else {
                          deltaBg = 'rgba(239, 68, 68, 0.12)';
                          deltaText = '#f87171';
                          deltaBorder = '1px solid rgba(239, 68, 68, 0.2)';
                        }
                      }

                      return (
                        <td key={c.key} style={{...crossTdS, textAlign: 'center'}}>
                          <div style={{ fontWeight: 800, color: 'var(--text)' }}>{c.fmt(tv)}</div>
                          <div style={{ fontSize: '0.62rem', marginTop: '4px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                            {showValues && !isFlat && <span style={{ color: 'var(--amber-light)', fontSize: '0.62rem' }}>{c.fmt(cv)}</span>}
                            <span style={{
                              display: 'inline-block',
                              padding: '1px 6px',
                              borderRadius: '4px',
                              fontSize: '0.62rem',
                              fontWeight: 700,
                              background: deltaBg,
                              color: deltaText,
                              border: deltaBorder
                            }}>
                              {isFlat ? '—' : `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`}
                            </span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});

const SegmentCommsPerformance = React.memo(({ campaigns }) => {
  const [localSeg, setLocalSeg] = useState('combinedSegment');
  const [selectedSegVals, setSelectedSegVals] = useState([]);

  const uniqueSegVals = useMemo(() => {
    const vals = new Set();
    campaigns.forEach(c => {
      if (localSeg === 'anySeg') {
        if (c.seg1 && c.seg1 !== 'Unknown' && c.seg1 !== '') vals.add(c.seg1);
        if (c.seg2 && c.seg2 !== 'Unknown' && c.seg2 !== '') vals.add(c.seg2);
        if (c.seg3 && c.seg3 !== 'Unknown' && c.seg3 !== '') vals.add(c.seg3);
        if (c.seg4 && c.seg4 !== 'Unknown' && c.seg4 !== '') vals.add(c.seg4);
      } else {
        let key = 'Unknown';
        if (localSeg === 'combinedSegment') key = c.combinedSegment;
        else if (localSeg === 'seg1') key = c.seg1;
        else if (localSeg === 'seg2') key = c.seg2;
        else if (localSeg === 'seg3') key = c.seg3;
        else if (localSeg === 'seg4') key = c.seg4;
        if (key) vals.add(key);
      }
    });
    return Array.from(vals).sort().filter(v => v !== 'Unknown');
  }, [campaigns, localSeg]);

  const segAgg = useMemo(() => {
    const map = {};
    campaigns.forEach(c => {
      if (localSeg === 'anySeg') {
        const activeSegs = new Set();
        if (c.seg1 && c.seg1 !== 'Unknown' && c.seg1 !== '') activeSegs.add(c.seg1);
        if (c.seg2 && c.seg2 !== 'Unknown' && c.seg2 !== '') activeSegs.add(c.seg2);
        if (c.seg3 && c.seg3 !== 'Unknown' && c.seg3 !== '') activeSegs.add(c.seg3);
        if (c.seg4 && c.seg4 !== 'Unknown' && c.seg4 !== '') activeSegs.add(c.seg4);

        activeSegs.forEach(key => {
          if (selectedSegVals.length > 0 && !selectedSegVals.includes(key)) return;
          if (!map[key]) map[key] = [];
          map[key].push(c);
        });
      } else {
        let key = 'Unknown';
        if (localSeg === 'combinedSegment') key = c.combinedSegment;
        else if (localSeg === 'seg1') key = c.seg1;
        else if (localSeg === 'seg2') key = c.seg2;
        else if (localSeg === 'seg3') key = c.seg3;
        else if (localSeg === 'seg4') key = c.seg4;

        if (!key) key = 'Unknown';

        if (selectedSegVals.length > 0 && !selectedSegVals.includes(key)) return;

        if (!map[key]) map[key] = [];
        map[key].push(c);
      }
    });

    const res = Object.entries(map).map(([segValue, rows]) => {
      rows.sort((a, b) => {
        const ctrA = a.delivered ? (a.clicks / a.delivered) * 100 : 0;
        const ctrB = b.delivered ? (b.clicks / b.delivered) * 100 : 0;
        return ctrB - ctrA;
      });
      return {
        segment: segValue,
        top: rows.slice(0, 10),
        bottom: rows.slice().reverse().slice(0, 10)
      };
    });
    res.sort((a, b) => b.top.length - a.top.length);
    return res;
  }, [campaigns, localSeg, selectedSegVals]);

  const tableRef = React.useRef(null);
  const toOpt = v => ({ value: v, label: v });

  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="section-card" style={{ marginTop: '24px' }}>
      <div 
        onClick={() => setIsOpen(p => !p)}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', userSelect: 'none' }}
      >
        <div>
          <h2 className="section-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            Best & Worst Comms By Segment
          </h2>
          <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px', marginBottom: isOpen ? '16px' : 0 }}>
            Explore top/bottom copies by specific audience segments using overall filters
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 700 }}>
            {isOpen ? 'Click to Hide' : 'Click to Expand'}
            {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </div>
        </div>
      </div>
      
      {isOpen && (
        <div style={{ marginTop: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '16px', borderBottom: '1px solid var(--border)', paddingBottom: '16px' }}>
            <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
               <div style={{ display: 'flex', flexDirection: 'column', width: '150px' }}>
                  <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '4px' }}>Segment Key</span>
                  <Sel 
                    options={[
                      {value: 'combinedSegment', label: 'Combined Seg'},
                      {value: 'seg1', label: 'Seg 1'},
                      {value: 'seg2', label: 'Seg 2'},
                      {value: 'seg3', label: 'Seg 3'},
                      {value: 'seg4', label: 'Seg 4'},
                      {value: 'anySeg', label: 'Any Seg (1-4)'}
                    ]}
                    value={{value: localSeg, label: localSeg === 'anySeg' ? 'Any Seg (1-4)' : localSeg === 'combinedSegment' ? 'Combined Seg' : localSeg.replace('seg', 'Seg ')}}
                    onChange={o => { setLocalSeg(o.value); setSelectedSegVals([]); }}
                    isClearable={false}
                  />
               </div>

               <div style={{ display: 'flex', flexDirection: 'column', width: '280px' }}>
                  <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '4px' }}>Segment Value</span>
                  <Sel 
                    options={uniqueSegVals.map(toOpt)} 
                    value={selectedSegVals.map(toOpt)} 
                    onChange={opts => setSelectedSegVals(opts ? opts.map(o => o.value) : [])} 
                    placeholder="All (Multi-select)..."
                    isMulti
                    isClearable
                  />
               </div>
               
               <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '38px' }}>
                 <ExportControls targetRef={tableRef} title={`BestWorstComms-${localSeg}-${selectedSegVals.join('_') || 'All'}`} />
               </div>
            </div>
          </div>
          
          {segAgg.length === 0 ? (
            <p style={{ padding: '32px', textAlign: 'center', color: 'var(--text-dim)' }}>No campaigns match these filters.</p>
          ) : (
            <div ref={tableRef}>
                {segAgg.map(s => {
                   if (!s.top.length) return null;
                   return (
                     <div key={s.segment} style={{ marginBottom: '24px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                          <div>
                            <div style={{ padding: '10px 16px', background: 'rgba(16,185,129,0.1)', color: '#34d399', fontSize: '0.8rem', fontWeight: 800, border: '1px solid var(--border)', borderRadius: '8px 8px 0 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span>🏆 TOP 10 PERFORMING COPIES (CTR) — {s.segment}</span>
                            </div>
                            <PremiumCampaignTable campaigns={s.top} type="top" />
                          </div>
                          <div>
                            <div style={{ padding: '10px 16px', background: 'rgba(239,68,68,0.1)', color: '#f87171', fontSize: '0.8rem', fontWeight: 800, border: '1px solid var(--border)', borderRadius: '8px 8px 0 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span>⚠️ BOTTOM 10 PERFORMING COPIES (CTR) — {s.segment}</span>
                            </div>
                            <PremiumCampaignTable campaigns={s.bottom} type="bottom" />
                          </div>
                        </div>
                     </div>
                   );
                })}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

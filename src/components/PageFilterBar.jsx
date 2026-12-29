import React from 'react';
import Select from 'react-select';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { CalendarDays, GitCompare, Download, ChevronDown, ChevronUp, SlidersHorizontal, RotateCcw } from 'lucide-react';

const COMPARE_OPTS = ['Yesterday', 'Last Week (AVG)', 'Last Month (AVG)', 'YTD (AVG)', 'M1', 'M2'];

export const mkSel = () => ({
  control: (b, s) => ({ ...b, background: 'var(--surface2)', borderColor: s.isFocused ? 'var(--blue)' : 'var(--border2)', borderRadius: '7px', boxShadow: 'none', color: 'var(--text)', minHeight: '32px', fontSize: '0.79rem', fontFamily: 'Montserrat, sans-serif', '&:hover': { borderColor: 'var(--blue)' } }),
  menu: b => ({ ...b, background: 'var(--bg2)', border: '1px solid var(--border2)', borderRadius: '10px', zIndex: 9999, fontFamily: 'Montserrat, sans-serif' }),
  menuPortal: b => ({ ...b, zIndex: 99999 }),
  menuList: b => ({ ...b, padding: '4px' }),
  option: (b, s) => ({ ...b, background: s.isSelected ? 'var(--blue)' : s.isFocused ? 'var(--blue-dim)' : 'transparent', color: 'var(--text)', fontSize: '0.78rem', borderRadius: '5px', cursor: 'pointer', fontFamily: 'Montserrat, sans-serif' }),
  singleValue: b => ({ ...b, color: 'var(--text)', fontFamily: 'Montserrat, sans-serif' }),
  multiValue: b => ({ ...b, background: 'var(--blue-dim)', borderRadius: '4px' }),
  multiValueLabel: b => ({ ...b, color: 'var(--text)', fontSize: '0.74rem', fontFamily: 'Montserrat, sans-serif' }),
  multiValueRemove: b => ({ ...b, color: 'var(--blue-light)', '&:hover': { background: 'rgba(239,68,68,0.25)', color: 'var(--red-light)' } }),
  placeholder: b => ({ ...b, color: 'var(--text-dim)', fontFamily: 'Montserrat, sans-serif', fontSize: '0.77rem' }),
  input: b => ({ ...b, color: 'var(--text)', fontFamily: 'Montserrat, sans-serif' }),
  indicatorSeparator: () => ({ display: 'none' }),
  clearIndicator: b => ({ ...b, color: 'var(--text-dim)', padding: '0 3px' }),
  dropdownIndicator: b => ({ ...b, color: 'var(--text-dim)', padding: '0 5px' }),
  valueContainer: b => ({ ...b, padding: '1px 7px', flexWrap: 'wrap', maxHeight: '64px', overflowY: 'auto' }),
});

export const Sel = ({ options, value, onChange, placeholder, isMulti = false, isClearable = true }) => (
  <Select 
    options={options} 
    value={value} 
    onChange={onChange} 
    placeholder={placeholder}
    isMulti={isMulti} 
    isClearable={isClearable} 
    styles={mkSel()} 
    menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
  />
);

const toOpt = v => ({ value: v, label: v });

// Human-readable labels for campaign types
const CAMPAIGN_TYPE_LABELS = {
  CO: 'Onetime (CO)',
  CR: 'Recurring (CR)',
  CS: 'Sale (CS)',
};
const toCampTypeOpt = v => ({ value: v, label: CAMPAIGN_TYPE_LABELS[v] || v });

const dpStyle = {
  background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '7px', color: '#fff', padding: '4px 9px',
  fontSize: '0.79rem', fontFamily: 'Montserrat, sans-serif',
  width: '115px', outline: 'none', cursor: 'pointer',
};

function FilterLabel({ children }) {
  return <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>{children}</div>;
}

function FGroup({ label, children, minW = '130px', style = {} }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: minW, ...style }}>
      <FilterLabel>{label}</FilterLabel>
      {children}
    </div>
  );
}

export function PageFilterBar({
  filters, // from usePageFilters
  show = {}, // { product, campaignType, channel, audience, marketingType, experimental, pushCost, waTemplate, segment }
}) {
  const {
    product, setProduct,
    channelFilter, setChannelFilter, audienceFilter, setAudienceFilter,
    campaignTypeFilter, setCampaignTypeFilter,
    marketingTypeFilter, setMarketingTypeFilter,
    experimentalFilter, setExperimentalFilter,
    globalSegKey, setGlobalSegKey, globalSegVals, setGlobalSegVals, uniqueGlobalSegVals,
    compareMode, setCompareMode,
    pushCostFilter, setPushCostFilter, waTemplateFilter, setWaTemplateFilter,
    idQuery, setIdQuery,
    targetDate, setCustomTargetDate, compareDate, setCustomCompareDate,
    allDates,
    uniqueProducts,
    uniqueChannels, uniqueAudiences, uniqueCampaignTypes = [], uniqueMarketingTypes = [],
    filteredData,
    resetFilters
  } = filters;

  const [showAdditional, setShowAdditional] = React.useState(false);

  const modeLbl = {
    'Yesterday': 'Yesterday',
    'Last Week (AVG)': '7-Day Avg',
    'Last Month (AVG)': '30-Day Avg',
    'YTD (AVG)': 'YTD Avg',
    'M1': 'Same Day Last Month',
    'M2': 'Same Day 2 Months Ago'
  };

  const handleExportCSV = () => {
    if (!filteredData || filteredData.length === 0) {
      alert("No data available to export.");
      return;
    }
    
    // Extract key fields (ignoring raw campaign objects/sub-arrays)
    const sample = filteredData[0];
    const headers = Object.keys(sample).filter(k => {
      const type = typeof sample[k];
      return type === 'string' || type === 'number' || type === 'boolean' || sample[k] instanceof Date;
    });

    const csvContent = [];
    csvContent.push(headers.join(','));

    filteredData.forEach(row => {
      const line = headers.map(h => {
        let val = row[h];
        if (val instanceof Date) {
          return `"${val.toISOString().split('T')[0]}"`;
        }
        if (val === null || val === undefined) {
          return '""';
        }
        return `"${String(val).replace(/"/g, '""')}"`;
      });
      csvContent.push(line.join(','));
    });

    const blob = new Blob([csvContent.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `filtered_raw_data_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: '14px',
      background: 'rgba(13,18,32,0.85)', border: '1px solid var(--border)',
      borderRadius: '16px', padding: '16px 20px', marginBottom: '22px',
      boxShadow: '0 8px 30px rgba(0,0,0,0.2)'
    }}>
      
      {/* SECTION 1: MAJOR FILTERS & DATE SELECTORS */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end' }}>
        
        {show.product !== false && (
          <FGroup label="Product Line" minW="150px">
            <Sel options={uniqueProducts.map(toOpt)} value={product.map(toOpt)}
              onChange={opts => setProduct(opts ? opts.map(o => o.value) : [])}
              placeholder="All products..." isMulti />
          </FGroup>
        )}

        {show.campaignType !== false && (
          <FGroup label={show.campaignTypeLabel || "Campaign Type"} minW="170px">
            <Sel options={uniqueCampaignTypes.map(toCampTypeOpt)} value={campaignTypeFilter.map(toCampTypeOpt)}
              onChange={opts => setCampaignTypeFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All types..." isMulti />
          </FGroup>
        )}

        {show.channel !== false && (
          <FGroup label="Channel" minW="150px">
            <Sel options={uniqueChannels.map(toOpt)} value={channelFilter.map(toOpt)}
              onChange={opts => setChannelFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All channels..." isMulti />
          </FGroup>
        )}

        {show.audience && (
          <FGroup label="Audience" minW="150px">
            <Sel options={uniqueAudiences.map(toOpt)} value={audienceFilter.map(toOpt)}
              onChange={opts => setAudienceFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All audiences..." isMulti />
          </FGroup>
        )}

        {show.marketingType !== false && uniqueMarketingTypes.length > 0 && setMarketingTypeFilter && (
          <FGroup label="Mktg Type" minW="130px">
            <Sel options={uniqueMarketingTypes.map(toOpt)} value={(marketingTypeFilter || []).map(toOpt)}
              onChange={opts => setMarketingTypeFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All types..." isMulti />
          </FGroup>
        )}

        {show.experimental !== false && (
          <FGroup label="Experimental" minW="110px">
            <Sel options={['All', 'Yes', 'No'].map(toOpt)} 
              value={['All', 'Yes', 'No'].map(toOpt).find(o => o.value === (experimentalFilter || 'All'))}
              onChange={o => setExperimentalFilter(o?.value || 'All')} isClearable={false} placeholder="" />
          </FGroup>
        )}

        {/* Date / Comparison Selector (Visible only when date controls enabled) */}
        {(() => {
          const showTarget = show.targetDate !== false && show.dates !== false;
          const showMode = show.compareMode === true || (show.compareMode !== false && show.dates !== false && show.targetDate !== false);
          const showCompDate = show.compareDate === true || (show.compareDate !== false && show.dates !== false && show.targetDate !== false);
          const hasAnyDate = showTarget || showMode || showCompDate;

          if (!hasAnyDate) return null;

          return (
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', marginLeft: 'auto', borderLeft: '1px solid rgba(255,255,255,0.08)', paddingLeft: '16px' }}>
              {showTarget && (
                <FGroup label="Target Date" minW="130px">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} className="dp-wrapper">
                    <CalendarDays size={14} color="var(--blue-light)" />
                    <DatePicker selected={targetDate} onChange={d => setCustomTargetDate(d)}
                      dateFormat="dd MMM yyyy" customInput={<input style={dpStyle} />}
                      includeDates={allDates && allDates.length > 0 ? allDates : undefined} placeholderText="Auto"
                      popperPlacement="bottom-end" portalId="portal-root"
                    />
                  </div>
                </FGroup>
              )}
              
              {showMode && (
                <FGroup label="Compare Mode" minW="140px">
                  <Sel options={COMPARE_OPTS.map(toOpt)} value={COMPARE_OPTS.map(toOpt).find(o => o.value === compareMode)}
                    onChange={o => setCompareMode(o?.value || 'Yesterday')} isClearable={false} placeholder="" />
                </FGroup>
              )}
              
              {showCompDate && compareMode !== 'YTD' && compareMode !== 'YTD (AVG)' && compareMode !== 'Last Week (AVG)' && compareMode !== 'Last Month (AVG)' && (
                <FGroup label={modeLbl[compareMode] || 'Compare Date'} minW="130px">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} className="dp-wrapper">
                    <GitCompare size={14} color="var(--purple-light)" />
                    <DatePicker selected={compareDate} onChange={d => setCustomCompareDate(d)}
                      dateFormat="dd MMM yyyy" customInput={<input style={{ ...dpStyle, borderColor: 'rgba(139,92,246,0.3)' }} />}
                      includeDates={allDates && allDates.length > 0 ? allDates : undefined} placeholderText="Auto"
                      popperPlacement="bottom-end" portalId="portal-root"
                    />
                  </div>
                </FGroup>
              )}
            </div>
          );
        })()}
      </div>

      {/* SECTION 2: ACCORDION TOGGLE, EXPORT CSV, AND RESET FILTERS BUTTONS */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '10px', flexWrap: 'wrap' }}>
        
        <button 
          onClick={() => setShowAdditional(prev => !prev)} 
          style={{
            display: 'flex', alignItems: 'center', gap: '6px',
            padding: '6px 12px', fontSize: '0.74rem', fontWeight: 700,
            borderRadius: '8px', border: '1px solid var(--border)',
            background: showAdditional ? 'rgba(59,130,246,0.12)' : 'var(--surface2)',
            color: showAdditional ? 'var(--blue-light)' : 'var(--text-secondary)',
            cursor: 'pointer', transition: 'all 0.2s', outline: 'none'
          }}
        >
          <SlidersHorizontal size={13} />
          <span>{showAdditional ? 'Hide Additional Filters' : 'Show Additional Filters'}</span>
          {showAdditional ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>

        <button 
          onClick={handleExportCSV} 
          style={{
            display: 'flex', alignItems: 'center', gap: '6px',
            padding: '6px 12px', fontSize: '0.74rem', fontWeight: 700,
            borderRadius: '8px', border: '1px solid rgba(16,185,129,0.3)',
            background: 'rgba(16,185,129,0.08)', color: 'var(--emerald-light)',
            cursor: 'pointer', transition: 'all 0.2s', outline: 'none'
          }}
          title="Export currently filtered raw data rows as CSV file"
        >
          <Download size={13} />
          <span>Export Filtered CSV</span>
        </button>

        <button 
          onClick={resetFilters} 
          style={{
            display: 'flex', alignItems: 'center', gap: '6px',
            padding: '6px 12px', fontSize: '0.74rem', fontWeight: 700,
            borderRadius: '8px', border: '1px solid rgba(244,63,94,0.2)',
            background: 'rgba(244,63,94,0.04)', color: 'var(--rose-light)',
            cursor: 'pointer', transition: 'all 0.2s', outline: 'none',
            marginLeft: 'auto'
          }}
          title="Reset all filters to default settings"
        >
          <RotateCcw size={13} />
          <span>Reset Filters</span>
        </button>
      </div>

      {/* SECTION 3: COLLAPSIBLE ADDITIONAL FILTERS */}
      {showAdditional && (
        <div style={{
          display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end',
          background: 'rgba(255,255,255,0.01)', border: '1px dashed rgba(255,255,255,0.06)',
          borderRadius: '10px', padding: '12px 14px', marginTop: '4px'
        }}>
          {show.pushCost !== false && (
            <FGroup label="Push Cost" minW="110px">
              <Sel options={['Default', '0'].map(toOpt)} 
                value={['Default', '0'].map(toOpt).find(o => o.value === (pushCostFilter || 'Default'))}
                onChange={o => setPushCostFilter(o?.value || 'Default')} isClearable={false} placeholder="" />
            </FGroup>
          )}

          {show.waTemplate !== false && (
            <FGroup label="WA Template" minW="120px">
              <Sel options={['All', 'Utility', 'Marketing'].map(toOpt)} 
                value={['All', 'Utility', 'Marketing'].map(toOpt).find(o => o.value === (waTemplateFilter || 'All'))}
                onChange={o => setWaTemplateFilter(o?.value || 'All')} isClearable={false} placeholder="" />
            </FGroup>
          )}

          {(show.segment !== false || show.combinedSeg !== false || show.seg1234) && (
            <>
              <FGroup label="Segment Key" minW="150px">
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
              </FGroup>

              <FGroup label="Segment Value" minW="260px">
                <Sel 
                  options={uniqueGlobalSegVals.map(toOpt)} 
                  value={globalSegVals.map(toOpt)} 
                  onChange={opts => setGlobalSegVals(opts ? opts.map(o => o.value) : [])} 
                  placeholder="All (Multi-select)..."
                  isMulti
                  isClearable
                />
              </FGroup>
            </>
          )}

          {show.ageGroup !== false && filters.uniqueAgeGroups && (
            <FGroup label="Age Group" minW="120px">
              <Sel options={filters.uniqueAgeGroups.map(toOpt)} value={filters.ageGroupFilter.map(toOpt)}
                onChange={opts => filters.setAgeGroupFilter(opts ? opts.map(o => o.value) : [])}
                placeholder="All ages..." isMulti />
            </FGroup>
          )}

          {show.location !== false && filters.uniqueLocations && (
            <FGroup label="Location" minW="130px">
              <Sel options={filters.uniqueLocations.map(toOpt)} value={filters.locationFilter.map(toOpt)}
                onChange={opts => filters.setLocationFilter(opts ? opts.map(o => o.value) : [])}
                placeholder="All locations..." isMulti />
            </FGroup>
          )}

          {/* ID Fetch filter (Expandable Text Input Area) */}
          <FGroup label="ID Fetch (Paste List)" minW="260px" style={{ flex: '1 1 240px' }}>
            <textarea
              value={idQuery || ''}
              onChange={e => setIdQuery(e.target.value)}
              placeholder="Paste Campaign/Journey IDs (comma or newline separated)..."
              style={{
                background: 'var(--surface2)',
                border: '1px solid var(--border2)',
                borderRadius: '7px',
                color: 'var(--text)',
                padding: '5px 9px',
                fontSize: '0.79rem',
                fontFamily: 'Montserrat, sans-serif',
                width: '100%',
                height: '32px',
                resize: 'none',
                outline: 'none',
                transition: 'border-color 0.2s',
              }}
              onFocus={e => { e.target.style.borderColor = 'var(--blue)'; e.target.style.height = '60px'; }}
              onBlur={e => { e.target.style.borderColor = 'var(--border2)'; e.target.style.height = '32px'; }}
            />
          </FGroup>
        </div>
      )}
    </div>
  );
}

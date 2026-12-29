import { useState, useMemo, useRef, useCallback } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { startOfDay, subDays, format } from 'date-fns';
import {
  CalendarDays, Clock, CalendarRange, BarChart3, SlidersHorizontal, Download, RotateCcw, ChevronDown, ChevronUp,
  TrendingUp
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';
import { ExportControls } from './ExportControls';
import { Sel } from './PageFilterBar';
import { useJourneyData } from '../hooks/useJourneyData';

const toOpt = v => ({ value: v, label: v });

const fmtCurr = v => {
  if (v === null || v === undefined || isNaN(v) || v === 0) return '—';
  return `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const thStyle = {
  padding: '8px 10px',
  fontSize: '0.68rem',
  color: 'var(--text-dim)',
  background: 'rgba(10,15,28,0.95)',
  fontWeight: 800,
  whiteSpace: 'nowrap',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  borderBottom: '2px solid var(--border)'
};

const tdStyle = {
  padding: '8px 10px',
  fontSize: '0.74rem',
  whiteSpace: 'nowrap',
  borderBottom: '1px solid var(--border)'
};

const dpInputStyle = {
  background: 'rgba(10,15,28,0.95)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '7px',
  color: '#fff',
  padding: '4px 9px',
  fontSize: '0.78rem',
  fontFamily: 'Montserrat, sans-serif',
  width: '120px',
  outline: 'none',
  cursor: 'pointer',
};

const channelsList = ['PUSH', 'WHATSAPP', 'SMS', 'EMAIL', 'RCS'];
const channelLabels = {
  'PUSH': 'Push',
  'WHATSAPP': 'WA',
  'SMS': 'SMS',
  'EMAIL': 'Email',
  'RCS': 'RCS'
};

const channelColors = {
  'PUSH': '#60a5fa',      // Blue
  'WHATSAPP': '#34d399',  // Green
  'SMS': '#a78bfa',       // Purple
  'EMAIL': '#f43f5e',     // Rose/Red
  'RCS': '#fbbf24'        // Amber
};

const toChannelOpt = v => ({ value: v, label: channelLabels[v] || v });

const campaignTypeLabels = {
  'CO': 'Onetime (CO)',
  'CR': 'Recurring (CR)',
  'CS': 'Sale (CS)',
};
const toCampaignTypeOpt = v => ({ value: v, label: campaignTypeLabels[v] || v });

export function CpoTrendsPage({ rawData: crmRawDataRaw }) {
  const crmRawData = useMemo(() => {
    return (crmRawDataRaw || []).map(r => {
      let ch = (r.channel || '').toUpperCase();
      const rawChannel = r.rawChannel || r.channel; // KEEP ORIGINAL CHANNEL E.G. W0, PNS, PS
      if (ch === 'PNS' || ch === 'PS') ch = 'PUSH';
      else if (ch === 'W') ch = 'WHATSAPP';
      else if (ch === 'S') ch = 'SMS';
      else if (ch === 'E') ch = 'EMAIL';
      return {
        ...r,
        rawChannel,
        channel: ch
      };
    });
  }, [crmRawDataRaw]);

  const chartRef = useRef(null);
  const overviewTableRef = useRef(null);
  const channelMatrixRef = useRef(null);
  const productTableRef = useRef(null);
  const channelTableRef = useRef(null);
  const audienceTableRef = useRef(null);
  const onetimeRecurringRef = useRef(null);
  const onetimeRef = useRef(null);
  const recurringRef = useRef(null);
  const journeyRef = useRef(null);
  const [activeTab, setActiveTab] = useState('overall');
  const [activeJourneyTableTab, setActiveJourneyTableTab] = useState('channel-matrix');
  const journeyChannelTableRef = useRef(null);
  const journeyWeeklyTableRef = useRef(null);
  const journeyCompareTableRef = useRef(null);

  const stickyThStyle = {
    position: 'sticky',
    left: 0,
    zIndex: 12,
    background: 'rgba(10,15,28,1)',
    borderRight: '2px solid var(--border)'
  };

  const stickyTdStyle = {
    position: 'sticky',
    left: 0,
    zIndex: 10,
    background: 'var(--bg2)',
    borderRight: '2px solid var(--border)'
  };

  // Sub-tabs configuration (Daily, Weekly, Monthly — Default to Weekly)
  const [activeSubTab, setActiveSubTab] = useState('weekly');
  const [showDelta, setShowDelta] = useState(false);

  // Dedicated section chart toggles
  const [showOverviewChart, setShowOverviewChart] = useState(true);
  const [showChannelMatrixCharts, setShowChannelMatrixCharts] = useState(true);
  const [showProductChart, setShowProductChart] = useState(true);
  const [showChannelChart, setShowChannelChart] = useState(true);
  const [showAudienceChart, setShowAudienceChart] = useState(true);
  const [showExperimentalCharts, setShowExperimentalCharts] = useState(true);

  const renderTableControls = useCallback((ref, title, showChart = null, setShowChart = null) => {
    return (
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
        {setShowChart && (
          <button
            onClick={() => setShowChart(prev => !prev)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 8px',
              fontSize: '0.62rem',
              fontWeight: 700,
              borderRadius: '4px',
              cursor: 'pointer',
              border: '1px solid var(--border)',
              background: showChart ? 'rgba(16,185,129,0.15)' : 'var(--surface)',
              color: showChart ? 'var(--green-light)' : 'var(--text-muted)',
              transition: 'all 0.2s'
            }}
          >
            {showChart ? 'HIDE CHART' : 'SHOW CHART'}
          </button>
        )}
        <ExportControls targetRef={ref} title={title} />
        <button
          onClick={() => setShowDelta(prev => !prev)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 8px',
            fontSize: '0.62rem',
            fontWeight: 700,
            borderRadius: '4px',
            cursor: 'pointer',
            border: '1px solid var(--border)',
            background: showDelta ? 'rgba(37,99,235,0.15)' : 'var(--surface)',
            color: showDelta ? 'var(--blue-light)' : 'var(--text-muted)',
            transition: 'all 0.2s'
          }}
          title="Toggle Show Delta comparison with previous interval"
        >
          {showDelta ? 'HIDE DELTA' : 'SHOW DELTA'}
        </button>
      </div>
    );
  }, [showDelta]);

  const renderCellWithDelta = useCallback((curr, prev) => {
    const formattedCurr = fmtCurr(curr);
    if (!showDelta || prev === undefined || prev === null || prev === 0 || curr === 0 || curr === null || curr === undefined) {
      return <span>{formattedCurr}</span>;
    }
    const d = curr - prev;
    const pct = prev !== 0 ? (d / Math.abs(prev)) * 100 : 0;
    const isFlat = Math.abs(d) < 0.001;
    const isGood = d < 0; // lower CPO is better
    const dColor = isFlat ? 'var(--text-dim)' : isGood ? 'var(--green-light)' : 'var(--red-light)';
    
    if (isFlat) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center' }}>
          <span>{formattedCurr}</span>
          <span style={{ fontSize: '0.55rem', color: 'var(--text-muted)', fontWeight: 600 }}>flat</span>
        </div>
      );
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center' }}>
        <span style={{ fontWeight: 700 }}>{formattedCurr}</span>
        <span style={{ fontSize: '0.55rem', color: dColor, fontWeight: 800, whiteSpace: 'nowrap', marginTop: '1px' }}>
          {pct > 0 ? '▲ +' : '▼ '}{pct.toFixed(1)}% ({d > 0 ? '+' : ''}{d.toFixed(1)})
        </span>
      </div>
    );
  }, [showDelta]);


  const SUB_TABS = [
    { id: 'daily', label: 'Daily Performance', icon: Clock },
    { id: 'weekly', label: 'Week by Week WoW', icon: CalendarDays },
    { id: 'monthly', label: 'Month on Month', icon: CalendarRange }
  ];

  // Selected Filter States
  const [productFilter, setProductFilter] = useState([]);
  const [channelFilter, setChannelFilter] = useState([]);
  const [mktgFilter, setMktgFilter] = useState([]);
  const [campaignTypeFilter, setCampaignTypeFilter] = useState([]);
  const [experimentalFilter, setExperimentalFilter] = useState('All');
  const [journeyFilter, setJourneyFilter] = useState('Include'); // 'Include', 'Exclude', 'Only'
  const [pushCostFilter, setPushCostFilter] = useState('Default');
  const [waTemplateFilter, setWaTemplateFilter] = useState('All');
  const [idQuery, setIdQuery] = useState('');
  const [showAdditional, setShowAdditional] = useState(false);

  // Load Journey CSV Data
  const { rawData: journeyRawData } = useJourneyData();

  // Cascading lists from all datasets for dropdown filters
  const uniqueProducts = useMemo(() => {
    const s = new Set();
    crmRawData.forEach(r => { if (r.productSegment) s.add(r.productSegment); });
    journeyRawData.forEach(r => { if (r.productSegment) s.add(r.productSegment); });
    return Array.from(s).sort();
  }, [crmRawData, journeyRawData]);

  const uniqueChannels = useMemo(() => {
    const s = new Set();
    crmRawData.forEach(r => { if (r.channel) s.add(r.channel); });
    journeyRawData.forEach(r => { if (r.channel) s.add(r.channel); });
    return Array.from(s).sort();
  }, [crmRawData, journeyRawData]);

  const uniqueMktgTypes = useMemo(() => {
    const s = new Set();
    crmRawData.forEach(r => { if (r.marketingType) s.add(r.marketingType); });
    journeyRawData.forEach(r => { if (r.marketingType) s.add(r.marketingType); });
    return Array.from(s).sort();
  }, [crmRawData, journeyRawData]);

  const uniqueCampaignTypes = useMemo(() => {
    const s = new Set();
    crmRawData.forEach(r => { if (r.campaignType) s.add(r.campaignType); });
    return Array.from(s).sort();
  }, [crmRawData]);

  // Date constraints from rawData
  const { maxDate } = useMemo(() => {
    if (!crmRawData.length) return { maxDate: new Date() };
    let maxT = 0;
    crmRawData.forEach(d => {
      const t = d.Campaign_Start_Date.getTime();
      if (t > maxT) maxT = t;
    });
    return { maxDate: new Date(maxT) };
  }, [crmRawData]);

  // Initialize editable date range to last 90 days
  const [startDate, setStartDate] = useState(() => subDays(maxDate, 90));
  const [endDate, setEndDate] = useState(() => maxDate);

  const resetFilters = () => {
    setProductFilter([]);
    setChannelFilter([]);
    setMktgFilter([]);
    setCampaignTypeFilter([]);
    setExperimentalFilter('All');
    setJourneyFilter('Include');
    setPushCostFilter('Default');
    setWaTemplateFilter('All');
    setIdQuery('');
  };

  // Helper to filter and apply cascading filters to a dataset
  const applyFilters = useCallback((data, isJourney = false) => {
    const startMs = startDate ? startOfDay(startDate).getTime() : null;
    const endMs = endDate ? startOfDay(endDate).getTime() : null;
    let filtered = data.filter(d => {
      // Date filter
      const dateMs = d.dateMs;
      if (startMs && dateMs < startMs) return false;
      if (endMs && dateMs > endMs) return false;

      // Product filter
      if (productFilter.length > 0 && !productFilter.includes(d.productSegment)) return false;

      // Channel filter
      if (channelFilter.length > 0 && !channelFilter.includes(d.channel)) return false;

      // Marketing type filter
      if (mktgFilter.length > 0 && !mktgFilter.includes(d.marketingType)) return false;

      // Campaign Type filter (Non-journey only since CO/CR are CRM campaign types)
      if (!isJourney && campaignTypeFilter.length > 0 && !campaignTypeFilter.includes(d.campaignType)) return false;

      // Experimental filter (Non-journey only)
      if (!isJourney) {
        if (experimentalFilter === 'Yes' && !d.isExperimental) return false;
        if (experimentalFilter === 'No' && d.isExperimental) return false;
      }

      // WA Template Filter
      if (waTemplateFilter !== 'All' && d.waTemplateType !== waTemplateFilter) return false;

      // ID fetch filter
      if (idQuery) {
        const cleanIds = idQuery.split(/[,;\s\r\n]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
        if (cleanIds.length > 0) {
          const cId = String(d.campaign_id || d['Campaign ID'] || d.Campaign_ID || d.campaignName || d.campaign_name || d.journeyId || d.journeyName || '').toLowerCase().trim();
          const matches = cleanIds.some(id => cId.includes(id));
          if (!matches) return false;
        }
      }

      return true;
    });

    if (pushCostFilter === '0') {
      filtered = filtered.map(d => {
        const channelVal = (d.rawChannel || d.channel || '').toUpperCase();
        if (channelVal === 'PNS' || channelVal === 'PS' || channelVal.includes('PUSH')) {
          return { ...d, cost: 0 };
        }
        return d;
      });
    }

    return filtered;
  }, [startDate, endDate, productFilter, channelFilter, mktgFilter, campaignTypeFilter, experimentalFilter, pushCostFilter, waTemplateFilter, idQuery]);

  // Filtered Datasets
  const filteredOnetime = useMemo(() => {
    if (journeyFilter === 'Only') return [];
    const onetime = crmRawData.filter(d => d.campaignType === 'CO');
    return applyFilters(onetime, false);
  }, [crmRawData, applyFilters, journeyFilter]);

  const filteredRecurring = useMemo(() => {
    if (journeyFilter === 'Only') return [];
    const recurring = crmRawData.filter(d => d.campaignType === 'CR');
    return applyFilters(recurring, false);
  }, [crmRawData, applyFilters, journeyFilter]);

  const filteredJourney = useMemo(() => {
    if (journeyFilter === 'Exclude') return [];
    return applyFilters(journeyRawData, true);
  }, [journeyRawData, applyFilters, journeyFilter]);

  const filteredExp = useMemo(() => {
    if (journeyFilter === 'Only') return [];
    const exp = crmRawData.filter(d => d.isExperimental);
    return applyFilters(exp, false);
  }, [crmRawData, applyFilters, journeyFilter]);

  const filteredNonJourney = useMemo(() => {
    return [...filteredOnetime, ...filteredRecurring];
  }, [filteredOnetime, filteredRecurring]);

  const filteredCpoTotal = useMemo(() => {
    return [...filteredOnetime, ...filteredRecurring, ...filteredJourney];
  }, [filteredOnetime, filteredRecurring, filteredJourney]);

  // --- SECTION 8: JOURNEY CPO MEMO CALCULATIONS ---
  const journeyCpoData = useMemo(() => {
    const journeyNamesSet = new Set();
    const journeyAgg = {}; // key: journeyName -> { overall: { cost, orders }, channels: { PUSH: { cost, orders }, ... }, weeks: { weekKey: { cost, orders } } }
    const weeksSet = new Set();
    const weekLabelMap = {};

    filteredJourney.forEach(d => {
      const name = d.journeyName || 'Unknown Journey';
      journeyNamesSet.add(name);

      const ch = (d.channel || '').toUpperCase();
      let chKey = ch;
      if (ch === 'PNS' || ch === 'PS' || ch.includes('PUSH')) chKey = 'PUSH';
      else if (ch === 'W' || ch.includes('WHATSAPP')) chKey = 'WHATSAPP';
      else if (ch === 'S' || ch.includes('SMS')) chKey = 'SMS';
      else if (ch === 'E' || ch.includes('EMAIL')) chKey = 'EMAIL';

      const wNum = d.week > 100000 ? (d.week % 100) : d.week;
      const wYr = d.week > 100000 ? Math.floor(d.week / 100) : d.Campaign_Start_Date.getFullYear();
      const weekKey = `${wYr}${String(wNum).padStart(2, '0')}`;
      weeksSet.add(weekKey);
      weekLabelMap[weekKey] = `W${wNum} (${wYr})`;

      if (!journeyAgg[name]) {
        journeyAgg[name] = {
          name,
          overall: { cost: 0, orders: 0 },
          channels: { PUSH: { cost: 0, orders: 0 }, WHATSAPP: { cost: 0, orders: 0 }, SMS: { cost: 0, orders: 0 }, EMAIL: { cost: 0, orders: 0 }, RCS: { cost: 0, orders: 0 } },
          weeks: {}
        };
      }

      // Add to overall
      journeyAgg[name].overall.cost += d.cost || 0;
      journeyAgg[name].overall.orders += d.orders || 0;

      // Add to channel
      if (journeyAgg[name].channels[chKey]) {
        journeyAgg[name].channels[chKey].cost += d.cost || 0;
        journeyAgg[name].channels[chKey].orders += d.orders || 0;
      }

      // Add to week
      if (!journeyAgg[name].weeks[weekKey]) {
        journeyAgg[name].weeks[weekKey] = { cost: 0, orders: 0 };
      }
      journeyAgg[name].weeks[weekKey].cost += d.cost || 0;
      journeyAgg[name].weeks[weekKey].orders += d.orders || 0;
    });

    const journeyNames = Array.from(journeyNamesSet).sort();
    const sortedWeeks = Array.from(weeksSet).sort((a, b) => b.localeCompare(a)); // Descending weeks

    // Format row data for Journey Channel Matrix Table
    const channelMatrixRows = journeyNames.map(name => {
      const data = journeyAgg[name];
      const overallCpo = data.overall.orders ? data.overall.cost / data.overall.orders : 0;
      
      const channelCpos = {};
      channelsList.forEach(ch => {
        const chData = data.channels[ch];
        channelCpos[ch] = chData && chData.orders ? chData.cost / chData.orders : 0;
      });

      return {
        name,
        overallCpo,
        overallCost: data.overall.cost,
        overallOrders: data.overall.orders,
        ...channelCpos
      };
    }).sort((a, b) => b.overallOrders - a.overallOrders); // Sort by total orders descending

    // Format row data for Journey Week-by-Week Pivot Table
    const weekPivotRows = journeyNames.map(name => {
      const data = journeyAgg[name];
      const overallCpo = data.overall.orders ? data.overall.cost / data.overall.orders : 0;

      const weekCpos = {};
      sortedWeeks.forEach(wKey => {
        const wData = data.weeks[wKey];
        weekCpos[wKey] = wData && wData.orders ? wData.cost / wData.orders : 0;
      });

      return {
        name,
        overallCpo,
        overallCost: data.overall.cost,
        overallOrders: data.overall.orders,
        ...weekCpos
      };
    }).sort((a, b) => b.overallOrders - a.overallOrders);

    return {
      weeks: sortedWeeks,
      weekLabels: weekLabelMap,
      channelMatrixRows,
      weekPivotRows
    };
  }, [filteredJourney]);

  const productLineCpoComparison = useMemo(() => {
    const prodMap = {}; // key: productSegment -> { journey: { cost, orders }, nonJourney: { cost, orders } }

    // Aggregate Journey
    filteredJourney.forEach(d => {
      const prod = d.productSegment || 'Other';
      if (!prodMap[prod]) {
        prodMap[prod] = {
          product: prod,
          journey: { cost: 0, orders: 0 },
          nonJourney: { cost: 0, orders: 0 }
        };
      }
      prodMap[prod].journey.cost += d.cost || 0;
      prodMap[prod].journey.orders += d.orders || 0;
    });

    // Aggregate Non-Journey
    filteredNonJourney.forEach(d => {
      const prod = d.productSegment || 'Other';
      if (!prodMap[prod]) {
        prodMap[prod] = {
          product: prod,
          journey: { cost: 0, orders: 0 },
          nonJourney: { cost: 0, orders: 0 }
        };
      }
      prodMap[prod].nonJourney.cost += d.cost || 0;
      prodMap[prod].nonJourney.orders += d.orders || 0;
    });

    return Object.values(prodMap).map(p => {
      const jCpo = p.journey.orders ? p.journey.cost / p.journey.orders : 0;
      const njCpo = p.nonJourney.orders ? p.nonJourney.cost / p.nonJourney.orders : 0;
      const delta = jCpo && njCpo ? njCpo - jCpo : 0; // positive means Journey CPO is lower/better
      const pctImpr = njCpo && jCpo ? ((njCpo - jCpo) / njCpo) * 100 : 0;

      return {
        product: p.product,
        journeyCpo: jCpo,
        journeyCost: p.journey.cost,
        journeyOrders: p.journey.orders,
        nonJourneyCpo: njCpo,
        nonJourneyCost: p.nonJourney.cost,
        nonJourneyOrders: p.nonJourney.orders,
        delta,
        pctImpr
      };
    }).sort((a, b) => b.journeyOrders + b.nonJourneyOrders - (a.journeyOrders + a.nonJourneyOrders));
  }, [filteredJourney, filteredNonJourney]);

  const handleExportCSV = () => {
    if (!filteredCpoTotal || filteredCpoTotal.length === 0) {
      alert("No data available to export.");
      return;
    }
    const sample = filteredCpoTotal[0];
    const headers = Object.keys(sample).filter(k => {
      const type = typeof sample[k];
      return type === 'string' || type === 'number' || type === 'boolean' || sample[k] instanceof Date;
    });

    const csvContent = [];
    csvContent.push(headers.join(','));

    filteredCpoTotal.forEach(row => {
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
    link.setAttribute("download", `cpo_trends_filtered_raw_data_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Chronological Intervals (Columns)
  const intervals = useMemo(() => {
    const map = {};
    filteredCpoTotal.forEach(r => {
      const d = r.Campaign_Start_Date;
      if (activeSubTab === 'daily') {
        const k = r.dateStr;
        if (!map[k]) map[k] = { key: k, label: null, sortKey: k, dateObj: d };
      } else if (activeSubTab === 'weekly') {
        const k = r.weeklyKey;
        const wYr = r.week > 100000 ? Math.floor(r.week / 100) : d.getFullYear();
        const wNum = r.week > 100000 ? (r.week % 100) : r.week;
        const label = `Week ${wYr}${String(wNum).padStart(2, '0')}`;
        if (!map[k]) map[k] = { key: k, label, sortKey: k };
      } else if (activeSubTab === 'monthly') {
        const k = r.monthKey;
        if (!map[k]) map[k] = { key: k, label: r.monthLabel, sortKey: k };
      }
    });
    const result = Object.values(map);
    if (activeSubTab === 'daily') {
      result.forEach(item => {
        item.label = format(item.dateObj, 'dd MMM yy');
      });
    }
    return result.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [filteredCpoTotal, activeSubTab]);

  // Group-by-interval Helper to completely avoid lag and O(N^2) loops on every update
  const groupDatasetByInterval = useCallback((data) => {
    const map = {};
    intervals.forEach(inter => { map[inter.key] = []; });
    data.forEach(r => {
      let k;
      if (activeSubTab === 'daily') k = r.dateStr;
      else if (activeSubTab === 'weekly') k = r.weeklyKey;
      else k = r.monthKey;
      if (map[k]) map[k].push(r);
    });
    return map;
  }, [intervals, activeSubTab]);

  // Cached grouped interval mappings
  const groupedDatasets = useMemo(() => {
    return {
      total: groupDatasetByInterval(filteredCpoTotal),
      onetime: groupDatasetByInterval(filteredOnetime),
      recurring: groupDatasetByInterval(filteredRecurring),
      journey: groupDatasetByInterval(filteredJourney),
      exp: groupDatasetByInterval(filteredExp),
      nonJourney: groupDatasetByInterval(filteredNonJourney)
    };
  }, [filteredCpoTotal, filteredOnetime, filteredRecurring, filteredJourney, filteredExp, filteredNonJourney, groupDatasetByInterval]);

  // Highly optimized CPO row calculator utilising cached interval maps
  const buildCpoRow = useCallback((label, groupedData, activeRows, filterFunc = () => true) => {
    const intervalValues = intervals.map(inter => {
      const rows = (groupedData[inter.key] || []).filter(filterFunc);
      const cost = rows.reduce((s, r) => s + (r.cost || 0), 0);
      const orders = rows.reduce((s, r) => s + (r.orders || 0), 0);
      return orders ? cost / orders : 0;
    });

    const filteredActiveRows = activeRows.filter(filterFunc);
    const cost = filteredActiveRows.reduce((s, r) => s + (r.cost || 0), 0);
    const orders = filteredActiveRows.reduce((s, r) => s + (r.orders || 0), 0);
    const overallValue = orders ? cost / orders : 0;

    return { label, intervalValues, overallValue };
  }, [intervals]);

  // ── 1. Overview Rows ──
  const overviewRows = useMemo(() => {
    return [
      buildCpoRow('CPO_Total', groupedDatasets.total, filteredCpoTotal),
      buildCpoRow('Onetime', groupedDatasets.onetime, filteredOnetime),
      buildCpoRow('Recurring', groupedDatasets.recurring, filteredRecurring),
      buildCpoRow('Journey', groupedDatasets.journey, filteredJourney),
      buildCpoRow('Exp', groupedDatasets.exp, filteredExp),
    ];
  }, [filteredCpoTotal, filteredOnetime, filteredRecurring, filteredJourney, filteredExp, groupedDatasets, buildCpoRow]);

  // ── 2. Channel-wise Category matrices (Optimised pre-grouped lookups) ──
  const buildCategoryChannelMatrix = useCallback((groupedData) => {
    return intervals.map(inter => {
      const rows = groupedData[inter.key] || [];

      const channelValues = channelsList.map(ch => {
        const chRows = rows.filter(r => r.channel === ch);
        const cost = chRows.reduce((s, r) => s + (r.cost || 0), 0);
        const orders = chRows.reduce((s, r) => s + (r.orders || 0), 0);
        return orders ? cost / orders : 0;
      });

      return {
        label: inter.label,
        channelValues
      };
    });
  }, [intervals]);

  // Splitted matrix calculations as requested: Onetime+Recurring & Journey separate
  const channelNonJourneyMatrix = useMemo(() => buildCategoryChannelMatrix(groupedDatasets.nonJourney), [groupedDatasets.nonJourney, buildCategoryChannelMatrix]);
  const channelOnetimeMatrix = useMemo(() => buildCategoryChannelMatrix(groupedDatasets.onetime), [groupedDatasets.onetime, buildCategoryChannelMatrix]);
  const channelRecurringMatrix = useMemo(() => buildCategoryChannelMatrix(groupedDatasets.recurring), [groupedDatasets.recurring, buildCategoryChannelMatrix]);
  const channelJourneyMatrix = useMemo(() => buildCategoryChannelMatrix(groupedDatasets.journey), [groupedDatasets.journey, buildCategoryChannelMatrix]);

  // ── 3. Product Line wise CPO (Excluding Journey by default, but including if Journey Only) ──
  const activeProducts = useMemo(() => {
    const s = new Set();
    const dataSrc = journeyFilter === 'Only' ? filteredJourney : filteredNonJourney;
    dataSrc.forEach(r => { if (r.productSegment) s.add(r.productSegment); });
    return Array.from(s).sort();
  }, [filteredNonJourney, filteredJourney, journeyFilter]);

  const productCpoRows = useMemo(() => {
    const dataSrc = journeyFilter === 'Only' ? filteredJourney : filteredNonJourney;
    const groupedSrc = journeyFilter === 'Only' ? groupedDatasets.journey : groupedDatasets.nonJourney;
    return activeProducts.map(ps => {
      const displayPs = ps;
return buildCpoRow(`CPO - ${displayPs}`, groupedSrc, dataSrc, r => r.productSegment === ps);
    });
  }, [filteredNonJourney, filteredJourney, journeyFilter, activeProducts, groupedDatasets.nonJourney, groupedDatasets.journey, buildCpoRow]);

  // ── 4. Channel wise CPO (Excluding Journey by default, but including if Journey Only) ──
  const activeChannels = useMemo(() => {
    const s = new Set();
    const dataSrc = journeyFilter === 'Only' ? filteredJourney : filteredNonJourney;
    dataSrc.forEach(r => { if (r.channel) s.add(r.channel); });
    return Array.from(s).sort();
  }, [filteredNonJourney, filteredJourney, journeyFilter]);

  const channelCpoRows = useMemo(() => {
    const dataSrc = journeyFilter === 'Only' ? filteredJourney : filteredNonJourney;
    const groupedSrc = journeyFilter === 'Only' ? groupedDatasets.journey : groupedDatasets.nonJourney;
    return activeChannels.map(ch => {
      const displayCh = channelLabels[ch] || ch;
      return buildCpoRow(`CPO - ${displayCh}`, groupedSrc, dataSrc, r => r.channel === ch);
    });
  }, [filteredNonJourney, filteredJourney, journeyFilter, activeChannels, groupedDatasets.nonJourney, groupedDatasets.journey, buildCpoRow]);

  // ── 5. Audience wise CPO (Excluding Journey by default, but including if Journey Only) ──
  const activeAudiences = useMemo(() => {
    const s = new Set();
    const dataSrc = journeyFilter === 'Only' ? filteredJourney : filteredNonJourney;
    dataSrc.forEach(r => { if (r.audienceType) s.add(r.audienceType); });
    return Array.from(s).sort();
  }, [filteredNonJourney, filteredJourney, journeyFilter]);

  const audienceCpoRows = useMemo(() => {
    const dataSrc = journeyFilter === 'Only' ? filteredJourney : filteredNonJourney;
    const groupedSrc = journeyFilter === 'Only' ? groupedDatasets.journey : groupedDatasets.nonJourney;
    return activeAudiences.map(aud => {
      return buildCpoRow(`CPO - ${aud}`, groupedSrc, dataSrc, r => r.audienceType === aud);
    });
  }, [filteredNonJourney, filteredJourney, journeyFilter, activeAudiences, groupedDatasets.nonJourney, groupedDatasets.journey, buildCpoRow]);

  // ── 6. Product Line-wise Channel CPO Matrix (Excluding Journey) ──
  // Product × <dimension> CPO matrix. Sums cost/orders in one pass over the data
  // (it used to re-filter the whole dataset for every product × row × interval cell,
  // which froze the page for close to a second whenever the data changed).
  const buildProductLineMatrix = useCallback((groupedData, dimKey, dimValues, labelOf) => {
    const sums = new Map(); // `${ps}|${dim}|${interval}` -> [cost, orders]
    const add = (key, r) => {
      let v = sums.get(key);
      if (!v) { v = [0, 0]; sums.set(key, v); }
      v[0] += r.cost || 0;
      v[1] += r.orders || 0;
    };
    intervals.forEach((inter) => {
      const rows = groupedData[inter.key] || [];
      for (let i = 0; i < rows.length; i++) add(`${rows[i].productSegment}|${rows[i][dimKey]}|${inter.key}`, rows[i]);
    });
    for (let i = 0; i < filteredNonJourney.length; i++) {
      const r = filteredNonJourney[i];
      add(`${r.productSegment}|${r[dimKey]}|__all`, r);
    }
    const cpo = (key) => { const v = sums.get(key); return v && v[1] ? v[0] / v[1] : 0; };
    return activeProducts.map((ps) => {
      const displayPs = ps;
return {
        productLabel: displayPs,
        rows: dimValues.map((dv) => ({
          label: labelOf(dv),
          intervalValues: intervals.map((inter) => cpo(`${ps}|${dv}|${inter.key}`)),
          overallValue: cpo(`${ps}|${dv}|__all`),
        })),
      };
    });
  }, [activeProducts, intervals, filteredNonJourney]);

  const buildProductLineChannelMatrix = useCallback(
    (groupedData) => buildProductLineMatrix(groupedData, 'channel', channelsList, (ch) => channelLabels[ch] || ch),
    [buildProductLineMatrix]
  );

  const productChanMatrixWithRec = useMemo(() => buildProductLineChannelMatrix(groupedDatasets.nonJourney), [groupedDatasets.nonJourney, buildProductLineChannelMatrix]);
  const productChanMatrixWithoutRec = useMemo(() => buildProductLineChannelMatrix(groupedDatasets.onetime), [groupedDatasets.onetime, buildProductLineChannelMatrix]);

  // ── 7. Product Line-wise Audience CPO Matrix (Excluding Journey) ──
  const buildProductLineAudienceMatrix = useCallback(
    (groupedData) => buildProductLineMatrix(groupedData, 'audienceType', activeAudiences, (aud) => aud),
    [buildProductLineMatrix, activeAudiences]
  );

  const productAudMatrixData = useMemo(() => buildProductLineAudienceMatrix(groupedDatasets.nonJourney), [groupedDatasets.nonJourney, buildProductLineAudienceMatrix]);

  // ── 8. Product Line x Experimental CPO Trend (Excluding Journey) ──
  const productExpCpoRows = useMemo(() => {
    return activeProducts.map(ps => {
      const displayPs = ps;
return buildCpoRow(displayPs, groupedDatasets.exp, filteredExp, r => r.productSegment === ps);
    });
  }, [activeProducts, groupedDatasets.exp, filteredExp, buildCpoRow]);

  // ── 8B. Product Line x Channel Experimental CPO Trend (Excluding Journey) ──
  const productChannelExpCpoRows = useMemo(() => {
    const rows = [];
    activeProducts.forEach(ps => {
      channelsList.forEach(ch => {
        const hasData = filteredExp.some(r => r.productSegment === ps && r.channel === ch);
        if (hasData) {
          const displayPs = ps;
const label = `${displayPs} x ${channelLabels[ch] || ch}`;
          const rowObj = buildCpoRow(label, groupedDatasets.exp, filteredExp, r => r.productSegment === ps && r.channel === ch);
          rows.push(rowObj);
        }
      });
    });
    return rows;
  }, [activeProducts, filteredExp, groupedDatasets.exp, buildCpoRow]);

  // ── 8C. Audience Type x Channel Experimental CPO Trend (Excluding Journey) ──
  const audienceChannelExpCpoRows = useMemo(() => {
    const rows = [];
    activeAudiences.forEach(aud => {
      channelsList.forEach(ch => {
        const hasData = filteredExp.some(r => r.audienceType === aud && r.channel === ch);
        if (hasData) {
          const label = `${aud} x ${channelLabels[ch] || ch}`;
          const rowObj = buildCpoRow(label, groupedDatasets.exp, filteredExp, r => r.audienceType === aud && r.channel === ch);
          rows.push(rowObj);
        }
      });
    });
    return rows;
  }, [activeAudiences, filteredExp, groupedDatasets.exp, buildCpoRow]);

  // ── 8D. Product Line x Audience x Channel Experimental CPO Trend (Excluding Journey) ──
  const productAudienceChannelExpCpoRows = useMemo(() => {
    const rows = [];
    activeProducts.forEach(ps => {
      activeAudiences.forEach(aud => {
        channelsList.forEach(ch => {
          const hasData = filteredExp.some(r => r.productSegment === ps && r.audienceType === aud && r.channel === ch);
          if (hasData) {
            const displayPs = ps;
const label = `${displayPs} x ${aud} x ${channelLabels[ch] || ch}`;
            const rowObj = buildCpoRow(label, groupedDatasets.exp, filteredExp, r => r.productSegment === ps && r.audienceType === aud && r.channel === ch);
            rows.push(rowObj);
          }
        });
      });
    });
    return rows;
  }, [activeProducts, activeAudiences, filteredExp, groupedDatasets.exp, buildCpoRow]);

  // ── Section-Specific Memoized Chart Datasets ──
  const overviewChartDataCombined = useMemo(() => {
    return intervals.map((inter, iIdx) => {
      const entry = { name: inter.label };
      overviewRows.forEach(row => {
        entry[row.label] = row.intervalValues[iIdx] ? Number(row.intervalValues[iIdx].toFixed(2)) : 0;
      });
      return entry;
    });
  }, [intervals, overviewRows]);

  const channelNonJourneyChartData = useMemo(() => {
    return channelNonJourneyMatrix.map(row => {
      const entry = { name: row.label };
      channelsList.forEach((ch, cIdx) => {
        entry[ch] = row.channelValues[cIdx] ? Number(row.channelValues[cIdx].toFixed(2)) : 0;
      });
      return entry;
    });
  }, [channelNonJourneyMatrix]);

  const channelOnetimeChartData = useMemo(() => {
    return channelOnetimeMatrix.map(row => {
      const entry = { name: row.label };
      channelsList.forEach((ch, cIdx) => {
        entry[ch] = row.channelValues[cIdx] ? Number(row.channelValues[cIdx].toFixed(2)) : 0;
      });
      return entry;
    });
  }, [channelOnetimeMatrix]);

  const channelRecurringChartData = useMemo(() => {
    return channelRecurringMatrix.map(row => {
      const entry = { name: row.label };
      channelsList.forEach((ch, cIdx) => {
        entry[ch] = row.channelValues[cIdx] ? Number(row.channelValues[cIdx].toFixed(2)) : 0;
      });
      return entry;
    });
  }, [channelRecurringMatrix]);

  const channelJourneyChartData = useMemo(() => {
    return channelJourneyMatrix.map(row => {
      const entry = { name: row.label };
      channelsList.forEach((ch, cIdx) => {
        entry[ch] = row.channelValues[cIdx] ? Number(row.channelValues[cIdx].toFixed(2)) : 0;
      });
      return entry;
    });
  }, [channelJourneyMatrix]);

  const productChartDataCombined = useMemo(() => {
    return intervals.map((inter, iIdx) => {
      const entry = { name: inter.label };
      productCpoRows.forEach(row => {
        entry[row.label] = row.intervalValues[iIdx] ? Number(row.intervalValues[iIdx].toFixed(2)) : 0;
      });
      return entry;
    });
  }, [intervals, productCpoRows]);

  const channelCpoChartDataCombined = useMemo(() => {
    return intervals.map((inter, iIdx) => {
      const entry = { name: inter.label };
      channelCpoRows.forEach(row => {
        entry[row.label] = row.intervalValues[iIdx] ? Number(row.intervalValues[iIdx].toFixed(2)) : 0;
      });
      return entry;
    });
  }, [intervals, channelCpoRows]);

  const audienceChartDataCombined = useMemo(() => {
    return intervals.map((inter, iIdx) => {
      const entry = { name: inter.label };
      audienceCpoRows.forEach(row => {
        entry[row.label] = row.intervalValues[iIdx] ? Number(row.intervalValues[iIdx].toFixed(2)) : 0;
      });
      return entry;
    });
  }, [intervals, audienceCpoRows]);

  const expOverallChartDataCombined = useMemo(() => {
    const expRow = overviewRows.find(r => r.label === 'Exp');
    if (!expRow) return [];
    return intervals.map((inter, idx) => ({
      name: inter.label,
      CPO: expRow.intervalValues[idx] ? Number(expRow.intervalValues[idx].toFixed(2)) : 0
    }));
  }, [intervals, overviewRows]);

  const productExpChartDataCombined = useMemo(() => {
    return intervals.map((inter, iIdx) => {
      const entry = { name: inter.label };
      productExpCpoRows.forEach(row => {
        entry[row.label] = row.intervalValues[iIdx] ? Number(row.intervalValues[iIdx].toFixed(2)) : 0;
      });
      return entry;
    });
  }, [intervals, productExpCpoRows]);

  // ── Interactive Graph Series Selector ──
  const graphSeriesOptions = useMemo(() => {
    const list = [];
    overviewRows.forEach(r => list.push({ value: `overview-${r.label}`, label: `Overview: ${r.label}` }));
    productCpoRows.forEach(r => list.push({ value: `product-${r.label}`, label: `Product: ${r.label}` }));
    channelCpoRows.forEach(r => list.push({ value: `channel-${r.label}`, label: `Channel: ${r.label}` }));
    audienceCpoRows.forEach(r => list.push({ value: `audience-${r.label}`, label: `Audience: ${r.label}` }));
    
    if (experimentalFilter !== 'No') {
      productExpCpoRows.forEach(r => list.push({ value: `prodexp-${r.label}`, label: `Product Exp: ${r.label}` }));
      productChannelExpCpoRows.forEach(r => list.push({ value: `prodchanexp-${r.label}`, label: `Exp Crossing: ${r.label}` }));
      audienceChannelExpCpoRows.forEach(r => list.push({ value: `audchanexp-${r.label}`, label: `Exp Crossing: ${r.label}` }));
      productAudienceChannelExpCpoRows.forEach(r => list.push({ value: `prodaudchanexp-${r.label}`, label: `Exp Crossing: ${r.label}` }));
    }
    return list;
  }, [overviewRows, productCpoRows, channelCpoRows, audienceCpoRows, productExpCpoRows, productChannelExpCpoRows, audienceChannelExpCpoRows, productAudienceChannelExpCpoRows, experimentalFilter]);

  const [selectedGraphSeriesVal, setSelectedGraphSeriesVal] = useState('');

  const activeSelectedSeries = useMemo(() => {
    if (!selectedGraphSeriesVal) {
      return graphSeriesOptions[0] || null;
    }
    const found = graphSeriesOptions.find(o => o.value === selectedGraphSeriesVal);
    return found || graphSeriesOptions[0] || null;
  }, [graphSeriesOptions, selectedGraphSeriesVal]);

  const chartData = useMemo(() => {
    if (!activeSelectedSeries || !intervals.length) return [];
    
    const dashIdx = activeSelectedSeries.value.indexOf('-');
    const type = activeSelectedSeries.value.substring(0, dashIdx);
    const label = activeSelectedSeries.value.substring(dashIdx + 1);
    let targetRow = null;
    
    if (type === 'overview') targetRow = overviewRows.find(r => r.label === label);
    else if (type === 'product') targetRow = productCpoRows.find(r => r.label === label);
    else if (type === 'channel') targetRow = channelCpoRows.find(r => r.label === label);
    else if (type === 'audience') targetRow = audienceCpoRows.find(r => r.label === label);
    else if (type === 'prodexp') targetRow = productExpCpoRows.find(r => r.label === label);
    else if (type === 'prodchanexp') targetRow = productChannelExpCpoRows.find(r => r.label === label);
    else if (type === 'audchanexp') targetRow = audienceChannelExpCpoRows.find(r => r.label === label);
    else if (type === 'prodaudchanexp') targetRow = productAudienceChannelExpCpoRows.find(r => r.label === label);

    if (!targetRow) return [];

    return intervals.map((inter, idx) => ({
      name: inter.label,
      CPO: targetRow.intervalValues[idx] ? Number(targetRow.intervalValues[idx].toFixed(2)) : 0
    }));
  }, [activeSelectedSeries, intervals, overviewRows, productCpoRows, channelCpoRows, audienceCpoRows, productExpCpoRows, productChannelExpCpoRows, audienceChannelExpCpoRows, productAudienceChannelExpCpoRows]);

  return (
    <div>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px', background: 'rgba(15,23,42,0.4)', padding: '16px 20px', borderRadius: '16px', border: '1px solid var(--border)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.5px', color: 'var(--text)' }}>Granular CPO Trends Dashboard</h1>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px' }}>Redesigned deep dive into overall CPO trends, category matrices, product lines, channels, and audiences</div>
        </div>
      </div>

      {/* Sub-Navigation Switcher Tabs */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '12px', marginBottom: '22px' }}>
        {[
          { id: 'overall', label: 'Overall CPO Trends', icon: TrendingUp },
          { id: 'journey', label: 'Journey CPO Analysis', icon: CalendarDays }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 20px',
              borderRadius: '10px',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              border: 'none',
              background: activeTab === tab.id ? 'var(--blue)' : 'var(--surface2)',
              color: activeTab === tab.id ? '#fff' : 'var(--text-muted)',
              transition: 'all 0.2s'
            }}
          >
            <tab.icon size={15} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div style={{
        background: 'rgba(13,18,32,0.85)', border: '1px solid var(--border)',
        borderRadius: '16px', padding: '16px 20px', marginBottom: '22px',
        display: 'flex', flexDirection: 'column', gap: '14px',
        boxShadow: '0 8px 30px rgba(0,0,0,0.2)'
      }}>
        {/* MAJOR FILTERS */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end' }}>
          
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '160px', flex: '1 1 150px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Product segment</div>
            <Sel options={uniqueProducts.map(toOpt)} value={productFilter.map(toOpt)}
              onChange={opts => setProductFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All segments..." isMulti />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '160px', flex: '1 1 150px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Channel</div>
            <Sel options={uniqueChannels.map(toChannelOpt)} value={channelFilter.map(toChannelOpt)}
              onChange={opts => setChannelFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All channels..." isMulti />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '180px', flex: '1 1 180px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Marketing Type</div>
            <Sel options={uniqueMktgTypes.map(toOpt)} value={mktgFilter.map(toOpt)}
              onChange={opts => setMktgFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All marketing types..." isMulti />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '160px', flex: '1 1 150px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Campaign Type</div>
            <Sel options={uniqueCampaignTypes.map(toCampaignTypeOpt)} value={campaignTypeFilter.map(toCampaignTypeOpt)}
              onChange={opts => setCampaignTypeFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All campaign types..." isMulti />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '135px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Journey Campaign</div>
            <select
              value={journeyFilter}
              onChange={e => setJourneyFilter(e.target.value)}
              style={{ background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', color: '#fff', padding: '7px 10px', fontSize: '0.78rem', outline: 'none', cursor: 'pointer', fontFamily: 'Montserrat, sans-serif' }}
            >
              <option value="Include">Include Journey</option>
              <option value="Exclude">Exclude Journey</option>
              <option value="Only">Journey Only</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '110px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Experimental</div>
            <select
              value={experimentalFilter}
              onChange={e => setExperimentalFilter(e.target.value)}
              style={{ background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', color: '#fff', padding: '7px 10px', fontSize: '0.78rem', outline: 'none', cursor: 'pointer', fontFamily: 'Montserrat, sans-serif' }}
            >
              <option value="All">All</option>
              <option value="Yes">Experimental Only</option>
              <option value="No">Exclude Exp</option>
            </select>
          </div>

          {/* Date Range (Always Visible, Right-Aligned) */}
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '220px', marginLeft: 'auto', borderLeft: '1px solid rgba(255,255,255,0.08)', paddingLeft: '16px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Date Range</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', padding: '4px 9px' }}>
              <CalendarDays size={14} color="var(--blue-light)" />
              <DatePicker selected={startDate} onChange={setStartDate}
                dateFormat="dd MMM yyyy" customInput={<input style={dpInputStyle} />}
                placeholderText="Pick start" selectStart startDate={startDate} endDate={endDate}
                portalId="portal-root"
              />
              <span style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}>to</span>
              <DatePicker selected={endDate} onChange={setEndDate}
                dateFormat="dd MMM yyyy" customInput={<input style={dpInputStyle} />}
                placeholderText="Pick end" selectEnd startDate={startDate} endDate={endDate} minDate={startDate}
                portalId="portal-root"
              />
            </div>
          </div>
        </div>

        {/* BUTTON CONTROLS ROW */}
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

        {/* COLLAPSIBLE ADDITIONAL FILTERS */}
        {showAdditional && (
          <div style={{
            display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end',
            background: 'rgba(255,255,255,0.01)', border: '1px dashed rgba(255,255,255,0.06)',
            borderRadius: '10px', padding: '12px 14px', marginTop: '4px'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: '110px' }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Push Cost</div>
              <select
                value={pushCostFilter}
                onChange={e => setPushCostFilter(e.target.value)}
                style={{ background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', color: '#fff', padding: '7px 10px', fontSize: '0.78rem', outline: 'none', cursor: 'pointer', fontFamily: 'Montserrat, sans-serif', width: '100%' }}
              >
                <option value="Default">Default</option>
                <option value="0">0</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: '120px' }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>WA Template</div>
              <select
                value={waTemplateFilter}
                onChange={e => setWaTemplateFilter(e.target.value)}
                style={{ background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', color: '#fff', padding: '7px 10px', fontSize: '0.78rem', outline: 'none', cursor: 'pointer', fontFamily: 'Montserrat, sans-serif', width: '100%' }}
              >
                <option value="All">All</option>
                <option value="Utility">Utility</option>
                <option value="Marketing">Marketing</option>
              </select>
            </div>

            {/* ID Fetch filter (Expandable Text Input Area) */}
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: '260px', flex: '1 1 240px' }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>ID Fetch (Paste List)</div>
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
            </div>
          </div>
        )}
      </div>

      {activeTab === 'overall' && (
        <div>
          {/* Sub-tabs Navigation (Daily, Weekly, Monthly) */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '12px', marginBottom: '22px' }}>
        {SUB_TABS.map(t => (
          <button key={t.id} onClick={() => setActiveSubTab(t.id)} style={{
            display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', borderRadius: '8px',
            fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', border: 'none',
            background: activeSubTab === t.id ? 'var(--blue)' : 'var(--surface)',
            color: activeSubTab === t.id ? '#fff' : 'var(--text-muted)',
            transition: 'all 0.2s'
          }}>
            <t.icon size={14} />
            {t.label}
          </button>
        ))}
      </div>

      {/* ── INTERACTIVE RECHARTS TREND CHART ── */}
      <div className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
              CPO Performance Trend Visualizer
            </h2>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Chronological progression graph for any selected CPO series</span>
          </div>

          {graphSeriesOptions.length > 0 && activeSelectedSeries && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-dim)' }}>SELECT TREND SERIES:</span>
              <select
                value={activeSelectedSeries.value}
                onChange={e => setSelectedGraphSeriesVal(e.target.value)}
                style={{
                  background: 'rgba(10,15,28,0.95)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '8px',
                  color: '#fff',
                  padding: '6px 12px',
                  fontSize: '0.8rem',
                  fontFamily: 'Montserrat, sans-serif',
                  minWidth: '220px',
                  outline: 'none',
                  cursor: 'pointer',
                  fontWeight: 700
                }}
              >
                {graphSeriesOptions.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div ref={chartRef} style={{ width: '100%', height: '280px', marginTop: '10px' }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={10} tickLine={false} />
              <YAxis stroke="var(--text-dim)" fontSize={10} tickLine={false} />
              <Tooltip
                contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.74rem' }}
                itemStyle={{ color: '#fff', fontSize: '0.74rem' }}
              />
              <Legend wrapperStyle={{ fontSize: 10, color: 'var(--text)' }} />
              <Line isAnimationActive={false} type="monotone" dataKey="CPO" stroke="var(--blue-light)" strokeWidth={3} dot={{ fill: 'var(--blue)', strokeWidth: 2 }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── SECTION 1: CPO OVERVIEW TABLE ── */}
      <div className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
              CPO Overview Summary
            </h2>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Overview of overall CPO, one time CPO, recurring CPO, journey CPO, and experimental CPO</span>
          </div>
          {renderTableControls(overviewTableRef, `CPO-Overview-${activeSubTab}`, showOverviewChart, setShowOverviewChart)}
        </div>

        {showOverviewChart && (
          <div style={{ width: '100%', height: '220px', marginBottom: '20px', paddingBottom: '15px', borderBottom: '1px solid var(--border)' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={overviewChartDataCombined} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                <YAxis stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                  labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.74rem' }}
                  itemStyle={{ fontSize: '0.74rem', color: '#fff' }}
                  formatter={(v) => fmtCurr(v)}
                />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Line isAnimationActive={false} type="monotone" dataKey="CPO_Total" name="Overall CPO" stroke="var(--blue-light)" strokeWidth={2.5} dot={{ r: 2 }} activeDot={{ r: 4 }} />
                <Line isAnimationActive={false} type="monotone" dataKey="Onetime" name="Onetime CPO" stroke="var(--amber-light)" strokeWidth={2.5} dot={{ r: 2 }} activeDot={{ r: 4 }} />
                <Line isAnimationActive={false} type="monotone" dataKey="Recurring" name="Recurring CPO" stroke="var(--green-light)" strokeWidth={2.5} dot={{ r: 2 }} activeDot={{ r: 4 }} />
                {journeyFilter !== 'Exclude' && <Line isAnimationActive={false} type="monotone" dataKey="Journey" name="Journey CPO" stroke="var(--purple-light)" strokeWidth={2.5} dot={{ r: 2 }} activeDot={{ r: 4 }} />}
                {experimentalFilter !== 'No' && <Line isAnimationActive={false} type="monotone" dataKey="Exp" name="Experimental CPO" stroke="var(--red-light)" strokeWidth={2.5} dot={{ r: 2 }} activeDot={{ r: 4 }} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        <div ref={overviewTableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '220px' }}>Metrics</th>
                {intervals.map(inter => (
                  <th key={inter.key} style={{ ...thStyle, textAlign: 'right', minWidth: '95px' }}>
                    {inter.label}
                  </th>
                ))}
                <th style={{ ...thStyle, textAlign: 'right', minWidth: '110px', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>
                  Average/Total
                </th>
              </tr>
            </thead>
            <tbody>
              {overviewRows.map((row, i) => {
                const trBg = row.label === 'CPO_Total' ? 'rgba(255,255,255,0.02)' : '';
                const tdColor = row.label === 'CPO_Total' ? 'var(--blue-light)' : 'var(--text-dim)';
                const tdWeight = row.label === 'CPO_Total' ? 800 : 600;

                return (
                  <tr key={i} style={{ background: trBg, borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = trBg}>
                    <td style={{ ...tdStyle, ...stickyTdStyle, textAlign: 'left', fontWeight: tdWeight, color: tdColor }}>{row.label}</td>
                    {row.intervalValues.map((val, idx) => {
                      const inter = intervals[idx];
                      return (
                        <td key={inter.key} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                          {renderCellWithDelta(val, row.intervalValues[idx - 1])}
                        </td>
                      );
                    })}
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>
                      {fmtCurr(row.overallValue)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── SECTION 2: CHANNEL-WISE CATEGORY MATRIX WoW ── */}
      <div className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
              Channel CPO Trends Matrix
            </h2>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Chronological progression mapping channels separated into Onetime + Recurring campaigns and Journey campaigns</span>
          </div>
          {renderTableControls(channelMatrixRef, `Channel-Category-Matrix-${activeSubTab}`, showChannelMatrixCharts, setShowChannelMatrixCharts)}
        </div>

        <div ref={channelMatrixRef} style={{ overflowX: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(480px, 1fr))', gap: '20px', minWidth: 0 }}>
          {/* Onetime + Recurring Matrix */}
          {journeyFilter !== 'Only' && (
            <div ref={onetimeRecurringRef} style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h3 style={{ fontSize: '0.78rem', color: 'var(--purple-light)', fontWeight: 800, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}><BarChart3 size={13} /> Onetime + Recurring CPO</h3>
                <ExportControls targetRef={onetimeRecurringRef} title={`Onetime-Recurring-CPO-Matrix-${activeSubTab}`} />
              </div>
              
              {showChannelMatrixCharts && (
                <div style={{ width: '100%', height: '160px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid var(--border)' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={channelNonJourneyChartData} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <YAxis stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <Tooltip
                        contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                        labelStyle={{ color: 'var(--purple-light)', fontWeight: 800, fontSize: '0.68rem' }}
                        itemStyle={{ fontSize: '0.68rem', color: '#fff' }}
                        formatter={(v) => fmtCurr(v)}
                      />
                      {channelsList.map(ch => (
                        <Line isAnimationActive={false} key={ch} type="monotone" dataKey={ch} name={channelLabels[ch] || ch} stroke={channelColors[ch]} strokeWidth={2} dot={{ r: 1 }} activeDot={{ r: 3 }} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, ...stickyThStyle, minWidth: '120px' }}>Interval</th>
                    {channelsList.map(ch => <th key={ch} style={{ ...thStyle, textAlign: 'right' }}>{channelLabels[ch]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {channelNonJourneyMatrix.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ ...tdStyle, ...stickyTdStyle, color: 'var(--text-muted)', fontWeight: 700 }}>{row.label}</td>
                      {row.channelValues.map((val, cIdx) => (
                        <td key={cIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                          {renderCellWithDelta(val, channelNonJourneyMatrix[idx - 1]?.channelValues[cIdx])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Onetime CPO Matrix */}
          {journeyFilter !== 'Only' && (
            <div ref={onetimeRef} style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h3 style={{ fontSize: '0.78rem', color: 'var(--blue-light)', fontWeight: 800, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}><BarChart3 size={13} /> Onetime CPO</h3>
                <ExportControls targetRef={onetimeRef} title={`Onetime-CPO-Matrix-${activeSubTab}`} />
              </div>
              
              {showChannelMatrixCharts && (
                <div style={{ width: '100%', height: '160px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid var(--border)' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={channelOnetimeChartData} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <YAxis stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <Tooltip
                        contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                        labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.68rem' }}
                        itemStyle={{ fontSize: '0.68rem', color: '#fff' }}
                        formatter={(v) => fmtCurr(v)}
                      />
                      {channelsList.map(ch => (
                        <Line isAnimationActive={false} key={ch} type="monotone" dataKey={ch} name={channelLabels[ch] || ch} stroke={channelColors[ch]} strokeWidth={2} dot={{ r: 1 }} activeDot={{ r: 3 }} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, ...stickyThStyle, minWidth: '120px' }}>Interval</th>
                    {channelsList.map(ch => <th key={ch} style={{ ...thStyle, textAlign: 'right' }}>{channelLabels[ch]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {channelOnetimeMatrix.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ ...tdStyle, ...stickyTdStyle, color: 'var(--text-muted)', fontWeight: 700 }}>{row.label}</td>
                      {row.channelValues.map((val, cIdx) => (
                        <td key={cIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                          {renderCellWithDelta(val, channelOnetimeMatrix[idx - 1]?.channelValues[cIdx])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Recurring CPO Matrix */}
          {journeyFilter !== 'Only' && (
            <div ref={recurringRef} style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h3 style={{ fontSize: '0.78rem', color: 'var(--green-light)', fontWeight: 800, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}><BarChart3 size={13} /> Recurring CPO</h3>
                <ExportControls targetRef={recurringRef} title={`Recurring-CPO-Matrix-${activeSubTab}`} />
              </div>
              
              {showChannelMatrixCharts && (
                <div style={{ width: '100%', height: '160px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid var(--border)' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={channelRecurringChartData} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <YAxis stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <Tooltip
                        contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                        labelStyle={{ color: 'var(--green-light)', fontWeight: 800, fontSize: '0.68rem' }}
                        itemStyle={{ fontSize: '0.68rem', color: '#fff' }}
                        formatter={(v) => fmtCurr(v)}
                      />
                      {channelsList.map(ch => (
                        <Line isAnimationActive={false} key={ch} type="monotone" dataKey={ch} name={channelLabels[ch] || ch} stroke={channelColors[ch]} strokeWidth={2} dot={{ r: 1 }} activeDot={{ r: 3 }} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, ...stickyThStyle, minWidth: '120px' }}>Interval</th>
                    {channelsList.map(ch => <th key={ch} style={{ ...thStyle, textAlign: 'right' }}>{channelLabels[ch]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {channelRecurringMatrix.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ ...tdStyle, ...stickyTdStyle, color: 'var(--text-muted)', fontWeight: 700 }}>{row.label}</td>
                      {row.channelValues.map((val, cIdx) => (
                        <td key={cIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                          {renderCellWithDelta(val, channelRecurringMatrix[idx - 1]?.channelValues[cIdx])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Journey CPO Matrix */}
          {journeyFilter !== 'Exclude' && (
            <div ref={journeyRef} style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h3 style={{ fontSize: '0.78rem', color: 'var(--amber-light)', fontWeight: 800, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}><BarChart3 size={13} /> Journey CPO</h3>
                <ExportControls targetRef={journeyRef} title={`Journey-CPO-Matrix-${activeSubTab}`} />
              </div>
              
              {showChannelMatrixCharts && (
                <div style={{ width: '100%', height: '160px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid var(--border)' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={channelJourneyChartData} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <YAxis stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <Tooltip
                        contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                        labelStyle={{ color: 'var(--amber-light)', fontWeight: 800, fontSize: '0.68rem' }}
                        itemStyle={{ fontSize: '0.68rem', color: '#fff' }}
                        formatter={(v) => fmtCurr(v)}
                      />
                      {channelsList.map(ch => (
                        <Line isAnimationActive={false} key={ch} type="monotone" dataKey={ch} name={channelLabels[ch] || ch} stroke={channelColors[ch]} strokeWidth={2} dot={{ r: 1 }} activeDot={{ r: 3 }} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, ...stickyThStyle, minWidth: '120px' }}>Interval</th>
                    {channelsList.map(ch => <th key={ch} style={{ ...thStyle, textAlign: 'right' }}>{channelLabels[ch]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {channelJourneyMatrix.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ ...tdStyle, ...stickyTdStyle, color: 'var(--text-muted)', fontWeight: 700 }}>{row.label}</td>
                      {row.channelValues.map((val, cIdx) => (
                        <td key={cIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                          {renderCellWithDelta(val, channelJourneyMatrix[idx - 1]?.channelValues[cIdx])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ── SECTION 3: PRODUCT LINE CPO (EXCLUDING JOURNEY) ── */}
      <div className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
              Product Line CPO Trends
            </h2>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {journeyFilter === 'Only' ? '* Note: Journey campaigns only.' : '* Note: Journey campaigns are completely excluded from this analysis.'}
            </span>
          </div>
          {renderTableControls(productTableRef, `Product-CPO-Trend-${activeSubTab}`, showProductChart, setShowProductChart)}
        </div>

        {showProductChart && productCpoRows.length > 0 && (
          <div style={{ width: '100%', height: '220px', marginBottom: '20px', paddingBottom: '15px', borderBottom: '1px solid var(--border)' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={productChartDataCombined} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                <YAxis stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                  labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.74rem' }}
                  itemStyle={{ fontSize: '0.74rem', color: '#fff' }}
                  formatter={(v) => fmtCurr(v)}
                />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                {productCpoRows.map((row, idx) => {
                  const colors = ['#60a5fa', '#34d399', '#a78bfa', '#fbbf24', '#f43f5e'];
                  return (
                    <Line isAnimationActive={false}
                      key={row.label}
                      type="monotone"
                      dataKey={row.label}
                      name={row.label.replace('CPO - ', '')}
                      stroke={colors[idx % colors.length]}
                      strokeWidth={2.5}
                      dot={{ r: 2 }}
                      activeDot={{ r: 4 }}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        <div ref={productTableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '220px' }}>Product segment</th>
                {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right', minWidth: '95px' }}>{inter.label}</th>)}
                <th style={{ ...thStyle, textAlign: 'right', minWidth: '110px', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Average</th>
              </tr>
            </thead>
            <tbody>
              {productCpoRows.map((row, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                  <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>{row.label}</td>
                  {row.intervalValues.map((val, iIdx) => (
                    <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                      {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                    </td>
                  ))}
                  <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                </tr>
              ))}
              {productCpoRows.length === 0 && (
                <tr>
                  <td colSpan={intervals.length + 2} style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-dim)', padding: '20px' }}>No product segment data available.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── SECTION 4: CHANNEL CPO (EXCLUDING JOURNEY) ── */}
      <div className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
              Channel wise CPO Trends
            </h2>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {journeyFilter === 'Only' ? '* Note: Journey campaigns only.' : '* Note: Journey campaigns are completely excluded from this analysis.'}
            </span>
          </div>
          {renderTableControls(channelTableRef, `Channel-CPO-Trend-${activeSubTab}`, showChannelChart, setShowChannelChart)}
        </div>

        {showChannelChart && channelCpoRows.length > 0 && (
          <div style={{ width: '100%', height: '220px', marginBottom: '20px', paddingBottom: '15px', borderBottom: '1px solid var(--border)' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={channelCpoChartDataCombined} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                <YAxis stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                  labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.74rem' }}
                  itemStyle={{ fontSize: '0.74rem', color: '#fff' }}
                  formatter={(v) => fmtCurr(v)}
                />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                {channelCpoRows.map(row => {
                  const cleanLabel = row.label.replace('CPO - ', '');
                  const rawCh = Object.keys(channelLabels).find(key => channelLabels[key] === cleanLabel) || cleanLabel.toUpperCase();
                  const color = channelColors[rawCh] || '#e5e7eb';
                  return (
                    <Line isAnimationActive={false}
                      key={row.label}
                      type="monotone"
                      dataKey={row.label}
                      name={cleanLabel}
                      stroke={color}
                      strokeWidth={2.5}
                      dot={{ r: 2 }}
                      activeDot={{ r: 4 }}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        <div ref={channelTableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '220px' }}>Channel</th>
                {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right', minWidth: '95px' }}>{inter.label}</th>)}
                <th style={{ ...thStyle, textAlign: 'right', minWidth: '110px', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Average</th>
              </tr>
            </thead>
            <tbody>
              {channelCpoRows.map((row, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                  <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>{row.label}</td>
                  {row.intervalValues.map((val, iIdx) => (
                    <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                      {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                    </td>
                  ))}
                  <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── SECTION 5: AUDIENCE CPO (EXCLUDING JOURNEY) ── */}
      <div className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
              Audience Segment CPO Trends
            </h2>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {journeyFilter === 'Only' ? '* Note: Journey campaigns only.' : '* Note: Journey campaigns are completely excluded from this analysis.'}
            </span>
          </div>
          {renderTableControls(audienceTableRef, `Audience-CPO-Trend-${activeSubTab}`, showAudienceChart, setShowAudienceChart)}
        </div>

        {showAudienceChart && audienceCpoRows.length > 0 && (
          <div style={{ width: '100%', height: '220px', marginBottom: '20px', paddingBottom: '15px', borderBottom: '1px solid var(--border)' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={audienceChartDataCombined} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                <YAxis stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                  labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.74rem' }}
                  itemStyle={{ fontSize: '0.74rem', color: '#fff' }}
                  formatter={(v) => fmtCurr(v)}
                />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                {audienceCpoRows.map((row, idx) => {
                  const colors = ['#a78bfa', '#fbbf24', '#f43f5e', '#60a5fa', '#34d399'];
                  return (
                    <Line isAnimationActive={false}
                      key={row.label}
                      type="monotone"
                      dataKey={row.label}
                      name={row.label.replace('CPO - ', '')}
                      stroke={colors[idx % colors.length]}
                      strokeWidth={2.5}
                      dot={{ r: 2 }}
                      activeDot={{ r: 4 }}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        <div ref={audienceTableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '220px' }}>Audience segment</th>
                {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right', minWidth: '95px' }}>{inter.label}</th>)}
                <th style={{ ...thStyle, textAlign: 'right', minWidth: '110px', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Average</th>
              </tr>
            </thead>
            <tbody>
              {audienceCpoRows.map((row, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                  <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>{row.label}</td>
                  {row.intervalValues.map((val, iIdx) => (
                    <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                      {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                    </td>
                  ))}
                  <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                </tr>
              ))}
              {audienceCpoRows.length === 0 && (
                <tr>
                  <td colSpan={intervals.length + 2} style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-dim)', padding: '20px' }}>No audience segment data available.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── SECTION 5B: EXPERIMENTAL CPO PERFORMANCE (EXCLUDING JOURNEY) ── */}
      {experimentalFilter !== 'No' && (
        <div className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div>
              <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--purple-light)' }}>
                Experimental CPO Trends
              </h2>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>* Note: Journey campaigns are completely excluded. Analysis is on Experimental campaigns only.</span>
            </div>
            {renderTableControls({ get current() { return document.getElementById('experimental-tables'); } }, `Experimental-CPO-Trends-${activeSubTab}`, showExperimentalCharts, setShowExperimentalCharts)}
          </div>

          <div id="experimental-tables" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px', minWidth: 0 }}>
            {/* Table 1: Overall Experimental CPO Trend */}
            <div style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
              <h3 style={{ fontSize: '0.78rem', color: 'var(--purple-light)', fontWeight: 800, textTransform: 'uppercase', marginBottom: '10px' }}>
                Overall Experimental Campaign CPO Trend
              </h3>
              
              {showExperimentalCharts && (
                <div style={{ width: '100%', height: '160px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid var(--border)' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={expOverallChartDataCombined} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <YAxis stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <Tooltip
                        contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                        labelStyle={{ color: 'var(--purple-light)', fontWeight: 800, fontSize: '0.68rem' }}
                        itemStyle={{ fontSize: '0.68rem', color: '#fff' }}
                        formatter={(v) => fmtCurr(v)}
                      />
                      <Line isAnimationActive={false} type="monotone" dataKey="CPO" name="Exp Campaigns CPO" stroke="var(--purple-light)" strokeWidth={2.5} dot={{ r: 2 }} activeDot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '220px' }}>Metric</th>
                      {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right', minWidth: '95px' }}>{inter.label}</th>)}
                      <th style={{ ...thStyle, textAlign: 'right', minWidth: '110px', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Average</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overviewRows.filter(row => row.label === 'Exp').map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>Experimental Campaigns CPO</td>
                        {row.intervalValues.map((val, iIdx) => (
                          <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                            {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                          </td>
                        ))}
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 2: Product Line x Experimental CPO Trend */}
            <div style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
              <h3 style={{ fontSize: '0.78rem', color: 'var(--purple-light)', fontWeight: 800, textTransform: 'uppercase', marginBottom: '10px' }}>
                Product Line x Experimental CPO Trend
              </h3>
              
              {showExperimentalCharts && productExpCpoRows.length > 0 && (
                <div style={{ width: '100%', height: '160px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid var(--border)' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={productExpChartDataCombined} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <YAxis stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                      <Tooltip
                        contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                        labelStyle={{ color: 'var(--purple-light)', fontWeight: 800, fontSize: '0.68rem' }}
                        itemStyle={{ fontSize: '0.68rem', color: '#fff' }}
                        formatter={(v) => fmtCurr(v)}
                      />
                      <Legend wrapperStyle={{ fontSize: 9 }} />
                      {productExpCpoRows.map((row, idx) => {
                        const colors = ['#60a5fa', '#34d399', '#a78bfa', '#fbbf24', '#f43f5e'];
                        return (
                          <Line isAnimationActive={false}
                            key={row.label}
                            type="monotone"
                            dataKey={row.label}
                            name={row.label}
                            stroke={colors[idx % colors.length]}
                            strokeWidth={2}
                            dot={{ r: 1 }}
                            activeDot={{ r: 3 }}
                          />
                        );
                      })}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '220px' }}>Product segment</th>
                      {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right', minWidth: '95px' }}>{inter.label}</th>)}
                      <th style={{ ...thStyle, textAlign: 'right', minWidth: '110px', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Average</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productExpCpoRows.map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>{row.label}</td>
                        {row.intervalValues.map((val, iIdx) => (
                          <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                            {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                          </td>
                        ))}
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                      </tr>
                    ))}
                    {productExpCpoRows.length === 0 && (
                      <tr>
                        <td colSpan={intervals.length + 2} style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-dim)', padding: '20px' }}>No experimental segment data available.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 3: Product Line x Channel Experimental CPO Trend */}
            <div style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
              <h3 style={{ fontSize: '0.78rem', color: 'var(--purple-light)', fontWeight: 800, textTransform: 'uppercase', marginBottom: '10px' }}>
                Product Line x Channel Experimental CPO Trend
              </h3>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '220px' }}>Product x Channel</th>
                      {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right', minWidth: '95px' }}>{inter.label}</th>)}
                      <th style={{ ...thStyle, textAlign: 'right', minWidth: '110px', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Average</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productChannelExpCpoRows.map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>{row.label}</td>
                        {row.intervalValues.map((val, iIdx) => (
                          <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                            {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                          </td>
                        ))}
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                      </tr>
                    ))}
                    {productChannelExpCpoRows.length === 0 && (
                      <tr>
                        <td colSpan={intervals.length + 2} style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-dim)', padding: '20px' }}>No experimental segment data available.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 4: Audience Type x Channel Experimental CPO Trend */}
            <div style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
              <h3 style={{ fontSize: '0.78rem', color: 'var(--purple-light)', fontWeight: 800, textTransform: 'uppercase', marginBottom: '10px' }}>
                Audience Type x Channel Experimental CPO Trend
              </h3>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '220px' }}>Audience x Channel</th>
                      {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right', minWidth: '95px' }}>{inter.label}</th>)}
                      <th style={{ ...thStyle, textAlign: 'right', minWidth: '110px', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Average</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audienceChannelExpCpoRows.map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>{row.label}</td>
                        {row.intervalValues.map((val, iIdx) => (
                          <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                            {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                          </td>
                        ))}
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                      </tr>
                    ))}
                    {audienceChannelExpCpoRows.length === 0 && (
                      <tr>
                        <td colSpan={intervals.length + 2} style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-dim)', padding: '20px' }}>No experimental segment data available.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 5: Product Line x Audience x Channel Experimental CPO Trend */}
            <div style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
              <h3 style={{ fontSize: '0.78rem', color: 'var(--purple-light)', fontWeight: 800, textTransform: 'uppercase', marginBottom: '10px' }}>
                Product Line x Audience x Channel Experimental CPO Trend
              </h3>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '240px' }}>Product x Audience x Channel</th>
                      {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right', minWidth: '95px' }}>{inter.label}</th>)}
                      <th style={{ ...thStyle, textAlign: 'right', minWidth: '110px', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Average</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productAudienceChannelExpCpoRows.map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>{row.label}</td>
                        {row.intervalValues.map((val, iIdx) => (
                          <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                            {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                          </td>
                        ))}
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                      </tr>
                    ))}
                    {productAudienceChannelExpCpoRows.length === 0 && (
                      <tr>
                        <td colSpan={intervals.length + 2} style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-dim)', padding: '20px' }}>No experimental segment data available.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 6: PRODUCT LINE CHANNEL MATRICES (EXCLUDING JOURNEY) ── */}
      <div className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
        <h2 className="section-title" style={{ margin: '0 0 14px 0', fontSize: '0.95rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
          Product Line-wise Channel CPO Matrices
        </h2>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '28px', minWidth: 0 }}>
          {/* With Recurring */}
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#fff', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--blue-light)' }}></span>
              WITH RECURRING CAMPAIGNS (ONETIME + RECURRING)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(480px, 1fr))', gap: '20px', minWidth: 0 }}>
              {productChanMatrixWithRec.map((pGroup, gIdx) => (
                <div key={gIdx} style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--blue-light)', fontWeight: 800, textTransform: 'uppercase' }}>{pGroup.productLabel} Segment</span>
                    <ExportControls targetRef={{ get current() { return document.getElementById(`with-rec-ch-${pGroup.productLabel}`); } }} title={`${pGroup.productLabel}-With-Rec-Channel`} />
                  </div>
                  <div id={`with-rec-ch-${pGroup.productLabel}`} style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr>
                          <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '120px' }}>Channel</th>
                          {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right' }}>{inter.label}</th>)}
                          <th style={{ ...thStyle, textAlign: 'right', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Avg</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pGroup.rows.map((row, rIdx) => (
                          <tr key={rIdx} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ ...tdStyle, ...stickyTdStyle, color: 'var(--text-muted)', fontWeight: 700 }}>{row.label}</td>
                            {row.intervalValues.map((val, iIdx) => (
                              <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                                {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                              </td>
                            ))}
                            <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Without Recurring */}
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#fff', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--amber-light)' }}></span>
              WITHOUT RECURRING CAMPAIGNS (ONETIME ONLY)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(480px, 1fr))', gap: '20px', minWidth: 0 }}>
              {productChanMatrixWithoutRec.map((pGroup, gIdx) => (
                <div key={gIdx} style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--amber-light)', fontWeight: 800, textTransform: 'uppercase' }}>{pGroup.productLabel} Segment</span>
                    <ExportControls targetRef={{ get current() { return document.getElementById(`without-rec-ch-${pGroup.productLabel}`); } }} title={`${pGroup.productLabel}-Without-Rec-Channel`} />
                  </div>
                  <div id={`without-rec-ch-${pGroup.productLabel}`} style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr>
                          <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '120px' }}>Channel</th>
                          {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right' }}>{inter.label}</th>)}
                          <th style={{ ...thStyle, textAlign: 'right', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Avg</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pGroup.rows.map((row, rIdx) => (
                          <tr key={rIdx} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ ...tdStyle, ...stickyTdStyle, color: 'var(--text-muted)', fontWeight: 700 }}>{row.label}</td>
                            {row.intervalValues.map((val, iIdx) => (
                              <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                                {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                              </td>
                            ))}
                            <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── SECTION 7: PRODUCT LINE AUDIENCE MATRICES (EXCLUDING JOURNEY) ── */}
      <div className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
        <h2 className="section-title" style={{ margin: '0 0 14px 0', fontSize: '0.95rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
          Product Line-wise Audience CPO Matrices
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(480px, 1fr))', gap: '20px', minWidth: 0 }}>
          {productAudMatrixData.map((pGroup, gIdx) => (
            <div key={gIdx} style={{ background: 'var(--bg2)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)', minWidth: 0, overflowX: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--blue-light)', fontWeight: 800, textTransform: 'uppercase' }}>{pGroup.productLabel} Segment</span>
                <ExportControls targetRef={{ get current() { return document.getElementById(`aud-matrix-${pGroup.productLabel}`); } }} title={`${pGroup.productLabel}-Audience-Matrix`} />
              </div>
              <div id={`aud-matrix-${pGroup.productLabel}`} style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '120px' }}>Audience</th>
                      {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right' }}>{inter.label}</th>)}
                      <th style={{ ...thStyle, textAlign: 'right', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pGroup.rows.map((row, rIdx) => (
                      <tr key={rIdx} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ ...tdStyle, ...stickyTdStyle, color: 'var(--text-muted)', fontWeight: 700 }}>{row.label}</td>
                        {row.intervalValues.map((val, iIdx) => (
                          <td key={iIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                            {renderCellWithDelta(val, row.intervalValues[iIdx - 1])}
                          </td>
                        ))}
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>{fmtCurr(row.overallValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )}

      {/* ── SECTION 8: JOURNEY CPO DETAIL ANALYSIS ── */}
      {activeTab === 'journey' && (
      <div className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '12px', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              Journey CPO Detailed Analysis
            </h2>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Granular CPO tracking, week-by-week pivot mapping, and product-line comparison for Journeys</span>
          </div>

          {/* Sub-tab selection */}
          <div style={{ display: 'flex', background: 'var(--surface2)', borderRadius: '8px', padding: '2px', border: '1px solid var(--border)' }}>
            {[
              { id: 'channel-matrix', label: 'CHANNEL CPO' },
              { id: 'weekly-pivot', label: 'WEEKLY PIVOT' },
              { id: 'compare-matrix', label: 'CPO COMPARISON' }
            ].map(opt => (
              <button
                key={opt.id}
                onClick={() => setActiveJourneyTableTab(opt.id)}
                style={{
                  padding: '6px 12px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  background: activeJourneyTableTab === opt.id ? 'var(--blue)' : 'transparent',
                  color: activeJourneyTableTab === opt.id ? '#fff' : 'var(--text-dim)',
                  transition: 'all 0.15s'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Export Controls for active tab */}
          <div>
            <ExportControls
              targetRef={
                activeJourneyTableTab === 'channel-matrix'
                  ? journeyChannelTableRef
                  : activeJourneyTableTab === 'weekly-pivot'
                    ? journeyWeeklyTableRef
                    : journeyCompareTableRef
              }
              title={
                activeJourneyTableTab === 'channel-matrix'
                  ? `Journey-Channel-CPO-${activeSubTab}`
                  : activeJourneyTableTab === 'weekly-pivot'
                    ? `Journey-Weekly-CPO-Pivot-${activeSubTab}`
                    : `Journey-vs-Campaign-CPO-Comparison-${activeSubTab}`
              }
            />
          </div>
        </div>

        {/* Tab 1: Journey Channel CPO Matrix */}
        {activeJourneyTableTab === 'channel-matrix' && (
          <div>
            <div ref={journeyChannelTableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '220px' }}>Journey Name</th>
                    <th style={{ ...thStyle, textAlign: 'right', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Overall CPO</th>
                    {channelsList.map(ch => (
                      <th key={ch} style={{ ...thStyle, textAlign: 'right' }}>
                        {channelLabels[ch]} CPO
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {journeyCpoData.channelMatrixRows.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>{row.name}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>
                        {fmtCurr(row.overallCpo)}
                        <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', fontWeight: 500, marginTop: '2px' }}>
                          Orders: {row.overallOrders.toLocaleString('en-IN')}
                        </div>
                      </td>
                      {channelsList.map(ch => (
                        <td key={ch} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600 }}>
                          {fmtCurr(row[ch])}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {journeyCpoData.channelMatrixRows.length === 0 && (
                    <tr>
                      <td colSpan={channelsList.length + 2} style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-dim)', padding: '24px' }}>
                        No Journey data available for the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Journey Weekly CPO Pivot */}
        {activeJourneyTableTab === 'weekly-pivot' && (
          <div>
            <div ref={journeyWeeklyTableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '220px' }}>Journey Name</th>
                    <th style={{ ...thStyle, textAlign: 'right', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Overall CPO</th>
                    {journeyCpoData.weeks.slice(0, 10).map(wKey => (
                      <th key={wKey} style={{ ...thStyle, textAlign: 'right', minWidth: '100px' }}>
                        {journeyCpoData.weekLabels[wKey]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {journeyCpoData.weekPivotRows.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                      <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>{row.name}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>
                        {fmtCurr(row.overallCpo)}
                        <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', fontWeight: 500, marginTop: '2px' }}>
                          Orders: {row.overallOrders.toLocaleString('en-IN')}
                        </div>
                      </td>
                      {journeyCpoData.weeks.slice(0, 10).map(wKey => (
                        <td key={wKey} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600 }}>
                          {fmtCurr(row[wKey])}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {journeyCpoData.weekPivotRows.length === 0 && (
                    <tr>
                      <td colSpan={12} style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-dim)', padding: '24px' }}>
                        No Journey data available for the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {journeyCpoData.weeks.length > 10 && (
              <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: '8px', textAlign: 'right' }}>
                * Showing the latest 10 weeks out of {journeyCpoData.weeks.length} weeks total.
              </div>
            )}
          </div>
        )}

        {/* Tab 3: CPO Comparison (Journey vs Campaign) */}
        {activeJourneyTableTab === 'compare-matrix' && (
          <div>
            <div ref={journeyCompareTableRef} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '180px' }}>Product Line</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Journey CPO</th>
                    <th style={{ ...thStyle, textAlign: 'right', color: 'var(--text-dim)' }}>Journey Orders</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Campaign CPO (CO+CR)</th>
                    <th style={{ ...thStyle, textAlign: 'right', color: 'var(--text-dim)' }}>Campaign Orders</th>
                    <th style={{ ...thStyle, textAlign: 'right', color: 'var(--blue-light)', background: 'rgba(37,99,235,0.06)', borderLeft: '1px solid var(--border)' }}>CPO Delta</th>
                    <th style={{ ...thStyle, textAlign: 'right', color: 'var(--green-light)', background: 'rgba(16,185,129,0.06)' }}>Improvement %</th>
                  </tr>
                </thead>
                <tbody>
                  {productLineCpoComparison.map((row, idx) => {
                    const deltaColor = row.delta > 0 ? 'var(--green-light)' : row.delta < 0 ? 'var(--red-light)' : '#fff';
                    const imprColor = row.pctImpr > 0 ? 'var(--green-light)' : row.pctImpr < 0 ? 'var(--red-light)' : '#fff';
                    
                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                        <td style={{ ...tdStyle, ...stickyTdStyle, color: '#fff', fontWeight: 700 }}>{row.product}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600 }}>{fmtCurr(row.journeyCpo)}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: 'var(--text-muted)' }}>{row.journeyOrders.toLocaleString('en-IN')}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600 }}>{fmtCurr(row.nonJourneyCpo)}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: 'var(--text-muted)' }}>{row.nonJourneyOrders.toLocaleString('en-IN')}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: deltaColor, background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>
                          {row.delta > 0 ? `+${fmtCurr(row.delta)}` : row.delta < 0 ? `-${fmtCurr(Math.abs(row.delta))}` : '—'}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: imprColor, background: 'rgba(16,185,129,0.02)' }}>
                          {row.pctImpr !== 0 ? `${row.pctImpr.toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                  {productLineCpoComparison.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ ...tdStyle, textAlign: 'center', color: 'var(--text-dim)', padding: '24px' }}>
                        No product segments found for comparison.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: '8px', padding: '0 4px' }}>
              * CPO Delta = Campaign CPO - Journey CPO. A positive delta/improvement percentage indicates that Journey campaigns have a **lower/better CPO** compared to one-time and recurring campaigns.
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}

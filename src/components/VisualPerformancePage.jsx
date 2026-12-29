import { useState, useMemo, useEffect, useRef } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { startOfDay, subDays, addDays, format } from 'date-fns';
import {
  CalendarDays, Clock, CalendarRange, Eye, EyeOff, SlidersHorizontal,
  TrendingUp, TrendingDown, Scale, ChevronDown, ChevronUp, Calendar,
  Download, RotateCcw
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LabelList } from 'recharts';
import { ResponsiveContainer } from './LazyResponsiveContainer';
import { ExportControls } from './ExportControls';
import { Sel } from './PageFilterBar';
import { calcMetrics } from '../hooks/useData';
import 'papaparse';
import { toPng } from 'html-to-image';

const toOpt = v => ({ value: v, label: v });

const fmtCurr = v => {
  if (v === null || v === undefined || isNaN(v) || v === 0) return '—';
  return `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const fmtNum = v => {
  if (v === null || v === undefined || isNaN(v)) return '—';
  return Number(v).toLocaleString('en-IN');
};

const fmtCompact = (v, metricId) => {
  if (v === null || v === undefined || isNaN(v) || v === 0) return '';
  const cfg = METRICS_CONFIG.find(m => m.id === metricId);
  if (!cfg) return v.toString();
  if (cfg.isRate) return `${Number(v).toFixed(1)}%`;
  
  let suffix = '';
  let value = Number(v);
  if (value >= 10000000) { // 1 Crore
    value = value / 10000000;
    suffix = 'Cr';
  } else if (value >= 100000) { // 1 Lakh
    value = value / 100000;
    suffix = 'L';
  } else if (value >= 1000) {
    value = value / 1000;
    suffix = 'k';
  }
  
  const formattedNum = value.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1
  }) + suffix;

  if (cfg.isCurr) {
    return `₹${formattedNum}`;
  }
  return formattedNum;
};

const getDeltaInfo = (metricId, targetVal, compareVal) => {
  if (compareVal === 0 || compareVal === null || compareVal === undefined) {
    if (targetVal > 0) return { pct: 100, text: '+100%', isPositive: metricId !== 'cost' && metricId !== 'cpo' && metricId !== 'cpc' };
    return { pct: 0, text: '0%', isNeutral: true };
  }
  const pct = ((targetVal - compareVal) / compareVal) * 100;
  const isIncrease = pct > 0;
  const absPct = Math.abs(pct);
  const text = `${isIncrease ? '+' : '-'}${absPct.toFixed(1)}%`;
  
  // Spend, CPO, CPC: decrease is good (isPositive = true), increase is bad (isPositive = false)
  const isCostMetric = ['cost', 'cpo', 'cpc'].includes(metricId);
  const isPositive = isCostMetric ? !isIncrease : isIncrease;
  
  return { pct, text, isPositive, isNeutral: pct === 0 };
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

const METRICS_CONFIG = [
  { id: 'sent', label: 'Sent Volume', type: 'volume', color: '#3b82f6', isRate: false, isCurr: false },
  { id: 'delivered', label: 'Delivered Volume', type: 'volume', color: '#06b6d4', isRate: false, isCurr: false },
  { id: 'clicks', label: 'Click Volume', type: 'volume', color: '#ec4899', isRate: false, isCurr: false },
  { id: 'orders', label: 'CRM Orders', type: 'volume', color: '#10b981', isRate: false, isCurr: false },
  { id: 'cost', label: 'Total Spend', type: 'volume', color: '#ef4444', isRate: false, isCurr: true },
  { id: 'ctr', label: 'CTR (%)', type: 'ratio', color: '#fb923c', isRate: true, isCurr: false },
  { id: 'cr', label: 'CR (%)', type: 'ratio', color: '#f43f5e', isRate: true, isCurr: false },
  { id: 'cpo', label: 'CPO (₹)', type: 'ratio', color: '#84cc16', isRate: false, isCurr: true },
  { id: 'cpc', label: 'CPC (₹)', type: 'ratio', color: '#f59e0b', isRate: false, isCurr: true },
  { id: 'campCount', label: 'Campaign Count', type: 'volume', color: '#14b8a6', isRate: false, isCurr: false }
];

const channelLabels = {
  'PUSH': 'Push',
  'WHATSAPP': 'WhatsApp',
  'SMS': 'SMS',
  'EMAIL': 'Email',
  'RCS': 'RCS'
};

const toChannelOpt = v => ({ value: v, label: channelLabels[v] || v });

const EMPTY_METRICS = calcMetrics([]);

export function VisualPerformancePage({ rawData: crmRawDataRaw }) {
  const crmRawData = useMemo(() => {
    return (crmRawDataRaw || []).map(r => {
      let ch = (r.channel || '').toUpperCase();
      const rawChannel = r.rawChannel || r.channel; // KEEP ORIGINAL CHANNEL E.G. W0, PNS, PS
      if (ch === 'PNS' || ch === 'PS' || ch === 'P6') ch = 'PUSH';
      else if (ch === 'W' || ch === 'W3') ch = 'WHATSAPP';
      else if (ch === 'S') ch = 'SMS';
      else if (ch === 'E') ch = 'EMAIL';
      return {
        ...r,
        rawChannel,
        channel: ch
      };
    });
  }, [crmRawDataRaw]);

  // Page level tabs and states
  const [activeSubTab, setActiveSubTab] = useState('weekly'); // 'daily', 'weekly', 'monthly'
  const [viewMode, setViewMode] = useState('grid'); // 'combined' or 'grid'
  const [showValues, setShowValues] = useState(false);

  // Refs for chart downloading
  const compareChartRef = useRef(null);
  const unifiedChartRef = useRef(null);
  const gridChartRefs = useRef({});
  
  // Checklist for active metrics to display
  const [activeMetrics, setActiveMetrics] = useState(['sent', 'orders', 'ctr', 'cpo']);

  // Filters State
  const [productFilter, setProductFilter] = useState([]);
  const [audienceFilter, setAudienceFilter] = useState([]);
  const [channelFilter, setChannelFilter] = useState([]);
  const [campaignTypeFilter, setCampaignTypeFilter] = useState([]); // Array of strings
  const [experimentalFilter, setExperimentalFilter] = useState('All'); // 'All', 'Yes', 'No'
  const [pushCostFilter, setPushCostFilter] = useState('Default');
  const [waTemplateFilter, setWaTemplateFilter] = useState('All');
  const [idQuery, setIdQuery] = useState('');
  const [showAdditional, setShowAdditional] = useState(false);
  const [globalSegKey, setGlobalSegKey] = useState('combinedSegment');
  const [globalSegVals, setGlobalSegVals] = useState([]);

  // Cascading dropdown items
  const uniqueProducts = useMemo(() => {
    const s = new Set();
    const len = crmRawData.length;
    for (let i = 0; i < len; i++) {
      const p = crmRawData[i].productSegment;
      if (p) s.add(p);
    }
    return Array.from(s).sort();
  }, [crmRawData]);

  const uniqueAudiences = useMemo(() => {
    const s = new Set();
    const len = crmRawData.length;
    for (let i = 0; i < len; i++) {
      const a = crmRawData[i].audienceType;
      if (a) s.add(a);
    }
    return Array.from(s).sort();
  }, [crmRawData]);

  const uniqueChannels = useMemo(() => {
    const s = new Set();
    const len = crmRawData.length;
    for (let i = 0; i < len; i++) {
      const c = crmRawData[i].channel;
      if (c) s.add(c);
    }
    return Array.from(s).sort();
  }, [crmRawData]);

  const uniqueGlobalSegVals = useMemo(() => {
    const vals = new Set();
    const len = crmRawData.length;
    for (let i = 0; i < len; i++) {
      const c = crmRawData[i];
      if (globalSegKey === 'anySeg') {
        if (c.seg1 && c.seg1 !== 'Unknown' && c.seg1 !== '') vals.add(c.seg1);
        if (c.seg2 && c.seg2 !== 'Unknown' && c.seg2 !== '') vals.add(c.seg2);
        if (c.seg3 && c.seg3 !== 'Unknown' && c.seg3 !== '') vals.add(c.seg3);
        if (c.seg4 && c.seg4 !== 'Unknown' && c.seg4 !== '') vals.add(c.seg4);
      } else {
        let val = 'Unknown';
        if (globalSegKey === 'combinedSegment') val = c.combinedSegment;
        else if (globalSegKey === 'seg1') val = c.seg1;
        else if (globalSegKey === 'seg2') val = c.seg2;
        else if (globalSegKey === 'seg3') val = c.seg3;
        else if (globalSegKey === 'seg4') val = c.seg4;
        if (val) vals.add(val);
      }
    }
    return Array.from(vals).sort().filter(v => v !== 'Unknown' && v !== '');
  }, [crmRawData, globalSegKey]);

  const { maxDate } = useMemo(() => {
    if (!crmRawData.length) return { maxDate: new Date() };
    let maxT = 0;
    crmRawData.forEach(d => {
      const t = d.Campaign_Start_Date.getTime();
      if (t > maxT) maxT = t;
    });
    return { maxDate: new Date(maxT) };
  }, [crmRawData]);

  const [startDate, setStartDate] = useState(() => subDays(maxDate, 90));
  const [endDate, setEndDate] = useState(() => maxDate);

  const [compStartDate, setCompStartDate] = useState(() => subDays(subDays(maxDate, 90), 91));
  const [compEndDate, setCompEndDate] = useState(() => subDays(subDays(maxDate, 90), 1));
  const [comparisonPreset, setComparisonPreset] = useState('previous_period'); // 'previous_period', 'previous_year', 'custom'
  

  useEffect(() => {
    if (comparisonPreset === 'previous_period' && startDate && endDate) {
      const diffMs = endDate.getTime() - startDate.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
      setCompStartDate(subDays(startDate, diffDays + 1));
      setCompEndDate(subDays(startDate, 1));
    } else if (comparisonPreset === 'previous_year' && startDate && endDate) {
      const cStart = new Date(startDate);
      cStart.setFullYear(cStart.getFullYear() - 1);
      const cEnd = new Date(endDate);
      cEnd.setFullYear(cEnd.getFullYear() - 1);
      setCompStartDate(cStart);
      setCompEndDate(cEnd);
    }
  }, [startDate, endDate, comparisonPreset]);

  const resetFilters = () => {
    setProductFilter([]);
    setAudienceFilter([]);
    setChannelFilter([]);
    setCampaignTypeFilter('All');
    setExperimentalFilter('All');
    setPushCostFilter('Default');
    setWaTemplateFilter('All');
    setIdQuery('');
    setStartDate(subDays(maxDate, 90));
    setEndDate(maxDate);
    setComparisonPreset('previous_period');
    setGlobalSegKey('combinedSegment');
    setGlobalSegVals([]);
  };

  const handleExportCSV = () => {
    if (!filteredData || filteredData.length === 0) {
      alert("No data available to export.");
      return;
    }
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
    link.setAttribute("download", `visual_performance_filtered_raw_data_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const toggleMetric = (metricId) => {
    setActiveMetrics(prev => {
      if (prev.includes(metricId)) {
        if (prev.length <= 1) return prev; // Keep at least one metric active
        return prev.filter(id => id !== metricId);
      }
      return [...prev, metricId];
    });
  };

  // Apply filters on standard raw campaign dataset (Journey campaign data completely excluded)
  const filteredData = useMemo(() => {
    const startMs = startDate ? startOfDay(startDate).getTime() : null;
    const endMs = endDate ? startOfDay(endDate).getTime() : null;

    const hasProd = productFilter.length > 0;
    const hasAud = audienceFilter.length > 0;
    const hasChan = channelFilter.length > 0;
    const hasCamp = campaignTypeFilter.length > 0;
    const isExpYes = experimentalFilter === 'Yes';
    const isExpNo = experimentalFilter === 'No';
    const hasWa = waTemplateFilter !== 'All';
    const hasGlobalSeg = globalSegVals.length > 0;
    const isAnySeg = globalSegKey === 'anySeg';

    let cleanIds = null;
    if (idQuery) {
      cleanIds = idQuery.split(/[,;\s\r\n]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
      if (cleanIds.length === 0) cleanIds = null;
    }

    const base = crmRawData.filter(d => {
      const dateMs = d.dateMs;
      if (startMs && dateMs < startMs) return false;
      if (endMs && dateMs > endMs) return false;

      if (hasProd && !productFilter.includes(d.productSegment)) return false;
      if (hasAud && !audienceFilter.includes(d.audienceType)) return false;
      if (hasChan && !channelFilter.includes(d.channel)) return false;
      if (hasCamp && !campaignTypeFilter.includes(d.campaignType)) return false;

      if (isExpYes && !d.isExperimental) return false;
      if (isExpNo && d.isExperimental) return false;

      if (hasWa && d.waTemplateType !== waTemplateFilter) return false;

      if (hasGlobalSeg) {
        if (isAnySeg) {
          const m1 = d.seg1 && globalSegVals.includes(d.seg1);
          const m2 = d.seg2 && globalSegVals.includes(d.seg2);
          const m3 = d.seg3 && globalSegVals.includes(d.seg3);
          const m4 = d.seg4 && globalSegVals.includes(d.seg4);
          if (!(m1 || m2 || m3 || m4)) return false;
        } else {
          let val = 'Unknown';
          if (globalSegKey === 'combinedSegment') val = d.combinedSegment;
          else if (globalSegKey === 'seg1') val = d.seg1;
          else if (globalSegKey === 'seg2') val = d.seg2;
          else if (globalSegKey === 'seg3') val = d.seg3;
          else if (globalSegKey === 'seg4') val = d.seg4;
          if (!val || !globalSegVals.includes(val)) return false;
        }
      }

      if (cleanIds) {
        const cId = String(d.campaign_id || d['Campaign ID'] || d.Campaign_ID || d.campaignName || d.campaign_name || '').toLowerCase().trim();
        if (!cleanIds.some(id => cId.includes(id))) return false;
      }

      return true;
    });

    if (pushCostFilter === '0') {
      return base.map(d => {
        const channelVal = (d.rawChannel || d.channel || '').toUpperCase();
        if (channelVal === 'PNS' || channelVal === 'PS' || channelVal.includes('PUSH')) {
          return { ...d, cost: 0 };
        }
        return d;
      });
    }

    return base;
  }, [crmRawData, startDate, endDate, productFilter, audienceFilter, channelFilter, campaignTypeFilter, experimentalFilter, pushCostFilter, waTemplateFilter, idQuery, globalSegKey, globalSegVals]);


  // Chronological column intervals
  const intervals = useMemo(() => {
    const map = {};
    filteredData.forEach(r => {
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
  }, [filteredData, activeSubTab]);

  // High performance pre-group interval mappings to avoid lag
  const groupedIntervalData = useMemo(() => {
    const map = {};
    intervals.forEach(inter => { map[inter.key] = []; });
    filteredData.forEach(r => {
      let k;
      if (activeSubTab === 'daily') k = r.dateStr;
      else if (activeSubTab === 'weekly') k = r.weeklyKey;
      else k = r.monthKey;
      if (map[k]) map[k].push(r);
    });
    return map;
  }, [intervals, filteredData, activeSubTab]);


  // Product / channel breakdown per interval, computed once (the summary tables used to
  // re-filter the whole dataset for every cell on every render).
  const breakdown = useMemo(() => {
    const group = (rows, keyFn) => {
      const m = {};
      for (let i = 0; i < rows.length; i++) {
        const k = keyFn(rows[i]);
        (m[k] || (m[k] = [])).push(rows[i]);
      }
      return m;
    };
    const byProduct = {};
    const byChannel = {};
    intervals.forEach((inter) => {
      const rows = groupedIntervalData[inter.key] || [];
      Object.entries(group(rows, (r) => r.productSegment)).forEach(([k, rs]) => { (byProduct[k] || (byProduct[k] = {}))[inter.key] = calcMetrics(rs); });
      Object.entries(group(rows, (r) => r.channel)).forEach(([k, rs]) => { (byChannel[k] || (byChannel[k] = {}))[inter.key] = calcMetrics(rs); });
    });
    const productOverall = {};
    Object.entries(group(filteredData, (r) => r.productSegment)).forEach(([k, rs]) => { productOverall[k] = calcMetrics(rs); });
    const channelOverall = {};
    Object.entries(group(filteredData, (r) => r.channel)).forEach(([k, rs]) => { channelOverall[k] = calcMetrics(rs); });
    return { byProduct, byChannel, productOverall, channelOverall };
  }, [intervals, groupedIntervalData, filteredData]);

  // Compute calculated values per interval for each metric
  const computedIntervalValues = useMemo(() => {
    return intervals.map(inter => {
      const rows = groupedIntervalData[inter.key] || [];
      const metrics = calcMetrics(rows);
      return {
        name: inter.label,
        key: inter.key,
        ...metrics,
      };
    });
  }, [intervals, groupedIntervalData]);

  // Total summary for metrics
  const overallMetrics = useMemo(() => {
    return calcMetrics(filteredData);
  }, [filteredData]);

  const targetMetrics = overallMetrics;

  // Comparison period filtered data
  const comparePeriodData = useMemo(() => {
    const compStartMs = compStartDate ? startOfDay(compStartDate).getTime() : null;
    const compEndMs = compEndDate ? startOfDay(compEndDate).getTime() : null;

    const hasProd = productFilter.length > 0;
    const hasAud = audienceFilter.length > 0;
    const hasChan = channelFilter.length > 0;
    const hasCamp = campaignTypeFilter.length > 0;
    const isExpYes = experimentalFilter === 'Yes';
    const isExpNo = experimentalFilter === 'No';
    const hasWa = waTemplateFilter !== 'All';
    const hasGlobalSeg = globalSegVals.length > 0;
    const isAnySeg = globalSegKey === 'anySeg';

    return crmRawData.filter(d => {
      const dateMs = d.dateMs;
      if (compStartMs && dateMs < compStartMs) return false;
      if (compEndMs && dateMs > compEndMs) return false;

      if (hasProd && !productFilter.includes(d.productSegment)) return false;
      if (hasAud && !audienceFilter.includes(d.audienceType)) return false;
      if (hasChan && !channelFilter.includes(d.channel)) return false;
      if (hasCamp && !campaignTypeFilter.includes(d.campaignType)) return false;

      if (isExpYes && !d.isExperimental) return false;
      if (isExpNo && d.isExperimental) return false;

      if (hasWa && d.waTemplateType !== waTemplateFilter) return false;

      if (hasGlobalSeg) {
        if (isAnySeg) {
          const m1 = d.seg1 && globalSegVals.includes(d.seg1);
          const m2 = d.seg2 && globalSegVals.includes(d.seg2);
          const m3 = d.seg3 && globalSegVals.includes(d.seg3);
          const m4 = d.seg4 && globalSegVals.includes(d.seg4);
          if (!(m1 || m2 || m3 || m4)) return false;
        } else {
          let val = 'Unknown';
          if (globalSegKey === 'combinedSegment') val = d.combinedSegment;
          else if (globalSegKey === 'seg1') val = d.seg1;
          else if (globalSegKey === 'seg2') val = d.seg2;
          else if (globalSegKey === 'seg3') val = d.seg3;
          else if (globalSegKey === 'seg4') val = d.seg4;
          if (!val || !globalSegVals.includes(val)) return false;
        }
      }

      return true;
    });
  }, [crmRawData, compStartDate, compEndDate, productFilter, audienceFilter, channelFilter, campaignTypeFilter, experimentalFilter, waTemplateFilter, globalSegKey, globalSegVals]);


  const compareMetrics = useMemo(() => {
    return calcMetrics(comparePeriodData);
  }, [comparePeriodData]);

  // State to hold the selected metric for graphical comparison
  const [compareChartMetric, setCompareChartMetric] = useState('orders'); // Defaults to Order Success

  // Performance Optimization: Pre-group target and comparison data by date in O(M) time
  const targetGroupedByDate = useMemo(() => {
    const map = {};
    filteredData.forEach(r => {
      const k = r.dateStr;
      if (!map[k]) map[k] = [];
      map[k].push(r);
    });
    return map;
  }, [filteredData]);

  const compareGroupedByDate = useMemo(() => {
    const map = {};
    comparePeriodData.forEach(r => {
      const k = r.dateStr;
      if (!map[k]) map[k] = [];
      map[k].push(r);
    });
    return map;
  }, [comparePeriodData]);

  // Dual-Period Daily comparison data builder (linear O(N) lookup time)
  const compareChartData = useMemo(() => {
    if (!startDate || !endDate || !compStartDate || !compEndDate) return [];
    
    const diffMs = endDate.getTime() - startDate.getTime();
    const targetDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    
    const compDiffMs = compEndDate.getTime() - compStartDate.getTime();
    const compareDays = Math.round(compDiffMs / (1000 * 60 * 60 * 24));
    
    const maxDays = Math.max(targetDays, compareDays);
    const data = [];
    
    for (let i = 0; i <= maxDays; i++) {
      const targetD = addDays(startDate, i);
      const compareD = addDays(compStartDate, i);
      
      const isTargetValid = i <= targetDays;
      const isCompareValid = i <= compareDays;
      
      const targetKey = targetD.getFullYear() + '-' + String(targetD.getMonth() + 1).padStart(2, '0') + '-' + String(targetD.getDate()).padStart(2, '0');
      const compareKey = compareD.getFullYear() + '-' + String(compareD.getMonth() + 1).padStart(2, '0') + '-' + String(compareD.getDate()).padStart(2, '0');
      
      const targetRows = isTargetValid ? (targetGroupedByDate[targetKey] || []) : [];
      const targetM = calcMetrics(targetRows);
      
      const compareRows = isCompareValid ? (compareGroupedByDate[compareKey] || []) : [];
      const compareM = calcMetrics(compareRows);
      
      data.push({
        dayIndex: i + 1,
        name: `Day ${i + 1}`,
        targetDateLabel: isTargetValid ? format(targetD, 'dd MMM') : '',
        compareDateLabel: isCompareValid ? format(compareD, 'dd MMM') : '',
        label: `${isTargetValid ? format(targetD, 'dd MMM') : ''} vs ${isCompareValid ? format(compareD, 'dd MMM') : ''}`,
        // Target Period Metrics
        target_sent: targetM.sent,
        target_delivered: targetM.delivered,
        target_clicks: targetM.clicks,
        target_orders: targetM.orders,
        target_cost: targetM.cost,
        target_ctr: targetM.ctr,
        target_cr: targetM.cr,
        target_cpo: targetM.cpo,
        target_cpc: targetM.cpc,
        target_campCount: targetM.campCount,
        // Compare Period Metrics
        compare_sent: compareM.sent,
        compare_delivered: compareM.delivered,
        compare_clicks: compareM.clicks,
        compare_orders: compareM.orders,
        compare_cost: compareM.cost,
        compare_ctr: compareM.ctr,
        compare_cr: compareM.cr,
        compare_cpo: compareM.cpo,
        compare_cpc: compareM.cpc,
        compare_campCount: compareM.campCount,
      });
    }
    return data;
  }, [startDate, endDate, compStartDate, compEndDate, targetGroupedByDate, compareGroupedByDate]);

  const activeFiltersLabel = useMemo(() => {
    const parts = [];
    if (productFilter.length > 0) parts.push(`Product: ${productFilter.join(', ')}`);
    if (audienceFilter.length > 0) parts.push(`Audience: ${audienceFilter.join(', ')}`);
    if (channelFilter.length > 0) parts.push(`Channel: ${channelFilter.join(', ')}`);
    if (campaignTypeFilter.length > 0) parts.push(`Campaign: ${campaignTypeFilter.join(', ')}`);
    if (experimentalFilter !== 'All') parts.push(`Exp: ${experimentalFilter}`);
    return parts.length > 0 ? parts.join(' | ') : 'All Data';
  }, [productFilter, audienceFilter, channelFilter, campaignTypeFilter, experimentalFilter]);

  const SUB_TABS = [
    { id: 'daily', label: 'Day on Day', icon: Clock },
    { id: 'weekly', label: 'Week by Week', icon: CalendarDays },
    { id: 'monthly', label: 'Month on Month', icon: CalendarRange },
    { id: 'compare', label: 'Period Compare', icon: Scale }
  ];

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

  return (
    <div>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px', background: 'rgba(15,23,42,0.4)', padding: '16px 20px', borderRadius: '16px', border: '1px solid var(--border)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.5px', color: 'var(--text)' }}>Visual Performance Dashboard</h1>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px' }}>Granular volumetric and conversion trends interactive graphics analysis panel</div>
        </div>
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
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Product Line</div>
            <Sel options={uniqueProducts.map(toOpt)} value={productFilter.map(toOpt)}
              onChange={opts => setProductFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All segments..." isMulti />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '160px', flex: '1 1 150px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Audience</div>
            <Sel options={uniqueAudiences.map(toOpt)} value={audienceFilter.map(toOpt)}
              onChange={opts => setAudienceFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All audiences..." isMulti />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '160px', flex: '1 1 150px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Channel</div>
            <Sel options={uniqueChannels.map(toChannelOpt)} value={channelFilter.map(toChannelOpt)}
              onChange={opts => setChannelFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All channels..." isMulti />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '135px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Campaign Type</div>
            <Sel options={['CO', 'CR', 'CS', 'CJ'].map(v => ({ value: v, label: v === 'CO' ? 'Onetime (CO)' : v === 'CR' ? 'Recurring (CR)' : v === 'CS' ? 'Sale (CS)' : 'Journey (CJ)' }))}
              value={campaignTypeFilter.map(v => ({ value: v, label: v === 'CO' ? 'Onetime (CO)' : v === 'CR' ? 'Recurring (CR)' : v === 'CS' ? 'Sale (CS)' : 'Journey (CJ)' }))}
              onChange={opts => setCampaignTypeFilter(opts ? opts.map(o => o.value) : [])}
              placeholder="All Types..." isMulti />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '110px' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Experimental</div>
            <Sel options={['All', 'Yes', 'No'].map(toOpt)} 
              value={['All', 'Yes', 'No'].map(toOpt).find(o => o.value === (experimentalFilter || 'All'))}
              onChange={o => setExperimentalFilter(o?.value || 'All')} isClearable={false} placeholder="" />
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

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: '150px', flex: '1 1 140px' }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Segment Key</div>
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

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: '200px', flex: '1 1 180px' }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Segment Value</div>
              <Sel 
                options={uniqueGlobalSegVals.map(toOpt)} 
                value={globalSegVals.map(toOpt)} 
                onChange={opts => setGlobalSegVals(opts ? opts.map(o => o.value) : [])} 
                placeholder="All (Multi-select)..."
                isMulti
                isClearable
              />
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

      {/* Metrics Checklist Panel */}
      <div className="section-card" style={{ padding: '16px 20px', marginBottom: '22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '12px' }}>
          <SlidersHorizontal size={14} color="var(--purple-light)" />
          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--purple-light)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Show/Hide Metrics Series</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {METRICS_CONFIG.map(m => {
            const active = activeMetrics.includes(m.id);
            return (
              <button
                key={m.id}
                onClick={() => toggleMetric(m.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: `1px solid ${active ? m.color : 'var(--border)'}`,
                  background: active ? `${m.color}15` : 'var(--surface)',
                  color: active ? '#fff' : 'var(--text-muted)',
                  transition: 'all 0.15s'
                }}
              >
                {active ? <Eye size={13} color={m.color} /> : <EyeOff size={13} />}
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-tabs Navigation (Daily, Weekly, Monthly, Compare) and View Mode switch */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '12px', marginBottom: '22px', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Show with values checkbox */}
          <label style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.76rem',
            fontWeight: 700,
            color: 'var(--text)',
            cursor: 'pointer',
            padding: '6px 12px',
            borderRadius: '8px',
            background: showValues ? 'rgba(59,130,246,0.12)' : 'var(--surface)',
            border: `1px solid ${showValues ? 'var(--blue)' : 'var(--border)'}`,
            transition: 'all 0.2s',
            userSelect: 'none'
          }}>
            <input
              type="checkbox"
              checked={showValues}
              onChange={e => setShowValues(e.target.checked)}
              style={{
                cursor: 'pointer',
                accentColor: 'var(--blue)',
                margin: 0
              }}
            />
            <span>Show with Values</span>
          </label>

          {activeSubTab !== 'compare' && (
            <div style={{ display: 'flex', background: 'var(--surface)', borderRadius: '8px', padding: '2px', border: '1px solid var(--border)' }}>
            <button
              onClick={() => setViewMode('grid')}
              style={{
                padding: '6px 12px',
                fontSize: '0.7rem',
                fontWeight: 700,
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                background: viewMode === 'grid' ? 'var(--blue)' : 'transparent',
                color: viewMode === 'grid' ? '#fff' : 'var(--text-dim)',
                transition: 'all 0.15s'
              }}
            >
              GRID VIEW
            </button>
            <button
              onClick={() => setViewMode('combined')}
              style={{
                padding: '6px 12px',
                fontSize: '0.7rem',
                fontWeight: 700,
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                background: viewMode === 'combined' ? 'var(--blue)' : 'transparent',
                color: viewMode === 'combined' ? '#fff' : 'var(--text-dim)',
                transition: 'all 0.15s'
              }}
            >
              COMBINED GRAPH
            </button>
          </div>
        )}
        </div>
      </div>

      {/* ── COMPARISON VIEW SECTION (activeSubTab === 'compare') ── */}
      {activeSubTab === 'compare' && (
        <div>
          {/* Comparison Controls Bar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px', background: 'rgba(13,18,32,0.8)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px 20px' }}>
            
            {/* Preset Selector */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Comparison Type</div>
              <div style={{ display: 'flex', background: 'rgba(10,15,28,0.8)', borderRadius: '7px', padding: '2px', border: '1px solid rgba(255,255,255,0.1)' }}>
                <button
                  onClick={() => setComparisonPreset('previous_period')}
                  style={{
                    padding: '6px 12px', fontSize: '0.72rem', fontWeight: 700, border: 'none', borderRadius: '5px', cursor: 'pointer',
                    background: comparisonPreset === 'previous_period' ? 'var(--blue)' : 'transparent',
                    color: comparisonPreset === 'previous_period' ? '#fff' : 'var(--text-dim)',
                    transition: 'all 0.15s'
                  }}
                >
                  PREV PERIOD
                </button>
                <button
                  onClick={() => setComparisonPreset('previous_year')}
                  style={{
                    padding: '6px 12px', fontSize: '0.72rem', fontWeight: 700, border: 'none', borderRadius: '5px', cursor: 'pointer',
                    background: comparisonPreset === 'previous_year' ? 'var(--blue)' : 'transparent',
                    color: comparisonPreset === 'previous_year' ? '#fff' : 'var(--text-dim)',
                    transition: 'all 0.15s'
                  }}
                >
                  PREV YEAR
                </button>
                <button
                  onClick={() => setComparisonPreset('custom')}
                  style={{
                    padding: '6px 12px', fontSize: '0.72rem', fontWeight: 700, border: 'none', borderRadius: '5px', cursor: 'pointer',
                    background: comparisonPreset === 'custom' ? 'var(--blue)' : 'transparent',
                    color: comparisonPreset === 'custom' ? '#fff' : 'var(--text-dim)',
                    transition: 'all 0.15s'
                  }}
                >
                  CUSTOM RANGE
                </button>
              </div>
            </div>

            {/* Target & Compare Ranges Display */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center' }}>
              {/* Target Range (Readonly/Sync Indicator) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Target Period (Synced)</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '7px', padding: '6px 12px', color: '#fff', fontSize: '0.78rem', fontWeight: 600 }}>
                  <Calendar size={14} color="var(--blue-light)" />
                  {startDate && endDate ? `${format(startDate, 'dd MMM yy')} to ${format(endDate, 'dd MMM yy')}` : 'No date range'}
                </div>
              </div>

              <div style={{ color: 'var(--text-dim)', fontSize: '1rem', marginTop: '14px', fontWeight: 300 }}>vs</div>

              {/* Compare Range Pickers / Display */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Compare Period {comparisonPreset !== 'custom' && '(Auto-calculated)'}
                </div>
                {comparisonPreset === 'custom' ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(10,15,28,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', padding: '4px 9px' }}>
                    <CalendarDays size={14} color="var(--purple-light)" />
                    <DatePicker selected={compStartDate} onChange={setCompStartDate}
                      dateFormat="dd MMM yyyy" customInput={<input style={dpInputStyle} />}
                      placeholderText="Pick start" selectStart startDate={compStartDate} endDate={compEndDate}
                      portalId="portal-root"
                    />
                    <span style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}>to</span>
                    <DatePicker selected={compEndDate} onChange={setCompEndDate}
                      dateFormat="dd MMM yyyy" customInput={<input style={dpInputStyle} />}
                      placeholderText="Pick end" selectEnd startDate={compStartDate} endDate={compEndDate} minDate={compStartDate}
                      portalId="portal-root"
                    />
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '7px', padding: '6px 12px', color: 'var(--purple-light)', fontSize: '0.78rem', fontWeight: 600 }}>
                    <Calendar size={14} color="var(--purple-light)" />
                    {compStartDate && compEndDate ? `${format(compStartDate, 'dd MMM yy')} to ${format(compEndDate, 'dd MMM yy')}` : 'No date range'}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Comparison Metric Cards Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '14px', marginBottom: '22px' }}>
            {METRICS_CONFIG.map(m => {
              const targetVal = targetMetrics[m.id] || 0;
              const compareVal = compareMetrics[m.id] || 0;
              const delta = getDeltaInfo(m.id, targetVal, compareVal);

              // Share calculation for progress bar
              const totalVal = Math.max(0, targetVal) + Math.max(0, compareVal);
              const targetShare = totalVal ? (targetVal / totalVal) * 100 : 50;
              const compareShare = totalVal ? (compareVal / totalVal) * 100 : 50;

              // Format values beautifully
              const formatVal = (v) => {
                if (m.isCurr) return fmtCurr(v);
                if (m.isRate) return `${Number(v).toFixed(2)}%`;
                return fmtNum(v);
              };

              return (
                <div 
                  key={m.id} 
                  style={{
                    background: 'rgba(15,23,42,0.4)',
                    border: '1px solid var(--border)',
                    borderLeft: `4px solid ${m.color}`,
                    borderRadius: '8px',
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    transition: 'all 0.2s',
                    position: 'relative',
                    overflow: 'hidden'
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.boxShadow = `0 4px 12px -2px ${m.color}20`;
                    e.currentTarget.style.borderColor = 'rgba(255,255,255,0.15)';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.transform = '';
                    e.currentTarget.style.boxShadow = '';
                    e.currentTarget.style.borderColor = 'var(--border)';
                  }}
                >
                  <div>
                    {/* Metric Name */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                        {m.label}
                      </span>
                      <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: m.color }} />
                    </div>

                    {/* Main Target Period Value */}
                    <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>
                      {formatVal(targetVal)}
                    </div>

                    {/* Comparison value */}
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: '2px' }}>
                      vs <span style={{ fontWeight: 600 }}>{formatVal(compareVal)}</span>
                    </div>
                  </div>

                  {/* Progress representation bar */}
                  <div>
                    <div style={{ display: 'flex', height: '4px', borderRadius: '2px', overflow: 'hidden', margin: '10px 0 6px 0', background: 'rgba(255,255,255,0.06)' }}>
                      <div style={{ width: `${targetShare}%`, background: m.color, height: '100%', borderRadius: '2px 0 0 2px' }} title={`Target Period: ${targetShare.toFixed(0)}%`} />
                      <div style={{ width: `${compareShare}%`, background: 'rgba(255,255,255,0.15)', height: '100%', borderRadius: '0 2px 2px 0' }} title={`Compare Period: ${compareShare.toFixed(0)}%`} />
                    </div>

                    {/* Comparison badge pill */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
                      <span style={{ fontSize: '0.58rem', color: 'var(--text-dim)' }}>Share: {targetShare.toFixed(0)}% / {compareShare.toFixed(0)}%</span>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '2px',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        background: delta.isNeutral ? 'rgba(255,255,255,0.08)' : (delta.isPositive ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)'),
                        border: delta.isNeutral ? '1px solid rgba(255,255,255,0.15)' : (delta.isPositive ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(239,68,68,0.3)'),
                        color: delta.isNeutral ? 'var(--text-muted)' : (delta.isPositive ? '#10b981' : '#ef4444'),
                      }}>
                        {!delta.isNeutral && (delta.isPositive === (delta.pct > 0) ? <TrendingUp size={11} /> : <TrendingDown size={11} />)}
                        {delta.text}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Graphical Comparison Card (Spikes & Dips Overlay) */}
          <div ref={compareChartRef} className="section-card" style={{ padding: '20px', marginBottom: '22px', minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <TrendingUp size={16} />
                  Graphical Trend Comparison (Spikes & Dips Overlay)
                </h3>
                <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Overlapping relative daily timeline chart showing target vs compare values | {activeFiltersLabel}</span>
              </div>
              
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {/* Metric Selector Pills inside the graph card */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgba(10,15,28,0.5)', padding: '3px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                  {METRICS_CONFIG.map(m => {
                    const active = compareChartMetric === m.id;
                    return (
                      <button
                        key={m.id}
                        onClick={() => setCompareChartMetric(m.id)}
                        style={{
                          padding: '4px 8px',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          borderRadius: '6px',
                          border: 'none',
                          cursor: 'pointer',
                          background: active ? m.color : 'transparent',
                          color: active ? '#fff' : 'var(--text-muted)',
                          transition: 'all 0.15s'
                        }}
                      >
                        {m.label.replace(' Volume', '').replace(' Success', '')}
                      </button>
                    );
                  })}
                </div>

                {/* Download PNG Button */}
                <button
                  onClick={async () => {
                    if (!compareChartRef.current) return;
                    try {
                      const dataUrl = await toPng(compareChartRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: '#0a0f1c' });
                      const link = document.createElement('a');
                      link.download = `crm-trend-comparison-${format(new Date(), 'yyyyMMdd-HHmm')}.png`;
                      link.href = dataUrl;
                      link.click();
                    } catch (err) {
                      console.error('Download failed', err);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '6px 10px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    borderRadius: '8px',
                    cursor: 'pointer',
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--text-muted)',
                    transition: 'all 0.2s',
                    height: '32px'
                  }}
                  title="Download Chart as PNG"
                >
                  <Download size={12} /> PNG
                </button>
              </div>
            </div>

            {/* Chart container */}
            <div style={{ width: '100%', height: '320px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={compareChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    {METRICS_CONFIG.map(m => (
                      <linearGradient key={m.id} id={`grad-compare-${m.id}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={m.color} stopOpacity={0.2}/>
                        <stop offset="95%" stopColor={m.color} stopOpacity={0.0}/>
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                  <YAxis stroke="var(--text-dim)" fontSize={9} tickLine={false} tickFormatter={v => fmtCompact(v, compareChartMetric)} />
                  <Tooltip
                    contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                    labelStyle={{ color: '#fff', fontWeight: 800, fontSize: '0.74rem' }}
                    itemStyle={{ fontSize: '0.72rem' }}
                    formatter={(val, name) => {
                      const cfg = METRICS_CONFIG.find(m => m.id === compareChartMetric);
                      if (!cfg) return [val, name];
                      const label = name === 'Target Period' ? 'Target Period' : 'Compare Period';
                      if (cfg.isCurr) return [fmtCurr(val), label];
                      if (cfg.isRate) return [`${Number(val).toFixed(2)}%`, label];
                      return [fmtNum(val), label];
                    }}
                    labelFormatter={(label, payload) => {
                      if (payload && payload[0]) {
                        return `Timeline: ${payload[0].payload.label}`;
                      }
                      return label;
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Area isAnimationActive={false}
                    type="monotone"
                    dataKey={`target_${compareChartMetric}`}
                    name="Target Period"
                    stroke={METRICS_CONFIG.find(m => m.id === compareChartMetric)?.color || '#3b82f6'}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill={`url(#grad-compare-${compareChartMetric})`}
                    dot={{ fill: METRICS_CONFIG.find(m => m.id === compareChartMetric)?.color || '#3b82f6', strokeWidth: 1, r: 2 }}
                  >
                    {showValues && (
                      <LabelList
                        dataKey={`target_${compareChartMetric}`}
                        position="top"
                        offset={8}
                        style={{ fill: METRICS_CONFIG.find(m => m.id === compareChartMetric)?.color || '#3b82f6', fontSize: 8, fontWeight: 700, pointerEvents: 'none' }}
                        formatter={(v) => fmtCompact(v, compareChartMetric)}
                      />
                    )}
                  </Area>
                  <Area isAnimationActive={false}
                    type="monotone"
                    dataKey={`compare_${compareChartMetric}`}
                    name="Compare Period"
                    stroke="rgba(255,255,255,0.4)"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    fillOpacity={0.05}
                    fill="rgba(255,255,255,0.05)"
                    dot={{ fill: 'rgba(255,255,255,0.4)', strokeWidth: 1, r: 2 }}
                  >
                    {showValues && (
                      <LabelList
                        dataKey={`compare_${compareChartMetric}`}
                        position="top"
                        offset={8}
                        style={{ fill: 'rgba(255,255,255,0.6)', fontSize: 8, fontWeight: 700, pointerEvents: 'none' }}
                        formatter={(v) => fmtCompact(v, compareChartMetric)}
                      />
                    )}
                  </Area>
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ── STANDARD CHRONOLOGICAL TREND VIEWS (activeSubTab !== 'compare') ── */}
      {activeSubTab !== 'compare' && (
        <div>
          {/* ── CHARTS VIEW ── */}
          {viewMode === 'combined' ? (
            /* Combined Multi-Axis Line/Area Graph */
            <div ref={unifiedChartRef} className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div>
                  <h2 className="section-title" style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)' }}>
                    Unified Multi-Axis CPO & Volumetric Graph
                  </h2>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Left axis: Volumes/Spend (₹) · Right axis: Rates (%) & CPO | {activeFiltersLabel}</span>
                </div>

                {/* Download PNG Button */}
                <button
                  onClick={async () => {
                    if (!unifiedChartRef.current) return;
                    try {
                      const dataUrl = await toPng(unifiedChartRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: '#0a0f1c' });
                      const link = document.createElement('a');
                      link.download = `crm-unified-chart-${format(new Date(), 'yyyyMMdd-HHmm')}.png`;
                      link.href = dataUrl;
                      link.click();
                    } catch (err) {
                      console.error('Download failed', err);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '6px 10px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    borderRadius: '8px',
                    cursor: 'pointer',
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--text-muted)',
                    transition: 'all 0.2s',
                    height: '32px'
                  }}
                  title="Download Chart as PNG"
                >
                  <Download size={12} /> PNG
                </button>
              </div>

              <div style={{ width: '100%', height: '360px', marginTop: '10px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={computedIntervalValues} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      {METRICS_CONFIG.map(m => (
                        <linearGradient key={m.id} id={`grad-${m.id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={m.color} stopOpacity={0.2}/>
                          <stop offset="95%" stopColor={m.color} stopOpacity={0.0}/>
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={10} tickLine={false} />
                    <YAxis yAxisId="left" stroke="var(--text-dim)" fontSize={10} tickLine={false} tickFormatter={v => fmtCompact(v, activeMetrics[0] || 'spend')} />
                    <YAxis yAxisId="right" orientation="right" stroke="var(--text-dim)" fontSize={10} tickLine={false} tickFormatter={v => {
                        if (activeMetrics.length === 0) return v;
                        const rateMetric = activeMetrics.find(m => {
                          const c = METRICS_CONFIG.find(mc => mc.id === m);
                          return c && (c.isRate || m === 'cpo');
                        }) || activeMetrics[0];
                        return fmtCompact(v, rateMetric);
                    }} />
                    <Tooltip
                      contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                      labelStyle={{ color: 'var(--blue-light)', fontWeight: 800, fontSize: '0.74rem' }}
                      itemStyle={{ fontSize: '0.74rem' }}
                      formatter={(val, name) => {
                        const cfg = METRICS_CONFIG.find(m => m.id === name);
                        if (!cfg) return [val, name];
                        if (cfg.isCurr) return [fmtCurr(val), cfg.label];
                        if (cfg.isRate) return [`${Number(val).toFixed(2)}%`, cfg.label];
                        return [fmtNum(val), cfg.label];
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    {activeMetrics.map(mId => {
                      const cfg = METRICS_CONFIG.find(m => m.id === mId);
                      if (!cfg) return null;
                      const isRightAxis = cfg.isRate || mId === 'cpo';
                      return (
                        <Area isAnimationActive={false}
                          key={mId}
                          yAxisId={isRightAxis ? 'right' : 'left'}
                          type="monotone"
                          dataKey={mId}
                          name={mId}
                          stroke={cfg.color}
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill={`url(#grad-${mId})`}
                          dot={{ fill: cfg.color, strokeWidth: 1, r: 2 }}
                        >
                          {showValues && (
                            <LabelList
                              dataKey={mId}
                              position="top"
                              offset={8}
                              style={{ fill: cfg.color, fontSize: 8, fontWeight: 700, pointerEvents: 'none' }}
                              formatter={(v) => fmtCompact(v, mId)}
                            />
                          )}
                        </Area>
                      );
                    })}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : (
            /* Standalone Metric Area Graph Cards Grid */
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(480px, 1fr))', gap: '20px', marginBottom: '24px', minWidth: 0 }}>
              {activeMetrics.map(mId => {
                const cfg = METRICS_CONFIG.find(m => m.id === mId);
                if (!cfg) return null;
                return (
                  <div key={mId} ref={el => gridChartRefs.current[mId] = el} className="section-card" style={{ padding: '20px', minWidth: 0, overflowX: 'auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', color: cfg.color }}>
                          {cfg.label} Trend
                        </h3>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Chronological {activeSubTab} progression | {activeFiltersLabel}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fff' }}>
                          {cfg.isCurr ? fmtCurr(overallMetrics[mId]) : cfg.isRate ? `${overallMetrics[mId].toFixed(2)}%` : fmtNum(overallMetrics[mId])}
                        </div>
                        {/* Download PNG Button */}
                        <button
                          onClick={async () => {
                            const refEl = gridChartRefs.current[mId];
                            if (!refEl) return;
                            try {
                              const dataUrl = await toPng(refEl, { cacheBust: true, pixelRatio: 2, backgroundColor: '#0a0f1c' });
                              const link = document.createElement('a');
                              link.download = `crm-${mId}-trend-${format(new Date(), 'yyyyMMdd-HHmm')}.png`;
                              link.href = dataUrl;
                              link.click();
                            } catch (err) {
                              console.error('Download failed', err);
                            }
                          }}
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
                            background: 'var(--surface)',
                            color: 'var(--text-muted)',
                            transition: 'all 0.2s'
                          }}
                          title="Download Chart as PNG"
                        >
                          <Download size={10} /> PNG
                        </button>
                      </div>
                    </div>

                    <div style={{ width: '100%', height: '220px' }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={computedIntervalValues} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id={`grad-grid-${mId}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={cfg.color} stopOpacity={0.25}/>
                              <stop offset="95%" stopColor={cfg.color} stopOpacity={0.0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                          <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={9} tickLine={false} />
                          <YAxis stroke="var(--text-dim)" fontSize={9} tickLine={false} tickFormatter={v => fmtCompact(v, mId)} />
                          <Tooltip
                            contentStyle={{ background: 'rgba(10,15,28,0.95)', border: '1px solid var(--border)', borderRadius: '8px' }}
                            labelStyle={{ color: cfg.color, fontWeight: 800, fontSize: '0.7rem' }}
                            itemStyle={{ fontSize: '0.7rem', color: '#fff' }}
                            formatter={(val) => cfg.isCurr ? fmtCurr(val) : cfg.isRate ? `${Number(val).toFixed(2)}%` : fmtNum(val)}
                          />
                          <Area isAnimationActive={false}
                            type="monotone"
                            dataKey={mId}
                            stroke={cfg.color}
                            strokeWidth={2.5}
                            fillOpacity={1}
                            fill={`url(#grad-grid-${mId})`}
                            dot={{ fill: cfg.color, strokeWidth: 1, r: 2 }}
                          >
                            {showValues && (
                              <LabelList
                                dataKey={mId}
                                position="top"
                                offset={8}
                                style={{ fill: cfg.color, fontSize: 8, fontWeight: 700, pointerEvents: 'none' }}
                                formatter={(v) => fmtCompact(v, mId)}
                              />
                            )}
                          </Area>
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ── SUMMARY TABLES PER ACTIVE METRICS (WITH FREEZED COLUMNS) ── */}
          {activeMetrics.map(mId => {
            const cfg = METRICS_CONFIG.find(m => m.id === mId);
            if (!cfg) return null;
            const tableRef = { current: document.getElementById(`table-container-${mId}`) };
            
            return (
              <div key={mId} className="section-card" style={{ padding: '20px', marginBottom: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                  <div>
                    <h2 className="section-title" style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', color: cfg.color }}>
                      {cfg.label} Detailed Summary Table
                    </h2>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Granular crossing breakdown by Product segment and Channel crossings | {activeFiltersLabel}</span>
                  </div>
                  <ExportControls targetRef={tableRef} title={`${cfg.label}-Detailed-Summary`} />
                </div>

                <div id={`table-container-${mId}`} style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg2)', minWidth: 0 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={{ ...thStyle, ...stickyThStyle, textAlign: 'left', minWidth: '180px' }}>Segment / Channel</th>
                        {intervals.map(inter => <th key={inter.key} style={{ ...thStyle, textAlign: 'right', minWidth: '95px' }}>{inter.label}</th>)}
                        <th style={{ ...thStyle, textAlign: 'right', minWidth: '110px', background: 'rgba(37,99,235,0.06)', color: 'var(--blue-light)', borderLeft: '1px solid var(--border)' }}>Average</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Product segment breakdown rows */}
                      {uniqueProducts.map((ps, pIdx) => {
                        const displayPs = ps;
const rowValues = intervals.map(inter => {
                          const metrics = breakdown.byProduct[ps]?.[inter.key] || EMPTY_METRICS;
                          return metrics[mId] || 0;
                        });
                        const overallRowVal = (breakdown.productOverall[ps] || EMPTY_METRICS)[mId] || 0;

                        return (
                          <tr key={`p-${pIdx}`} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                            <td style={{ ...tdStyle, ...stickyTdStyle, color: 'var(--blue-light)', fontWeight: 800 }}>Product: {displayPs}</td>
                            {rowValues.map((val, rIdx) => (
                              <td key={rIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                                {cfg.isCurr ? fmtCurr(val) : cfg.isRate ? `${val.toFixed(2)}%` : fmtNum(val)}
                              </td>
                            ))}
                            <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--blue-light)', background: 'rgba(37,99,235,0.02)', borderLeft: '1px solid var(--border)' }}>
                              {cfg.isCurr ? fmtCurr(overallRowVal) : cfg.isRate ? `${overallRowVal.toFixed(2)}%` : fmtNum(overallRowVal)}
                            </td>
                          </tr>
                        );
                      })}

                      {/* Channel segment breakdown rows */}
                      {uniqueChannels.map((ch, cIdx) => {
                        const rowValues = intervals.map(inter => {
                          const metrics = breakdown.byChannel[ch]?.[inter.key] || EMPTY_METRICS;
                          return metrics[mId] || 0;
                        });
                        const overallRowVal = (breakdown.channelOverall[ch] || EMPTY_METRICS)[mId] || 0;

                        return (
                          <tr key={`c-${cIdx}`} style={{ borderBottom: '1px solid var(--border)' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                            <td style={{ ...tdStyle, ...stickyTdStyle, color: 'var(--green-light)', fontWeight: 800 }}>Channel: {channelLabels[ch] || ch}</td>
                            {rowValues.map((val, rIdx) => (
                              <td key={rIdx} style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: val ? '#fff' : 'var(--text-muted)' }}>
                                {cfg.isCurr ? fmtCurr(val) : cfg.isRate ? `${val.toFixed(2)}%` : fmtNum(val)}
                              </td>
                            ))}
                            <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: 'var(--green-light)', background: 'rgba(16,185,129,0.02)', borderLeft: '1px solid var(--border)' }}>
                              {cfg.isCurr ? fmtCurr(overallRowVal) : cfg.isRate ? `${overallRowVal.toFixed(2)}%` : fmtNum(overallRowVal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}

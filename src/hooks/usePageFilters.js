import { useState, useMemo, useEffect, useCallback, useDeferredValue } from 'react';
import { subDays, isEqual, startOfDay, subMonths } from 'date-fns';
import { calcMetrics, calcDailyAvg, calcYTDAvg } from './useData';

function activeSet(data, key, cutoffMs = null) {
  if (!data || !data.length) return [];
  const s = new Set();
  const len = data.length;
  for (let i = 0; i < len; i++) {
    const d = data[i];
    if (cutoffMs && d.Campaign_Start_Date.getTime() < cutoffMs) continue;
    if (d[key]) s.add(d[key]);
  }
  return Array.from(s).sort();
}


// One shared empty list, so an unset filter keeps the same identity between renders.
const NO_FILTER = [];
const asList = (v) => (Array.isArray(v) ? v : NO_FILTER);

function usePersistentState(key, initialValue) {
  const [state, setState] = useState(() => {
    try {
      const item = window.sessionStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch {
      return initialValue;
    }
  });

  // Also listen for changes to sessionStorage from other pages
  // But standard useEffect is fine for this app
  
  useEffect(() => {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Storage is full or blocked: the filter still works, it just isn't remembered.
    }
  }, [key, state]);

  return [state, setState];
}

function getClosestDate(idealDate, allDates) {
  if (!idealDate || !allDates || !allDates.length) return null;
  const idealMs = startOfDay(idealDate).getTime();
  return allDates.reduce((closest, d) => {
    const dMs = startOfDay(d).getTime();
    if (Math.abs(dMs - idealMs) < Math.abs(startOfDay(closest).getTime() - idealMs)) {
      return d;
    }
    return closest;
  }, allDates[0]);
}

export function usePageFilters(rawData, opts = {}) {
  const pk = opts.pageKey || 'global';
  const {  ignoreDateFilters = false } = opts;

  const [product, setProductRaw] = usePersistentState(`${pk}_product`, []);
  const [yearFilter, setYearRaw] = usePersistentState(`${pk}_year`, 'All');
  const [monthFilter, setMonthRaw] = usePersistentState(`${pk}_month`, 'All');
  const [channelFilter, setChannelFilter] = usePersistentState(`${pk}_channel`, (pk === 'comms' || pk === 'comms_local') ? ['PNS', 'PS'] : []);
  const [audienceFilter, setAudienceFilter] = usePersistentState(`${pk}_audience`, []);
  const [campaignTypeFilter, setCampaignTypeFilter] = usePersistentState(`${pk}_camptype`, pk === 'recurring' ? ['CR'] : pk === 'journey' ? [] : ['CO', 'CR', 'CS']);
  const [marketingTypeFilter, setMarketingTypeFilter] = usePersistentState(`${pk}_mktgtype`, []);
  const [experimentalFilter, setExperimentalFilter] = usePersistentState(`${pk}_exp`, 'No');
  const [combinedSegmentFilter, setCombinedSegmentFilter] = usePersistentState(`${pk}_combinedSeg`, []);
  const [seg1Filter, setSeg1Filter] = usePersistentState(`${pk}_seg1`, []);
  const [seg2Filter, setSeg2Filter] = usePersistentState(`${pk}_seg2`, []);
  const [seg3Filter, setSeg3Filter] = usePersistentState(`${pk}_seg3`, []);
  const [seg4Filter, setSeg4Filter] = usePersistentState(`${pk}_seg4`, []);
  const [globalSegKey, setGlobalSegKey] = usePersistentState(`${pk}_globalSegKey`, 'combinedSegment');
  const [globalSegVals, setGlobalSegVals] = usePersistentState(`${pk}_globalSegVals`, []);
  const [customTargetDate, setCustomTargetDate] = useState(null);
  const [customCompareDate, setCustomCompareDate] = useState(null);
  const [compareMode, setCompareMode] = useState('Yesterday');
  const [pushCostFilter, setPushCostFilter] = usePersistentState(`${pk}_pushCost`, 'Default');
  const [waTemplateFilter, setWaTemplateFilter] = usePersistentState(`${pk}_waTemplate`, 'All');
  const [ageGroupFilter, setAgeGroupFilter] = usePersistentState(`${pk}_ageGroup`, []);
  const [locationFilter, setLocationFilter] = usePersistentState(`${pk}_location`, []);
  const [idQuery, setIdQuery] = usePersistentState(`${pk}_idQuery`, '');

  // Strictly guard array filters against non-array sessionStorage malformation
  const safeProduct = asList(product);
  const safeChannel = asList(channelFilter);
  const safeAudience = asList(audienceFilter);
  const safeCampType = asList(campaignTypeFilter);
  const safeMktgType = asList(marketingTypeFilter);
  const safeCombinedSeg = asList(combinedSegmentFilter);
  const safeSeg1 = asList(seg1Filter);
  const safeSeg2 = asList(seg2Filter);
  const safeSeg3 = asList(seg3Filter);
  const safeSeg4 = asList(seg4Filter);
  const safeAgeGroup = asList(ageGroupFilter);
  const safeLocation = asList(locationFilter);

  // Enforce page-specific campaignTypeFilter defaults and safeguard against stale sessionStorage leakage
  useEffect(() => {
    const isArr = Array.isArray(campaignTypeFilter);
    const arr = isArr ? campaignTypeFilter : (campaignTypeFilter ? [campaignTypeFilter] : []);

    if (pk === 'recurring') {
      // Recurring page is strictly CR-only
      if (!isArr || JSON.stringify(arr) !== JSON.stringify(['CR'])) {
        setCampaignTypeFilter(['CR']);
      }
    } else if (pk === 'journey') {
      // Journey campaigns should never have 'CO' or 'CR'
      if (!isArr || arr.includes('CO') || arr.includes('CR')) {
        setCampaignTypeFilter([]);
      }
    } else {
      // All other pages (master, sameDay, week, comms, month_compare) default to CO, CR, CS
      // Only reset if array is empty or invalid
      if (!isArr || arr.length === 0) {
        setCampaignTypeFilter(['CO', 'CR', 'CS']);
      }
    }
  }, [pk, campaignTypeFilter, setCampaignTypeFilter]);

  // Stable identity: it is part of the memoized filters object, and a new function on
  // every render made every page using these filters re-render on every tab click.
  // (All setters below are useState setters, which never change.)
  const resetFilters = useCallback(() => {
    setProductRaw([]);
    setYearRaw('All');
    setMonthRaw('All');
    setChannelFilter([]);
    setAudienceFilter([]);
    setCampaignTypeFilter(pk === 'recurring' ? ['CR'] : pk === 'journey' ? [] : ['CO', 'CR', 'CS']);
    setMarketingTypeFilter([]);
    setExperimentalFilter('All');
    setCombinedSegmentFilter([]);
    setSeg1Filter([]);
    setSeg2Filter([]);
    setSeg3Filter([]);
    setSeg4Filter([]);
    setGlobalSegKey('combinedSegment');
    setGlobalSegVals([]);
    setAgeGroupFilter([]);
    setLocationFilter([]);
    setCustomTargetDate(null);
    setCustomCompareDate(null);
    setCompareMode('Yesterday');
    setPushCostFilter('Default');
    setWaTemplateFilter('All');
    setIdQuery('');
  }, [pk]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset custom dates when base filters change
  const setProduct = useCallback(v => {
    const nextVal = Array.isArray(v) ? v : (v === 'All' || !v ? [] : [v]);
    setProductRaw(nextVal);
    setSeg1Filter([]);
    setSeg2Filter([]);
    setSeg3Filter([]);
    setSeg4Filter([]);
    setCombinedSegmentFilter([]);
    setGlobalSegVals([]);
  }, [setProductRaw, setSeg1Filter, setSeg2Filter, setSeg3Filter, setSeg4Filter, setCombinedSegmentFilter, setGlobalSegVals]);
  const setYear = useCallback(v => { setYearRaw(v); setCustomTargetDate(null); setCustomCompareDate(null); }, [setYearRaw]);
  const setMonth = useCallback(v => { setMonthRaw(v); setCustomTargetDate(null); setCustomCompareDate(null); }, [setMonthRaw]);

  // Base filtered data (product + year + month only — no seg/channel yet)
  const baseFiltered = useMemo(() => rawData.filter(d => {
    const p = !safeProduct.length || safeProduct.includes(d.productSegment);
    if (ignoreDateFilters) return p;
    const y = yearFilter === 'All' || d.Campaign_Start_Date.getFullYear() === parseInt(yearFilter);
    const m = monthFilter === 'All' || d.Campaign_Start_Date.getMonth() === parseInt(monthFilter);
    return p && y && m;
  }), [rawData, safeProduct, yearFilter, monthFilter, ignoreDateFilters]);

  // Single cutoff computed once from rawData
  const cutoffMs = useMemo(() => {
    if (!rawData || !rawData.length) return null;
    let maxT = 0;
    const len = rawData.length;
    for (let i = 0; i < len; i++) {
      const t = rawData[i].Campaign_Start_Date.getTime();
      if (t > maxT) maxT = t;
    }
    return subDays(new Date(maxT), 30).getTime();
  }, [rawData]);

  const uniqueProducts  = useMemo(() => {
    if (!rawData || !rawData.length) return [];
    const s = new Set();
    const len = rawData.length;
    for (let i = 0; i < len; i++) {
      const d = rawData[i];
      if (cutoffMs && d.Campaign_Start_Date.getTime() >= cutoffMs && d.productSegment) {
        s.add(d.productSegment);
      }
    }
    return Array.from(s).sort();
  }, [rawData, cutoffMs]);

  const uniqueYears    = useMemo(() => Array.from(new Set(rawData.map(d => d.Campaign_Start_Date.getFullYear()))).sort((a,b) => b-a), [rawData]);
  const uniqueMonths   = useMemo(() => Array.from(new Set(rawData.map(d => d.Campaign_Start_Date.getMonth()))).sort((a,b) => a-b), [rawData]);
  
  const { uniqueChannels, uniqueAudiences, uniqueCampaignTypes, uniqueMarketingTypes, uniqueCombinedSegments, uniqueSeg1 } = useMemo(() => {
    const cSet = new Set();
    const aSet = new Set();
    const ctSet = new Set();
    const mtSet = new Set();
    const csSet = new Set();
    const s1Set = new Set();

    const len = baseFiltered.length;
    for (let i = 0; i < len; i++) {
      const d = baseFiltered[i];
      const t = d.Campaign_Start_Date.getTime();
      const in30 = cutoffMs ? t >= cutoffMs : true;

      if (in30) {
        if (d.channel) cSet.add(d.channel);
        if (d.audienceType) aSet.add(d.audienceType);
        if (d.marketingType) mtSet.add(d.marketingType);
        if (d.seg1) s1Set.add(d.seg1);
      }
      
      // These sets do not use limit30 in the original code
      if (d.campaignType) ctSet.add(d.campaignType);
      if (d.combinedSegment) csSet.add(d.combinedSegment);
    }

    return {
      uniqueChannels: Array.from(cSet).sort(),
      uniqueAudiences: Array.from(aSet).sort(),
      uniqueCampaignTypes: Array.from(ctSet).sort(),
      uniqueMarketingTypes: Array.from(mtSet).sort(),
      uniqueCombinedSegments: Array.from(csSet).sort(),
      uniqueSeg1: Array.from(s1Set).sort()
    };
  }, [baseFiltered, cutoffMs]);

  const uniqueGlobalSegVals = useMemo(() => {
    const vals = new Set();
    baseFiltered.forEach(c => {
      if (globalSegKey === 'anySeg') {
        if (c.seg1 && c.seg1 !== 'Unknown' && c.seg1 !== '') vals.add(c.seg1);
        if (c.seg2 && c.seg2 !== 'Unknown' && c.seg2 !== '') vals.add(c.seg2);
        if (c.seg3 && c.seg3 !== 'Unknown' && c.seg3 !== '') vals.add(c.seg3);
        if (c.seg4 && c.seg4 !== 'Unknown' && c.seg4 !== '') vals.add(c.seg4);
      } else {
        let key = 'Unknown';
        if (globalSegKey === 'combinedSegment') key = c.combinedSegment;
        else if (globalSegKey === 'seg1') key = c.seg1;
        else if (globalSegKey === 'seg2') key = c.seg2;
        else if (globalSegKey === 'seg3') key = c.seg3;
        else if (globalSegKey === 'seg4') key = c.seg4;
        if (key) vals.add(key);
      }
    });
    return Array.from(vals).sort().filter(v => v !== 'Unknown');
  }, [baseFiltered, globalSegKey]);

  // Seg_1 → Seg_2 → Seg_3 → Seg_4 cascade
  const uniqueSeg2 = useMemo(() => {
    const pool = safeSeg1.length === 0 ? baseFiltered : baseFiltered.filter(d => safeSeg1.includes(d.seg1));
    return activeSet(pool, 'seg2', cutoffMs);
  }, [baseFiltered, safeSeg1, cutoffMs]);
  const uniqueSeg3 = useMemo(() => {
    const pool = baseFiltered.filter(d =>
      (safeSeg1.length === 0 || safeSeg1.includes(d.seg1)) &&
      (safeSeg2.length === 0 || safeSeg2.includes(d.seg2))
    );
    return activeSet(pool, 'seg3', cutoffMs);
  }, [baseFiltered, safeSeg1, safeSeg2, cutoffMs]);
  const uniqueSeg4 = useMemo(() => {
    const pool = baseFiltered.filter(d =>
      (safeSeg1.length === 0 || safeSeg1.includes(d.seg1)) &&
      (safeSeg2.length === 0 || safeSeg2.includes(d.seg2)) &&
      (safeSeg3.length === 0 || safeSeg3.includes(d.seg3))
    );
    return activeSet(pool, 'seg4', cutoffMs);
  }, [baseFiltered, safeSeg1, safeSeg2, safeSeg3, cutoffMs]);

  // Unique segments filtered by seg1-4
  const uniqueSegments = useMemo(() => {
    const pool = baseFiltered.filter(d =>
      (safeSeg1.length === 0 || safeSeg1.includes(d.seg1)) &&
      (safeSeg2.length === 0 || safeSeg2.includes(d.seg2)) &&
      (safeSeg3.length === 0 || safeSeg3.includes(d.seg3)) &&
      (safeSeg4.length === 0 || safeSeg4.includes(d.seg4))
    );
    return activeSet(pool, 'finalSegment', cutoffMs);
  }, [baseFiltered, safeSeg1, safeSeg2, safeSeg3, safeSeg4, cutoffMs]);

  // Fully filtered data (now includes marketingType, experimental, combinedSegment, waTemplate, pushCost, and global segment filter)
  const filteredData = useMemo(() => {
    const chSet   = safeChannel.length ? new Set(safeChannel) : null;
    const audSet  = safeAudience.length ? new Set(safeAudience) : null;
    const ctSet   = safeCampType.length ? new Set(safeCampType) : null;
    const mtSet   = safeMktgType.length ? new Set(safeMktgType) : null;
    const csSet   = safeCombinedSeg.length ? new Set(safeCombinedSeg) : null;
    const s1Set   = safeSeg1.length ? new Set(safeSeg1) : null;
    const s2Set   = safeSeg2.length ? new Set(safeSeg2) : null;
    const s3Set   = safeSeg3.length ? new Set(safeSeg3) : null;
    const s4Set   = safeSeg4.length ? new Set(safeSeg4) : null;
    const ageSet  = safeAgeGroup.length ? new Set(safeAgeGroup) : null;
    const locSet  = safeLocation.length ? new Set(safeLocation) : null;
    const gValSet = globalSegVals.length ? new Set(globalSegVals) : null;

    let cleanIds = null;
    if (idQuery) {
      const parsed = idQuery.split(/[,;\s\r\n]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
      if (parsed.length > 0) cleanIds = parsed;
    }

    const base = baseFiltered.filter(d => {
      if (chSet  && !chSet.has(d.channel)) return false;
      if (audSet && !audSet.has(d.audienceType)) return false;
      if (ctSet  && !ctSet.has(d.campaignType)) return false;
      if (mtSet  && !mtSet.has(d.marketingType)) return false;
      if (experimentalFilter !== 'All') {
        const isExp = experimentalFilter === 'Yes';
        // rows without the flag (e.g. journeys) count as not experimental
        if (Boolean(d.isExperimental) !== isExp) return false;
      }
      if (csSet && !csSet.has(d.combinedSegment)) return false;
      if (s1Set && !s1Set.has(d.seg1)) return false;
      if (s2Set && !s2Set.has(d.seg2)) return false;
      if (s3Set && !s3Set.has(d.seg3)) return false;
      if (s4Set && !s4Set.has(d.seg4)) return false;
      if (waTemplateFilter !== 'All' && d.waTemplateType !== waTemplateFilter) return false;
      if (ageSet && !ageSet.has(d.ageGroup)) return false;
      if (locSet && !locSet.has(d.location)) return false;

      if (gValSet) {
        if (globalSegKey === 'anySeg') {
          const m1 = d.seg1 && gValSet.has(d.seg1);
          const m2 = d.seg2 && gValSet.has(d.seg2);
          const m3 = d.seg3 && gValSet.has(d.seg3);
          const m4 = d.seg4 && gValSet.has(d.seg4);
          if (!m1 && !m2 && !m3 && !m4) return false;
        } else {
          let val = 'Unknown';
          if (globalSegKey === 'combinedSegment') val = d.combinedSegment;
          else if (globalSegKey === 'seg1') val = d.seg1;
          else if (globalSegKey === 'seg2') val = d.seg2;
          else if (globalSegKey === 'seg3') val = d.seg3;
          else if (globalSegKey === 'seg4') val = d.seg4;
          if (!val || !gValSet.has(val)) return false;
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
        const chUpper = (d.channel || '').toUpperCase();
        if (chUpper === 'PNS' || chUpper === 'PS' || chUpper.includes('PUSH')) {
          return { ...d, cost: 0 };
        }
        return d;
      });
    }

    return base;
  }, [baseFiltered, safeChannel, safeAudience, safeCampType, safeMktgType, experimentalFilter, safeCombinedSeg, safeSeg1, safeSeg2, safeSeg3, safeSeg4, waTemplateFilter, safeAgeGroup, safeLocation, pushCostFilter, globalSegKey, globalSegVals, idQuery]);

  // All distinct dates in filteredData
  const allDates = useMemo(() => {
    const s = new Set();
    const len = filteredData.length;
    for (let i = 0; i < len; i++) {
      s.add(filteredData[i].dateMs);
    }
    return Array.from(s).sort((a, b) => b - a).map(t => new Date(t));
  }, [filteredData]);

  const defaultTargetDate = useMemo(() => {
    if (!allDates.length) return null;
    if (pk === 'master') {
      const target = startOfDay(subDays(new Date(), 1));
      const exact = allDates.find(d => isEqual(startOfDay(d), target));
      if (exact) return exact;
      
      const targetMs = target.getTime();
      return allDates.reduce((b, t) => Math.abs(t.getTime() - targetMs) < Math.abs(b.getTime() - targetMs) ? t : b, allDates[0]);
    }
    return allDates[0] || null;
  }, [allDates, pk]);

  const targetDate = customTargetDate || defaultTargetDate;

  const defaultCompareDate = useMemo(() => {
    if (!targetDate || !allDates.length) return null;
    if (compareMode === 'Yesterday') {
      return getClosestDate(subDays(targetDate, 1), allDates);
    }
    if (compareMode === 'M1') {
      return getClosestDate(subMonths(targetDate, 1), allDates);
    }
    if (compareMode === 'M2') {
      return getClosestDate(subMonths(targetDate, 2), allDates);
    }
    return getClosestDate(subMonths(targetDate, 1), allDates);
  }, [targetDate, allDates, compareMode]);

  const compareDate = customCompareDate || defaultCompareDate;

  const setCustomTargetDateWithMoM = useCallback((date) => {
    setCustomTargetDate(date);
    if (date) {
      let idealCompare;
      if (compareMode === 'Yesterday') {
        idealCompare = subDays(date, 1);
      } else if (compareMode === 'M1') {
        idealCompare = subMonths(date, 1);
      } else if (compareMode === 'M2') {
        idealCompare = subMonths(date, 2);
      } else {
        idealCompare = subMonths(date, 1);
      }
      if (allDates.length > 0) {
        setCustomCompareDate(getClosestDate(idealCompare, allDates));
      }
    } else {
      setCustomCompareDate(null);
    }
  }, [allDates, compareMode]);

  const uniqueAgeGroups = useMemo(() => {
    if (!rawData || !rawData.length) return [];
    const s = new Set();
    const len = rawData.length;
    for (let i = 0; i < len; i++) {
      const val = rawData[i].ageGroup;
      if (val) s.add(val);
    }
    return Array.from(s).sort();
  }, [rawData]);

  const uniqueLocations = useMemo(() => {
    if (!rawData || !rawData.length) return [];
    const s = new Set();
    const len = rawData.length;
    for (let i = 0; i < len; i++) {
      const val = rawData[i].location;
      if (val) s.add(val);
    }
    return Array.from(s).sort();
  }, [rawData]);

  const targetRows = useMemo(() => {
    if (!targetDate) return [];
    const targetMs = startOfDay(targetDate).getTime();
    return filteredData.filter(d => d.dateMs === targetMs);
  }, [filteredData, targetDate]);

  const compareRows = useMemo(() => {
    if (!compareDate || compareMode === 'YTD' || compareMode === 'YTD (AVG)' || compareMode === 'Last Week (AVG)' || compareMode === 'Last Month (AVG)') return [];
    const compareMs = startOfDay(compareDate).getTime();
    return filteredData.filter(d => d.dateMs === compareMs);
  }, [filteredData, compareDate, compareMode]);

  const currentMetrics = useMemo(() => calcMetrics(targetRows), [targetRows]);

  const compareMetrics = useMemo(() => {
    if (!targetDate) return calcMetrics([]);

    if (compareMode === 'Last Week (AVG)' || compareMode === 'Last Week') {
      const startMs = startOfDay(subDays(targetDate, 7)).getTime();
      const endMs = startOfDay(subDays(targetDate, 1)).getTime();
      const trailingRows = filteredData.filter(d => d.dateMs >= startMs && d.dateMs <= endMs);
      return calcDailyAvg(trailingRows);
    }

    if (compareMode === 'Last Month (AVG)' || compareMode === 'Last Month') {
      const startMs = startOfDay(subDays(targetDate, 30)).getTime();
      const endMs = startOfDay(subDays(targetDate, 1)).getTime();
      const trailingRows = filteredData.filter(d => d.dateMs >= startMs && d.dateMs <= endMs);
      return calcDailyAvg(trailingRows);
    }

    if (compareMode === 'YTD (AVG)' || compareMode === 'YTD') {
      return calcYTDAvg(filteredData, targetDate);
    }

    return calcMetrics(compareRows);
  }, [filteredData, targetDate, compareRows, compareMode]);

  const filters = useMemo(() => ({
    rawData, filteredData, targetDate, compareDate, compareMode,
    targetRows, compareRows,
    currentMetrics, compareMetrics,
    product: safeProduct, setProduct, yearFilter, setYear, monthFilter, setMonth,
    channelFilter: safeChannel, setChannelFilter, audienceFilter: safeAudience, setAudienceFilter, campaignTypeFilter: safeCampType, setCampaignTypeFilter,
    marketingTypeFilter: safeMktgType, setMarketingTypeFilter, experimentalFilter, setExperimentalFilter,
    combinedSegmentFilter: safeCombinedSeg, setCombinedSegmentFilter,
    seg1Filter: safeSeg1, setSeg1Filter, seg2Filter: safeSeg2, setSeg2Filter, seg3Filter: safeSeg3, setSeg3Filter, seg4Filter: safeSeg4, setSeg4Filter,
    globalSegKey, setGlobalSegKey, globalSegVals, setGlobalSegVals, uniqueGlobalSegVals,
    ageGroupFilter: safeAgeGroup, setAgeGroupFilter, uniqueAgeGroups,
    locationFilter: safeLocation, setLocationFilter, uniqueLocations,
    pushCostFilter, setPushCostFilter, waTemplateFilter, setWaTemplateFilter,
    idQuery, setIdQuery,
    customTargetDate, setCustomTargetDate: setCustomTargetDateWithMoM, customCompareDate, setCustomCompareDate, setCompareMode, resetFilters,
    uniqueYears, uniqueMonths, uniqueProducts, uniqueChannels, uniqueAudiences, uniqueCampaignTypes, uniqueMarketingTypes,
    uniqueCombinedSegments, uniqueSegments, uniqueSeg1, uniqueSeg2, uniqueSeg3, uniqueSeg4,
    allDates
  }), [rawData, filteredData, targetDate, compareDate, compareMode, targetRows, compareRows, currentMetrics, compareMetrics, safeProduct, setProduct, yearFilter, setYear, monthFilter, setMonth, safeChannel, setChannelFilter, safeAudience, setAudienceFilter, safeCampType, setCampaignTypeFilter, safeMktgType, setMarketingTypeFilter, experimentalFilter, setExperimentalFilter, safeCombinedSeg, setCombinedSegmentFilter, safeSeg1, setSeg1Filter, safeSeg2, setSeg2Filter, safeSeg3, setSeg3Filter, safeSeg4, setSeg4Filter, globalSegKey, setGlobalSegKey, globalSegVals, setGlobalSegVals, uniqueGlobalSegVals, safeAgeGroup, setAgeGroupFilter, uniqueAgeGroups, safeLocation, setLocationFilter, uniqueLocations, pushCostFilter, setPushCostFilter, waTemplateFilter, setWaTemplateFilter, idQuery, setIdQuery, customTargetDate, setCustomTargetDateWithMoM, customCompareDate, resetFilters, uniqueYears, uniqueMonths, uniqueProducts, uniqueChannels, uniqueAudiences, uniqueCampaignTypes, uniqueMarketingTypes, uniqueCombinedSegments, uniqueSegments, uniqueSeg1, uniqueSeg2, uniqueSeg3, uniqueSeg4, allDates]);

  // Pages redraw from a deferred copy: React renders the (heavy) page update in the
  // background in small slices, so picking a filter never freezes the UI.
  return useDeferredValue(filters);
}

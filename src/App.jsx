import React, { useState, useMemo, useTransition, lazy, Suspense } from 'react';
import { useData, calcDailyAvg, calcYTDAvg } from './hooks/useData';
import { usePageFilters } from './hooks/usePageFilters';
import { PageFilterBar } from './components/PageFilterBar';
import { KPICards } from './components/KPICards';
import { MasterDashboard } from './components/Dashboards';
import { PerformanceChart } from './components/PerformanceChart';
import { ChronologicalPerformanceTable } from './components/ChronologicalPerformanceTable';
import { OrderContributionCompare } from './components/OrderContributionCompare';
import { SpikeInvestigator } from './components/SpikeInvestigator';
import { ThemeProvider } from './context/ThemeContext';

// Pages other than Master load on first visit (smaller initial download)
const lazyPage = (loader, name) => lazy(() => loader().then((m) => ({ default: m[name] })));
const SameDayComparePage = lazyPage(() => import('./components/SameDayComparePage'), 'SameDayComparePage');
const WeekComparePage = lazyPage(() => import('./components/WeekComparePage'), 'WeekComparePage');
const MonthComparePage = lazyPage(() => import('./components/MonthComparePage'), 'MonthComparePage');
const CommsPerformancePage = lazyPage(() => import('./components/CommsPerformancePage'), 'CommsPerformancePage');
const RecurringDashboard = lazyPage(() => import('./components/RecurringDashboard'), 'RecurringDashboard');
const JourneyDashboard = lazyPage(() => import('./components/JourneyDashboard'), 'JourneyDashboard');
const CpoTrendsPage = lazyPage(() => import('./components/CpoTrendsPage'), 'CpoTrendsPage');
const VisualPerformancePage = lazyPage(() => import('./components/VisualPerformancePage'), 'VisualPerformancePage');
const SegmentSentPage = lazyPage(() => import('./components/SegmentSentPage'), 'SegmentSentPage');
const ContentLibraryPage = lazyPage(() => import('./components/ContentLibraryPage'), 'ContentLibraryPage');
const DataPipelinePage = lazyPage(() => import('./components/DataPipelinePage'), 'DataPipelinePage');
import {
  RefreshCw, LayoutDashboard, Users, Sliders, FileSpreadsheet,
  CalendarRange, TrendingUp, Calendar, Clock, Tag, MessageSquare, ChevronLeft, ChevronRight, BarChart3, FileText, Library, UploadCloud, Loader2
} from 'lucide-react';

const TABS = [
  { id: 'master', label: 'Master', icon: LayoutDashboard },
  { id: 'segment-sent', label: 'Segment Sent', icon: Users },
  { id: 'recurring', label: 'Recurring', icon: Sliders },
  { id: 'journey', label: 'Journey', icon: FileSpreadsheet },
  { id: 'cpo-trends', label: 'CPO Trends', icon: TrendingUp },
  { id: 'visual-performance', label: 'Visual Performance', icon: BarChart3 },
  { id: 'same-day', label: 'Same Day Compare', icon: Clock },
  { id: 'week-compare', label: 'Week by Week', icon: Calendar },
  { id: 'month-compare', label: 'Month on Month', icon: CalendarRange },
  { id: 'comms', label: 'Comms', icon: MessageSquare },
  { id: 'content-library', label: 'Content Library', icon: Library },
  { id: 'data-upload', label: 'Data Upload', icon: UploadCloud },
];

function PageHeader({ title, subtitle, onRefresh }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px', background: 'rgba(15,23,42,0.4)', padding: '16px 20px', borderRadius: '16px', border: '1px solid var(--border)' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.5px', color: 'var(--text)' }}>{title}</h1>
        {subtitle && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px' }}>{subtitle}</div>}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {onRefresh && (
          <button className="btn btn-ghost" onClick={onRefresh} style={{ height: '40px', padding: '0 16px' }}>
            <RefreshCw size={14} /> Refresh
          </button>
        )}
      </div>
    </div>
  );
}

// Each page owns its filter state in its own component, so (a) pages that were never
// opened compute nothing, and (b) when data changes React can update the pages one by
// one in small slices instead of in one long blocking render of <App>.
const COMMS_DEFAULT_CHANNELS = ['PS', 'PNS'];
function WithFilters({ pageKey, rawData, render, defaultChannels }) {
  const f = usePageFilters(rawData, { pageKey });
  const { setChannelFilter, channelFilter } = f;
  React.useEffect(() => {
    if (defaultChannels && setChannelFilter && channelFilter.length === 0) setChannelFilter(defaultChannels);
  }, [defaultChannels, setChannelFilter, channelFilter]);
  return render(f);
}

// Keeps a flag true for at least `minMs` once it turns on, so a quick refresh
// doesn't flash the overlay on and off.
function useMinimumVisible(active, minMs) {
  const [visible, setVisible] = useState(active);
  const shownAt = React.useRef(0);
  React.useEffect(() => {
    if (active) {
      shownAt.current = Date.now();
      setVisible(true);
      return undefined;
    }
    const wait = Math.max(0, minMs - (Date.now() - shownAt.current));
    const t = setTimeout(() => setVisible(false), wait);
    return () => clearTimeout(t);
  }, [active, minMs]);
  return visible;
}

function App() {
  const { rawData, loading, refreshing, error, refreshData } = useData();
  const showRefreshOverlay = useMinimumVisible(refreshing, 600);
  // navTab updates instantly (sidebar highlight); activeTab renders the page in a
  // transition so a heavy page never freezes the click.
  const [navTab, setNavTab] = useState('master');
  const [activeTab, setActiveTab] = useState('master');
  const [visited, setVisited] = useState(() => new Set(['master']));
  const [isSwitching, startTabTransition] = useTransition();
  const goToTab = (id) => {
    setNavTab(id);
    startTabTransition(() => {
      setActiveTab(id);
      setVisited((v) => (v.has(id) ? v : new Set(v).add(id)));
    });
  };
  const [isSidebarMinimized, setIsSidebarMinimized] = useState(false);

  const lastUpdatedStr = useMemo(() => {
    if (!rawData || rawData.length === 0) return "Loading...";
    let maxMs = 0;
    for (let i = 0; i < rawData.length; i++) {
      const ms = rawData[i].dateMs || 0;
      if (ms > maxMs) maxMs = ms;
    }
    if (!maxMs) return "N/A";
    const d = new Date(maxMs);
    const day = d.getDate();
    const month = d.toLocaleDateString('en-US', { month: 'long' });
    const year = d.getFullYear();
    const ordinal = day + (day > 0 ? ['th', 'st', 'nd', 'rd'][(day > 3 && day < 21) || day % 10 > 3 ? 0 : day % 10] : '');
    return `${ordinal} ${month} ${year}`;
  }, [rawData]);


  const pages = {
    'master': useMemo(() => <WithFilters pageKey="master" rawData={rawData} render={(f) => <MasterPage f={f} rawData={rawData} refreshData={refreshData} />} />, [rawData, refreshData]),
    'segment-sent': useMemo(() => <WithFilters pageKey="segmentSent" rawData={rawData} render={(f) => <SegmentSentPage f={f} rawData={rawData} />} />, [rawData]),
    'recurring': useMemo(() => <RecurringDashboard rawData={rawData} refreshData={refreshData} />, [rawData, refreshData]),
    'journey': useMemo(() => <JourneyDashboard />, []),
    'cpo-trends': useMemo(() => <CpoTrendsPage rawData={rawData} />, [rawData]),
    'visual-performance': useMemo(() => <VisualPerformancePage rawData={rawData} />, [rawData]),
    'same-day': useMemo(() => <WithFilters pageKey="sameDay" rawData={rawData} render={(f) => <SameDayComparePage rawData={rawData} f={f} />} />, [rawData]),
    'week-compare': useMemo(() => <WithFilters pageKey="week" rawData={rawData} render={(f) => <WeekComparePage rawData={rawData} f={f} />} />, [rawData]),
    'month-compare': useMemo(() => <MonthComparePage rawData={rawData} />, [rawData]),
    'comms': useMemo(() => <WithFilters pageKey="comms" rawData={rawData} defaultChannels={COMMS_DEFAULT_CHANNELS} render={(f) => <CommsPerformancePage rawData={rawData} f={f} />} />, [rawData]),
    'content-library': useMemo(() => <ContentLibraryPage rawData={rawData} />, [rawData]),
    'data-upload': useMemo(() => <DataPipelinePage onDataApplied={refreshData} />, [refreshData]),
  };

  if (loading) return <div className="loading-screen"><div className="loader"></div><p>Loading dashboard data...</p></div>;
  if (error) return <div className="loading-screen"><p style={{ color: 'var(--red)' }}>Error: {error}</p></div>;

  return (
    <ThemeProvider>
      <div className="app-container">
        <div className={`sidebar ${isSidebarMinimized ? 'minimized' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '0 8px 24px 8px', justifyContent: isSidebarMinimized ? 'center' : 'flex-start' }}>
            <div style={{ minWidth: '36px', height: '36px', background: 'linear-gradient(135deg, #2563eb, #8b5cf6)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Tag size={18} color="#fff" />
            </div>
            <div className="sidebar-title-text" style={{ fontWeight: 800, fontSize: '1rem', letterSpacing: '-0.5px' }}>CRM <span style={{ color: 'var(--blue-light)' }}>Analytics</span><small title="Synthetic data. Not affiliated with Flipkart." style={{ display: 'block', fontSize: '0.6rem', fontWeight: 600, letterSpacing: 0, color: 'var(--text-muted)' }}>Unofficial Flipkart demo</small></div>
          </div>

          <div style={{ flex: 1 }}>
            {TABS.map(t => (
              <button key={t.id} className={`nav-btn ${navTab === t.id ? 'active' : ''}`} data-tab={t.id} onClick={() => goToTab(t.id)} title={t.label}>
                <t.icon size={16} /> <span className="nav-btn-text">{t.label}</span>
              </button>
            ))}
          </div>

          <div className="divider" />
          <div className="sidebar-footer-info">
            <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>Last Updated on</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--amber-light)', fontWeight: 600 }}>{lastUpdatedStr}</div>
            {refreshing && <div style={{ fontSize: '0.62rem', color: 'var(--blue-light)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}><Loader2 size={10} className="spin" /> Refreshing data…</div>}
          </div>
          <button className="nav-btn" onClick={() => window.open('/dashboard_manual.html', '_blank')} title="Documentation" style={{ justifyContent: isSidebarMinimized ? 'center' : 'flex-start' }}>
            <FileText size={16} />
            <span className="nav-btn-text">Documentation</span>
          </button>
          <button className="nav-btn" onClick={() => setIsSidebarMinimized(!isSidebarMinimized)} style={{ marginTop: '8px', justifyContent: isSidebarMinimized ? 'center' : 'flex-start' }} title="Toggle Sidebar">
            {isSidebarMinimized ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            <span className="nav-btn-text">Collapse</span>
          </button>
        </div>

        <div className="main-content">
          {isSwitching && <div className="tab-progress" />}
          <Suspense fallback={<div className="loading-screen" style={{ minHeight: '50vh' }}><div className="loader"></div></div>}>
            {TABS.map((t) => (visited.has(t.id) || t.id === activeTab) && (
              <div key={t.id} data-tab={t.id} hidden={t.id !== activeTab}>{pages[t.id]}</div>
            ))}
          </Suspense>
        </div>
      </div>
      {showRefreshOverlay && (
        <div className="refresh-overlay" role="alertdialog" aria-live="assertive" aria-label="Updating dashboard data">
          <div className="refresh-card">
            <div className="refresh-spinner" />
            <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text)' }}>Updating dashboard data…</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Loading the latest campaign data. The dashboard will be ready in a few seconds.
            </div>
          </div>
        </div>
      )}
    </ThemeProvider>
  );
}

// ===================== MEMOIZED PAGES =====================

const MasterPage = React.memo(({ f, rawData, refreshData }) => {
  const ytdAvg = useMemo(() => calcYTDAvg(f.filteredData, f.targetDate), [f.filteredData, f.targetDate]);
  const allTimeAvg = useMemo(() => calcDailyAvg(f.filteredData), [f.filteredData]);


  // (after all hooks: returning before a hook breaks React when data goes empty → non-empty)
  if (!f.filteredData || f.filteredData.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <PageHeader title="Master Dashboard" subtitle="Audience · Segment · Channel overview" onRefresh={refreshData} filters={f} />
        <PageFilterBar filters={f} show={{ product: true, channel: true, audience: true, seg1234: false, experimental: true, combinedSeg: true, targetDate: true, compareDate: true, compareMode: true }} />
        <div className="section-card" style={{ padding: '60px', textAlign: 'center', background: 'var(--surface)', marginTop: '20px' }}>
          <div style={{ color: 'var(--rose-light)', fontWeight: 800, fontSize: '1.2rem', marginBottom: '10px' }}>No Data Found</div>
          <div style={{ color: 'var(--text-dim)', fontSize: '0.9rem', marginBottom: '20px' }}>
            No campaigns match your active filter selections. Please adjust your filters or click reset to restore defaults.
          </div>
          <button 
            onClick={() => f.resetFilters && f.resetFilters()}
            style={{
              padding: '8px 16px', fontSize: '0.8rem', fontWeight: 700,
              borderRadius: '8px', border: 'none', background: 'var(--blue)', color: '#fff',
              cursor: 'pointer', transition: 'background 0.2s', outline: 'none'
            }}
          >
            Reset All Filters
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Master Dashboard" subtitle="Audience · Segment · Channel overview" onRefresh={refreshData} filters={f} />
      <PageFilterBar filters={f} show={{ product: true, channel: true, audience: true, seg1234: false, experimental: true, combinedSeg: true, targetDate: true, compareDate: true, compareMode: true }} />
      <KPICards current={f.currentMetrics} compare={f.compareMetrics} compareType={f.compareMode} compareMode={f.compareMode}
        targetLabel={f.targetDate?.toLocaleDateString('en-IN', { dateStyle: 'medium' })}
        compareLabel={f.compareDate?.toLocaleDateString('en-IN', { dateStyle: 'medium' })}
        allTimeAvg={allTimeAvg} ytdAvg={ytdAvg} />

      <ChronologicalPerformanceTable filteredData={f.filteredData} targetDate={f.targetDate} />

      <OrderContributionCompare rawData={rawData} targetDate={f.targetDate} compareDate={f.compareDate} filters={f} />

      <SpikeInvestigator rawData={rawData} targetDate={f.targetDate} filters={f} />

      <PerformanceChart data={f.filteredData} seriesKey="productSegment" title="Product Line Trend" defaultHidden={false} />

      <div className="section-card">
        <div className="section-header">
          <h2 className="section-title"><LayoutDashboard size={15} color="var(--blue-light)" /> Performance Overview</h2>
          <span className="section-badge">{f.targetDate?.toLocaleDateString('en-IN', { dateStyle: 'medium' }) || 'Auto'}</span>
        </div>
        <MasterDashboard filteredData={f.filteredData} targetDate={f.targetDate} compareDate={f.compareDate} compareMode={f.compareMode} />
      </div>
    </div>
  );
});
export default App;

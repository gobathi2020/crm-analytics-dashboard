import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload, Play, CheckCircle2, XCircle, AlertTriangle, Loader2, Circle, MinusCircle,
  Download, RotateCcw, History, Archive, Wrench, Trash2, FileText, RefreshCw, Database, ShieldCheck, Plus, GitBranch, UploadCloud, Users
} from 'lucide-react';

// --------------------------------------------------------------------------
// API helpers (same origin; the browser re-sends the dashboard login)
// --------------------------------------------------------------------------
const API = '/api/pipeline';

async function api(path, opts = {}) {
  const res = await fetch(`${API}${path}`, { cache: 'no-store', ...opts });
  let body = null;
  try { body = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) throw Object.assign(new Error(body?.error || `Request failed (${res.status})`), { log: body?.log });
  return body;
}

const fmtN = (v) => (v == null ? '—' : Number(v).toLocaleString('en-IN'));
const fmtBytes = (b) => (b == null ? '—' : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

const FILE_LABELS = { co: 'co_data.csv (One-time)', cr: 'cr_data.csv (Recurring)', journey: 'journey_data.csv (Journey)' };

// --------------------------------------------------------------------------
// Small UI pieces
// --------------------------------------------------------------------------
function Card({ title, icon: Icon, right, children, style }) {
  return (
    <div className="section-card" style={{ padding: '18px 20px', ...style }}>
      {(title || right) && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '14px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.95rem', color: 'var(--text)' }}>
            {Icon && <Icon size={16} color="var(--blue-light)" />} {title}
          </div>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

function StepIcon({ status }) {
  const s = { size: 16 };
  if (status === 'running') return <Loader2 {...s} className="spin" color="var(--blue-light)" />;
  if (status === 'done') return <CheckCircle2 {...s} color="var(--green)" />;
  if (status === 'warning') return <AlertTriangle {...s} color="var(--amber)" />;
  if (status === 'failed') return <XCircle {...s} color="var(--red)" />;
  if (status === 'skipped') return <MinusCircle {...s} color="var(--text-dim)" />;
  return <Circle {...s} color="var(--text-dim)" />;
}

function StatusPill({ status, applied }) {
  const map = {
    running: ['badge-blue', 'Running'],
    success: applied ? ['badge-green', 'Applied'] : ['badge-amber', 'Ready to apply'],
    failed: ['badge-red', 'Failed'],
  };
  const [cls, label] = map[status] || ['badge-gray', status || '—'];
  return <span className={`badge ${cls}`}>{label}</span>;
}

const th = { textAlign: 'left', padding: '8px 10px', fontSize: '0.66rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' };
const td = { padding: '8px 10px', borderBottom: '1px solid var(--border)', fontSize: '0.76rem', color: 'var(--text)', verticalAlign: 'top', whiteSpace: 'normal' };
const tdNum = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums' };

function Banner({ tone = 'info', children }) {
  const tones = {
    info: ['rgba(59,130,246,0.08)', 'rgba(59,130,246,0.3)', 'var(--blue-light)'],
    warn: ['rgba(245,158,11,0.08)', 'rgba(245,158,11,0.35)', 'var(--amber-light)'],
    error: ['rgba(239,68,68,0.08)', 'rgba(239,68,68,0.35)', 'var(--red-light)'],
    ok: ['rgba(16,185,129,0.08)', 'rgba(16,185,129,0.35)', 'var(--green-light)'],
  };
  const [bg, border, color] = tones[tone];
  return <div style={{ padding: '10px 14px', borderRadius: '10px', background: bg, border: `1px solid ${border}`, color, fontSize: '0.78rem', lineHeight: 1.5 }}>{children}</div>;
}

// --------------------------------------------------------------------------
// Run state reducer: turns the event stream into steps / log / results
// --------------------------------------------------------------------------
function emptyRunView() {
  return { steps: [], stepStatus: {}, logs: [], audit: null, files: {}, summary: null, error: null, finalStatus: null, applied: null };
}

function applyEvent(view, ev) {
  if (ev.kind === 'log') {
    view.logs.push({ line: ev.line, stderr: ev.stderr, t: ev.t });
  } else if (ev.kind === 'status') {
    view.finalStatus = ev.status;
  } else if (ev.kind === 'applied') {
    view.applied = ev;
  } else if (ev.kind === 'event' && ev.data) {
    const d = ev.data;
    if (d.type === 'steps') view.steps = d.steps;
    else if (d.type === 'step') view.stepStatus[d.id] = { status: d.status, detail: d.detail };
    else if (d.type === 'audit') view.audit = d;
    else if (d.type === 'file') view.files[d.key] = d;
    else if (d.type === 'summary') view.summary = d;
    else if (d.type === 'error') view.error = d.message;
  }
  return view;
}

// --------------------------------------------------------------------------
// Page
// --------------------------------------------------------------------------
export function DataPipelinePage({ onDataApplied }) {
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState(null);
  const [file, setFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [autoApply, setAutoApply] = useState(false);
  const [uploadPct, setUploadPct] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [selectedRun, setSelectedRun] = useState(null); // run meta
  const [view, setView] = useState(emptyRunView);
  const [config, setConfig] = useState(null);
  const [applying, setApplying] = useState(false);
  const [confirmApply, setConfirmApply] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(null);
  const [fixDrafts, setFixDrafts] = useState({});
  const [newFix, setNewFix] = useState({ from: '', to: '' });
  const [newExclusion, setNewExclusion] = useState('');
  const [newMember, setNewMember] = useState('');
  const [logFilter, setLogFilter] = useState('all');
  const [gitInfo, setGitInfo] = useState(null);
  const [pushing, setPushing] = useState(false);
  const [pushSeconds, setPushSeconds] = useState(0);
  useEffect(() => {
    if (!pushing) return undefined;
    const started = Date.now();
    setPushSeconds(0);
    const t = setInterval(() => setPushSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [pushing]);
  const [pushResult, setPushResult] = useState(null); // { ok, text, log }
  const [pushAfterApply, setPushAfterApply] = useState(() => {
    try { return localStorage.getItem('crm-push-after-apply') === '1'; } catch { return false; }
  });
  const fileInput = useRef(null);
  const logBox = useRef(null);
  const streamRef = useRef(null);
  const stickToBottom = useRef(true);

  // ── Status polling ────────────────────────────────────────────────────
  const loadStatus = useCallback(async (recheck = false) => {
    try {
      const s = await api(`/status${recheck ? '?recheck=1' : ''}`);
      setStatus(s);
      setStatusError(null);
      return s;
    } catch (e) {
      setStatusError(e.message.includes('404') || e.message.includes('Failed to fetch') || e.message.includes('Unknown')
        ? 'The data pipeline server is not reachable. Start the dashboard with "npm run host" (or "npm run dev") on the computer that has Python installed.'
        : e.message);
      return null;
    }
  }, []);

  const loadGit = useCallback(async () => {
    try { setGitInfo(await api('/git')); } catch { setGitInfo(null); }
  }, []);

  const pushToGitHub = useCallback(async (message) => {
    setPushing(true);
    setPushResult(null);
    try {
      const r = await api('/git/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(message ? { message } : {}) });
      setPushResult(r.nothingToPush
        ? { ok: true, text: 'Nothing to push: GitHub already has the current data files.', log: r.log }
        : { ok: true, text: `Pushed to GitHub (${r.branch})${r.committed ? `, commit ${r.committed}` : ''}.`, log: r.log });
      if (r.status) setGitInfo(r.status);
    } catch (e) {
      setPushResult({ ok: false, text: e.message, log: e.log });
      loadGit();
    } finally {
      setPushing(false);
    }
  }, [loadGit]);

  const loadConfig = useCallback(async () => {
    try { setConfig(await api('/config')); } catch { /* shown via status error */ }
  }, []);

  useEffect(() => {
    loadStatus();
    loadConfig();
    loadGit();
    const t = setInterval(() => loadStatus(), 5000);
    return () => clearInterval(t);
  }, [loadStatus, loadConfig, loadGit]);

  // ── Event stream for the selected run ─────────────────────────────────
  const openRun = useCallback((runMeta) => {
    if (streamRef.current) streamRef.current.close();
    setSelectedRun(runMeta);
    setConfirmApply(false);
    setActionError(null);
    const v = emptyRunView();
    setView({ ...v });
    stickToBottom.current = true;
    let pending = v;
    let scheduled = false;
    const flush = () => { scheduled = false; setView({ ...pending, logs: pending.logs.slice(), stepStatus: { ...pending.stepStatus }, files: { ...pending.files } }); };
    const es = new EventSource(`${API}/runs/${encodeURIComponent(runMeta.id)}/stream`);
    streamRef.current = es;
    es.onmessage = (msg) => {
      let ev;
      try { ev = JSON.parse(msg.data); } catch { return; }
      if (ev.kind === 'hello' || ev.kind === 'end') {
        if (ev.run) setSelectedRun(ev.run);
        if (ev.kind === 'end') { es.close(); loadStatus(); }
        return;
      }
      pending = applyEvent(pending, ev);
      if (ev.kind === 'status' || ev.kind === 'applied') {
        api(`/runs/${encodeURIComponent(runMeta.id)}`).then((r) => setSelectedRun(r.run)).catch(() => {});
        loadStatus();
        if (ev.kind === 'applied' && onDataApplied) onDataApplied();
      }
      // Batch renders: many log lines can arrive at once
      if (!scheduled) { scheduled = true; requestAnimationFrame(flush); }
    };
    es.onerror = () => { es.close(); };
  }, [loadStatus, onDataApplied]);

  useEffect(() => () => streamRef.current && streamRef.current.close(), []);

  // Follow a run started by someone else / auto-open the latest run on first load
  const autoOpened = useRef(null);
  useEffect(() => {
    if (!status) return;
    const running = status.busy?.runId && status.runs.find((r) => r.id === status.busy.runId);
    // Jump to a run once when it starts (also one started by a colleague), but never
    // pull the user away from a run they picked themselves after that.
    if (running && autoOpened.current !== running.id) {
      autoOpened.current = running.id;
      if (selectedRun?.id !== running.id) openRun(running);
    } else if (!selectedRun && status.runs.length) {
      autoOpened.current = status.runs[0].id;
      openRun(status.runs[0]);
    }
  }, [status, selectedRun, openRun]);

  // Keep the console scrolled to the newest line unless the user scrolled up
  useEffect(() => {
    const el = logBox.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [view.logs.length, logFilter]);

  // ── Actions ───────────────────────────────────────────────────────────
  const busy = status?.busy;
  const busyMessage = status?.busyMessage;
  const pythonOk = status?.python?.ok;

  const startRun = () => {
    if (!file) return;
    setActionError(null);
    setNotice(null);
    setUploadPct(0);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}/run?name=${encodeURIComponent(file.name)}&autoApply=${autoApply ? 1 : 0}`);
    xhr.setRequestHeader('Content-Type', 'text/csv');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) setUploadPct(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      setUploadPct(null);
      let body = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300 && body?.run) {
        setFile(null);
        if (fileInput.current) fileInput.current.value = '';
        autoOpened.current = body.run.id;
        openRun(body.run);
        loadStatus();
      } else {
        setActionError(body?.error || `Upload failed (${xhr.status})`);
        loadStatus();
      }
    };
    xhr.onerror = () => { setUploadPct(null); setActionError('Upload failed: the server could not be reached.'); };
    xhr.send(file);
  };

  const applyRun = async () => {
    if (!selectedRun) return;
    setApplying(true);
    setActionError(null);
    try {
      const r = await api(`/runs/${encodeURIComponent(selectedRun.id)}/apply`, { method: 'POST' });
      setSelectedRun(r.run);
      setConfirmApply(false);
      setNotice(`New data is live. The previous files were backed up as ${r.backup.id}. The dashboard is reloading the data now.`);
      if (onDataApplied) onDataApplied();
      loadStatus();
      if (pushAfterApply && gitInfo?.available) {
        await pushToGitHub();
      } else {
        loadGit();
      }
    } catch (e) {
      setActionError(e.message);
    } finally {
      setApplying(false);
    }
  };

  const restoreBackup = async (b) => {
    setActionError(null);
    try {
      const r = await api(`/backups/${encodeURIComponent(b.id)}/restore`, { method: 'POST' });
      setConfirmRestore(null);
      setNotice(`Restored backup ${b.id}. The files that were live just before were saved as ${r.backup.id}, so this can be undone too.`);
      if (onDataApplied) onDataApplied();
      loadStatus();
      loadGit();
    } catch (e) {
      setActionError(e.message);
    }
  };

  const saveConfig = async (next) => {
    setActionError(null);
    try {
      const r = await api('/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
      setConfig(r);
      return true;
    } catch (e) {
      setActionError(e.message);
      return false;
    }
  };

  const addFix = async (from, to) => {
    if (!config || !from?.trim() || !to?.trim()) return;
    const ok = await saveConfig({ campaign_name_fixes: { ...config.campaign_name_fixes, [from.trim()]: to.trim() } });
    if (ok) setNotice(`Saved fix for ${from.trim()}. It applies from the next run.`);
  };
  const addTeamMember = async (email) => {
    if (!config || !email?.trim()) return false;
    const ok = await saveConfig({ team_emails: [...config.team_emails, email.trim().toLowerCase()] });
    if (ok) setNotice(`${email.trim()} added to the team. Their campaigns are kept from the next run.`);
    return ok;
  };
  const addExclusion = async (name) => {
    if (!config || !name?.trim()) return;
    const ok = await saveConfig({ campaigns_to_remove: [...config.campaigns_to_remove, name.trim()] });
    if (ok) setNotice(`${name.trim()} will be excluded from the next run.`);
  };

  // ── Derived ───────────────────────────────────────────────────────────
  const runStatus = view.finalStatus || selectedRun?.status;
  const isRunning = runStatus === 'running';
  const warnings = view.summary?.warnings || selectedRun?.summary?.warnings || [];
  const canApply = runStatus === 'success' && !selectedRun?.appliedAt;
  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return view.logs;
    return view.logs.filter((l) => l.stderr || /⚠️|❌|warning|error/i.test(l.line));
  }, [view.logs, logFilter]);
  const fileRows = ['co', 'cr', 'journey'].map((k) => view.files[k] || selectedRun?.summary?.files?.[k]).filter(Boolean);

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', background: 'rgba(15,23,42,0.4)', padding: '16px 20px', borderRadius: '16px', border: '1px solid var(--border)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: 'var(--text)' }}>Data Upload & Pipeline</h1>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px' }}>
            Upload the raw WebEngage export (e.g. today_data.csv) → clean & build co / cr / journey data → review → apply.
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {status && (pythonOk
            ? <span className="badge badge-green">Python {status.python.python} · pandas {status.python.pandas}</span>
            : <span className="badge badge-red">Python not ready</span>)}
          {busy ? <span className="badge badge-blue"><Loader2 size={11} className="spin" /> {busy.kind} in progress</span> : status && <span className="badge badge-gray">Idle</span>}
          <button className="btn btn-ghost" onClick={() => loadStatus(true)} title="Refresh status"><RefreshCw size={14} /></button>
        </div>
      </div>

      {statusError && <Banner tone="error">{statusError}</Banner>}
      {status && !pythonOk && <Banner tone="error">{status.python.error}</Banner>}
      {actionError && <Banner tone="error">{actionError}</Banner>}
      {notice && <Banner tone="ok">{notice}</Banner>}

      {/* ── Upload ── */}
      <Card title="1. Upload raw file" icon={Upload}>
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) setFile(f); }}
          onClick={() => fileInput.current?.click()}
          style={{ border: `2px dashed ${dragOver ? 'var(--blue)' : 'var(--border2, rgba(255,255,255,0.12))'}`, borderRadius: '12px', padding: '22px', textAlign: 'center', cursor: 'pointer', background: dragOver ? 'rgba(59,130,246,0.06)' : 'transparent', transition: 'background 0.15s' }}
        >
          <input ref={fileInput} type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <Upload size={22} color="var(--blue-light)" />
          <div style={{ marginTop: '6px', fontWeight: 700, color: 'var(--text)' }}>{file ? file.name : 'Drop the WebEngage CSV here or click to choose'}</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: '3px' }}>
            {file ? fmtBytes(file.size) : 'Needs: Campaign Name, Campaign ID, Type of Campaign, Day, Sent, Delivered, Unique Clicks, Unique Click-Through Conversions (+ Journey Name / ID / Channel for journeys)'}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginTop: '12px', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.76rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={autoApply} onChange={(e) => setAutoApply(e.target.checked)} />
            Apply automatically when the run finishes with no warnings
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {uploadPct != null && <span style={{ fontSize: '0.74rem', color: 'var(--blue-light)' }}>Uploading… {uploadPct}%</span>}
            {busy && <span style={{ fontSize: '0.74rem', color: 'var(--amber-light)' }}>{busyMessage}</span>}
            <button className="btn btn-primary" disabled={!file || !!busy || !pythonOk || uploadPct != null} onClick={startRun} style={{ opacity: !file || busy || !pythonOk ? 0.5 : 1 }}>
              <Play size={14} /> Run pipeline
            </button>
          </div>
        </div>
      </Card>

      {/* ── Selected run ── */}
      {selectedRun && (
        <Card
          title={<span>2. Run {selectedRun.id} <span style={{ fontWeight: 500, color: 'var(--text-dim)', fontSize: '0.76rem' }}>· {selectedRun.originalName} · {fmtBytes(selectedRun.sizeBytes)} · by {selectedRun.user} · {fmtTime(selectedRun.startedAt)}</span></span>}
          icon={Database}
          right={<StatusPill status={runStatus} applied={!!selectedRun.appliedAt} />}
        >
          {/* Steps */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px', marginBottom: '14px' }}>
            {(view.steps.length ? view.steps : []).map((s) => {
              const st = view.stepStatus[s.id] || {};
              const effective = st.status || (runStatus === 'failed' ? 'pending' : 'pending');
              return (
                <div key={s.id} style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--surface)', border: `1px solid ${effective === 'running' ? 'rgba(59,130,246,0.45)' : 'var(--border)'}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text)' }}>
                    <StepIcon status={effective} /> {s.label}
                  </div>
                  {st.detail && <div style={{ fontSize: '0.66rem', color: 'var(--text-dim)', marginTop: '3px', paddingLeft: '22px' }}>{st.detail}</div>}
                </div>
              );
            })}
          </div>

          {view.error && <div style={{ marginBottom: '12px' }}><Banner tone="error"><strong>Run failed:</strong> {view.error}. Nothing was changed; the dashboard data is untouched.</Banner></div>}

          {/* Console */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Output {isRunning && <Loader2 size={11} className="spin" />}</div>
            <div style={{ display: 'flex', gap: '6px' }}>
              {['all', 'issues'].map((f) => (
                <button key={f} className="btn btn-ghost" onClick={() => setLogFilter(f)} style={{ padding: '3px 10px', fontSize: '0.68rem', color: logFilter === f ? 'var(--blue-light)' : undefined }}>
                  {f === 'all' ? `All (${view.logs.length})` : 'Warnings & errors'}
                </button>
              ))}
              <a className="btn btn-ghost" href={`${API}/runs/${encodeURIComponent(selectedRun.id)}/files/log.txt`} style={{ padding: '3px 10px', fontSize: '0.68rem' }}><Download size={11} /> Log</a>
            </div>
          </div>
          <div
            ref={logBox}
            onScroll={(e) => { const el = e.currentTarget; stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}
            style={{ height: '280px', overflowY: 'auto', background: '#05080f', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px 12px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: '0.72rem', lineHeight: 1.55, color: '#cbd5e1', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
          >
            {filteredLogs.length === 0 ? <span style={{ color: 'var(--text-dim)' }}>{isRunning ? 'Waiting for output…' : 'No output.'}</span>
              : filteredLogs.map((l, i) => (
                <div key={i} style={{ color: l.stderr || /❌/.test(l.line) ? '#fca5a5' : /⚠️/.test(l.line) ? '#fcd34d' : /✅|🎉/.test(l.line) ? '#86efac' : undefined }}>{l.line}</div>
              ))}
          </div>

          {/* File changes */}
          {fileRows.length > 0 && (
            <div style={{ marginTop: '16px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>What will change</div>
              <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: '10px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '860px' }}>
                  <thead><tr>
                    <th style={th}>File</th><th style={th}>Mode</th><th style={th}>Upload covers</th>
                    <th style={{ ...th, textAlign: 'right' }}>Rows now</th><th style={{ ...th, textAlign: 'right' }}>Kept</th>
                    <th style={{ ...th, textAlign: 'right' }}>Replaced</th><th style={{ ...th, textAlign: 'right' }}>New rows</th>
                    <th style={{ ...th, textAlign: 'right' }}>Rows after</th><th style={{ ...th, textAlign: 'right' }}>Change</th>
                  </tr></thead>
                  <tbody>
                    {fileRows.map((f) => (
                      <React.Fragment key={f.file}>
                        <tr>
                          <td style={{ ...td, fontWeight: 700 }}>{FILE_LABELS[f.key] || f.file}</td>
                          <td style={td}>{f.mode === 'rolling' ? `Rolling (from ${fmtDay(f.cutoff)})` : f.mode === 'full_dump' ? 'Full history refresh' : 'Unchanged'}</td>
                          <td style={td}>{f.fresh_from ? `${fmtDay(f.fresh_from)} – ${fmtDay(f.fresh_to)}` : '—'}</td>
                          <td style={tdNum}>{fmtN(f.existing_rows)}</td>
                          <td style={tdNum}>{fmtN(f.kept_rows)}</td>
                          <td style={tdNum}>{fmtN(f.replaced_rows)}</td>
                          <td style={tdNum}>{fmtN(f.fresh_rows_used ?? f.fresh_rows)}</td>
                          <td style={{ ...tdNum, fontWeight: 800 }}>{fmtN(f.final_rows)}</td>
                          <td style={{ ...tdNum, color: (f.delta_rows || 0) < 0 ? 'var(--red-light)' : 'var(--green-light)' }}>{f.delta_rows != null ? `${f.delta_rows > 0 ? '+' : ''}${fmtN(f.delta_rows)}` : '—'}</td>
                        </tr>
                        {f.warning && (
                          <tr><td colSpan={9} style={{ ...td, color: 'var(--amber-light)', background: 'rgba(245,158,11,0.05)' }}><AlertTriangle size={12} /> {f.warning}</td></tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* QC */}
          {view.summary?.name_date_mismatch?.length > 0 && (
            <div style={{ marginTop: '12px' }}>
              <Banner tone="warn">
                <strong>{view.summary.name_date_mismatch.length} campaign name(s) have a date after the campaign's last activity</strong> (likely a typo in WebEngage). The dashboard uses their real run dates instead:
                <div style={{ marginTop: '6px', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {view.summary.name_date_mismatch.slice(0, 10).join(' · ')}{view.summary.name_date_mismatch.length > 10 ? ' …' : ''}
                </div>
              </Banner>
            </div>
          )}

          {view.summary?.unmapped_journeys?.length > 0 && (
            <div style={{ marginTop: '12px' }}>
              <Banner tone="warn">
                <strong>{view.summary.unmapped_journeys.length} journey(s) are not in the journey list</strong>, so their product line / audience / journey type couldn't be mapped. Add them to journey_list.csv (in the dashboard folder) and run again:
                <div style={{ marginTop: '6px', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {view.summary.unmapped_journeys.slice(0, 15).join(' · ')}{view.summary.unmapped_journeys.length > 15 ? ' …' : ''}
                </div>
              </Banner>
            </div>
          )}

          {view.summary?.other_creators && Object.keys(view.summary.other_creators).length > 0 && (
            <div style={{ marginTop: '12px' }}>
              <Banner tone="info">
                <strong>Left out: campaigns created by people who are not in the team list</strong> (rows per creator). If someone here is on the team, add them and run again.
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                  {Object.entries(view.summary.other_creators).sort((a, b) => b[1] - a[1]).map(([who, n]) => (
                    <span key={who} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '3px 4px 3px 8px', borderRadius: '6px', border: '1px solid var(--border)', color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                      {who} · {fmtN(n)}
                      {/@/.test(who) && !config?.team_emails?.includes(who.toLowerCase()) && (
                        <button className="btn btn-ghost" style={{ padding: '1px 6px', fontSize: '0.64rem' }} onClick={() => addTeamMember(who)}><Plus size={10} /> Add to team</button>
                      )}
                    </span>
                  ))}
                </div>
              </Banner>
            </div>
          )}

          {view.summary?.qc && (
            <div style={{ marginTop: '12px' }}>
              <Banner tone={Math.abs(view.summary.qc.delta_pct) > 5 ? 'warn' : 'info'}>
                <strong>Databricks QC:</strong> one-time orders {fmtN(view.summary.qc.co_databricks)} vs {fmtN(view.summary.qc.co_cleaned)} · recurring {fmtN(view.summary.qc.cr_databricks)} vs {fmtN(view.summary.qc.cr_cleaned)} · total delta {view.summary.qc.delta > 0 ? '+' : ''}{fmtN(view.summary.qc.delta)} ({view.summary.qc.delta_pct.toFixed(2)}%)
              </Banner>
            </div>
          )}

          {/* Audit */}
          {view.audit && view.audit.active_invalid_count > 0 && (
            <div style={{ marginTop: '16px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--amber-light)', textTransform: 'uppercase', marginBottom: '6px' }}>
                <AlertTriangle size={12} /> {view.audit.active_invalid_count} active campaign name{view.audit.active_invalid_count === 1 ? '' : 's'} need attention
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginBottom: '8px' }}>
                Type the corrected name and click Save fix, or exclude the campaign. Fixes apply from the next run, so run the file again after fixing.
              </div>
              <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: '10px', maxHeight: '360px', overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '1060px', tableLayout: 'fixed' }}>
                  <colgroup>
                    <col style={{ width: '230px' }} /><col style={{ width: '75px' }} /><col style={{ width: '70px' }} />
                    <col style={{ width: '250px' }} /><col style={{ width: '255px' }} /><col style={{ width: '170px' }} />
                  </colgroup>
                  <thead><tr>
                    <th style={th}>Campaign name</th><th style={th}>Type</th><th style={{ ...th, textAlign: 'right' }}>Sent</th>
                    <th style={th}>Issue</th><th style={th}>Fix</th><th style={th}></th>
                  </tr></thead>
                  <tbody>
                    {view.audit.active_invalid.map((a) => {
                      const saved = config?.campaign_name_fixes?.[a.campaign_name];
                      const excluded = config?.campaigns_to_remove?.includes(a.campaign_name);
                      return (
                        <tr key={a.campaign_id}>
                          <td style={{ ...td, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.7rem', wordBreak: 'break-all' }}>
                            {a.campaign_name}
                            <div style={{ color: 'var(--text-dim)' }}>ID {a.campaign_id}{a.created_by ? ` · ${a.created_by}` : ''}</div>
                          </td>
                          <td style={td}>{a.type}</td>
                          <td style={tdNum}>{fmtN(a.sent)}</td>
                          <td style={{ ...td, color: 'var(--amber-light)', overflowWrap: 'anywhere' }}>{a.status}<div style={{ color: 'var(--text-dim)' }}>{a.action}</div></td>
                          <td style={td}>
                            {saved ? <span style={{ color: 'var(--green-light)' }}>✔ fix saved → {saved}</span> : excluded ? <span style={{ color: 'var(--text-dim)' }}>Excluded</span> : (
                              <input
                                value={fixDrafts[a.campaign_name] ?? a.campaign_name}
                                onChange={(e) => setFixDrafts((d) => ({ ...d, [a.campaign_name]: e.target.value }))}
                                style={{ width: '100%', boxSizing: 'border-box', padding: '5px 8px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.7rem' }}
                              />
                            )}
                          </td>
                          <td style={{ ...td, whiteSpace: 'nowrap' }}>
                            {!saved && !excluded && (
                              <>
                                <button className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: '0.68rem' }}
                                  disabled={!fixDrafts[a.campaign_name] || fixDrafts[a.campaign_name] === a.campaign_name}
                                  onClick={() => addFix(a.campaign_name, fixDrafts[a.campaign_name])}><Wrench size={11} /> Save fix</button>{' '}
                                <button className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: '0.68rem' }} onClick={() => addExclusion(a.campaign_name)}>Exclude</button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Downloads + Apply */}
          {runStatus === 'success' && (
            <div style={{ marginTop: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <a className="btn btn-ghost" href={`${API}/runs/${encodeURIComponent(selectedRun.id)}/files/campaign_name_audit.csv`}><FileText size={13} /> Name audit CSV</a>
              </div>
              {selectedRun.appliedAt ? (
                <Banner tone="ok">
                  <CheckCircle2 size={13} /> Applied {fmtTime(selectedRun.appliedAt)} · previous files saved as backup {selectedRun.backupId}
                  {pushing && <span style={{ marginLeft: '8px', color: 'var(--blue-light)' }}><Loader2 size={12} className="spin" /> Pushing to GitHub… {pushSeconds}s</span>}
                </Banner>
              ) : canApply && (
                confirmApply ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.76rem', color: warnings.length ? 'var(--amber-light)' : 'var(--text-muted)' }}>
                      {warnings.length ? `${warnings.length} warning(s) above. ` : ''}The current files will be backed up first. Apply now?
                    </span>
                    {gitInfo?.available && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                        <input type="checkbox" checked={pushAfterApply} onChange={(e) => { setPushAfterApply(e.target.checked); try { localStorage.setItem('crm-push-after-apply', e.target.checked ? '1' : '0'); } catch { /* ignore */ } }} />
                        Also push to GitHub ({gitInfo.branch})
                      </label>
                    )}
                    <button className="btn btn-ghost" onClick={() => setConfirmApply(false)}>Cancel</button>
                    <button className="btn btn-primary" disabled={applying || pushing || !!busy} onClick={applyRun}>
                      {applying ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} />} Yes, apply
                    </button>
                  </div>
                ) : (
                  <button className="btn btn-primary" disabled={!!busy} onClick={() => setConfirmApply(true)}>
                    <CheckCircle2 size={14} /> Apply new data to dashboard
                  </button>
                )
              )}
            </div>
          )}
        </Card>
      )}

      {/* ── GitHub ── */}
      <Card
        title="GitHub"
        icon={GitBranch}
        right={gitInfo?.available && <button className="btn btn-ghost" onClick={loadGit} title="Refresh"><RefreshCw size={13} /></button>}
      >
        {!gitInfo ? <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)' }}>Checking…</div> : !gitInfo.available ? (
          <Banner tone="warn">{gitInfo.reason}</Banner>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                Branch <strong style={{ color: 'var(--text)' }}>{gitInfo.branch}</strong> · {gitInfo.remote}
                <br />
                {gitInfo.changedFiles.length
                  ? <span style={{ color: 'var(--amber-light)' }}>Not on GitHub yet: {gitInfo.changedFiles.map((f) => f.replace('public/', '')).join(', ')}</span>
                  : gitInfo.ahead ? <span style={{ color: 'var(--amber-light)' }}>{gitInfo.ahead} commit(s) waiting to be pushed</span>
                    : <span style={{ color: 'var(--green-light)' }}>GitHub has the current data files</span>}
                {gitInfo.lastDataCommit && (
                  <><br />Last data commit: {gitInfo.lastDataCommit.hash} · {fmtTime(gitInfo.lastDataCommit.date)} · {gitInfo.lastDataCommit.subject}</>
                )}
              </div>
              <button className="btn btn-primary" disabled={pushing || !!busy || (!gitInfo.changedFiles.length && !gitInfo.ahead)} onClick={() => pushToGitHub()}>
                {pushing ? <Loader2 size={14} className="spin" /> : <UploadCloud size={14} />} {pushing ? `Pushing… ${pushSeconds}s` : 'Push data to GitHub'}
              </button>
            </div>
            {pushResult && (
              <Banner tone={pushResult.ok ? 'ok' : 'error'}>
                {pushResult.text}
                {pushResult.log?.length > 0 && (
                  <details style={{ marginTop: '6px' }}>
                    <summary style={{ cursor: 'pointer', fontSize: '0.7rem' }}>Details</summary>
                    <pre style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap', fontSize: '0.68rem', color: 'var(--text-muted)' }}>{pushResult.log.join('\n')}</pre>
                  </details>
                )}
              </Banner>
            )}
            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>
              Commits only co_data.csv, cr_data.csv and journey_data.csv, using this computer's git login. Nothing else in the folder is committed.
            </div>
          </div>
        )}
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '18px' }}>
        {/* ── Run history ── */}
        <Card title="Recent runs" icon={History}>
          {!status?.runs?.length ? <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)' }}>No runs yet.</div> : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={th}>Started</th><th style={th}>File</th><th style={th}>By</th><th style={th}>Status</th></tr></thead>
              <tbody>
                {status.runs.map((r) => (
                  <tr key={r.id} onClick={() => openRun(r)} style={{ cursor: 'pointer', background: selectedRun?.id === r.id ? 'rgba(59,130,246,0.08)' : undefined }}>
                    <td style={td}>{fmtTime(r.startedAt)}</td>
                    <td style={{ ...td, wordBreak: 'break-all' }}>{r.originalName}</td>
                    <td style={td}>{r.user}</td>
                    <td style={td}><StatusPill status={r.status} applied={!!r.appliedAt} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        {/* ── Backups ── */}
        <Card title="Backups" icon={Archive} right={<span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>Newest {status?.maxBackups || 20} kept</span>}>
          {!status?.backups?.length ? <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)' }}>No backups yet. One is made automatically before every Apply and Restore.</div> : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={th}>Saved</th><th style={th}>Reason</th><th style={{ ...th, textAlign: 'right' }}>Size</th><th style={th}></th></tr></thead>
              <tbody>
                {status.backups.map((b) => (
                  <tr key={b.id}>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{fmtTime(b.createdAt)}</td>
                    <td style={{ ...td, color: 'var(--text-muted)' }}>{b.reason}</td>
                    <td style={tdNum}>{fmtBytes(Object.values(b.files || {}).reduce((a, n) => a + n, 0))}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap', textAlign: 'right' }}>
                      {confirmRestore === b.id ? (
                        <>
                          <button className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: '0.68rem' }} onClick={() => setConfirmRestore(null)}>Cancel</button>{' '}
                          <button className="btn btn-primary" style={{ padding: '4px 8px', fontSize: '0.68rem' }} disabled={!!busy} onClick={() => restoreBackup(b)}>Restore</button>
                        </>
                      ) : (
                        <button className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: '0.68rem' }} disabled={!!busy} onClick={() => setConfirmRestore(b.id)}><RotateCcw size={11} /> Restore…</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      {/* ── Name fixes & exclusions ── */}
      {config && (
        <Card
          title="Team members"
          icon={Users}
          right={<span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>{config.team_emails.length} people</span>}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: 'var(--text)', cursor: 'pointer', marginBottom: '6px' }}>
            <input type="checkbox" checked={config.only_team_campaigns} onChange={(e) => saveConfig({ only_team_campaigns: e.target.checked })} />
            Only include one-time and recurring campaigns created by these team members
          </label>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginBottom: '10px' }}>
            Uses the upload's "Created By" column; journeys are always included. The campaign-name check also only looks at these people's campaigns. Changes apply from the next run.
          </div>
          <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', maxWidth: '560px' }}>
            <input placeholder="name@example.com" value={newMember} onChange={(e) => setNewMember(e.target.value)}
              onKeyDown={async (e) => { if (e.key === 'Enter' && newMember.trim() && await addTeamMember(newMember)) setNewMember(''); }}
              style={{ flex: 1, padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.72rem' }} />
            <button className="btn btn-ghost" disabled={!newMember.trim()} onClick={async () => { if (await addTeamMember(newMember)) setNewMember(''); }}><Plus size={12} /> Add</button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {config.team_emails.map((email) => (
              <span key={email} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 4px 3px 10px', borderRadius: '999px', border: '1px solid var(--border)', background: 'var(--surface)', fontSize: '0.7rem', color: 'var(--text)' }}>
                {email}
                <button className="btn btn-ghost" title="Remove from team" style={{ padding: '2px 5px', border: 'none' }} onClick={() => saveConfig({ team_emails: config.team_emails.filter((e) => e !== email) })}><Trash2 size={10} /></button>
              </span>
            ))}
          </div>
        </Card>
      )}

      {config && (
        <Card title="Campaign name fixes & exclusions" icon={Wrench} right={<span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>{Object.keys(config.campaign_name_fixes).length} fixes · {config.campaigns_to_remove.length} exclusions · {config.source === 'local' ? 'edited here' : 'defaults from pipeline/config.json'}</span>}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '18px' }}>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>Name fixes (wrong → correct)</div>
              <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <input placeholder="Wrong name" value={newFix.from} onChange={(e) => setNewFix((f) => ({ ...f, from: e.target.value }))} style={{ flex: 1, minWidth: '160px', padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.72rem' }} />
                <input placeholder="Correct name" value={newFix.to} onChange={(e) => setNewFix((f) => ({ ...f, to: e.target.value }))} style={{ flex: 1, minWidth: '160px', padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.72rem' }} />
                <button className="btn btn-ghost" disabled={!newFix.from.trim() || !newFix.to.trim()} onClick={async () => { await addFix(newFix.from, newFix.to); setNewFix({ from: '', to: '' }); }}><Plus size={12} /> Add</button>
              </div>
              <div style={{ maxHeight: '260px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '8px' }}>
                {Object.entries(config.campaign_name_fixes).map(([from, to]) => (
                  <div key={from} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 10px', borderBottom: '1px solid var(--border)', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.68rem' }}>
                    <div style={{ flex: 1, wordBreak: 'break-all' }}><span style={{ color: 'var(--red-light)' }}>{from}</span><br /><span style={{ color: 'var(--green-light)' }}>→ {to}</span></div>
                    <button className="btn btn-ghost" title="Remove fix" style={{ padding: '3px 6px' }} onClick={() => { const next = { ...config.campaign_name_fixes }; delete next[from]; saveConfig({ campaign_name_fixes: next }); }}><Trash2 size={11} /></button>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>Excluded campaigns</div>
              <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                <input placeholder="Campaign name to exclude" value={newExclusion} onChange={(e) => setNewExclusion(e.target.value)} style={{ flex: 1, padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.72rem' }} />
                <button className="btn btn-ghost" disabled={!newExclusion.trim()} onClick={async () => { await addExclusion(newExclusion); setNewExclusion(''); }}><Plus size={12} /> Add</button>
              </div>
              <div style={{ maxHeight: '260px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '8px' }}>
                {config.campaigns_to_remove.map((name) => (
                  <div key={name} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 10px', borderBottom: '1px solid var(--border)', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.68rem' }}>
                    <div style={{ flex: 1, wordBreak: 'break-all' }}>{name}</div>
                    <button className="btn btn-ghost" title="Remove exclusion" style={{ padding: '3px 6px' }} onClick={() => saveConfig({ campaigns_to_remove: config.campaigns_to_remove.filter((n) => n !== name) })}><Trash2 size={11} /></button>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {status?.refsFiles && (
            <div style={{ marginTop: '12px', fontSize: '0.7rem', color: 'var(--text-dim)' }}>
              Optional reference files (comms.csv, “last 120 days with comms.csv”, Databricks/, Old_data/) go in <code>pipeline/refs/</code> on the server.
              {status.refsFiles.length ? ` Found: ${status.refsFiles.join(', ')}.` : ' None found.'}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

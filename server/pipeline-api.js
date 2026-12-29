// Data pipeline API: upload a raw WebEngage export, run pipeline/master_pipeline.py on it,
// stream its output to the dashboard, and publish (Apply) / roll back (Restore) the
// co_data.csv, cr_data.csv and journey_data.csv files the dashboard reads.
//
// Used by nginx/auth-server.js (npm run host) and by the Vite dev/preview server
// (npm run dev / npm run preview) so the Data Upload page works in both.
//
// Safety rules:
//   * Only one run / apply / restore at a time ("a run is already in progress").
//   * The pipeline never writes the live files; it writes to pipeline-data/runs/<id>/out.
//   * Apply and Restore first copy the current live files to pipeline-data/backups/<id>.
//   * Apply refuses if the live files changed after the run started.

import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { spawn, spawnSync, execFile } from 'child_process';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const DIST_DIR = path.join(ROOT, 'dist');
const WORK_DIR = path.join(ROOT, 'pipeline-data');
const RUNS_DIR = path.join(WORK_DIR, 'runs');
const BACKUPS_DIR = path.join(WORK_DIR, 'backups');
const SCRIPT = path.join(ROOT, 'pipeline', 'master_pipeline.py');
const DEFAULT_CONFIG = path.join(ROOT, 'pipeline', 'config.json');
const LOCAL_CONFIG = path.join(WORK_DIR, 'config.json'); // edits from the UI (not tracked by git)
const REFS_DIR = path.join(ROOT, 'pipeline', 'refs');

const DATA_FILES = ['co_data.csv', 'cr_data.csv', 'journey_data.csv'];
const RUN_DOWNLOADS = new Set(['campaign_name_audit.csv', 'summary.json', ...DATA_FILES]);
const MAX_UPLOAD_BYTES = Number(process.env.PIPELINE_MAX_UPLOAD_MB || 1024) * 1024 * 1024;
const MAX_BACKUPS = Number(process.env.PIPELINE_MAX_BACKUPS || 20);
const MAX_RUNS = Number(process.env.PIPELINE_MAX_RUNS || 10);
const MAX_EVENTS_IN_MEMORY = 20000;

// ─── State ────────────────────────────────────────────────────────────────
const state = {
  busy: null,          // { kind: 'upload' | 'run' | 'apply' | 'restore', runId?, since }
  runs: new Map(),     // runId -> run object (recent runs, newest last)
};

function now() { return new Date().toISOString(); }
function newId() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${crypto.randomBytes(2).toString('hex')}`;
}

function busyMessage() {
  const b = state.busy;
  if (!b) return null;
  const what = { upload: 'An upload', run: 'A run', apply: 'An apply', restore: 'A restore', push: 'A GitHub push' }[b.kind] || 'A run';
  return `${what} is already in progress (started ${new Date(b.since).toLocaleTimeString('en-IN')}). Please wait for it to finish.`;
}

// ─── Python detection ─────────────────────────────────────────────────────
let pythonCache = null;
function detectPython(force = false) {
  if (pythonCache && !force && Date.now() - pythonCache.checkedAt < 60000) return pythonCache;
  const candidates = [process.env.PYTHON, 'python3', 'python'].filter(Boolean);
  for (const cmd of candidates) {
    const r = spawnSync(cmd, ['-c', 'import sys, pandas, numpy; print(sys.version.split()[0], pandas.__version__)'], { encoding: 'utf8', timeout: 20000 });
    if (r.status === 0) {
      const [py, pd] = r.stdout.trim().split(/\s+/);
      pythonCache = { ok: true, cmd, python: py, pandas: pd, checkedAt: Date.now() };
      return pythonCache;
    }
  }
  const anyPy = candidates.find((c) => spawnSync(c, ['--version'], { timeout: 10000 }).status === 0);
  pythonCache = {
    ok: false, checkedAt: Date.now(),
    error: anyPy ? `Python found (${anyPy}) but pandas/numpy are not installed. Run: ${anyPy} -m pip install pandas numpy`
                 : 'Python 3 was not found on this computer. Install Python 3, then: pip install pandas numpy (or set the PYTHON environment variable).',
  };
  return pythonCache;
}

// ─── Helpers ──────────────────────────────────────────────────────────────
function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req, limit = 5 * 1024 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('Request body too large'), { status: 413 });
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

async function exists(p) {
  try { await fsp.access(p); return true; } catch { return false; }
}

async function copyAtomic(src, dest) {
  const tmp = `${dest}.tmp-${process.pid}-${Date.now()}`;
  await fsp.copyFile(src, tmp);
  await fsp.rename(tmp, dest);
}

function liveDirs() {
  return [PUBLIC_DIR, ...(fs.existsSync(DIST_DIR) ? [DIST_DIR] : [])];
}

async function liveFilesInfo() {
  const out = {};
  for (const f of DATA_FILES) {
    const p = path.join(PUBLIC_DIR, f);
    try {
      const st = await fsp.stat(p);
      out[f] = { size: st.size, modified: st.mtime.toISOString(), mtimeMs: st.mtimeMs };
    } catch {
      out[f] = null;
    }
  }
  return out;
}

// Settings = defaults from pipeline/config.json (in git) + the changes made on the
// Data Upload page, stored as a diff in pipeline-data/config.json. Keeping only the
// diff means new defaults pulled from git (e.g. new exclusions) always take effect.
//   { list_add: {key: [...]}, list_remove: {key: [...]}, fixes_set: {}, fixes_removed: [], only_team_campaigns }
const LIST_KEYS = ['campaigns_to_remove', 'team_emails'];
const normKey = (key, v) => (key === 'team_emails' ? String(v).trim().toLowerCase() : String(v).trim());

async function readJsonFile(p) {
  try { return JSON.parse(await fsp.readFile(p, 'utf8')); } catch { return null; }
}

async function readOverrides() {
  const local = await readJsonFile(LOCAL_CONFIG);
  if (!local) return { list_add: {}, list_remove: {}, fixes_set: {}, fixes_removed: [] };
  if (local.list_add || local.list_remove || local.fixes_set || local.fixes_removed) {
    return { list_add: local.list_add || {}, list_remove: local.list_remove || {}, fixes_set: local.fixes_set || {}, fixes_removed: local.fixes_removed || [], only_team_campaigns: local.only_team_campaigns };
  }
  // Older format: a full copy of the settings. Treat its entries as additions.
  return {
    list_add: { campaigns_to_remove: local.campaigns_to_remove || [], team_emails: local.team_emails || [] },
    list_remove: {}, fixes_set: local.campaign_name_fixes || {}, fixes_removed: [], only_team_campaigns: local.only_team_campaigns,
  };
}

async function readConfig() {
  const cfg = JSON.parse(await fsp.readFile(DEFAULT_CONFIG, 'utf8'));
  const o = await readOverrides();
  for (const key of LIST_KEYS) {
    const removed = new Set((o.list_remove[key] || []).map((v) => normKey(key, v)));
    const seen = new Set();
    const out = [];
    for (const v of [...(cfg[key] || []), ...(o.list_add[key] || [])]) {
      const k = normKey(key, v);
      if (!k || removed.has(k) || seen.has(k)) continue;
      seen.add(k);
      out.push(key === 'team_emails' ? k : String(v).trim());
    }
    cfg[key] = out.sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  }
  const fixes = { ...(cfg.campaign_name_fixes || {}), ...o.fixes_set };
  for (const k of o.fixes_removed) delete fixes[k];
  cfg.campaign_name_fixes = fixes;
  if (typeof o.only_team_campaigns === 'boolean') cfg.only_team_campaigns = o.only_team_campaigns;
  return cfg;
}

async function hasLocalChanges() {
  return fs.existsSync(LOCAL_CONFIG);
}

async function saveSettings(next) {
  const defaults = JSON.parse(await fsp.readFile(DEFAULT_CONFIG, 'utf8'));
  const o = await readOverrides();
  for (const key of LIST_KEYS) {
    if (next[key] === undefined) continue;
    const want = new Set(next[key].map((v) => normKey(key, v)).filter(Boolean));
    const def = new Set((defaults[key] || []).map((v) => normKey(key, v)));
    o.list_add[key] = [...new Set(next[key].map((v) => (key === 'team_emails' ? normKey(key, v) : String(v).trim())).filter((v) => v && !def.has(normKey(key, v))))];
    o.list_remove[key] = [...def].filter((k) => !want.has(k));
  }
  if (next.campaign_name_fixes !== undefined) {
    const def = defaults.campaign_name_fixes || {};
    o.fixes_set = Object.fromEntries(Object.entries(next.campaign_name_fixes).filter(([k, v]) => def[k] !== v));
    o.fixes_removed = Object.keys(def).filter((k) => !(k in next.campaign_name_fixes));
  }
  if (typeof next.only_team_campaigns === 'boolean') o.only_team_campaigns = next.only_team_campaigns;
  await fsp.mkdir(WORK_DIR, { recursive: true });
  const tmp = `${LOCAL_CONFIG}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(o, null, 2));
  await fsp.rename(tmp, LOCAL_CONFIG);
  return readConfig();
}

const settingsView = (cfg, edited) => ({
  campaign_name_fixes: cfg.campaign_name_fixes || {},
  campaigns_to_remove: cfg.campaigns_to_remove || [],
  team_emails: cfg.team_emails || [],
  only_team_campaigns: !!cfg.only_team_campaigns,
  source: edited ? 'local' : 'default',
});

// ─── Backups ──────────────────────────────────────────────────────────────
async function createBackup(reason, extra = {}) {
  await fsp.mkdir(BACKUPS_DIR, { recursive: true });
  const id = newId();
  const dir = path.join(BACKUPS_DIR, id);
  await fsp.mkdir(dir);
  const files = {};
  for (const f of DATA_FILES) {
    const src = path.join(PUBLIC_DIR, f);
    if (await exists(src)) {
      await fsp.copyFile(src, path.join(dir, f));
      files[f] = (await fsp.stat(src)).size;
    }
  }
  const meta = { id, createdAt: now(), reason, files, ...extra };
  await fsp.writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
  await pruneBackups();
  return meta;
}

async function listBackups() {
  if (!(await exists(BACKUPS_DIR))) return [];
  const ids = (await fsp.readdir(BACKUPS_DIR)).sort().reverse();
  const out = [];
  for (const id of ids) {
    try {
      out.push(JSON.parse(await fsp.readFile(path.join(BACKUPS_DIR, id, 'meta.json'), 'utf8')));
    } catch { /* ignore incomplete backup folders */ }
  }
  return out;
}

async function pruneBackups() {
  const all = await listBackups();
  for (const b of all.slice(MAX_BACKUPS)) {
    await fsp.rm(path.join(BACKUPS_DIR, b.id), { recursive: true, force: true });
  }
}

async function publishFiles(sourceDir, fileNames) {
  for (const dir of liveDirs()) {
    for (const f of fileNames) {
      await copyAtomic(path.join(sourceDir, f), path.join(dir, f));
    }
  }
}

// ─── Runs ─────────────────────────────────────────────────────────────────
function runPublic(run, withEvents = false) {
  const { clients, proc, events, logStream, dir, ...rest } = run; // eslint-disable-line no-unused-vars
  return withEvents ? { ...rest, events } : rest;
}

function pushEvent(run, ev) {
  ev.t = Date.now();
  run.events.push(ev);
  if (run.events.length > MAX_EVENTS_IN_MEMORY) run.events.splice(0, run.events.length - MAX_EVENTS_IN_MEMORY);
  if (ev.kind === 'log') run.logStream?.write(ev.line + '\n');
  if (ev.kind === 'event' && ev.data?.type === 'summary') run.summary = ev.data;
  if (ev.kind === 'event' && ev.data?.type === 'error') run.error = ev.data.message;
  const payload = `data: ${JSON.stringify(ev)}\n\n`;
  for (const c of run.clients) c.write(payload);
}

async function saveRunMeta(run) {
  await fsp.writeFile(path.join(run.dir, 'meta.json'), JSON.stringify(runPublic(run), null, 2)).catch(() => {});
}

async function pruneRuns() {
  if (!(await exists(RUNS_DIR))) return;
  const ids = (await fsp.readdir(RUNS_DIR)).sort().reverse();
  for (const id of ids.slice(MAX_RUNS)) {
    if (state.busy?.runId === id) continue;
    await fsp.rm(path.join(RUNS_DIR, id), { recursive: true, force: true });
    state.runs.delete(id);
  }
}

async function loadRun(id) {
  if (state.runs.has(id)) return state.runs.get(id);
  if (!/^[\w-]+$/.test(id)) return null;
  const dir = path.join(RUNS_DIR, id);
  try {
    const meta = JSON.parse(await fsp.readFile(path.join(dir, 'meta.json'), 'utf8'));
    let events = [];
    try {
      events = (await fsp.readFile(path.join(dir, 'events.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
    } catch { /* no events file */ }
    const run = { ...meta, dir, events, clients: new Set() };
    if (run.status === 'running') {
      // The server stopped while this run was going (restart / crash)
      run.status = 'failed';
      run.error = 'Interrupted: the dashboard server restarted while this run was in progress. Nothing was applied.';
      run.events.push({ kind: 'log', line: `❌ ${run.error}`, t: Date.now() }, { kind: 'status', status: 'failed', t: Date.now() });
      await fsp.writeFile(path.join(dir, 'meta.json'), JSON.stringify({ ...meta, status: run.status, error: run.error }, null, 2)).catch(() => {});
    }
    state.runs.set(id, run);
    return run;
  } catch {
    return null;
  }
}

async function startRun(req, res, url) {
  const busy = busyMessage();
  if (busy) {
    req.resume();
    return sendJson(res, 409, { error: busy, busy: state.busy });
  }
  const py = detectPython();
  if (!py.ok) {
    req.resume();
    return sendJson(res, 503, { error: py.error });
  }
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > MAX_UPLOAD_BYTES) {
    req.resume();
    return sendJson(res, 413, { error: `File is larger than ${Math.round(MAX_UPLOAD_BYTES / 1048576)} MB.` });
  }

  const id = newId();
  state.busy = { kind: 'upload', runId: id, since: Date.now() };
  const originalName = path.basename(String(url.searchParams.get('name') || 'today_data.csv')).replace(/[^\w.\- ()]/g, '_');
  const autoApply = url.searchParams.get('autoApply') === '1';
  const user = req.pipelineUser || 'unknown';
  const dir = path.join(RUNS_DIR, id);

  try {
    await fsp.mkdir(path.join(dir, 'out'), { recursive: true });
    // Stream the upload straight to disk (raw exports can be hundreds of MB)
    const inputPath = path.join(dir, 'input.csv');
    let received = 0;
    await new Promise((resolve, reject) => {
      const ws = fs.createWriteStream(inputPath);
      req.on('data', (chunk) => {
        received += chunk.length;
        if (received > MAX_UPLOAD_BYTES) {
          reject(Object.assign(new Error(`File is larger than ${Math.round(MAX_UPLOAD_BYTES / 1048576)} MB.`), { status: 413 }));
          req.destroy();
        }
      });
      req.on('error', reject);
      ws.on('error', reject);
      ws.on('finish', resolve);
      req.pipe(ws);
    });
    if (received === 0) throw Object.assign(new Error('The uploaded file is empty.'), { status: 400 });

    const liveBefore = await liveFilesInfo();
    const run = {
      id, dir, originalName, user, autoApply, sizeBytes: received,
      status: 'running', startedAt: now(), finishedAt: null,
      liveBefore, appliedAt: null, backupId: null, summary: null, error: null,
      events: [], clients: new Set(),
      logStream: fs.createWriteStream(path.join(dir, 'log.txt')),
    };
    const eventsFile = fs.createWriteStream(path.join(dir, 'events.jsonl'));
    state.runs.set(id, run);
    state.busy = { kind: 'run', runId: id, since: Date.now() };
    await saveRunMeta(run);

    // Snapshot of the effective settings for this run (also kept with the run for reference)
    const configPath = path.join(dir, 'config.json');
    await fsp.writeFile(configPath, JSON.stringify(await readConfig(), null, 2));
    const args = [
      '-u', SCRIPT,
      '--input', inputPath, '--original-name', originalName,
      '--data-dir', PUBLIC_DIR, '--out-dir', path.join(dir, 'out'),
      '--config', configPath,
      ...(fs.existsSync(REFS_DIR) ? ['--refs-dir', REFS_DIR] : []),
    ];
    const proc = spawn(py.cmd, args, { cwd: ROOT, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' } });
    run.proc = proc;

    const record = (ev) => { pushEvent(run, ev); eventsFile.write(JSON.stringify(ev) + '\n'); };
    record({ kind: 'log', line: `▶ Run ${id} started by ${user}: ${originalName} (${(received / 1048576).toFixed(1)} MB) · Python ${py.python}, pandas ${py.pandas}` });

    const lineReader = (stream, isErr) => {
      let buf = '';
      stream.setEncoding('utf8');
      stream.on('data', (chunk) => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).replace(/\r$/, '');
          buf = buf.slice(idx + 1);
          if (!isErr && line.startsWith('@@EVENT ')) {
            try { record({ kind: 'event', data: JSON.parse(line.slice(8)) }); } catch { record({ kind: 'log', line }); }
          } else if (line.trim()) {
            record({ kind: 'log', line, stderr: isErr || undefined });
          }
        }
      });
      stream.on('end', () => { if (buf.trim()) record({ kind: 'log', line: buf, stderr: isErr || undefined }); });
    };
    lineReader(proc.stdout, false);
    lineReader(proc.stderr, true);

    proc.on('close', async (code) => {
      run.status = code === 0 ? 'success' : 'failed';
      if (code !== 0 && !run.error) run.error = `Pipeline exited with code ${code}`;
      run.finishedAt = now();
      delete run.proc;
      record({ kind: 'status', status: run.status, code });
      if (run.status === 'success' && run.autoApply) {
        const warnings = run.summary?.warnings || [];
        if (warnings.length) {
          record({ kind: 'log', line: `⏸ Auto-apply skipped because of ${warnings.length} warning(s). Review them and click Apply if the data looks right.` });
        } else {
          try {
            state.busy = { kind: 'apply', runId: id, since: Date.now() };
            const b = await applyRunFiles(run);
            record({ kind: 'log', line: `✅ Auto-applied. Previous files backed up as ${b.id}.` });
            record({ kind: 'applied', backupId: b.id, appliedAt: run.appliedAt });
          } catch (e) {
            record({ kind: 'log', line: `❌ Auto-apply failed: ${e.message}` });
          }
        }
      }
      state.busy = null;
      run.logStream.end();
      eventsFile.end();
      await saveRunMeta(run);
      for (const c of run.clients) c.end();
      run.clients.clear();
      pruneRuns().catch(() => {});
    });
    proc.on('error', (e) => {
      record({ kind: 'log', line: `❌ Could not start Python: ${e.message}`, stderr: true });
    });

    return sendJson(res, 202, { run: runPublic(run) });
  } catch (e) {
    state.busy = null;
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
    return sendJson(res, e.status || 500, { error: e.message });
  }
}

async function applyRunFiles(run) {
  const outDir = path.join(run.dir, 'out');
  const files = [];
  for (const f of DATA_FILES) if (await exists(path.join(outDir, f))) files.push(f);
  if (!files.length) throw Object.assign(new Error('This run produced no data files to apply.'), { status: 400 });

  // Refuse if someone applied/restored after this run started (its "kept" rows would be stale)
  const liveNow = await liveFilesInfo();
  for (const f of DATA_FILES) {
    const before = run.liveBefore?.[f];
    const nowInfo = liveNow[f];
    if ((before?.mtimeMs || 0) !== (nowInfo?.mtimeMs || 0)) {
      throw Object.assign(new Error(`${f} was changed after this run started (another Apply or Restore). Run the pipeline again so it builds on the latest data.`), { status: 409 });
    }
  }

  const backup = await createBackup(`Before applying run ${run.id} (${run.originalName})`, { runId: run.id, user: run.user });
  await publishFiles(outDir, files);
  run.appliedAt = now();
  run.backupId = backup.id;
  run.appliedFiles = files;
  await saveRunMeta(run);
  return backup;
}


// ─── GitHub: commit & push only the three data files ───────────────────────
const GIT_DATA_FILES = DATA_FILES.map((f) => `public/${f}`);

function git(args, { timeout = 60000 } = {}) {
  return new Promise((resolve) => {
    execFile('git', args, {
      cwd: ROOT, timeout, maxBuffer: 10 * 1024 * 1024,
      // Never wait for a password prompt that nobody can answer
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    }, (err, stdout, stderr) => {
      resolve({ ok: !err, code: err ? (err.code ?? 1) : 0, stdout: String(stdout || '').trimEnd(), stderr: String(stderr || '').trim() });
    });
  });
}

const stripCredentials = (url) => String(url || '').replace(/\/\/[^@/]+@/, '//');

async function gitStatus() {
  const inside = await git(['rev-parse', '--is-inside-work-tree']);
  if (!inside.ok) return { available: false, reason: 'This dashboard folder is not a git clone, so it cannot push to GitHub.' };
  const [branch, remote, porcelain, upstream, last] = await Promise.all([
    git(['rev-parse', '--abbrev-ref', 'HEAD']),
    git(['remote', 'get-url', 'origin']),
    git(['status', '--porcelain', '--', ...GIT_DATA_FILES]),
    git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']),
    git(['log', '-1', '--format=%h|%cI|%an|%s', '--', ...GIT_DATA_FILES]),
  ]);
  let ahead = null;
  if (upstream.ok) {
    const r = await git(['rev-list', '--count', '@{u}..HEAD']);
    if (r.ok) ahead = Number(r.stdout.trim()) || 0;
  }
  const [hash, date, author, subject] = (last.stdout || '').split('|');
  return {
    available: remote.ok,
    reason: remote.ok ? null : 'No "origin" remote is configured for this folder.',
    branch: branch.stdout.trim(), remote: stripCredentials(remote.stdout.trim()), upstream: upstream.ok ? upstream.stdout : null,
    // porcelain lines are 'XY path' (the leading status columns may be spaces)
    changedFiles: porcelain.stdout ? porcelain.stdout.split('\n').filter(Boolean).map((l) => l.slice(3).trim()) : [],
    ahead,
    lastDataCommit: hash ? { hash, date, author, subject } : null,
  };
}

async function gitPush(user, message) {
  const log = [];
  const step = async (label, args, opts) => {
    const r = await git(args, opts);
    log.push(`$ git ${args.join(' ')}`);
    if (r.stdout) log.push(r.stdout);
    if (r.stderr) log.push(r.stderr);
    if (!r.ok) throw Object.assign(new Error(`${label} failed`), { gitLog: log, gitResult: r });
    return r;
  };
  const st = await gitStatus();
  if (!st.available) throw Object.assign(new Error(st.reason), { status: 400 });
  if (st.branch === 'HEAD') throw Object.assign(new Error('The dashboard folder is not on a branch (detached HEAD), so there is nowhere to push.'), { status: 400 });

  let committed = null;
  if (st.changedFiles.length) {
    await step('Staging the data files', ['add', '--', ...GIT_DATA_FILES]);
    // Use the computer's git identity; fall back to a neutral one if none is set
    const hasIdentity = (await git(['config', 'user.email'])).ok && (await git(['config', 'user.name'])).ok;
    const identity = hasIdentity ? [] : ['-c', 'user.name=CRM Dashboard', '-c', 'user.email=crm-dashboard@users.noreply.github.com'];
    // e.g. "Dashboard Updated with Webengage reports data 20 Nov 2026"
    const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const msg = (message && String(message).trim()) || `Dashboard Updated with Webengage reports data ${today}`;
    // --only: commit just these files even if something else happens to be staged
    await step('Committing', [...identity, 'commit', '--only', '-m', msg, '--', ...GIT_DATA_FILES]);
    committed = (await git(['log', '-1', '--format=%h'])).stdout;
  } else if (!st.ahead) {
    return { ok: true, nothingToPush: true, log: ['The data files already match the last commit, and there is nothing waiting to be pushed.'], status: await gitStatus() };
  }

  const pushArgs = st.upstream ? ['push'] : ['push', '-u', 'origin', st.branch];
  try {
    await step('Pushing to GitHub', pushArgs, { timeout: 180000 });
  } catch (e) {
    const text = `${e.gitResult?.stderr || ''} ${e.gitResult?.stdout || ''}`;
    let hint = 'The commit was saved on this computer; click Push again once the problem is fixed.';
    if (/non-fast-forward|fetch first|\[rejected\]/i.test(text)) hint = `GitHub has newer commits on ${st.branch}. In the dashboard folder run "git pull", then click Push again (your data commit is kept).`;
    else if (/Authentication|could not read Username|Permission denied|403|terminal prompts disabled/i.test(text)) hint = 'GitHub rejected the login. Make sure this computer can run "git push" in the dashboard folder (signed in with an account that has write access), then click Push again.';
    else if (/Could not resolve host|unable to access|timed out/i.test(text)) hint = 'GitHub could not be reached from this computer. Check the internet connection, then click Push again.';
    else if (/remote rejected|protected branch|pre-receive/i.test(text)) hint = `GitHub refused the push to ${st.branch} (for example a protected branch). See Details; your data commit is kept on this computer.`;
    throw Object.assign(new Error(`Push failed. ${hint}`), { status: 502, gitLog: e.gitLog, committed });
  }
  return { ok: true, committed, branch: st.branch, log, status: await gitStatus() };
}

// ─── Request router ───────────────────────────────────────────────────────
export async function handlePipelineRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/pipeline/')) return false;
  const parts = url.pathname.replace(/^\/api\/pipeline\//, '').split('/').filter(Boolean).map(decodeURIComponent);
  const method = req.method || 'GET';

  try {
    // GET /api/pipeline/status
    if (parts[0] === 'status' && method === 'GET') {
      const runs = [];
      if (await exists(RUNS_DIR)) {
        for (const id of (await fsp.readdir(RUNS_DIR)).sort().reverse().slice(0, MAX_RUNS)) {
          const r = await loadRun(id);
          if (r) runs.push(runPublic(r));
        }
      }
      const backups = await listBackups();
      return sendJson(res, 200, {
        busy: state.busy, busyMessage: busyMessage(), python: detectPython(url.searchParams.get('recheck') === '1'),
        runs, backups, liveFiles: await liveFilesInfo(), refsDir: fs.existsSync(REFS_DIR),
        refsFiles: fs.existsSync(REFS_DIR) ? fs.readdirSync(REFS_DIR) : [],
        maxBackups: MAX_BACKUPS, configSource: (await hasLocalChanges()) ? 'local' : 'default',
      });
    }

    // POST /api/pipeline/run?name=today_data.csv&autoApply=0  (body: raw CSV)
    if (parts[0] === 'run' && parts.length === 1 && method === 'POST') {
      return await startRun(req, res, url);
    }

    // /api/pipeline/runs/:id[/stream|/apply|/files/:name]
    if (parts[0] === 'runs' && parts[1]) {
      const run = await loadRun(parts[1]);
      if (!run) return sendJson(res, 404, { error: 'Run not found' });

      if (parts.length === 2 && method === 'GET') return sendJson(res, 200, { run: runPublic(run, true) });

      if (parts[2] === 'stream' && method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.write(`data: ${JSON.stringify({ kind: 'hello', run: runPublic(run) })}\n\n`);
        for (const ev of run.events) res.write(`data: ${JSON.stringify(ev)}\n\n`);
        if (run.status !== 'running') {
          res.write(`data: ${JSON.stringify({ kind: 'end', run: runPublic(run) })}\n\n`);
          return res.end();
        }
        run.clients.add(res);
        const ping = setInterval(() => res.write(': ping\n\n'), 15000);
        req.on('close', () => { clearInterval(ping); run.clients.delete(res); });
        return true;
      }

      if (parts[2] === 'apply' && method === 'POST') {
        if (run.status !== 'success') return sendJson(res, 400, { error: 'Only a successful run can be applied.' });
        if (run.appliedAt) return sendJson(res, 400, { error: `This run was already applied at ${new Date(run.appliedAt).toLocaleString('en-IN')}.` });
        const busy = busyMessage();
        if (busy) return sendJson(res, 409, { error: busy });
        state.busy = { kind: 'apply', runId: run.id, since: Date.now() };
        try {
          const backup = await applyRunFiles(run);
          return sendJson(res, 200, { ok: true, backup, run: runPublic(run) });
        } finally {
          state.busy = null;
        }
      }

      if (parts[2] === 'files' && parts[3] && method === 'GET') {
        const name = parts[3];
        let p;
        if (name === 'log.txt') p = path.join(run.dir, 'log.txt');
        else if (RUN_DOWNLOADS.has(name)) p = path.join(run.dir, 'out', name);
        if (!p || !(await exists(p))) return sendJson(res, 404, { error: 'File not found' });
        const type = name.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : name.endsWith('.json') ? 'application/json' : name.endsWith('.csv') ? 'text/csv; charset=utf-8' : 'text/plain; charset=utf-8';
        res.writeHead(200, { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${run.id}_${name}"` });
        fs.createReadStream(p).pipe(res);
        return true;
      }
    }

    // POST /api/pipeline/backups/:id/restore
    if (parts[0] === 'backups' && parts[1] && parts[2] === 'restore' && method === 'POST') {
      if (!/^[\w-]+$/.test(parts[1])) return sendJson(res, 400, { error: 'Bad backup id' });
      const dir = path.join(BACKUPS_DIR, parts[1]);
      if (!(await exists(path.join(dir, 'meta.json')))) return sendJson(res, 404, { error: 'Backup not found' });
      const busy = busyMessage();
      if (busy) return sendJson(res, 409, { error: busy });
      state.busy = { kind: 'restore', since: Date.now() };
      try {
        const files = [];
        for (const f of DATA_FILES) if (await exists(path.join(dir, f))) files.push(f);
        if (!files.length) return sendJson(res, 400, { error: 'Backup has no data files.' });
        const safety = await createBackup(`Before restoring backup ${parts[1]}`, { restoredFrom: parts[1], user: req.pipelineUser });
        await publishFiles(dir, files);
        return sendJson(res, 200, { ok: true, restored: parts[1], files, backup: safety });
      } finally {
        state.busy = null;
      }
    }

    // GET /api/pipeline/git, POST /api/pipeline/git/push
    if (parts[0] === 'git') {
      if (parts.length === 1 && method === 'GET') return sendJson(res, 200, await gitStatus());
      if (parts[1] === 'push' && method === 'POST') {
        const busy = busyMessage();
        if (busy) return sendJson(res, 409, { error: busy });
        const body = await readJsonBody(req).catch(() => ({}));
        state.busy = { kind: 'push', since: Date.now() };
        try {
          return sendJson(res, 200, await gitPush(req.pipelineUser || 'unknown', body.message));
        } catch (e) {
          return sendJson(res, e.status || 500, { error: e.message, log: e.gitLog || [], committed: e.committed || null });
        } finally {
          state.busy = null;
        }
      }
    }

    // GET/PUT /api/pipeline/config  (campaign name fixes & exclusions)
    if (parts[0] === 'config') {
      if (method === 'GET') return sendJson(res, 200, settingsView(await readConfig(), await hasLocalChanges()));
      if (method === 'PUT') {
        const body = await readJsonBody(req);
        const fixes = body.campaign_name_fixes;
        if (fixes !== undefined && (typeof fixes !== 'object' || Array.isArray(fixes) || Object.entries(fixes).some(([k, v]) => typeof k !== 'string' || typeof v !== 'string' || !k.trim() || !v.trim()))) {
          return sendJson(res, 400, { error: 'campaign_name_fixes must map non-empty names to non-empty names' });
        }
        for (const key of LIST_KEYS) {
          const v = body[key];
          if (v !== undefined && (!Array.isArray(v) || v.some((x) => typeof x !== 'string' || !x.trim()))) {
            return sendJson(res, 400, { error: `${key} must be a list of non-empty values` });
          }
        }
        if (body.team_emails && body.team_emails.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()))) {
          return sendJson(res, 400, { error: 'Each team member must be an email address (e.g. name@example.com)' });
        }
        if (body.only_team_campaigns !== undefined && typeof body.only_team_campaigns !== 'boolean') {
          return sendJson(res, 400, { error: 'only_team_campaigns must be true or false' });
        }
        const cfg = await saveSettings({
          campaign_name_fixes: fixes && Object.fromEntries(Object.entries(fixes).map(([k, v]) => [k.trim(), v.trim()])),
          campaigns_to_remove: body.campaigns_to_remove,
          team_emails: body.team_emails,
          only_team_campaigns: body.only_team_campaigns,
        });
        return sendJson(res, 200, { ok: true, ...settingsView(cfg, true) });
      }
    }

    return sendJson(res, 404, { error: 'Unknown pipeline endpoint' });
  } catch (e) {
    console.error('[pipeline]', e);
    if (!res.headersSent) return sendJson(res, e.status || 500, { error: e.message || String(e) });
    res.end();
    return true;
  }
}

// Vite plugin so the same API works under `npm run dev` and `npm run preview`
export function pipelineApiPlugin() {
  const mw = (req, res, next) => {
    if (!req.url.startsWith('/api/pipeline/')) return next();
    req.pipelineUser = 'local-dev';
    handlePipelineRequest(req, res).catch(next);
  };
  return {
    name: 'crm-pipeline-api',
    configureServer(server) { server.middlewares.use(mw); },
    configurePreviewServer(server) { server.middlewares.use(mw); },
  };
}

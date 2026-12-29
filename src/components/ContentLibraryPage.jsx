import React, { useState, useMemo, useCallback, useEffect } from 'react';
import Papa from 'papaparse';
import {
  Copy,
  Check,
  Download,
  Search,
  Layers,
  MessageSquare,
  Image as ImageIcon,
  Tag,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Calendar,
  ListFilter,
  ArrowUpDown,
  Info,
  X,
  Images
} from 'lucide-react';
import { calcMetrics, parseRichCardMessage } from '../hooks/useData';
import { Sel } from './PageFilterBar';

// --------------------------------------------------------------------------
// FORMATTING HELPERS
// --------------------------------------------------------------------------
const fmtN = (v) => (v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtP = (v) => `${Math.min(100, Math.max(0, v || 0)).toFixed(2)}%`;

// Segment values of a creative for the chosen segment key ('anySeg' = any of Seg 1-4)
const SEG_KEY_OPTIONS = [
  { value: 'combinedSegment', label: 'Combined Seg' },
  { value: 'seg1', label: 'Seg 1' },
  { value: 'seg2', label: 'Seg 2' },
  { value: 'seg3', label: 'Seg 3' },
  { value: 'seg4', label: 'Seg 4' },
  { value: 'anySeg', label: 'Any Seg (1-4)' }
];
function getSegValues(c, key) {
  const raw = key === 'anySeg' ? [c.seg1, c.seg2, c.seg3, c.seg4] : [c[key]];
  return raw.filter((v) => v && v !== 'Unknown');
}

// Clean segment variables:
// - Skip experimental 'EXP'
// - If it ends with '00' (e.g. X00, Y00, W00, Z00, or {A-Z}00), it is a placeholder -> exclude it!
// - If it's a single character (e.g. X, W, Y), it is a placeholder -> exclude it!
// - Only keep meaningful codes like GEN, P3D, MOB, C1W
function cleanLegacySegmentVar(seg) {
  if (!seg) return '';
  let s = String(seg).trim().toUpperCase();
  if (s === 'EXP') return '';
  if (s.endsWith('00')) return '';
  if (s.length <= 1) return '';
  return s;
}

function formatLegacySegment(c) {
  if (!c) return 'Unknown';
  const audience = (c.audienceType || c.Audience_Type || '').trim().toUpperCase();
  let rawVars = [
    c.seg1 || c.Segment_1,
    c.seg2 || c.Segment_2,
    c.seg3 || c.Segment_3,
    c.seg4 || c.Segment_4
  ];

  // Fallback: If no segment columns are populated, attempt to parse from campaign name parts (e.g. ..._P3D-Y00-X00-W00_...)
  if (!rawVars.some(Boolean)) {
    const name = String(c.raw_campaign_name || c.campaign_name || '');
    const parts = name.split('_');
    if (parts.length >= 4) {
      const segPart = parts[3];
      if (segPart && segPart.includes('-')) {
        rawVars = segPart.split('-');
      }
    }
  }

  const cleanedVars = rawVars.map(cleanLegacySegmentVar).filter(Boolean);
  if (!audience && cleanedVars.length === 0) return 'Unknown';
  if (!audience) return cleanedVars.join('-');
  if (cleanedVars.length === 0) return audience;
  return `${audience}-${cleanedVars.join('-')}`;
}

// --------------------------------------------------------------------------
// SMART COPY CLEANER: RESOLVE RAW TEMPLATE SYNTAX (Jinja / WebEngage tokens)
// --------------------------------------------------------------------------
function cleanCopyPart(text) {
  if (!text) return '';
  let s = String(text);

  // 1. Resolve fallback patterns like:
  //    {{(user["system"]["first_name"] or "Dear User")}} -> "Dear User"
  //    {{event["..."]["brand_name"] or "One Plus!"}} -> "One Plus!"
  s = s.replace(/\{+[^}]*?\bor\s*["']([^"']+)["'][^}]*\}+/gi, '$1');

  // 2. Clean user name placeholders
  s = s.replace(/\{+[^}]*?\buser\b[^}]*\}+/gi, 'Dear User');

  // 3. Clean event placeholders without fallbacks
  s = s.replace(/\{+[^}]*?\bevent\b[^}]*\}+/gi, '[Product]');

  // 4. Normalize line breaks: literal escaped "\\n" -> "\n"
  s = s.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\r/g, '\n');

  // 5. Clean unescaped quotes
  s = s.replace(/""/g, '"');

  // 6. Clean multiple horizontal spaces (tabs/spaces) without deleting newlines!
  s = s.replace(/[^\S\r\n]+/g, ' ');

  // 7. Limit excessive blank lines to at most 2
  s = s.replace(/\n{3,}/g, '\n\n').trim();

  return s;
}

// Cleanly extract primary image URL from pipe-separated or encoded string
export function getPrimaryImageUrl(imgStr) {
  if (!imgStr) return '';
  const first = String(imgStr).split(/\s*\|\s*/)[0].trim().replace(/^["']|["']$/g, '');
  if (first.startsWith('http') || first.startsWith('/')) return first;
  const match = first.match(/https?:\/\/[^\s,"'>]+/i);
  return match ? match[0] : '';
}

export function getAllImageUrls(imgStr) {
  if (!imgStr) return [];
  return String(imgStr)
    .split(/\s*\|\s*/)
    .map((s) => s.trim().replace(/^["']|["']$/g, ''))
    .filter((s) => s.startsWith('http') || s.startsWith('/'));
}

// Map Push / Comms Copy into Line-by-Line Title and Description
function parseStructuredCopy(title, message, fallbackName = '') {
  const cleanT = cleanCopyPart(title);
  const cleanM = cleanCopyPart(message);

  // Split variations separated by pipe (|)
  const titleParts = cleanT ? cleanT.split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean) : [];
  const msgParts = cleanM ? cleanM.split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean) : [];

  const mainTitle = titleParts[0] || '';
  const mainDesc = msgParts[0] || (titleParts.length === 0 ? cleanM : '');

  const altTitles = titleParts.slice(1);
  const altDescs = msgParts.slice(1);
  const hasMultipleVariations = altTitles.length > 0 || altDescs.length > 0;

  return {
    mainTitle,
    mainDesc,
    altTitles,
    altDescs,
    hasMultipleVariations,
    fullCleanCopy: mainTitle && mainDesc ? `${mainTitle}\n\n${mainDesc}` : (mainDesc || mainTitle || fallbackName || '')
  };
}

// --------------------------------------------------------------------------
// WHATSAPP PARSING & RENDERING UTILITIES
// --------------------------------------------------------------------------
function parseWhatsAppVariables(kvStr) {
  if (!kvStr) return {};
  const vars = {};
  let str = String(kvStr).trim();
  if (str.startsWith('{')) str = str.slice(1);
  if (str.endsWith('}')) str = str.slice(0, -1);

  const regex = /variable(\d+)\s*=\s*(.*?)(?=\s*,\s*variable\d+\s*=| \s*$|$)/gs;
  let match;
  while ((match = regex.exec(str)) !== null) {
    const num = match[1];
    let val = match[2].trim();
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    val = val.replace(/""/g, '"');
    val = val.replace(/\{\{user.*?\}\}\s*(?:or\s*""?[^"']*""?)?,?\s*/gi, '');
    if (val.startsWith('*') && val.endsWith('*')) val = val.slice(1, -1);
    vars[num] = val;
  }
  return vars;
}

function renderWhatsAppMessage(template, kvStr) {
  if (!template) return '';
  const vars = parseWhatsAppVariables(kvStr);
  let rendered = String(template)
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\n');
  Object.entries(vars).forEach(([key, val]) => {
    const placeholder = `{{${key}}}`;
    rendered = rendered.replaceAll(placeholder, val);
  });
  return cleanCopyPart(rendered);
}

function renderFormattedText(text) {
  if (!text) return '';
  const cleanStr = String(text)
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\n');

  const parts = cleanStr.split(/\*(.*?)\*/g);
  return parts.map((part, index) => {
    if (index % 2 === 1) {
      return (
        <strong key={index} style={{ fontWeight: 700, color: '#fff' }}>
          {part}
        </strong>
      );
    }
    return part;
  });
}

function getChannelType(c) {
  const ch = (c.Channel || c.channel || c.Mode || c.mode || c.channelCsv || '').trim().toUpperCase();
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
  return 'other';
}

// Helper for parsing HTML date input (YYYY-MM-DD) into local midnight millisecond timestamp
// This prevents UTC parsing shifts (e.g. 05:30 AM IST vs 00:00 AM IST) that cut off yesterday's campaigns.
function parseLocalDateMs(dateStr, isEnd = false) {
  if (!dateStr) return isEnd ? Infinity : 0;
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return isEnd ? Infinity : 0;
  const y = Number(parts[0]);
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return isEnd ? Infinity : 0;
  return isEnd
    ? new Date(y, m, d, 23, 59, 59, 999).getTime()
    : new Date(y, m, d, 0, 0, 0, 0).getTime();
}

// --------------------------------------------------------------------------
// CAMPAIGN TYPE LOGIC:
// CO -> Ontime
// CS -> Sale (Subset of Ontime)
// CR -> Recurring
// CJ -> Journey
// --------------------------------------------------------------------------
function getCampaignCategory(c) {
  const ct = String(c.datasetType || c.campaignType || c.Campaign_Type || '').trim().toUpperCase();
  const rawName = String(c.raw_campaign_name || c.campaign_name || c.campaignName || '').toUpperCase();
  if (ct === 'CS' || rawName.includes('_CS')) {
    return 'CS';
  }
  if (ct === 'CO' || ct.includes('ONTIME') || ct.includes('CHECKOUT') || rawName.includes('_CO')) {
    return 'CO';
  }
  if (ct === 'CR' || ct.includes('RECURRING') || rawName.includes('_CR')) {
    return 'CR';
  }
  if (ct === 'CJ' || ct.includes('JOURNEY') || ct.includes('LIFECYCLE') || rawName.includes('_CJ')) {
    return 'CJ';
  }
  return ct || 'Other';
}

function getCampaignCategoryLabel(category) {
  if (category === 'CS') return 'Sale (CS)';
  if (category === 'CO') return 'Ontime';
  if (category === 'CR') return 'Recurring';
  if (category === 'CJ') return 'Journey';
  return category || 'Other';
}

// --------------------------------------------------------------------------
// UI BADGES (Opaque backgrounds to prevent any overlap bleed)
// --------------------------------------------------------------------------
function ChannelBadge({ channel }) {
  const ch = String(channel || 'other').toLowerCase();
  let bg = '#161d2d';
  let color = 'var(--text-muted)';
  let border = 'rgba(255,255,255,0.14)';
  let label = ch.toUpperCase();

  if (ch.includes('whatsapp') || ch.startsWith('w')) {
    bg = 'rgba(20, 65, 40, 0.95)';
    color = '#4ade80';
    border = 'rgba(74, 222, 128, 0.4)';
    label = 'WHATSAPP';
  } else if (ch.includes('push') || ch.startsWith('p')) {
    bg = 'rgba(70, 45, 12, 0.95)';
    color = '#fbbf24';
    border = 'rgba(251, 191, 36, 0.4)';
    label = 'PUSH';
  } else if (ch.includes('sms') || ch.startsWith('s')) {
    bg = 'rgba(23, 47, 85, 0.95)';
    color = '#60a5fa';
    border = 'rgba(96, 165, 250, 0.4)';
    label = 'SMS';
  } else if (ch.includes('rcs') || ch.startsWith('r')) {
    bg = 'rgba(55, 30, 80, 0.95)';
    color = '#c084fc';
    border = 'rgba(192, 132, 252, 0.4)';
    label = 'RCS';
  } else if (ch.includes('email') || ch.startsWith('e')) {
    bg = 'rgba(14, 55, 80, 0.95)';
    color = '#38bdf8';
    border = 'rgba(56, 189, 248, 0.4)';
    label = 'EMAIL';
  }

  return (
    <span
      style={{
        display: 'inline-block',
        padding: '3px 8px',
        borderRadius: '5px',
        fontSize: '0.68rem',
        fontWeight: 800,
        letterSpacing: '0.04em',
        background: bg,
        color: color,
        border: `1px solid ${border}`,
        whiteSpace: 'nowrap',
        boxSizing: 'border-box'
      }}
    >
      {label}
    </span>
  );
}

function CampaignTypeBadge({ type }) {
  const t = String(type || '').toUpperCase();
  let bg = 'rgba(25, 45, 80, 0.95)';
  let border = 'rgba(59, 130, 246, 0.45)';
  let color = '#93c5fd';
  let label = 'Ontime (CO)';

  if (t === 'CS' || t.includes('SALE')) {
    bg = 'rgba(80, 20, 45, 0.95)';
    border = 'rgba(244, 63, 94, 0.45)';
    color = '#fda4af';
    label = 'Sale (CS)';
  } else if (t === 'CR' || t.includes('RECURRING')) {
    bg = 'rgba(65, 40, 15, 0.95)';
    border = 'rgba(245, 158, 11, 0.45)';
    color = '#fde047';
    label = 'Recurring (CR)';
  } else if (t === 'CJ' || t.includes('JOURNEY') || t.includes('LIFECYCLE')) {
    bg = 'rgba(50, 25, 75, 0.95)';
    border = 'rgba(168, 85, 247, 0.45)';
    color = '#d8b4fe';
    label = 'Journey (CJ)';
  } else if (t && t !== 'UNKNOWN') {
    label = t;
  }

  return (
    <span
      style={{
        display: 'inline-block',
        padding: '3px 7px',
        borderRadius: '5px',
        fontSize: '0.68rem',
        fontWeight: 700,
        background: bg,
        border: `1px solid ${border}`,
        color: color,
        whiteSpace: 'nowrap',
        boxSizing: 'border-box'
      }}
    >
      {label}
    </span>
  );
}

// Banner image with fallbacks: WebEngage "/cdn-cgi/image/<opts>/" resized URLs are retried as the
// original file; if that fails too, show an explicit "Image unavailable" state instead of a blank card.
function BannerImage({ src, alt, fit = 'cover' }) {
  const original = src ? src.replace(/\/cdn-cgi\/image\/[^/]+\//, '/') : src;
  const [current, setCurrent] = useState(src);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setCurrent(src); setFailed(false); }, [src]);

  if (failed || !current) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', color: 'var(--text-dim)', padding: '0 16px', textAlign: 'center' }}>
        <ImageIcon size={28} />
        <span style={{ fontSize: '0.7rem' }}>Image unavailable</span>
        {src && <a href={src} target="_blank" rel="noreferrer" style={{ fontSize: '0.64rem', color: 'var(--blue-light)' }}>Open link</a>}
      </div>
    );
  }
  return (
    <img
      src={current}
      alt={alt}
      loading="lazy"
      style={{ width: '100%', height: '100%', objectFit: fit }}
      onError={() => {
        if (current !== original) setCurrent(original);
        else setFailed(true);
      }}
    />
  );
}

// --------------------------------------------------------------------------
// BANNER CAMPAIGN-LEVEL PERFORMANCE
// --------------------------------------------------------------------------
const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

// Minimum delivered volume for a campaign to count as the banner's "best CTR"
// (tiny test sends with 8 delivered / 1 click would otherwise always win).
const BEST_CTR_MIN_DELIVERED = 1000;

function getBestCtrCampaign(campaigns) {
  if (!campaigns || !campaigns.length) return null;
  const eligible = campaigns.filter((c) => c.delivered >= BEST_CTR_MIN_DELIVERED);
  const pool = eligible.length ? eligible : campaigns;
  const best = pool.reduce((a, b) => (b.ctr > a.ctr ? b : a), pool[0]);
  return { ...best, isVolumeFiltered: eligible.length > 0 };
}

const BANNER_TABLE_COLS = [
  { key: 'dateMs', label: 'Date', align: 'left' },
  { key: 'campaignName', label: 'Campaign', align: 'left' },
  { key: 'campCategory', label: 'Type', align: 'center' },
  { key: 'channelType', label: 'Channel', align: 'center' },
  { key: 'legacySegment', label: 'Segment', align: 'left' },
  { key: 'sent', label: 'Sent', align: 'right' },
  { key: 'delivered', label: 'Delivered', align: 'right' },
  { key: 'clicks', label: 'Clicks', align: 'right' },
  { key: 'orders', label: 'Orders', align: 'right' },
  { key: 'ctr', label: 'CTR', align: 'right' },
  { key: 'cvr', label: 'CVR', align: 'right' }
];

// Campaign-wise performance table for banner campaigns. With showThumb, the
// first column shows the banner and how many campaigns used it.
function BannerCampaignTable({ campaigns, showThumb = false, usageByImage = null, onOpenUsage = null, pageSize = 25, defaultSort = 'dateMs' }) {
  const [sortKey, setSortKey] = useState(defaultSort);
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState(null);

  useEffect(() => { setPage(1); }, [campaigns, sortKey, sortDir]);

  const sorted = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...campaigns].sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (typeof va === 'string' || typeof vb === 'string') return dir * String(va || '').localeCompare(String(vb || ''));
      return dir * ((va || 0) - (vb || 0));
    });
  }, [campaigns, sortKey, sortDir]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const rows = sorted.slice((page - 1) * pageSize, page * pageSize);

  const onSort = (key) => {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('desc'); }
  };

  const th = { padding: '9px 10px', color: 'var(--text-muted)', fontSize: '0.66rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', borderBottom: '1px solid var(--border)', cursor: 'pointer', whiteSpace: 'nowrap', userSelect: 'none', background: 'var(--bg2)', position: 'sticky', top: 0, zIndex: 1 };
  const td = { padding: '8px 10px', borderBottom: '1px solid var(--border)', verticalAlign: 'middle', whiteSpace: 'normal' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)' }}>
        <table style={{ width: '100%', minWidth: showThumb ? '1250px' : '1050px', borderCollapse: 'separate', borderSpacing: 0, fontSize: '0.74rem' }}>
          <thead>
            <tr>
              {showThumb && <th style={{ ...th, cursor: 'default', textAlign: 'left', width: '150px' }}>Banner</th>}
              {BANNER_TABLE_COLS.map((col) => (
                <th key={col.key} onClick={() => onSort(col.key)} style={{ ...th, textAlign: col.align, color: sortKey === col.key ? 'var(--blue-light)' : th.color }}>
                  {col.label} {sortKey === col.key ? (sortDir === 'asc' ? '▲' : '▼') : <ArrowUpDown size={10} style={{ opacity: 0.5 }} />}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={BANNER_TABLE_COLS.length + (showThumb ? 1 : 0)} style={{ ...td, textAlign: 'center', padding: '30px', color: 'var(--text-dim)' }}>No banner campaigns match your filters.</td></tr>
            ) : rows.map((c, i) => {
              const usage = usageByImage && c.primaryImage ? usageByImage.get(c.primaryImage) : null;
              const uses = usage ? usage.campaigns.length : 0;
              return (
                <tr key={`${c.id}-${i}`} onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.03)')} onMouseLeave={(e) => (e.currentTarget.style.background = '')}>
                  {showThumb && (
                    <td style={td}>
                      <div onClick={() => setPreview(c)} title="Click to enlarge" style={{ width: '130px', height: '64px', borderRadius: '6px', overflow: 'hidden', background: 'var(--bg2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'zoom-in' }}>
                        <BannerImage src={c.primaryImage} alt={c.campaignName} />
                      </div>
                      {uses > 1 && (
                        <button
                          onClick={() => onOpenUsage && onOpenUsage(usage)}
                          style={{ background: 'none', border: 'none', padding: 0, marginTop: '3px', fontSize: '0.62rem', color: 'var(--amber-light)', cursor: onOpenUsage ? 'pointer' : 'default', textDecoration: onOpenUsage ? 'underline' : 'none', textAlign: 'left' }}
                        >
                          Banner used in {uses} campaigns
                        </button>
                      )}
                    </td>
                  )}
                  <td style={{ ...td, whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                    {fmtDate(c.dateMs)}
                    {c.daysCount > 1 && <div style={{ fontSize: '0.62rem', color: 'var(--blue-light)' }}>{c.daysCount} days</div>}
                  </td>
                  <td style={{ ...td, color: '#fff', fontWeight: 700 }}>
                    <div style={{ width: '250px', wordBreak: 'break-all', lineHeight: 1.35 }}>{c.campaignName}</div>
                    {c.title && <div style={{ width: '250px', fontSize: '0.66rem', color: 'var(--text-dim)', fontWeight: 500, marginTop: '2px', wordBreak: 'break-word' }}>{c.title}</div>}
                  </td>
                  <td style={{ ...td, textAlign: 'center' }}><CampaignTypeBadge type={c.campCategory} /></td>
                  <td style={{ ...td, textAlign: 'center' }}><ChannelBadge channel={c.channelType} /></td>
                  <td style={{ ...td, color: 'var(--purple-light)', fontWeight: 700, wordBreak: 'break-all' }}>{c.legacySegment || '—'}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{fmtN(c.sent)}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{fmtN(c.delivered)}</td>
                  <td style={{ ...td, textAlign: 'right', color: 'var(--blue-light)', fontWeight: 700 }}>{fmtN(c.clicks)}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{fmtN(c.orders)}</td>
                  <td style={{ ...td, textAlign: 'right' }}><CTRBadge value={c.ctr} compact /></td>
                  <td style={{ ...td, textAlign: 'right' }}><CVRBadge value={c.cvr} compact /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
          <span>{fmtN((page - 1) * pageSize + 1)}–{fmtN(Math.min(page * pageSize, sorted.length))} of {fmtN(sorted.length)}</span>
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={13} /></button>
          <span>Page {page} / {pages}</span>
          <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}><ChevronRight size={13} /></button>
        </div>
      )}
      {preview && <BannerLightbox item={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

function ModalShell({ onClose, children, maxWidth = '1200px' }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(2, 6, 23, 0.78)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflowY: 'auto' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: '100%', maxWidth, background: 'var(--bg)', border: '1px solid var(--border2)', borderRadius: '14px', padding: '20px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}>
        <button className="btn btn-ghost" onClick={onClose} title="Close (Esc)" style={{ position: 'absolute', top: '14px', right: '14px', padding: '4px 8px' }}><X size={16} /></button>
        {children}
      </div>
    </div>
  );
}

function BannerLightbox({ item, onClose }) {
  return (
    <ModalShell onClose={onClose} maxWidth="900px">
      <div style={{ fontWeight: 800, color: '#fff', marginBottom: '12px', paddingRight: '40px', wordBreak: 'break-word' }}>{item.campaignName}</div>
      <div style={{ borderRadius: '10px', overflow: 'hidden', background: 'var(--bg2)', minHeight: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <BannerImage src={item.primaryImage} alt={item.campaignName} fit="contain" />
      </div>
    </ModalShell>
  );
}

// "Used in N campaigns" drill-down for one banner
function BannerUsageModal({ banner, onClose }) {
  const campaigns = banner.campaigns || [];
  const best = getBestCtrCampaign(campaigns);
  const totals = campaigns.reduce((t, c) => ({ sent: t.sent + c.sent, delivered: t.delivered + c.delivered, clicks: t.clicks + c.clicks, orders: t.orders + c.orders }), { sent: 0, delivered: 0, clicks: 0, orders: 0 });
  const dates = campaigns.map((c) => c.dateMs).filter(Boolean);
  const segs = new Set(campaigns.map((c) => c.legacySegment).filter(Boolean));
  const stat = (label, value, color = '#fff') => (
    <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--surface)', border: '1px solid var(--border)' }}>
      <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontSize: '1rem', fontWeight: 900, color, marginTop: '2px' }}>{value}</div>
    </div>
  );
  return (
    <ModalShell onClose={onClose}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 320px) 1fr', gap: '18px', marginBottom: '16px', paddingRight: '40px' }}>
        <div style={{ borderRadius: '10px', overflow: 'hidden', background: 'var(--bg2)', height: '170px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <BannerImage src={banner.primaryImage} alt={banner.campaignName} fit="contain" />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#fff' }}>Banner used in {campaigns.length} campaign{campaigns.length === 1 ? '' : 's'}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              {dates.length ? `${fmtDate(Math.min(...dates))} – ${fmtDate(Math.max(...dates))}` : ''} · {segs.size} segment{segs.size === 1 ? '' : 's'}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
            {stat('Delivered', fmtN(totals.delivered))}
            {stat('Clicks', fmtN(totals.clicks), 'var(--blue-light)')}
            {stat('Orders', fmtN(totals.orders), 'var(--purple-light)')}
            {stat('Overall CTR', fmtP(totals.delivered ? (totals.clicks / totals.delivered) * 100 : 0), 'var(--blue-light)')}
            {stat('Overall CVR', fmtP(totals.clicks ? (totals.orders / totals.clicks) * 100 : 0), 'var(--purple-light)')}
            {best && stat('Best CTR', fmtP(best.ctr), '#4ade80')}
          </div>
          {best && (
            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>
              Best CTR: <span style={{ color: '#fff', fontWeight: 700 }}>{best.campaignName}</span> · {best.legacySegment} · {fmtDate(best.dateMs)}
              {best.isVolumeFiltered ? ` (among campaigns with ≥ ${fmtN(BEST_CTR_MIN_DELIVERED)} delivered)` : ''}
            </div>
          )}
        </div>
      </div>
      <BannerCampaignTable campaigns={campaigns} defaultSort="ctr" pageSize={15} />
    </ModalShell>
  );
}

function CTRBadge({ value, compact = false }) {
  const num = Math.min(100, Math.max(0, Number(value) || 0));
  let bg = 'rgba(30, 41, 59, 0.95)';
  let border = 'rgba(100, 116, 139, 0.35)';
  let color = 'var(--text-dim)';

  if (num >= 5) {
    bg = 'rgba(15, 60, 40, 0.95)';
    border = 'rgba(52, 211, 153, 0.45)';
    color = '#4ade80';
  } else if (num >= 2) {
    bg = 'rgba(25, 50, 90, 0.95)';
    border = 'rgba(96, 165, 250, 0.45)';
    color = '#60a5fa';
  } else if (num >= 0.8) {
    bg = 'rgba(60, 45, 15, 0.95)';
    border = 'rgba(251, 191, 36, 0.45)';
    color = '#fbbf24';
  }

  return (
    <span
      style={{
        display: 'inline-block',
        padding: compact ? '3px 6px' : '3px 8px',
        borderRadius: '8px',
        fontSize: '0.72rem',
        fontWeight: 800,
        background: bg,
        border: `1px solid ${border}`,
        color: color,
        whiteSpace: 'nowrap',
        boxSizing: 'border-box'
      }}
    >
      {compact ? '' : 'CTR: '}{fmtP(num)}
    </span>
  );
}

function CVRBadge({ value, compact = false }) {
  const num = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <span
      style={{
        display: 'inline-block',
        padding: compact ? '3px 6px' : '3px 8px',
        borderRadius: '8px',
        fontSize: '0.72rem',
        fontWeight: 700,
        background: 'rgba(55, 30, 80, 0.95)',
        border: '1px solid rgba(168, 85, 247, 0.4)',
        color: '#d8b4fe',
        whiteSpace: 'nowrap',
        boxSizing: 'border-box'
      }}
    >
      {compact ? '' : 'CVR: '}{fmtP(num)}
    </span>
  );
}

// --------------------------------------------------------------------------
// REUSABLE COPY BUTTON
// --------------------------------------------------------------------------
function CopyButton({ text, label = 'Copy', compact = false, variant = 'ghost' }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e) => {
    e.stopPropagation();
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-999999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? '4px' : '6px',
        padding: compact ? '4px 8px' : '6px 12px',
        borderRadius: '6px',
        fontSize: compact ? '0.7rem' : '0.76rem',
        fontWeight: 700,
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        userSelect: 'none',
        whiteSpace: 'nowrap',
        border: copied
          ? '1px solid rgba(16, 185, 129, 0.5)'
          : variant === 'primary'
          ? '1px solid rgba(59, 130, 246, 0.5)'
          : '1px solid var(--border)',
        background: copied
          ? 'rgba(16, 185, 129, 0.2)'
          : variant === 'primary'
          ? 'rgba(59, 130, 246, 0.2)'
          : 'rgba(255, 255, 255, 0.05)',
        color: copied ? 'var(--green-light)' : variant === 'primary' ? 'var(--blue-light)' : 'var(--text-muted)'
      }}
    >
      {copied ? <Check size={compact ? 12 : 14} /> : <Copy size={compact ? 12 : 14} />}
      <span>{copied ? 'Copied!' : label}</span>
    </button>
  );
}

// --------------------------------------------------------------------------
// CSV EXPORT HELPER
// --------------------------------------------------------------------------
function downloadCSV(data, filename) {
  if (!data || !data.length) return;
  const csv = Papa.unparse(data);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// --------------------------------------------------------------------------
// MAIN COMPONENT
// --------------------------------------------------------------------------
export const ContentLibraryPage = React.memo(function ContentLibraryPage({ rawData = [] }) {
  // Navigation Tabs: 'explorer' | 'product' | 'segment' | 'channel' | 'banners'
  const [activeMainView, setActiveMainView] = useState('explorer');

  // Campaign Type Filter: 'ALL' | 'CO' (Ontime) | 'CR' (Recurring) | 'CJ' (Journey)
  const [selectedCampaignType, setSelectedCampaignType] = useState('ALL');

  // Date Presets (Default to 'all' so all 16 months of campaign data are immediately visible)
  const [datePreset, setDatePreset] = useState('all');
  const [manualStartDate, setManualStartDate] = useState('');
  const [manualEndDate, setManualEndDate] = useState('');

  // Dropdown Filters
  const [selectedProduct, setSelectedProduct] = useState('ALL');
  const [selectedAudience, setSelectedAudience] = useState('ALL');
  const [selectedChannel, setSelectedChannel] = useState('ALL');
  const [selectedLayout, setSelectedLayout] = useState('ALL');

  // Segment filter (same keys as the Advanced Filters on other pages)
  const [segKey, setSegKey] = useState('combinedSegment');
  const [segVals, setSegVals] = useState([]);

  // Search input & debounced search
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Sorting state for Unified Explorer
  const [sortField, setSortField] = useState('ctr');
  const [sortOrder, setSortOrder] = useState('desc');

  // Expanded cards tracker for Product Line and Segment groups
  const [expandedCards, setExpandedCards] = useState({});

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 200);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // Sub-channel filter for Channel Level View
  const [channelViewSubTab, setChannelViewSubTab] = useState('whatsapp');

  // Pagination for Explorer tab (25 items per page)
  const [explorerPage, setExplorerPage] = useState(1);
  const BANNERS_PER_PAGE = 48;
  const [usageBanner, setUsageBanner] = useState(null);
  const [expandedRows, setExpandedRows] = useState({});
  const toggleRow = (id) => setExpandedRows((prev) => ({ ...prev, [id]: !prev[id] }));
  const [bannerLimit, setBannerLimit] = useState(BANNERS_PER_PAGE);
  const ITEMS_PER_PAGE = 25;

  // Reset page when filters change
  useEffect(() => {
    setExplorerPage(1);
    setBannerLimit(BANNERS_PER_PAGE);
  }, [selectedCampaignType, datePreset, manualStartDate, manualEndDate, selectedProduct, selectedAudience, selectedChannel, selectedLayout, segKey, segVals, debouncedSearch, activeMainView, channelViewSubTab, sortField, sortOrder]);

  const [openedAt] = useState(() => Date.now());

  // Find max timestamp in rawData (safeguarded against future typo dates)
  const maxDataDateMs = useMemo(() => {
    if (!rawData || !rawData.length) return 0;
    const nowMs = openedAt + 86400000;
    let max = 0;
    for (let i = 0; i < rawData.length; i++) {
      const ms = rawData[i].dateMs || 0;
      if (ms <= nowMs && ms > max) max = ms;
    }
    return max || nowMs;
  }, [rawData, openedAt]);

  // Compute Active Date Range
  const activeDateRange = useMemo(() => {
    const endMs = maxDataDateMs || openedAt;
    const DAY_MS = 24 * 60 * 60 * 1000;

    if (datePreset === '1m') return { startMs: endMs - 30 * DAY_MS, endMs };
    if (datePreset === '3m') return { startMs: endMs - 90 * DAY_MS, endMs };
    if (datePreset === '6m') return { startMs: endMs - 180 * DAY_MS, endMs };
    if (datePreset === '10m') return { startMs: endMs - 300 * DAY_MS, endMs };
    if (datePreset === 'manual') {
      const sMs = parseLocalDateMs(manualStartDate, false);
      const eMs = parseLocalDateMs(manualEndDate, true);
      return { startMs: sMs, endMs: eMs };
    }
    return { startMs: 0, endMs: Infinity };
  }, [datePreset, maxDataDateMs, openedAt, manualStartDate, manualEndDate]);

  // 1. Process and Deduplicate Raw Data into Unique Creative Assets
  // Journey creatives repeat daily, so identical ones are merged: volumes are summed, rates averaged.
  const enrichedCampaigns = useMemo(() => {
    if (!rawData || !rawData.length) return [];

    const { startMs, endMs } = activeDateRange;

    // Filter by date first
    const dateFiltered = rawData.filter((d) => {
      const ms = d.dateMs || 0;
      return ms >= startMs && ms <= endMs;
    });

    // Grouping map to deduplicate repeated daily runs of the same campaign content
    const groupMap = new Map();

    dateFiltered.forEach((d) => {
      const campId = (d.campaign_id || d.campaignId || d['Campaign ID'] || d['Journey_ID'] || '').trim();
      const campaignName = d.campaign_name || d.raw_campaign_name || d['Journey_Name'] || campId || 'Campaign';

      let layout = (d['Layout Name'] || d.layout || d.layout_name || d['Variation Name'] || 'Unknown').trim();
      let title = (d['Title/Subject Line'] || d.title || d.title_subject_line || '').trim();
      let rawMessage = (d['Message'] || d.message || '').trim();
      let image = (d['Image'] || d.image || '').trim();
      const keyValuePairs = (d['Key-value Pairs'] || d.key_value_pairs || d.keyValuePairs || '').trim();

      // Extract image & title if serialized in message ({fields={... url=...}})
      const rich = parseRichCardMessage(rawMessage);
      if (rich) {
        if (rich.url && !image) image = rich.url;
        if (rich.title && !title) title = rich.title;
        rawMessage = rich.text || (rich.title && rich.title !== title ? rich.title : '');
      }

      // Check if image URL is in keyValuePairs or rawMessage (supports webengage cdn or extensions)
      if (!image && (keyValuePairs || rawMessage)) {
        const directImgMatch = (keyValuePairs + ' ' + rawMessage).match(/https?:\/\/[^\s,}]*(?:afiles\.in\.webengage\.com[^\s,}]+|\.(?:png|jpg|jpeg|webp|gif))/i);
        if (directImgMatch) image = directImgMatch[0].replace(/[,"'}>]+$/, '');
      }

      const legacySegment = formatLegacySegment(d);
      const channelType = getChannelType(d);
      const campCategory = getCampaignCategory(d);
      const productLine = (d.productSegment || d.Product_Segment || 'Unknown').trim();

      const delivered = Number(d.delivered) || 0;
      const clicks = Number(d.clicks) || 0;
      const orders = Number(d.orders) || 0;
      const sent = Number(d.sent) || 0;

      // Safe individual daily CTR / CVR
      const dailyCtr = delivered > 0 ? Math.min(100, (clicks / delivered) * 100) : 0;
      const dailyCvr = clicks > 0 ? Math.min(100, (orders / clicks) * 100) : 0;

      // Deduplication key:
      // For Journey (CJ): Deduplicate repeated daily runs of the same creative into a single aggregated asset.
      // For Ontime (CO) and Recurring (CR): Preserve distinct blast instances by campaignId/date/channel.
      const isJourney = campCategory === 'CJ';
      const dedupeKey = isJourney
        ? `CJ__${campaignName}__${layout}__${image}__${title}__${rawMessage}__${channelType}`
        : `${campCategory}__${campId || campaignName}__${d.dateStr || d.dateMs || ''}__${channelType}__${layout}`;

      if (!groupMap.has(dedupeKey)) {
        groupMap.set(dedupeKey, {
          campaignId: campId,
          campaignName,
          campCategory,
          layout: layout || 'Unknown',
          title,
          rawMessage,
          image,
          keyValuePairs,
          legacySegment,
          channelType,
          productLine,
          audienceType: d.audienceType || d.Audience_Type || '',
          combinedSegment: d.combinedSegment || '',
          seg1: d.seg1 || '',
          seg2: d.seg2 || '',
          seg3: d.seg3 || '',
          seg4: d.seg4 || '',
          dateMs: d.dateMs || 0,
          totalSent: 0,
          totalDelivered: 0,
          totalClicks: 0,
          totalOrders: 0,
          dailyCtrSum: 0,
          dailyCvrSum: 0,
          daysCount: 0
        });
      }

      const g = groupMap.get(dedupeKey);
      g.totalSent += sent;
      g.totalDelivered += delivered;
      g.totalClicks += clicks;
      g.totalOrders += orders;
      g.dailyCtrSum += dailyCtr;
      g.dailyCvrSum += dailyCvr;
      g.daysCount += 1;
      if (d.dateMs && d.dateMs > g.dateMs) {
        g.dateMs = d.dateMs;
      }
    });

    // Finalize aggregated items: Sum for delivered/orders/sent/clicks, average for CTR and CVR
    const result = [];
    let idx = 0;
    groupMap.forEach((g) => {
      idx++;
      const avgCtr = g.daysCount > 0 ? g.dailyCtrSum / g.daysCount : 0;
      const avgCvr = g.daysCount > 0 ? g.dailyCvrSum / g.daysCount : 0;

      const structured = parseStructuredCopy(g.title, g.rawMessage, g.campaignName);
      const primaryImg = getPrimaryImageUrl(g.image);
      const allImgs = getAllImageUrls(g.image);

      result.push({
        id: `${g.campaignId || 'camp'}-${idx}`,
        campaignId: g.campaignId,
        campaignName: g.campaignName,
        campCategory: g.campCategory,
        campCategoryLabel: getCampaignCategoryLabel(g.campCategory),
        layout: g.layout,
        title: g.title,
        message: structured.mainDesc || cleanCopyPart(g.rawMessage),
        rawMessage: g.rawMessage,
        image: g.image,
        primaryImage: primaryImg,
        allImages: allImgs,
        keyValuePairs: g.keyValuePairs,
        legacySegment: g.legacySegment,
        channelType: g.channelType,
        productLine: g.productLine,
        audienceType: g.audienceType,
        combinedSegment: g.combinedSegment,
        seg1: g.seg1,
        seg2: g.seg2,
        seg3: g.seg3,
        seg4: g.seg4,
        dateMs: g.dateMs,
        sent: g.totalSent,
        delivered: g.totalDelivered,
        clicks: g.totalClicks,
        orders: g.totalOrders,
        ctr: avgCtr,
        cvr: avgCvr,
        daysCount: g.daysCount,
        structuredCopy: structured
      });
    });

    return result;
  }, [rawData, activeDateRange]);

  // Campaign Type Counts for Quick Filter Buttons (Ontime CO, Sale CS, Recurring CR, Journey CJ)
  const typeCounts = useMemo(() => {
    let co = 0;
    let cs = 0;
    let cr = 0;
    let cj = 0;
    let other = 0;
    enrichedCampaigns.forEach((c) => {
      if (c.campCategory === 'CS') cs++;
      else if (c.campCategory === 'CO') co++;
      else if (c.campCategory === 'CR') cr++;
      else if (c.campCategory === 'CJ') cj++;
      else other++;
    });
    return {
      all: enrichedCampaigns.length,
      co,
      cs,
      allOntime: co + cs,
      cr,
      cj,
      other
    };
  }, [enrichedCampaigns]);

  // Extract Dropdown Options
  const uniqueProductLines = useMemo(() => {
    const s = new Set();
    enrichedCampaigns.forEach((c) => {
      if (c.productLine && c.productLine !== 'Unknown') s.add(c.productLine);
    });
    return ['ALL', ...Array.from(s).sort()];
  }, [enrichedCampaigns]);

  const uniqueAudiences = useMemo(() => {
    const s = new Set();
    enrichedCampaigns.forEach((c) => {
      if (c.audienceType) s.add(c.audienceType);
    });
    return ['ALL', ...Array.from(s).sort()];
  }, [enrichedCampaigns]);

  const uniqueLayouts = useMemo(() => {
    const s = new Set();
    enrichedCampaigns.forEach((c) => {
      if (c.layout && c.layout !== 'Unknown') s.add(c.layout);
    });
    return ['ALL', ...Array.from(s).sort()];
  }, [enrichedCampaigns]);

  const uniqueSegVals = useMemo(() => {
    const s = new Set();
    enrichedCampaigns.forEach((c) => {
      getSegValues(c, segKey).forEach((v) => s.add(v));
    });
    return Array.from(s).sort();
  }, [enrichedCampaigns, segKey]);

  // 2. Filter Campaigns
  const filteredCampaigns = useMemo(() => {
    const q = debouncedSearch.toLowerCase().trim();
    const segSet = segVals.length ? new Set(segVals) : null;

    return enrichedCampaigns.filter((c) => {
      // Campaign Type Filter (Ontime CO vs. Sale CS vs. All Ontime vs. Recurring CR vs. Journey CJ)
      if (selectedCampaignType !== 'ALL') {
        if (selectedCampaignType === 'ALL_ONTIME') {
          if (c.campCategory !== 'CO' && c.campCategory !== 'CS') return false;
        } else if (c.campCategory !== selectedCampaignType) {
          return false;
        }
      }

      // Dropdown Filters
      if (selectedProduct !== 'ALL' && c.productLine !== selectedProduct) return false;
      if (selectedAudience !== 'ALL' && c.audienceType !== selectedAudience) return false;
      if (selectedChannel !== 'ALL' && c.channelType !== selectedChannel.toLowerCase()) return false;
      if (selectedLayout !== 'ALL' && c.layout !== selectedLayout) return false;
      if (segSet && !getSegValues(c, segKey).some((v) => segSet.has(v))) return false;

      // Text Search
      if (q) {
        const matches =
          c.campaignName.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.message.toLowerCase().includes(q) ||
          c.rawMessage.toLowerCase().includes(q) ||
          c.legacySegment.toLowerCase().includes(q) ||
          c.productLine.toLowerCase().includes(q) ||
          c.layout.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [
    enrichedCampaigns,
    selectedCampaignType,
    selectedProduct,
    selectedAudience,
    selectedChannel,
    selectedLayout,
    segKey,
    segVals,
    debouncedSearch
  ]);

  // Sorted list for Unified Explorer
  const sortedExplorerCampaigns = useMemo(() => {
    return [...filteredCampaigns].sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];
      if (typeof valA === 'string') {
        return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortOrder === 'asc' ? valA - valB : valB - valA;
    });
  }, [filteredCampaigns, sortField, sortOrder]);

  // Summary Metrics
  const summaryMetrics = useMemo(() => {
    let sent = 0;
    let delivered = 0;
    let clicks = 0;
    let orders = 0;

    filteredCampaigns.forEach((c) => {
      sent += c.sent;
      delivered += c.delivered;
      clicks += c.clicks;
      orders += c.orders;
    });

    return {
      count: filteredCampaigns.length,
      sent,
      delivered,
      clicks,
      orders,
      avgCtr: delivered > 0 ? (clicks / delivered) * 100 : 0,
      avgCvr: clicks > 0 ? (orders / clicks) * 100 : 0
    };
  }, [filteredCampaigns]);

  // Product Line Groups
  const productLineGroups = useMemo(() => {
    const map = {};
    filteredCampaigns.forEach((c) => {
      const pl = c.productLine || 'Other';
      if (!map[pl]) map[pl] = [];
      map[pl].push(c);
    });

    return Object.entries(map)
      .map(([productLine, items]) => {
        const metrics = calcMetrics(items);
        const sorted = [...items].sort((a, b) => b.ctr - a.ctr);
        return {
          productLine,
          count: items.length,
          metrics,
          topComms: sorted
        };
      })
      .sort((a, b) => b.metrics.sent - a.metrics.sent);
  }, [filteredCampaigns]);

  // Channel Filtered Comms
  const channelFilteredComms = useMemo(() => {
    let list = filteredCampaigns;
    if (channelViewSubTab !== 'all') {
      list = list.filter((c) => c.channelType === channelViewSubTab);
    }
    return [...list].sort((a, b) => b.ctr - a.ctr);
  }, [filteredCampaigns, channelViewSubTab]);

  // WhatsApp Records (with resolved templates and banner previews)
  const whatsappRecords = useMemo(() => {
    return filteredCampaigns
      .filter((c) => c.channelType === 'whatsapp' || (c.keyValuePairs && c.keyValuePairs.includes('variable')))
      .map((c) => {
        let pImg = c.primaryImage || getPrimaryImageUrl(c.image);
        if (!pImg && c.keyValuePairs) {
          const directMatch = c.keyValuePairs.match(/https?:\/\/[^\s,}]*(?:afiles\.in\.webengage\.com[^\s,}]+|\.(?:png|jpg|jpeg|webp|gif))/i);
          if (directMatch) pImg = directMatch[0].replace(/[,"'}>]+$/, '');
        }

        return {
          ...c,
          primaryImage: pImg,
          parsedVariables: parseWhatsAppVariables(c.keyValuePairs),
          resolvedMessage: renderWhatsAppMessage(c.rawMessage || c.message, c.keyValuePairs)
        };
      })
      .sort((a, b) => b.ctr - a.ctr);
  }, [filteredCampaigns]);

  // Segment Level Groups
  const segmentLevelGroups = useMemo(() => {
    const map = {};
    filteredCampaigns.forEach((c) => {
      const seg = c.legacySegment || 'Unknown';
      if (!map[seg]) map[seg] = [];
      map[seg].push(c);
    });

    return Object.entries(map)
      .map(([segment, items]) => {
        const metrics = calcMetrics(items);
        const sorted = [...items].sort((a, b) => b.ctr - a.ctr);
        return {
          segment,
          count: items.length,
          metrics,
          topComms: sorted
        };
      })
      .sort((a, b) => b.metrics.delivered - a.metrics.delivered);
  }, [filteredCampaigns]);

  // Banners Comms: Deduplicate by unique image URL so identical banners do not repeat across the grid!
  const bannerComms = useMemo(() => {
    const imageMap = new Map();

    filteredCampaigns
      .filter((c) => {
        const isBannerLayout = c.layout && c.layout.toLowerCase().includes('banner');
        const primaryImg = c.primaryImage || getPrimaryImageUrl(c.image);
        return isBannerLayout || Boolean(primaryImg);
      })
      .forEach((c) => {
        const primaryImg = c.primaryImage || getPrimaryImageUrl(c.image);
        const key = primaryImg || `${c.campCategory}__${c.campaignName}__${c.layout}`;
        if (!imageMap.has(key)) {
          imageMap.set(key, { ...c, primaryImage: primaryImg, allImages: c.allImages || getAllImageUrls(c.image), mergedCount: 1, campaigns: [{ ...c, primaryImage: primaryImg }] });
        } else {
          // If already seen this exact banner image, merge metrics
          const existing = imageMap.get(key);
          existing.delivered += c.delivered;
          existing.clicks += c.clicks;
          existing.orders += c.orders;
          existing.sent += c.sent;
          // Volume-weighted across every campaign that used this banner, so an
          // 8-delivered test send does not count as much as a 7-lakh send.
          existing.mergedCount += 1;
          existing.campaigns.push({ ...c, primaryImage: primaryImg });
          existing.ctr = existing.delivered > 0 ? Math.min(100, (existing.clicks / existing.delivered) * 100) : 0;
          existing.cvr = existing.clicks > 0 ? Math.min(100, (existing.orders / existing.clicks) * 100) : 0;
        }
      });

    const list = Array.from(imageMap.values());
    list.forEach((b) => { b.best = getBestCtrCampaign(b.campaigns); });
    return list.sort((a, b) => b.ctr - a.ctr);
  }, [filteredCampaigns]);

  // Every banner campaign (not deduplicated) for the "All Banner Campaigns" view
  const bannerCampaigns = useMemo(() => bannerComms.flatMap((b) => b.campaigns), [bannerComms]);
  const bannerUsageByImage = useMemo(() => {
    const m = new Map();
    bannerComms.forEach((b) => { if (b.primaryImage) m.set(b.primaryImage, b); });
    return m;
  }, [bannerComms]);

  const bannerSourceCount = useMemo(() => bannerComms.reduce((n, b) => n + (b.mergedCount || 1), 0), [bannerComms]);

  // Export handlers
  const handleExportCSV = useCallback(() => {
    const rows = filteredCampaigns.slice(0, 5000).map((c) => ({
      'Campaign Name': c.campaignName,
      'Campaign Type': getCampaignCategoryLabel(c.campCategory),
      'Channel': c.channelType.toUpperCase(),
      'Layout': c.layout,
      'CTR (%)': c.ctr.toFixed(2),
      'CVR (%)': c.cvr.toFixed(2),
      'Product Line': c.productLine,
      'Audience': c.audienceType,
      'Legacy Segment': c.legacySegment,
      'Title / Subject Line': c.structuredCopy.mainTitle,
      'Description / Body': c.structuredCopy.mainDesc,
      'Image URL': c.image,
      'Delivered': c.delivered,
      'Clicks': c.clicks,
      'Orders': c.orders,
      'Active Days Count': c.daysCount
    }));
    downloadCSV(rows, `content_library_${selectedCampaignType}`);
  }, [filteredCampaigns, selectedCampaignType]);

  // Toggle card expansion
  const toggleCard = (id) => {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Handle header sorting
  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  // --------------------------------------------------------------------------
  // STRICT FIXED TABLE COMPONENT (Line-by-line push copy, zero overlap)
  // --------------------------------------------------------------------------
  const renderCommsTable = (items, showSegmentCol = true) => {
    return (
      <div
        style={{
          width: '100%',
          overflowX: 'auto',
          borderRadius: '10px',
          border: '1px solid var(--border)',
          background: 'var(--surface)'
        }}
      >
        <table
          style={{
            width: '100%',
            minWidth: '1240px',
            tableLayout: 'fixed',
            borderCollapse: 'separate',
            borderSpacing: 0,
            fontSize: '0.76rem'
          }}
        >
          <colgroup>
            <col style={{ width: '45px' }} />
            <col style={{ width: '210px' }} />
            <col style={{ width: '100px' }} />
            <col style={{ width: '400px' }} />
            <col style={{ width: '110px' }} />
            <col style={{ width: '100px' }} />
            <col style={{ width: '85px' }} />
            <col style={{ width: '85px' }} />
            {showSegmentCol && <col style={{ width: '130px' }} />}
            <col style={{ width: '90px' }} />
            <col style={{ width: '80px' }} />
            <col style={{ width: '85px' }} />
          </colgroup>
          <thead>
            <tr style={{ background: 'var(--bg2)' }}>
              <th style={{ padding: '10px 8px', textAlign: 'center', color: 'var(--text-dim)', borderBottom: '1px solid var(--border)' }}>#</th>
              <th style={{ padding: '10px 12px', textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>Campaign Name</th>
              <th style={{ padding: '10px 8px', textAlign: 'center', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>Type</th>
              <th style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>
                Push / Content Copy (Line-by-Line)
              </th>
              <th style={{ padding: '10px 8px', textAlign: 'center', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>Channel</th>
              <th style={{ padding: '10px 8px', textAlign: 'center', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>Layout</th>
              <th
                onClick={() => handleSort('ctr')}
                style={{
                  padding: '10px 8px',
                  textAlign: 'center',
                  background: 'rgba(59, 130, 246, 0.1)',
                  color: 'var(--blue-light)',
                  borderBottom: '1px solid var(--border)',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                  <span>CTR</span>
                  <ArrowUpDown size={11} />
                </div>
              </th>
              <th
                onClick={() => handleSort('cvr')}
                style={{
                  padding: '10px 8px',
                  textAlign: 'center',
                  background: 'rgba(168, 85, 247, 0.1)',
                  color: 'var(--purple-light)',
                  borderBottom: '1px solid var(--border)',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                  <span>CVR</span>
                  <ArrowUpDown size={11} />
                </div>
              </th>
              {showSegmentCol && (
                <th style={{ padding: '10px 10px', textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>Segment</th>
              )}
              <th
                onClick={() => handleSort('delivered')}
                style={{ padding: '10px 12px', textAlign: 'right', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
              >
                Delivered
              </th>
              <th
                onClick={() => handleSort('clicks')}
                style={{ padding: '10px 12px', textAlign: 'right', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
              >
                Clicks
              </th>
              <th style={{ padding: '10px 8px', textAlign: 'center', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={showSegmentCol ? 12 : 11} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-dim)', whiteSpace: 'normal' }}>
                  No campaigns match your criteria.
                </td>
              </tr>
            ) : (
              items.map((c, idx) => {
                const { mainTitle, mainDesc, altTitles, altDescs, hasMultipleVariations, fullCleanCopy } = c.structuredCopy;
                const bannerUrl = c.primaryImage || getPrimaryImageUrl(c.image);
                const isRowOpen = Boolean(bannerUrl && expandedRows[c.id]);

                return (
                  <React.Fragment key={c.id}>
                  <tr
                    style={{
                      borderBottom: '1px solid var(--border)',
                      transition: 'background 0.15s ease',
                      cursor: bannerUrl ? 'pointer' : 'default',
                      background: isRowOpen ? 'rgba(59, 130, 246, 0.06)' : ''
                    }}
                    title={bannerUrl ? (isRowOpen ? 'Click to hide banner' : 'Click to show banner') : undefined}
                    onClick={bannerUrl ? () => toggleRow(c.id) : undefined}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = isRowOpen ? 'rgba(59, 130, 246, 0.06)' : '')}
                  >
                    {/* Rank */}
                    <td style={{ padding: '10px 8px', textAlign: 'center', color: 'var(--text-dim)', fontWeight: 700, verticalAlign: 'top', whiteSpace: 'normal' }}>
                      {idx + 1}
                    </td>

                    {/* Campaign Name */}
                    <td style={{ padding: '10px 12px', verticalAlign: 'top', whiteSpace: 'normal', overflow: 'hidden' }}>
                      <div
                        title={c.campaignName}
                        style={{
                          fontWeight: 700,
                          color: '#ffffff',
                          wordBreak: 'break-word',
                          overflowWrap: 'anywhere',
                          lineHeight: 1.35,
                          maxHeight: '38px',
                          overflow: 'hidden'
                        }}
                      >
                        {c.campaignName}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: '3px' }}>
                        <span>ID: {c.campaignId || 'N/A'}</span>
                        {c.daysCount > 1 && (
                          <span style={{ padding: '1px 5px', borderRadius: '4px', background: 'rgba(255,255,255,0.06)', color: 'var(--blue-light)' }}>
                            {c.daysCount}d active
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Campaign Type (Ontime CO / Recurring CR / Journey CJ) */}
                    <td style={{ padding: '10px 8px', textAlign: 'center', verticalAlign: 'top', whiteSpace: 'normal', overflow: 'hidden' }}>
                      <CampaignTypeBadge type={c.campCategory} />
                    </td>

                    {/* Content Copy: Line-by-Line Title (1st line) and Description (2nd line) */}
                    <td
                      style={{
                        padding: '10px 14px',
                        verticalAlign: 'top',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        overflowWrap: 'anywhere',
                        overflow: 'hidden'
                      }}
                    >
                      {/* Line 1: Title (Only for Push or campaigns with distinct title) */}
                      {mainTitle && (
                        <div
                          style={{
                            marginBottom: '6px',
                            lineHeight: 1.35,
                            wordBreak: 'break-word',
                            overflowWrap: 'anywhere'
                          }}
                        >
                          <span
                            style={{
                              display: 'inline-block',
                              fontSize: '0.64rem',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              padding: '1px 5px',
                              borderRadius: '4px',
                              background: 'rgba(59, 130, 246, 0.15)',
                              color: 'var(--blue-light)',
                              marginRight: '6px',
                              letterSpacing: '0.04em'
                            }}
                          >
                            Title
                          </span>
                          <strong style={{ color: '#ffffff', fontSize: '0.75rem' }}>
                            {renderFormattedText(mainTitle)}
                          </strong>
                        </div>
                      )}

                      {/* Content / Body Copy - Clean Line-by-Line, No DESC label */}
                      <div
                        style={{
                          lineHeight: 1.45,
                          wordBreak: 'break-word',
                          overflowWrap: 'anywhere',
                          whiteSpace: 'pre-line',
                          color: 'var(--text-muted)',
                          fontSize: '0.73rem'
                        }}
                      >
                        {mainDesc ? renderFormattedText(mainDesc) : (
                          <span style={{ color: 'var(--text-dim)', fontStyle: 'italic' }}>
                            {c.campaignName ? `Campaign: ${c.campaignName}` : 'No body copy'}
                          </span>
                        )}
                      </div>

                      {/* Multiple variations badge if campaign has A/B copies */}
                      {hasMultipleVariations && (
                        <div style={{ marginTop: '4px', fontSize: '0.66rem', color: 'var(--amber-light)', display: 'flex', alignItems: 'center', gap: '3px' }}>
                          <Info size={11} /> +{altTitles.length + altDescs.length} additional variations
                        </div>
                      )}
                    </td>

                    {/* Channel */}
                    <td style={{ padding: '10px 8px', textAlign: 'center', verticalAlign: 'top', whiteSpace: 'normal', overflow: 'hidden' }}>
                      <ChannelBadge channel={c.channelType} />
                    </td>

                    {/* Layout */}
                    <td style={{ padding: '10px 8px', textAlign: 'center', verticalAlign: 'top', whiteSpace: 'normal', overflow: 'hidden', color: 'var(--text-dim)', fontWeight: 600 }}>
                      {c.layout && c.layout !== 'Unknown' ? (
                        <span style={{ display: 'inline-block', padding: '2px 6px', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', fontSize: '0.68rem', border: '1px solid var(--border)' }}>
                          {c.layout}
                        </span>
                      ) : '—'}
                      {bannerUrl && (
                        <div style={{ marginTop: '5px', fontSize: '0.62rem', color: 'var(--blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                          <ImageIcon size={11} /> {isRowOpen ? 'Hide' : 'View'}
                        </div>
                      )}
                    </td>

                    {/* CTR (Average of daily CTR) */}
                    <td style={{ padding: '10px 4px', textAlign: 'center', verticalAlign: 'top', whiteSpace: 'normal', overflow: 'hidden', background: 'rgba(59, 130, 246, 0.03)' }}>
                      <CTRBadge value={c.ctr} compact />
                    </td>

                    {/* CVR (Average of daily CVR) */}
                    <td style={{ padding: '10px 4px', textAlign: 'center', verticalAlign: 'top', whiteSpace: 'normal', overflow: 'hidden', background: 'rgba(168, 85, 247, 0.03)' }}>
                      <CVRBadge value={c.cvr} compact />
                    </td>

                    {/* Segment */}
                    {showSegmentCol && (
                      <td style={{ padding: '10px 10px', verticalAlign: 'top', whiteSpace: 'normal', overflow: 'hidden' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 7px',
                            borderRadius: '5px',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            background: 'rgba(167, 139, 250, 0.12)',
                            color: 'var(--purple-light)',
                            border: '1px solid rgba(167, 139, 250, 0.25)',
                            wordBreak: 'break-all'
                          }}
                        >
                          {c.legacySegment}
                        </span>
                      </td>
                    )}

                    {/* Delivered (SUM) */}
                    <td style={{ padding: '10px 12px', textAlign: 'right', verticalAlign: 'top', whiteSpace: 'normal', color: 'var(--text)' }}>
                      {fmtN(c.delivered)}
                    </td>

                    {/* Clicks (SUM) */}
                    <td style={{ padding: '10px 12px', textAlign: 'right', verticalAlign: 'top', whiteSpace: 'normal', color: 'var(--blue-light)', fontWeight: 700 }}>
                      {fmtN(c.clicks)}
                    </td>

                    {/* Action */}
                    <td style={{ padding: '10px 8px', textAlign: 'center', verticalAlign: 'top', whiteSpace: 'normal' }} onClick={(e) => e.stopPropagation()}>
                      <CopyButton text={fullCleanCopy} label="Copy" compact />
                    </td>
                  </tr>
                  {isRowOpen && (
                    <tr>
                      <td colSpan={showSegmentCol ? 12 : 11} style={{ padding: '12px 16px 16px 60px', background: 'rgba(59, 130, 246, 0.04)', borderBottom: '1px solid var(--border)', whiteSpace: 'normal' }}>
                        <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                          <div style={{ width: '420px', maxWidth: '100%', height: '210px', borderRadius: '8px', overflow: 'hidden', background: 'var(--bg2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <BannerImage src={bannerUrl} alt={c.campaignName} fit="contain" />
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            <div>Sent <strong style={{ color: '#fff' }}>{fmtN(c.sent)}</strong> · Orders <strong style={{ color: '#fff' }}>{fmtN(c.orders)}</strong> · Date <strong style={{ color: '#fff' }}>{fmtDate(c.dateMs)}</strong></div>
                            {(() => {
                              const b = bannerUsageByImage.get(bannerUrl);
                              return b && b.mergedCount > 1 ? (
                                <button className="btn btn-ghost" onClick={(e) => { e.stopPropagation(); setUsageBanner(b); }} style={{ alignSelf: 'flex-start', fontSize: '0.7rem', color: 'var(--amber-light)' }}>
                                  <Layers size={12} /> This banner was used in {b.mergedCount} campaigns · view performance
                                </button>
                              ) : null;
                            })()}
                            <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', gap: '6px' }}>
                              <CopyButton text={bannerUrl} label="Copy URL" compact />
                              <a href={bannerUrl} target="_blank" rel="noreferrer" style={{ fontSize: '0.7rem', color: 'var(--blue-light)', alignSelf: 'center' }}>Open full size</a>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minHeight: '100%' }}>
      {/* ==================================================================== */}
      {/* TOP HEADER */}
      {/* ==================================================================== */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          paddingBottom: '16px',
          borderBottom: '1px solid var(--border)'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h1 style={{ fontSize: '1.45rem', fontWeight: 900, color: '#ffffff', margin: 0, letterSpacing: '-0.5px' }}>
              Content & Creative Intelligence
            </h1>
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                padding: '3px 8px',
                borderRadius: '6px',
                background: 'rgba(59, 130, 246, 0.15)',
                color: 'var(--blue-light)',
                border: '1px solid rgba(59, 130, 246, 0.3)'
              }}
            >
              Unified Engine
            </span>
          </div>
          <p style={{ margin: '4px 0 0 0', color: 'var(--text-dim)', fontSize: '0.82rem' }}>
            High-converting copy, WhatsApp rich templates, banner creatives, and segment intelligence.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCSV}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 16px',
            borderRadius: '8px',
            background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
            color: '#fff',
            border: 'none',
            fontSize: '0.78rem',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(37, 99, 235, 0.3)'
          }}
        >
          <Download size={15} /> Export Active Data (CSV)
        </button>
      </div>

      {/* ==================================================================== */}
      {/* CAMPAIGN TYPE QUICK TOGGLES (Ontime CO / Recurring CR / Journey CJ) */}
      {/* ==================================================================== */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          padding: '12px 16px',
          borderRadius: '12px',
          background: 'var(--surface)',
          border: '1px solid var(--border)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginRight: '4px' }}>
            Campaign Type:
          </span>

          {[
            { id: 'ALL', label: 'All Campaigns', count: typeCounts.all, color: 'var(--text)' },
            { id: 'CO', label: 'Ontime (CO)', count: typeCounts.co, color: 'var(--blue-light)' },
            { id: 'CS', label: 'Sale (CS)', count: typeCounts.cs, color: '#fda4af' },
            { id: 'ALL_ONTIME', label: 'All Ontime (CO+CS)', count: typeCounts.allOntime, color: '#38bdf8' },
            { id: 'CR', label: 'Recurring (CR)', count: typeCounts.cr, color: 'var(--amber-light)' },
            { id: 'CJ', label: 'Journey (CJ)', count: typeCounts.cj, color: 'var(--purple-light)' }
          ].map((tab) => {
            const active = selectedCampaignType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCampaignType(tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 13px',
                  borderRadius: '8px',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  background: active
                    ? (tab.id === 'CS' ? 'rgba(244, 63, 94, 0.25)' : 'rgba(59, 130, 246, 0.25)')
                    : 'rgba(255, 255, 255, 0.04)',
                  color: active ? '#ffffff' : 'var(--text-dim)',
                  border: active
                    ? (tab.id === 'CS' ? '1px solid rgba(244, 63, 94, 0.6)' : '1px solid rgba(59, 130, 246, 0.55)')
                    : '1px solid var(--border)'
                }}
              >
                <span>{tab.label}</span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    padding: '2px 6px',
                    borderRadius: '10px',
                    background: active
                      ? (tab.id === 'CS' ? 'rgba(244, 63, 94, 0.45)' : 'rgba(59, 130, 246, 0.45)')
                      : 'rgba(255, 255, 255, 0.08)',
                    color: active ? '#fff' : tab.color
                  }}
                >
                  {fmtN(tab.count)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Date Frame Presets */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-dim)', marginRight: '2px' }}>
            <Calendar size={13} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'middle' }} />
            Range:
          </span>
          {[
            { id: 'all', label: 'All Time' },
            { id: '1m', label: '1M' },
            { id: '3m', label: '3M' },
            { id: '6m', label: '6M' },
            { id: '10m', label: '10M' },
            { id: 'manual', label: 'Manual' }
          ].map((dp) => {
            const active = datePreset === dp.id;
            return (
              <button
                key={dp.id}
                type="button"
                onClick={() => setDatePreset(dp.id)}
                style={{
                  padding: '5px 10px',
                  borderRadius: '6px',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  background: active ? 'rgba(168, 85, 247, 0.25)' : 'rgba(255, 255, 255, 0.03)',
                  color: active ? 'var(--purple-light)' : 'var(--text-dim)',
                  border: active ? '1px solid rgba(168, 85, 247, 0.55)' : '1px solid var(--border)'
                }}
              >
                {dp.label}
              </button>
            );
          })}

          {datePreset === 'manual' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: '6px' }}>
              <input
                type="date"
                value={manualStartDate}
                onChange={(e) => setManualStartDate(e.target.value)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  fontSize: '0.72rem',
                  background: 'var(--bg2)',
                  border: '1px solid var(--border2)',
                  color: 'var(--text)'
                }}
              />
              <span style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}>to</span>
              <input
                type="date"
                value={manualEndDate}
                onChange={(e) => setManualEndDate(e.target.value)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  fontSize: '0.72rem',
                  background: 'var(--bg2)',
                  border: '1px solid var(--border2)',
                  color: 'var(--text)'
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* FILTER BAR & SEARCH */}
      {/* ==================================================================== */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '10px',
          padding: '12px 16px',
          borderRadius: '12px',
          background: 'var(--surface2)',
          border: '1px solid var(--border)'
        }}
      >
        {/* Search */}
        <div style={{ gridColumn: 'span 2', minWidth: '220px', position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
          <input
            type="text"
            placeholder="Search copy, campaign name, segment..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 12px 8px 34px',
              borderRadius: '8px',
              fontSize: '0.76rem',
              background: 'var(--bg)',
              border: '1px solid var(--border2)',
              color: 'var(--text)',
              outline: 'none'
            }}
          />
        </div>

        {/* Campaign Type Filter Dropdown */}
        <div>
          <select
            value={selectedCampaignType}
            onChange={(e) => setSelectedCampaignType(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: '8px',
              fontSize: '0.76rem',
              background: 'var(--bg)',
              border: '1px solid var(--border2)',
              color: 'var(--text)',
              outline: 'none'
            }}
          >
            <option value="ALL">Campaign Type: All ({fmtN(typeCounts.all)})</option>
            <option value="CO">Ontime (CO) ({fmtN(typeCounts.co)})</option>
            <option value="CS">Sale Periods Alone (CS) ({fmtN(typeCounts.cs)})</option>
            <option value="ALL_ONTIME">All Ontime (CO+CS) ({fmtN(typeCounts.allOntime)})</option>
            <option value="CR">Recurring (CR) ({fmtN(typeCounts.cr)})</option>
            <option value="CJ">Journey (CJ) ({fmtN(typeCounts.cj)})</option>
          </select>
        </div>

        {/* Product Line Filter */}
        <div>
          <select
            value={selectedProduct}
            onChange={(e) => setSelectedProduct(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: '8px',
              fontSize: '0.76rem',
              background: 'var(--bg)',
              border: '1px solid var(--border2)',
              color: 'var(--text)',
              outline: 'none'
            }}
          >
            <option value="ALL">Product Line: All</option>
            {uniqueProductLines.filter((p) => p !== 'ALL').map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>

        {/* Channel Filter */}
        <div>
          <select
            value={selectedChannel}
            onChange={(e) => setSelectedChannel(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: '8px',
              fontSize: '0.76rem',
              background: 'var(--bg)',
              border: '1px solid var(--border2)',
              color: 'var(--text)',
              outline: 'none'
            }}
          >
            <option value="ALL">Channel: All</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="push">Push</option>
            <option value="sms">SMS</option>
            <option value="rcs">RCS</option>
            <option value="email">Email</option>
          </select>
        </div>

        {/* Audience Filter */}
        <div>
          <select
            value={selectedAudience}
            onChange={(e) => setSelectedAudience(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: '8px',
              fontSize: '0.76rem',
              background: 'var(--bg)',
              border: '1px solid var(--border2)',
              color: 'var(--text)',
              outline: 'none'
            }}
          >
            <option value="ALL">Audience: All</option>
            {uniqueAudiences.filter((a) => a !== 'ALL').map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>

        {/* Layout Filter */}
        <div>
          <select
            value={selectedLayout}
            onChange={(e) => setSelectedLayout(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: '8px',
              fontSize: '0.76rem',
              background: 'var(--bg)',
              border: '1px solid var(--border2)',
              color: 'var(--text)',
              outline: 'none'
            }}
          >
            <option value="ALL">Layout: All</option>
            {uniqueLayouts.filter((l) => l !== 'ALL').map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </div>

        {/* Segment Key */}
        <div>
          <Sel
            options={SEG_KEY_OPTIONS}
            value={SEG_KEY_OPTIONS.find((o) => o.value === segKey)}
            onChange={(o) => { setSegKey(o ? o.value : 'combinedSegment'); setSegVals([]); }}
            isClearable={false}
          />
        </div>

        {/* Segment Value (multi-select) */}
        <div style={{ gridColumn: 'span 2', minWidth: '220px' }}>
          <Sel
            options={uniqueSegVals.map((v) => ({ value: v, label: v }))}
            value={segVals.map((v) => ({ value: v, label: v }))}
            onChange={(opts) => setSegVals(opts ? opts.map((o) => o.value) : [])}
            placeholder="Segment value: All (multi-select)..."
            isMulti
          />
        </div>
      </div>

      {/* ==================================================================== */}
      {/* SUMMARY METRICS BAR */}
      {/* ==================================================================== */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '12px'
        }}
      >
        <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>Unique Creatives</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#fff', marginTop: '2px' }}>{fmtN(summaryMetrics.count)}</div>
        </div>
        <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>Average CTR</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--blue-light)', marginTop: '2px' }}>{fmtP(summaryMetrics.avgCtr)}</div>
        </div>
        <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>Average CVR</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--purple-light)', marginTop: '2px' }}>{fmtP(summaryMetrics.avgCvr)}</div>
        </div>
        <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>Total Delivered (Sum)</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#fff', marginTop: '2px' }}>{fmtN(summaryMetrics.delivered)}</div>
        </div>
        <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>Total Clicks (Sum)</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--amber-light)', marginTop: '2px' }}>{fmtN(summaryMetrics.clicks)}</div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 5 CORE TABS */}
      {/* ==================================================================== */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '2px', overflowX: 'auto' }}>
        {[
          { id: 'explorer', label: 'Top Comms Explorer', icon: ListFilter, count: sortedExplorerCampaigns.length },
          { id: 'product', label: 'Product Line Top Comms', icon: Layers, count: filteredCampaigns.length },
          { id: 'segment', label: 'Segment Level Top Comms', icon: Tag, count: segmentLevelGroups.length },
          { id: 'channel', label: 'Channel & WhatsApp Templates', icon: MessageSquare, count: channelFilteredComms.length },
          { id: 'banners', label: 'Banners & Creatives', icon: ImageIcon, count: bannerComms.length },
          { id: 'banner-campaigns', label: 'All Banner Campaigns', icon: Images, count: bannerCampaigns.length }
        ].map((tab) => {
          const active = activeMainView === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveMainView(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 14px',
                border: 'none',
                borderBottom: active ? '2px solid var(--blue)' : '2px solid transparent',
                background: 'transparent',
                color: active ? '#ffffff' : 'var(--text-dim)',
                fontSize: '0.8rem',
                fontWeight: 800,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap'
              }}
            >
              <Icon size={15} color={active ? 'var(--blue-light)' : 'var(--text-dim)'} />
              <span>{tab.label}</span>
              <span
                style={{
                  fontSize: '0.68rem',
                  padding: '2px 7px',
                  borderRadius: '10px',
                  background: active ? 'rgba(59, 130, 246, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                  color: active ? 'var(--blue-light)' : 'var(--text-dim)'
                }}
              >
                {fmtN(tab.count)}
              </span>
            </button>
          );
        })}
      </div>

      {/* ==================================================================== */}
      {/* VIEW 0: TOP COMMS EXPLORER (Master Ranked Table with Pagination) */}
      {/* ==================================================================== */}
      {activeMainView === 'explorer' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {renderCommsTable(
            sortedExplorerCampaigns.slice((explorerPage - 1) * ITEMS_PER_PAGE, explorerPage * ITEMS_PER_PAGE),
            true
          )}

          {/* Master Pagination Controls */}
          {sortedExplorerCampaigns.length > ITEMS_PER_PAGE && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 4px',
                fontSize: '0.78rem',
                color: 'var(--text-dim)'
              }}
            >
              <div>
                Showing {Math.min((explorerPage - 1) * ITEMS_PER_PAGE + 1, sortedExplorerCampaigns.length)} – {Math.min(explorerPage * ITEMS_PER_PAGE, sortedExplorerCampaigns.length)} of {fmtN(sortedExplorerCampaigns.length)} unique creatives
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  disabled={explorerPage <= 1}
                  onClick={() => setExplorerPage((p) => Math.max(1, p - 1))}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid var(--border)',
                    color: explorerPage <= 1 ? 'var(--text-dim)' : 'var(--text)',
                    cursor: explorerPage <= 1 ? 'not-allowed' : 'pointer'
                  }}
                >
                  <ChevronLeft size={14} /> Previous
                </button>
                <span style={{ fontWeight: 700, color: '#fff' }}>
                  Page {explorerPage} of {Math.ceil(sortedExplorerCampaigns.length / ITEMS_PER_PAGE)}
                </span>
                <button
                  type="button"
                  disabled={explorerPage >= Math.ceil(sortedExplorerCampaigns.length / ITEMS_PER_PAGE)}
                  onClick={() => setExplorerPage((p) => Math.min(Math.ceil(sortedExplorerCampaigns.length / ITEMS_PER_PAGE), p + 1))}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid var(--border)',
                    color: explorerPage >= Math.ceil(sortedExplorerCampaigns.length / ITEMS_PER_PAGE) ? 'var(--text-dim)' : 'var(--text)',
                    cursor: explorerPage >= Math.ceil(sortedExplorerCampaigns.length / ITEMS_PER_PAGE) ? 'not-allowed' : 'pointer'
                  }}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW 1: PRODUCT LINE TOP COMMS */}
      {/* ==================================================================== */}
      {activeMainView === 'product' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {productLineGroups.map((group) => {
            const isExpanded = expandedCards[group.productLine] ?? true;
            const displayItems = isExpanded ? group.topComms.slice(0, 15) : group.topComms.slice(0, 5);

            return (
              <div
                key={group.productLine}
                style={{
                  borderRadius: '12px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
              >
                {/* Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: '8px',
                        background: 'rgba(59, 130, 246, 0.15)',
                        color: 'var(--blue-light)',
                        border: '1px solid rgba(59, 130, 246, 0.3)',
                        fontWeight: 900,
                        fontSize: '0.84rem'
                      }}
                    >
                      {group.productLine}
                    </span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)', fontWeight: 600 }}>
                      {fmtN(group.count)} Unique Creatives
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '0.76rem' }}>
                    <div>AVG CTR: <strong style={{ color: 'var(--blue-light)' }}>{fmtP(group.metrics.ctr)}</strong></div>
                    <div>AVG CVR: <strong style={{ color: 'var(--purple-light)' }}>{fmtP(group.metrics.cr)}</strong></div>
                    <div>Delivered: <strong style={{ color: '#fff' }}>{fmtN(group.metrics.delivered)}</strong></div>
                    <button
                      type="button"
                      onClick={() => toggleCard(group.productLine)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid var(--border)',
                        color: 'var(--text)',
                        borderRadius: '6px',
                        padding: '4px 8px',
                        cursor: 'pointer',
                        fontSize: '0.72rem'
                      }}
                    >
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      {isExpanded ? 'Show Top 5' : 'Show Top 15'}
                    </button>
                  </div>
                </div>

                {/* Table */}
                {renderCommsTable(displayItems, true)}
              </div>
            );
          })}
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW 2: SEGMENT LEVEL TOP COMMS */}
      {/* ==================================================================== */}
      {activeMainView === 'segment' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {segmentLevelGroups.slice(0, 25).map((group) => {
            const isExpanded = expandedCards[group.segment] ?? false;
            const displayItems = isExpanded ? group.topComms.slice(0, 15) : group.topComms.slice(0, 5);

            return (
              <div
                key={group.segment}
                style={{
                  borderRadius: '12px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        background: 'rgba(168, 85, 247, 0.15)',
                        color: 'var(--purple-light)',
                        border: '1px solid rgba(168, 85, 247, 0.3)',
                        fontWeight: 800,
                        fontSize: '0.8rem'
                      }}
                    >
                      {group.segment}
                    </span>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-dim)' }}>
                      {fmtN(group.count)} unique creatives
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.74rem' }}>
                    <div>AVG CTR: <strong style={{ color: 'var(--blue-light)' }}>{fmtP(group.metrics.ctr)}</strong></div>
                    <div>AVG CVR: <strong style={{ color: 'var(--purple-light)' }}>{fmtP(group.metrics.cr)}</strong></div>
                    <div>Delivered: <strong style={{ color: '#fff' }}>{fmtN(group.metrics.delivered)}</strong></div>
                    <button
                      type="button"
                      onClick={() => toggleCard(group.segment)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid var(--border)',
                        color: 'var(--text)',
                        borderRadius: '6px',
                        padding: '4px 8px',
                        cursor: 'pointer',
                        fontSize: '0.72rem'
                      }}
                    >
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      {isExpanded ? 'Top 5' : `All ${Math.min(group.topComms.length, 15)}`}
                    </button>
                  </div>
                </div>

                {renderCommsTable(displayItems, false)}
              </div>
            );
          })}
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW 3: CHANNEL LEVEL & WHATSAPP RICH TEMPLATES */}
      {/* ==================================================================== */}
      {activeMainView === 'channel' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Sub-channel Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {['whatsapp', 'push', 'sms', 'rcs', 'email', 'all'].map((ch) => {
              const active = channelViewSubTab === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannelViewSubTab(ch)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    cursor: 'pointer',
                    background: active ? 'rgba(37, 211, 102, 0.15)' : 'rgba(255, 255, 255, 0.04)',
                    color: active ? '#25d366' : 'var(--text-dim)',
                    border: active ? '1px solid rgba(37, 211, 102, 0.4)' : '1px solid var(--border)'
                  }}
                >
                  {ch === 'all' ? 'All Channels' : ch}
                </button>
              );
            })}
          </div>

          {/* WhatsApp Cards when in WhatsApp sub-tab */}
          {channelViewSubTab === 'whatsapp' ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
                gap: '16px'
              }}
            >
              {whatsappRecords.slice(0, 40).map((item) => (
                <div
                  key={item.id}
                  style={{
                    borderRadius: '12px',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column'
                  }}
                >
                  {/* Card Header with Campaign Name, CTR, CVR, Type */}
                  <div style={{ padding: '12px 14px', background: 'var(--bg2)', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <CampaignTypeBadge type={item.campCategory} />
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <CTRBadge value={item.ctr} />
                        <CVRBadge value={item.cvr} />
                      </div>
                    </div>
                    <div style={{ fontWeight: 800, color: '#fff', fontSize: '0.78rem', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                      {item.campaignName}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                      <span>Product: <strong style={{ color: 'var(--blue-light)' }}>{item.productLine}</strong></span>
                      <span>·</span>
                      <span>Segment: <strong style={{ color: 'var(--purple-light)' }}>{item.legacySegment}</strong></span>
                    </div>
                  </div>

                  {/* WhatsApp Chat Bubble Mockup with Banner Media Header if present */}
                  <div style={{ padding: '14px', background: 'rgba(11, 20, 26, 0.95)', flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div
                      style={{
                        background: '#1f2c34',
                        color: '#e9edef',
                        borderRadius: '8px 8px 8px 2px',
                        padding: '10px 12px',
                        fontSize: '0.74rem',
                        lineHeight: 1.5,
                        boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                        wordBreak: 'break-word',
                        overflowWrap: 'anywhere'
                      }}
                    >
                      {/* WhatsApp Banner Image Header (User Request: Show WhatsApp Banners) */}
                      {(item.primaryImage || (item.image && item.image.startsWith('http'))) && (
                        <div style={{ borderRadius: '6px', overflow: 'hidden', maxHeight: '160px', marginBottom: '8px' }}>
                          <img
                            src={item.primaryImage || getPrimaryImageUrl(item.image)}
                            alt="WhatsApp Banner"
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        </div>
                      )}

                      {/* Line 1: Title if present */}
                      {item.title && (
                        <div style={{ fontWeight: 800, color: '#53bdeb', marginBottom: '4px' }}>
                          {item.title}
                        </div>
                      )}

                      {/* Line 2: Message Copy */}
                      <div
                        style={{
                          whiteSpace: 'pre-line',
                          lineHeight: 1.5,
                          wordBreak: 'break-word',
                          overflowWrap: 'anywhere'
                        }}
                      >
                        {renderFormattedText(item.resolvedMessage || item.message)}
                      </div>
                    </div>

                    {/* Raw Template preview */}
                    {item.rawMessage && item.rawMessage.includes('{{') && (
                      <div
                        style={{
                          marginTop: 'auto',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          background: 'rgba(0,0,0,0.4)',
                          border: '1px dashed var(--border)',
                          fontSize: '0.68rem',
                          color: 'var(--amber-light)',
                          fontFamily: 'monospace',
                          wordBreak: 'break-all',
                          overflowWrap: 'anywhere'
                        }}
                      >
                        <strong>RAW:</strong> {item.rawMessage}
                      </div>
                    )}
                  </div>

                  {/* Card Footer: Copy actions */}
                  <div
                    style={{
                      padding: '10px 14px',
                      background: 'var(--bg2)',
                      borderTop: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                      Clicks: <strong style={{ color: 'var(--blue-light)' }}>{fmtN(item.clicks)}</strong>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <CopyButton text={item.rawMessage || item.message} label="Copy Raw" compact />
                      <CopyButton text={item.resolvedMessage || item.message} label="Copy Clean" compact variant="primary" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            renderCommsTable(channelFilteredComms.slice(0, 30))
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW 4: BANNERS & RICH CREATIVES */}
      {/* ==================================================================== */}
      {activeMainView === 'banners' && (
        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Info size={13} />
          {fmtN(bannerComms.length)} unique banner images, used by {fmtN(bannerSourceCount)} of the {fmtN(summaryMetrics.count)} creatives in this filter.
          The rest are text-only (no image). Campaigns that reuse the same banner are merged into one card: volumes are summed and CTR = total clicks ÷ total delivered. Highest CTR only counts campaigns with ≥ 1,000 delivered.
        </div>
      )}
      {activeMainView === 'banners' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
            gap: '16px'
          }}
        >
          {bannerComms.slice(0, bannerLimit).map((item) => {
            const { mainTitle, mainDesc, altTitles, altDescs, hasMultipleVariations, fullCleanCopy } = item.structuredCopy;

            return (
              <div
                key={item.id}
                style={{
                  borderRadius: '12px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                {/* Banner Image Preview */}
                <div
                  style={{
                    height: '160px',
                    background: 'var(--bg2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    overflow: 'hidden'
                  }}
                >
                  {(item.primaryImage || (item.image && item.image.startsWith('http'))) ? (
                    <BannerImage src={item.primaryImage || getPrimaryImageUrl(item.image)} alt={item.campaignName} />
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', color: 'var(--text-dim)' }}>
                      <ImageIcon size={32} />
                      <span style={{ fontSize: '0.7rem' }}>Creative Preview</span>
                    </div>
                  )}
                  {item.allImages && item.allImages.length > 1 && (
                    <div style={{ position: 'absolute', bottom: '8px', right: '8px', padding: '2px 6px', borderRadius: '4px', background: 'rgba(0,0,0,0.75)', color: '#fff', fontSize: '0.64rem', fontWeight: 800 }}>
                      +{item.allImages.length - 1} more
                    </div>
                  )}
                  <div style={{ position: 'absolute', top: '8px', left: '8px' }}>
                    <ChannelBadge channel={item.channelType} />
                  </div>
                  <div style={{ position: 'absolute', top: '8px', right: '8px' }} title={item.mergedCount > 1 ? `Overall CTR across ${item.mergedCount} campaigns` : 'CTR'}>
                    <CTRBadge value={item.ctr} />
                  </div>
                </div>

                {/* Banner Details: Campaign Name, Type, Layout, CVR */}
                <div style={{ padding: '12px 14px', flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <CampaignTypeBadge type={item.campCategory} />
                    <CVRBadge value={item.cvr} />
                  </div>

                  <div
                    title={item.campaignName}
                    style={{
                      fontWeight: 800,
                      color: '#ffffff',
                      fontSize: '0.78rem',
                      lineHeight: 1.4,
                      wordBreak: 'break-word',
                      overflowWrap: 'anywhere',
                      maxHeight: '40px',
                      overflow: 'hidden'
                    }}
                  >
                    {item.campaignName}
                  </div>

                  <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                    Layout: <strong style={{ color: 'var(--amber-light)' }}>{item.layout || 'Banner'}</strong> · Product: <strong style={{ color: 'var(--blue-light)' }}>{item.productLine}</strong>
                  </div>

                  {/* Line 1: Title (Mapped line-by-line) */}
                  {mainTitle && (
                    <div style={{ fontSize: '0.74rem', lineHeight: 1.35, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                      <span style={{ fontSize: '0.64rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--blue-light)', marginRight: '5px' }}>
                        Title:
                      </span>
                      <strong style={{ color: '#ffffff' }}>
                        {renderFormattedText(mainTitle)}
                      </strong>
                    </div>
                  )}

                  {/* Line 2: Description (Mapped line-by-line) */}
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.45, wordBreak: 'break-word', overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>
                    {mainDesc ? renderFormattedText(mainDesc) : <span style={{ color: 'var(--text-dim)', fontStyle: 'italic' }}>No description copy</span>}
                  </div>

                  {hasMultipleVariations && (
                    <div style={{ fontSize: '0.66rem', color: 'var(--amber-light)', marginTop: '2px' }}>
                      +{altTitles.length + altDescs.length} additional variations
                    </div>
                  )}

                  {/* Avg vs best CTR across every campaign that used this banner */}
                  <div style={{ marginTop: 'auto', paddingTop: '6px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <div style={{ padding: '6px 8px', borderRadius: '6px', background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)' }}>
                      <div style={{ fontSize: '0.58rem', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>{item.mergedCount > 1 ? 'Overall CTR' : 'CTR'}</div>
                      <div style={{ fontSize: '0.86rem', fontWeight: 900, color: 'var(--blue-light)' }}>{fmtP(item.ctr)}</div>
                    </div>
                    <div title={item.best ? `${item.best.campaignName} · ${item.best.legacySegment} · ${fmtDate(item.best.dateMs)}` : ''} style={{ padding: '6px 8px', borderRadius: '6px', background: 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.2)' }}>
                      <div style={{ fontSize: '0.58rem', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase' }}>Highest CTR</div>
                      <div style={{ fontSize: '0.86rem', fontWeight: 900, color: '#4ade80' }}>{fmtP(item.best ? item.best.ctr : item.ctr)}</div>
                      {item.best && item.mergedCount > 1 && (
                        <div style={{ fontSize: '0.58rem', color: 'var(--text-dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.best.legacySegment} · {fmtDate(item.best.dateMs)}</div>
                      )}
                    </div>
                  </div>
                  <button
                    className="btn btn-ghost"
                    onClick={() => setUsageBanner(item)}
                    style={{ justifyContent: 'center', fontSize: '0.7rem', padding: '6px 8px', color: 'var(--amber-light)' }}
                  >
                    <Layers size={12} /> Used in {item.mergedCount || 1} campaign{(item.mergedCount || 1) === 1 ? '' : 's'} · view performance
                  </button>
                </div>

                {/* Banner Footer */}
                <div
                  style={{
                    padding: '10px 14px',
                    background: 'var(--bg2)',
                    borderTop: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>
                    Delivered: <strong style={{ color: '#fff' }}>{fmtN(item.delivered)}</strong>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {(item.primaryImage || item.image) && (
                      <CopyButton text={item.primaryImage || item.image} label="Copy URL" compact />
                    )}
                    <CopyButton text={fullCleanCopy} label="Copy Copy" compact variant="primary" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {activeMainView === 'banners' && bannerComms.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '14px', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          <span>Showing {fmtN(Math.min(bannerLimit, bannerComms.length))} of {fmtN(bannerComms.length)} banners</span>
          {bannerLimit < bannerComms.length && (
            <>
              <button className="btn btn-ghost" onClick={() => setBannerLimit((n) => n + BANNERS_PER_PAGE)}>Load {Math.min(BANNERS_PER_PAGE, bannerComms.length - bannerLimit)} more</button>
              <button className="btn btn-ghost" onClick={() => setBannerLimit(bannerComms.length)}>Show all</button>
            </>
          )}
        </div>
      )}

      {/* ALL BANNER CAMPAIGNS: every campaign that used a banner, not deduplicated */}
      {activeMainView === 'banner-campaigns' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Info size={13} />
            {fmtN(bannerCampaigns.length)} banner campaigns using {fmtN(bannerComms.length)} unique banners. Click a column to sort, a banner to enlarge, or “Banner used in N campaigns” to compare them.
          </div>
          <BannerCampaignTable campaigns={bannerCampaigns} showThumb usageByImage={bannerUsageByImage} onOpenUsage={setUsageBanner} />
        </div>
      )}

      {usageBanner && <BannerUsageModal banner={usageBanner} onClose={() => setUsageBanner(null)} />}
    </div>
  );
});

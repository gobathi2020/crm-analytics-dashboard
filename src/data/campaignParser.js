// Pure (no React) loading + parsing of the dashboard CSVs. Runs inside a Web Worker
// (src/data/dataWorker.js) so parsing ~85k rows never freezes the page; falls back to
// the main thread if workers are unavailable.
import Papa from 'papaparse';
import { startOfDay, getISOWeek, getISOWeekYear } from 'date-fns';
import '../utils/fastLocale.js';

export function parseCustomDate(str) {
  if (!str) return null;
  const parts = str.includes('-') ? str.split('-') : str.split('/');
  if (parts.length !== 3) return null;
  let year, month, day;
  if (parts[0].length === 4) { year = +parts[0]; month = +parts[1] - 1; day = +parts[2]; }
  else { day = +parts[0]; month = +parts[1] - 1; year = +parts[2]; if (year < 100) year += 2000; }
  const d = new Date(year, month, day);
  return isNaN(d.getTime()) ? null : d;
}

const MKTG_TYPE_MAP = {
  'A1': 'Active Repeat', 'A2': 'Active Repeat', 'AC': 'Active Repeat', 'AZ': 'Active Repeat',
  'IC': 'Reactivation', 'IL': 'Reactivation', 'IP': 'Reactivation', 'IZ': 'Reactivation', 'LU': 'Reactivation',
  'NU': 'Activation',
  'OU': 'Overall Base',
  'RU': 'Entire Repeat Base',
};

export function parseNum(val) {
  if (typeof val === 'number') return val;
  if (!val) return 0;
  const str = String(val);
  if (!str) return 0;
  const n = Number(str);
  if (!isNaN(n)) return n;
  const cleaned = str.replace(/[Rs,\s]/g, '');
  const nCleaned = Number(cleaned);
  return isNaN(nCleaned) ? 0 : nCleaned;
}

export function getWATemplateType(channel, campaignName) {
  if (channel) {
    const cleaned = String(channel).trim();
    const match = cleaned.match(/^W(\d+)$/i);
    if (match) {
      const num = parseInt(match[1], 10);
      return num % 2 === 0 ? 'Utility' : 'Marketing';
    }
    if (cleaned.toUpperCase() === 'WO') {
      return 'Utility';
    }
  }
  if (campaignName) {
    const cleanedName = String(campaignName).trim();
    const match = cleanedName.match(/_(W\d+|WO)$/i);
    if (match) {
      const suffix = match[1].toUpperCase();
      if (suffix === 'WO') {
        return 'Utility';
      }
      const num = parseInt(suffix.substring(1), 10);
      return num % 2 === 0 ? 'Utility' : 'Marketing';
    }
  }
  return null;
}

// Parse WebEngage rich-card messages serialised as "{fields={... url=..., title=..., text=...}}".
// Values may contain "{{p1}}" placeholders and commas, so a value only ends at ", <knownKey>=" or the closing "}}".
const RICH_STOP = String.raw`(?=,\s*(?:url|title|description|text|mediaType|mediaHeight|orientation|actions|suggestions)\s*=|\}\}\s*$|$)`;
function richField(msg, keys) {
  const m = msg.match(new RegExp(`(?:^|[{,\\s])(?:${keys})\\s*=\\s*(.*?)${RICH_STOP}`, 'i'));
  return m ? m[1].trim() : '';
}
export function parseRichCardMessage(msg) {
  if (!msg || !msg.includes('{fields=')) return null;
  return { url: richField(msg, 'url'), title: richField(msg, 'title'), text: richField(msg, 'text|description') };
}

export function parseCampaignRow(row, defaultCampType) {
  if (!row || Object.keys(row).length === 0) return null;

  const sent = parseNum(row['Sent'] || row['sent'] || row['Total_Sent']);
  const delivered = parseNum(row['Delivered'] || row['delivered'] || row['Total_Delivered']);
  const clicks = parseNum(row['Clicks'] || row['clicks'] || row['Total_Clicks']);
  const orders = parseNum(row['OrderSuccess'] || row['Orders'] || row['orders']);
  const cost = parseNum(row['Cost'] || row['cost']);
  const seg1 = (row['Segment_1'] || '').trim();
  const seg2 = (row['Segment_2'] || '').trim();
  const seg3 = (row['Segment_3'] || '').trim();
  const seg4 = (row['Segment_4'] || '').trim();

  let finalSegment = 'Unknown';
  if (seg1 || seg2 || seg3 || seg4) {
    finalSegment = '';
    if (seg1) finalSegment += seg1;
    if (seg2) finalSegment += (finalSegment ? '_' : '') + seg2;
    if (seg3) finalSegment += (finalSegment ? '_' : '') + seg3;
    if (seg4) finalSegment += (finalSegment ? '_' : '') + seg4;
  }

  const productSegment = (row['Product_Segment'] || row['product_segment'] || row['Product Segment'] || '').trim();
  const audienceType = (row['Audience_Type'] || row['audience_type'] || row['Audience Type'] || '').trim();
  const channel = (row['Mode'] || row['mode'] || row['Channel'] || '').trim();

  const rawCampType = (row['Campaign_Type'] || row['campaign_type'] || '').trim().toUpperCase();
  const rawNameForType = String(row['raw_campaign_name'] || row['campaign_name'] || '').toUpperCase();
  const isSale = rawCampType === 'CS' || rawNameForType.includes('_CS');

  let campaignType;
  let datasetType;

  if (defaultCampType === 'CO' || rawCampType === 'CO' || isSale) {
    datasetType = isSale ? 'CS' : 'CO';
    campaignType = isSale ? 'CS' : (rawCampType || 'CO');
  } else if (defaultCampType === 'CR' || rawCampType === 'CR') {
    datasetType = 'CR';
    campaignType = rawCampType || 'CR';
  } else if (defaultCampType === 'CJ' || rawCampType === 'CJ') {
    datasetType = 'CJ';
    // Campaign type is always CJ for journeys; the journey type (Funnel Recovery, ...) is kept separately
    campaignType = 'CJ';
  } else {
    datasetType = defaultCampType || 'Other';
    campaignType = rawCampType || defaultCampType || 'Unknown';
  }

  const rawChannel = (row['Channel'] || row['Mode'] || row['mode'] || '').trim();

  // Extract campaign blast date
  // In co_data.csv, campaigns often carry an earlier registration date in Campaign_Start_Date,
  // while the true daily blast date is encoded in the 8-digit campaign name prefix (e.g. 20261025_...)
  let parsedDate = null;
  const rawNameForDate = String(row['raw_campaign_name'] || row['campaign_name'] || '').trim();
  const prefixMatch = rawNameForDate.match(/^(\d{4})(\d{2})(\d{2})_/);
  if (prefixMatch && defaultCampType === 'CO') {
    const candidateDate = parseCustomDate(`${prefixMatch[1]}-${prefixMatch[2]}-${prefixMatch[3]}`);
    // The name's date is not trusted when it is in the future, or later than the campaign's
    // last activity day (+1): a campaign can't be sent after it stopped running. A typo like
    // 20261126_ for a campaign that ran 26 Jan - 6 Mar 2026 would otherwise land on 26 Nov.
    const DAY = 86400000;
    const runEnd = parseCustomDate(row['Campaign_End_Date'] || row['campaign_end_date'])
      || parseCustomDate(row['Campaign_Start_Date'] || row['campaign_start_date']);
    const afterRun = runEnd && candidateDate && candidateDate.getTime() > runEnd.getTime() + DAY;
    if (candidateDate && candidateDate.getTime() <= Date.now() + DAY && !afterRun) {
      parsedDate = candidateDate;
    }
  }
  if (!parsedDate) {
    parsedDate = parseCustomDate(row['Campaign_Start_Date'] || row['campaign_start_date'] || row['Date'] || row['Day']);
  }
  if (!parsedDate && prefixMatch) {
    const candidateDate = parseCustomDate(`${prefixMatch[1]}-${prefixMatch[2]}-${prefixMatch[3]}`);
    if (candidateDate && candidateDate.getTime() <= Date.now() + 86400000) {
      parsedDate = candidateDate;
    }
  }
  if (!parsedDate) return null;
  const finalProductSegment = productSegment || 'All';

  // Always derive the ISO week (Mon-Sun) from the resolved blast date.
  // The CSV `Week` column is computed from Campaign_Start_Date, which for onetime
  // campaigns can differ from the blast date encoded in the campaign name; trusting it
  // put rows into the wrong week and stretched week date-range labels.
  const week = getISOWeekYear(parsedDate) * 100 + getISOWeek(parsedDate);

  // Derive marketingType from Audience_Type business mapping
  const marketingType = MKTG_TYPE_MAP[audienceType] || audienceType || 'Unknown';

  // Experimental filter (check segments for "EXP" OR explicit column)
  const explicitExp = (row['Experimental'] || row['Is_Experimental'] || row['is_experimental'] || '').toLowerCase();
  const isExperimental = seg1.toUpperCase() === 'EXP' || seg2.toUpperCase() === 'EXP' || seg3.toUpperCase() === 'EXP' || seg4.toUpperCase() === 'EXP' || explicitExp === 'yes' || explicitExp === 'true' || explicitExp === '1';

  // Combined Segment
  const validSegs = [];
  if (seg1 && seg1 !== 'EXP' && !seg1.endsWith('00')) validSegs.push(seg1);
  if (seg2 && seg2 !== 'EXP' && !seg2.endsWith('00')) validSegs.push(seg2);
  if (seg3 && seg3 !== 'EXP' && !seg3.endsWith('00')) validSegs.push(seg3);
  if (seg4 && seg4 !== 'EXP' && !seg4.endsWith('00')) validSegs.push(seg4);

  const locClean = (row['Location'] || row['location'] || '').trim().toUpperCase();
  const showLoc = locClean && locClean !== 'IND';

  const ageClean = (row['Age_Group'] || row['age_group'] || '').trim().toUpperCase();
  const ageCleanNoDec = ageClean.endsWith('.0') ? ageClean.slice(0, -2) : ageClean;
  const showAge = ageCleanNoDec && ageCleanNoDec !== '1590';

  const combinedSegmentParts = [audienceType];
  if (showLoc) {
    combinedSegmentParts.push(locClean);
  }
  if (showAge) {
    combinedSegmentParts.push(ageCleanNoDec);
  }
  if (validSegs.length > 0) {
    combinedSegmentParts.push(...validSegs);
  }
  const combinedSegment = combinedSegmentParts.join('-');

  // Monthly grouping keys
  const monthKey = `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}`;
  const monthLabel = parsedDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

  const dateMs = startOfDay(parsedDate).getTime();
  const dateStr = `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}-${String(parsedDate.getDate()).padStart(2, '0')}`;
  const wYr = Math.floor(week / 100);
  const wNum = week % 100;
  const weeklyKey = `${wYr}-W${String(wNum).padStart(2, '0')}`;

  const campaignId = (row['campaign_id'] || row['campaignId'] || row['Campaign ID'] || row['Journey_ID'] || '').trim();
  const campaignName = row['campaign_name'] || row['raw_campaign_name'] || row['Journey_Name'] || campaignId || 'Campaign';
  const waTemplateType = getWATemplateType(rawChannel || channel, campaignName);

  let layout = (row['Layout Name'] || row['layout'] || row['layout_name'] || row['Variation Name'] || '').trim();
  let title = (row['Title/Subject Line'] || row['title'] || row['title_subject_line'] || '').trim();
  let message = (row['Message'] || row['message'] || '').trim();
  let image = (row['Image'] || row['image'] || '').trim();
  const keyValuePairs = (row['Key-value Pairs'] || row['key_value_pairs'] || row['keyValuePairs'] || '').trim();
  const variation = (row['Variation Name'] || row['variation'] || '').trim();

  // Extract image and rich fields if serialized in Message
  const rich = parseRichCardMessage(message);
  if (rich) {
    if (rich.url && !image) image = rich.url;
    if (rich.title && !title) title = rich.title;
    // Never show the raw serialised card as copy
    message = rich.text || (rich.title && rich.title !== title ? rich.title : '');
  }

  // Check if image URL is present in keyValuePairs or message
  if (!image && (keyValuePairs || message)) {
    const imgMatch = (keyValuePairs + ' ' + message).match(/https?:\/\/[^\s,}]+\.(?:png|jpg|jpeg|webp)/i);
    if (imgMatch) image = imgMatch[0];
  }

  const ageGroup = (row['Age_Group'] || row['age_group'] || '').trim();
  const location = (row['Location'] || row['location'] || '').trim();

  return {
    ...row,
    campaign_id: campaignId || row['campaign_id'],
    campaignId: campaignId || row['campaign_id'],
    Campaign_Start_Date: parsedDate,
    week,
    monthKey,
    monthLabel,
    sent, delivered, clicks, orders, cost,
    seg1, seg2, seg3, seg4, finalSegment,
    productSegment: finalProductSegment, audienceType, channel, marketingType, campaignType,
    journeyType: datasetType === 'CJ' ? String(row['Journey_Type'] || '').trim() || null : null,
    datasetType,
    rawChannel,
    isExperimental, combinedSegment,
    campaignName,
    dateMs,
    dateStr,
    weeklyKey,
    waTemplateType,
    ageGroup,
    location,
    layout: layout || 'Unknown',
    title,
    message,
    image,
    keyValuePairs,
    variation
  };
}


async function fetchCsv(url, { optional = false } = {}) {
  let res;
  try {
    res = await fetch(url, { cache: 'no-cache' });
  } catch (e) {
    if (optional) return null;
    throw new Error(`Could not download ${url.split("?")[0]}: ${e.message}`, { cause: e });
  }
  // A missing file comes back as the app's index.html (SPA fallback)
  const type = res.headers.get('content-type') || '';
  if (!res.ok || type.includes('text/html')) {
    if (optional) return null;
    throw new Error(`Could not download ${url.split('?')[0]} (HTTP ${res.status})`);
  }
  const text = await res.text();
  return Papa.parse(text, { header: true, skipEmptyLines: true }).data;
}

// Downloads and parses co / cr / journey data.
export async function loadAllData(version) {
  const q = `?t=${version}`;
  const [co, cr, journey] = await Promise.all([
    fetchCsv(`/co_data.csv${q}`),
    fetchCsv(`/cr_data.csv${q}`),
    fetchCsv(`/journey_data.csv${q}`, { optional: true }),
  ]);
  const rawData = [];
  const add = (rows, type) => {
    if (!rows) return;
    for (let i = 0; i < rows.length; i++) {
      const r = parseCampaignRow(rows[i], type);
      if (r) rawData.push(r);
    }
  };
  add(co, 'CO');
  add(cr, 'CR');
  add(journey, 'CJ');
  return { rawData };
}

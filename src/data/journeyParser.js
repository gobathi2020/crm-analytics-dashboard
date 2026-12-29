// Pure (no React) download + parsing of journey_data.csv for the Journey and CPO
// Trends pages. Runs in the data Web Worker.
import Papa from 'papaparse';
import { startOfDay, getISOWeek, getISOWeekYear } from 'date-fns';
import '../utils/fastLocale.js';

function parseCustomDate(str) {
  if (!str) return null;
  const parts = str.split(/[-/]/);
  if (parts.length !== 3) return null;
  let year, month, day;
  if (parts[0].length === 4) { year = +parts[0]; month = +parts[1] - 1; day = +parts[2]; }
  else { day = +parts[0]; month = +parts[1] - 1; year = +parts[2]; if (year < 100) year += 2000; }
  const d = new Date(year, month, day);
  return isNaN(d.getTime()) ? null : d;
}

export function parseJourneyRows(results) {
  return results.data.map(row => {
            const dayStr = row['Day'] || row['day'] || '';
            const parsedDate = parseCustomDate(dayStr);
            if (!parsedDate) return null;

            const sent = Number(String(row['Total_Sent'] || '').replace(/,/g, '')) || 0;
            const delivered = Number(String(row['Total_Delivered'] || '').replace(/,/g, '')) || 0;
            const clicks = Number(String(row['Total_Clicks'] || '').replace(/,/g, '')) || 0;
            const orders = Number(String(row['Orders'] || row['Total_Click_Through_Conversions'] || '').replace(/,/g, '')) || 0;
            const cost = Number(String(row['Cost'] || '').replace(/[Rs,\s]/g, '')) || 0;
            const totalCampaigns = Number(String(row['Total_Campaigns'] || row['Total_Campaign'] || '').replace(/,/g, '')) || 0;

            const journeyName = (row['Journey_Name'] || '').trim();
            const journeyId = (row['Journey_ID'] || '').trim();
            const channel = (row['Channel'] || '').trim().toUpperCase();

            // Extract productSegment from column first, fallback to Journey_Name parsing
            const csvProductSeg = (row['Product_Segment'] || row['product_segment'] || row['Product Segment'] || '').trim();
            let productSegment = csvProductSeg || 'Other';
            if (!csvProductSeg) {
              // No product in the file: look for a product code in the journey name
              const code = journeyName.toUpperCase().match(/\b(SHP|GRO|MIN|TRP|GFT|SPC)\b/);
              if (code) productSegment = code[1];
            }

            // Audience from the CSV (mapped from the journey list); guess from the name only if empty
            const csvAudience = (row['Audience_Type'] || row['audience_type'] || row['Audience Type'] || '').trim();
            let audienceType = csvAudience || 'Overall';
            if (csvAudience) {
              // mapped value wins
            } else if (/NU\b/i.test(journeyName) || /activation/i.test(journeyName)) {
              audienceType = 'NU';
            } else if (/RU\b/i.test(journeyName) || /repeat/i.test(journeyName)) {
              audienceType = 'RU';
            } else if (/IL\b/i.test(journeyName) || /reactivation/i.test(journeyName)) {
              audienceType = 'IL';
            } else if (/AC\b/i.test(journeyName) || /active/i.test(journeyName)) {
              audienceType = 'AC';
            } else if (/IP\b/i.test(journeyName)) {
              audienceType = 'IP';
            }

            // Map audienceType to marketingType using the same logic as useData
            const MKTG_TYPE_MAP = {
              'A1': 'Active Repeat', 'A2': 'Active Repeat', 'AC': 'Active Repeat', 'AZ': 'Active Repeat',
              'IC': 'Reactivation', 'IL': 'Reactivation', 'IP': 'Reactivation', 'IZ': 'Reactivation', 'LU': 'Reactivation',
              'NU': 'Activation',
              'OU': 'Overall Base',
              'RU': 'Entire Repeat Base',
            };
            const marketingType = MKTG_TYPE_MAP[audienceType] || audienceType || 'Unknown';

            // ISO week (Mon-Sun) from the actual day; avoids year-boundary errors from the CSV Week column
            const week = getISOWeekYear(parsedDate) * 100 + getISOWeek(parsedDate);

            const monthKey = `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}`;
            const monthLabel = parsedDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

            const dateMs = startOfDay(parsedDate).getTime();
            const dateStr = `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}-${String(parsedDate.getDate()).padStart(2, '0')}`;
            const wYr = Math.floor(week / 100);
            const wNum = week % 100;
            const weeklyKey = `${wYr}-W${String(wNum).padStart(2, '0')}`;

            return {
              ...row,
              Campaign_Start_Date: parsedDate,
              week,
              monthKey,
              monthLabel,
              sent,
              delivered,
              clicks,
              orders,
              cost,
              totalCampaigns,
              productSegment,
              audienceType,
              marketingType,
              channel,
              journeyName,
              journeyId,
              campaignName: journeyName, // for generic components
              campaignType: row['Journey_Type'] || 'Journey',
              dateMs,
              dateStr,
              weeklyKey,
            };
          }).filter(Boolean);
}

export async function loadJourneyRows(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || type.includes('text/html')) throw new Error(`Could not download ${url.split('?')[0]} (HTTP ${res.status})`);
  const text = await res.text();
  return parseJourneyRows(Papa.parse(text, { header: true, skipEmptyLines: true }));
}

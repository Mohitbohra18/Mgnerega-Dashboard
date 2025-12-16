// src/services/fetcher.js
require('dotenv').config();
const axios = require('axios');
const pool = require('../db');
const logger = require('../utils/logger');

const API_BASE = 'https://api.data.gov.in/resource/ee03643a-ee4c-48c2-ac30-9f2ff26ab722';
const API_KEY = process.env.DATA_GOV_API_KEY || '';

/* ---------------- helpers ---------------- */

function monthToMM(monthVal) {
  if (!monthVal) return null;
  const s = String(monthVal).trim();
  const n = parseInt(s, 10);
  if (!Number.isNaN(n) && n >= 1 && n <= 12) return String(n).padStart(2, '0');
  const map = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
  };
  const key = s.slice(0,3).toLowerCase();
  if (map[key]) return map[key];
  const monthsFull = {
    january:'01', february:'02', march:'03', april:'04', may:'05', june:'06',
    july:'07', august:'08', september:'09', october:'10', november:'11', december:'12'
  };
  if (monthsFull[s.toLowerCase()]) return monthsFull[s.toLowerCase()];
  return null;
}

function parseFinYearStart(finYearStr) {
  if (!finYearStr) return null;
  const s = String(finYearStr).trim();
  const parts = s.split(/[-_]/).map(p => p.trim());
  if (parts.length === 2 && /^\d{4}$/.test(parts[0]) && /^\d{2}$/.test(parts[1])) {
    return parseInt(parts[0], 10);
  }
  if (parts.length === 2 && /^\d{4}$/.test(parts[1])) {
    return parseInt(parts[0], 10);
  }
  const m = s.match(/(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}

function pickLatestRecord(records) {
  if (!Array.isArray(records) || records.length === 0) return null;
  let best = null;
  for (const r of records) {
    const fyStart = parseFinYearStart(r.fin_year) || 0;
    // parse month as number if possible; if month names present we convert to mm in monthToMM then numeric
    let monthNum = 0;
    const mm = monthToMM(r.month);
    if (mm) monthNum = parseInt(mm, 10);
    if (!best) { best = { r, fyStart, monthNum }; continue; }
    if (fyStart > best.fyStart) { best = { r, fyStart, monthNum }; continue; }
    if (fyStart === best.fyStart && monthNum > best.monthNum) { best = { r, fyStart, monthNum }; continue; }
  }
  return best ? best.r : null;
}

function safeNumber(v) {
  if (v === null || v === undefined) return 0;
  const s = String(v).replace(/,/g, '').trim();
  if (s === '') return 0;
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const f = parseFloat(s);
  return Number.isFinite(f) ? f : 0;
}

function parseApiEntryToKPI(entry) {
  if (!entry || typeof entry !== 'object') {
    return {
      workers_paid: 0,
      person_days: 0,
      funds_released: 0,
      funds_utilized: 0,
      avg_days_per_worker: 0
    };
  }
  return {
    workers_paid: safeNumber(entry.Total_Individuals_Worked || entry.Total_No_of_Workers || entry.Total_Individuals || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers || entry.Total_No_of_Workers) || 0,
    person_days: safeNumber(entry.Persondays_of_Central_Liability_so_far || entry.Persondays || entry.Person_Days || entry.Persondays || 0),
    funds_released: safeNumber(entry.Wages || entry.Total_Amount || entry.Total_Exp || entry.Wages || 0),
    funds_utilized: safeNumber(entry.Funds_utilized || entry.funds_utilized || 0),
    avg_days_per_worker: safeNumber(entry.Average_days_of_employment_provided_per_Household || entry.Average_days_of_employment_provided_per_Household || entry.Avg_days || 0)
  };
}

/* ---------------- DB helpers ---------------- */

async function saveMonthly(state_id, district_id, year_month, kpi, raw_json) {
  try {
    const now = new Date();
    const sql = `INSERT INTO \`mgnrega_monthly\`
      (\`state_id\`, \`district_id\`, \`year_month\`, \`workers_paid\`, \`person_days\`, \`funds_released\`, \`funds_utilized\`, \`avg_days_per_worker\`, \`raw_json\`, \`last_fetch\`)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        workers_paid = VALUES(workers_paid),
        person_days = VALUES(person_days),
        funds_released = VALUES(funds_released),
        funds_utilized = VALUES(funds_utilized),
        avg_days_per_worker = VALUES(avg_days_per_worker),
        raw_json = VALUES(raw_json),
        last_fetch = VALUES(last_fetch)`;
    const params = [
      state_id === undefined ? null : state_id,
      district_id === undefined ? null : district_id,
      year_month || null,
      Number(kpi.workers_paid || 0),
      Number(kpi.person_days || 0),
      Number(kpi.funds_released || 0),
      Number(kpi.funds_utilized || 0),
      Number(kpi.avg_days_per_worker || 0),
      JSON.stringify(raw_json || {}),
      now
    ];
    await pool.execute(sql, params);
  } catch (err) {
    logger.error('[saveMonthly error] Could not insert/update mgnrega_monthly:', err.message);
    logger.debug('[saveMonthly params]', { state_id, district_id, year_month, kpi_preview: { workers_paid: kpi && kpi.workers_paid } });
    try { await logFetch(district_id || null, year_month || null, -1, err.message); } catch (e) { /* ignore */ }
    throw err;
  }
}

async function logFetch(district_id, year_month, status_code, response_text) {
  try {
    const sql = 'INSERT INTO `fetch_logs` (`district_id`, `year_month`, `status_code`, `response_text`) VALUES (?, ?, ?, ?)';
    const params = [
      district_id === undefined ? null : district_id,
      year_month === undefined ? null : year_month,
      status_code === undefined ? null : status_code,
      response_text ? String(response_text).substring(0, 1000) : null
    ];
    await pool.execute(sql, params);
  } catch (err) {
    logger.error('[logFetch error] Could not insert log to DB:', err.message);
    logger.debug('[logFetch params]', { district_id, year_month, status_code, response_text: response_text ? String(response_text).slice(0,200) : response_text });
  }
}

/* ---------------- fetch logic ---------------- */

async function fetchForState(stateName, stateId) {
  const params = {
    'api-key': API_KEY,
    format: 'json',
    'filters[state_name]': stateName,
    limit: 500
  };

  try {
    const resp = await axios.get(API_BASE, { params, timeout: 30000 });
    if (resp.status !== 200) {
      await logFetch(null, null, resp.status, JSON.stringify(resp.data || {}));
      logger.error('fetchForState non-200', resp.status);
      return false;
    }

    const records = Array.isArray(resp.data.records) ? resp.data.records : [];
    if (records.length === 0) {
      await logFetch(null, null, 200, 'No records returned for state');
      logger.info(`No records for state ${stateName}`);
      return false;
    }

    logger.info(`Fetched ${records.length} records for state=${stateName}. Sample keys: ${records[0] ? Object.keys(records[0]).slice(0,40) : []}`);

    const best = pickLatestRecord(records);
    if (!best) {
      logger.warn('No best record found; showing sample preview');
      logger.warn(JSON.stringify(records.slice(0,3), null, 2).slice(0,2000));
      await logFetch(null, null, 200, 'No best record determined');
      return false;
    }

    logger.info('Best record preview:', JSON.stringify(best).slice(0,1200));
    const kpi = parseApiEntryToKPI(best);
    if (!kpi || typeof kpi !== 'object') {
      await logFetch(null, null, -1, 'Invalid KPI parsed');
      logger.error('parseApiEntryToKPI returned invalid object');
      return false;
    }

    // Build normalized year-month YYYY-MM
    let yearMonth = null;
    if (best.fin_year && best.month) {
      const fy = String(best.fin_year).trim();
      const parts = fy.split(/[-_]/).map(p => p.trim());
      let year = null;
      if (parts.length === 2 && /^\d{2}$/.test(parts[1])) {
        const start = parseInt(parts[0], 10);
        year = String(start + 1);
      } else if (parts.length === 2 && /^\d{4}$/.test(parts[1])) {
        year = parts[1];
      } else {
        const m = fy.match(/(\d{4})/);
        year = m ? m[1] : String(new Date().getFullYear());
      }
      const mm = monthToMM(best.month);
      if (mm) {
        yearMonth = `${year}-${mm}`;
      } else {
        const now = new Date();
        yearMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
        logger.warn(`Unparseable month='${best.month}', fallback to ${yearMonth}`);
      }
    } else {
      const now = new Date();
      yearMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    }

    if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
      await logFetch(null, null, -1, `Invalid yearMonth computed: ${yearMonth}`);
      logger.error('Invalid yearMonth computed, skipping save:', yearMonth);
      return false;
    }

    await saveMonthly(stateId, null, yearMonth, kpi, best);
    await logFetch(null, yearMonth, 200, 'OK');
    logger.info(`Saved state data for ${stateName} ${yearMonth}`);
    return true;
  } catch (err) {
    const statusCode = err.response ? err.response.status : -1;
    const body = err.response && err.response.data ? err.response.data : err.message;
    await logFetch(null, null, statusCode, typeof body === 'object' ? JSON.stringify(body) : String(body));
    logger.error('fetchForState error', err.message);
    return false;
  }
}

async function mainFetchAll() {
  try {
    logger.info('Starting scheduled fetcher...');
    const [states] = await pool.query('SELECT id, name FROM states');
    for (const s of states) {
      await fetchForState(s.name, s.id);
      await new Promise(r => setTimeout(r, 500));
    }
    logger.info('Scheduled fetcher finished');
  } catch (err) {
    logger.error('mainFetchAll error', err);
  }
}

module.exports = { mainFetchAll, fetchForState };

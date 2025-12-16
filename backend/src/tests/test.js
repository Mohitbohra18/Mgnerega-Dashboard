/**
 * FULL BACKEND INTEGRATION TEST
 *
 * HOW TO RUN:
 * 1. Start backend in terminal A:
 *      npm run dev
 * 2. Run this test in terminal B:
 *      npm test
 */

require('dotenv').config();
const axios = require('axios');
const mysql = require('mysql2/promise');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:4000';
const DB = {
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'mgnrega',
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306
};

const FETCH_WAIT_MS = 60000;
const POLL_INTERVAL = 2000;

let failures = [];

function logOK(msg) {
    console.log('[OK]', new Date().toISOString(), msg);
}

function logERR(msg) {
    console.error('[ERR]', new Date().toISOString(), msg);
    failures.push(msg);
}

function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

/* ---------------- Health Check ---------------- */
async function waitForHealth() {
    process.stdout.write('Waiting for server /health');
    for (let i = 0; i < 20; i++) {
        try {
            const r = await axios.get(`${BASE}/health`, { timeout: 2000 });
            if (r.status === 200 && r.data.ok) {
                console.log('');
                logOK('/health OK');
                return true;
            }
        } catch (e) {
            process.stdout.write('.');
            await sleep(1000);
        }
    }
    console.log('');
    logERR('Server /health did not respond');
    return false;
}

/* ---------------- API Wrapper ---------------- */
async function api(method, path, body) {
    try {
        const r = await axios({
            method,
            url: `${BASE}${path}`,
            data: body,
            timeout: 15000
        });
        logOK(`${method.toUpperCase()} ${path} -> ${r.status}`);
        return r.data;
    } catch (e) {
        const msg = e.response
            ? `status ${e.response.status} ${JSON.stringify(e.response.data)}`
            : e.message;
        logERR(`${method.toUpperCase()} ${path} failed: ${msg}`);
        return null;
    }
}

/* ---------------- DB Helpers ---------------- */
async function seedStateAndDistrict(conn) {
    await conn.query(
        "INSERT INTO states (name, code) VALUES ('UTTARAKHAND','UTK') ON DUPLICATE KEY UPDATE name=VALUES(name)"
    );
    const [[state]] = await conn.query("SELECT id FROM states WHERE code='UTK'");
    if (!state) throw new Error('State seed failed');

    await conn.query(
        `INSERT INTO districts (state_id, name, district_name, code)
     VALUES (?, 'Dehradun','Dehradun','DEH001')
     ON DUPLICATE KEY UPDATE district_name=VALUES(district_name)`,
        [state.id]
    );
    const [[district]] = await conn.query("SELECT id FROM districts WHERE code='DEH001'");
    if (!district) throw new Error('District seed failed');

    logOK(`Seeded state_id=${state.id}, district_id=${district.id}`);
    return { state_id: state.id, district_id: district.id };
}

async function waitForMonthlyRow(conn, state_id) {
    const start = Date.now();
    while (Date.now() - start < FETCH_WAIT_MS) {
        try {
            const [rows] = await conn.query(
                "SELECT `id`,`state_id`,`year_month`,`workers_paid` FROM `mgnrega_monthly` WHERE `state_id`=? ORDER BY `year_month` DESC LIMIT 1",
                [state_id]
            );
            if (rows.length) {
                logOK(`Fetched monthly data: year_month=${rows[0].year_month}`);
                return rows[0];
            }
        } catch (e) {
            logERR('DB polling error: ' + e.message);
            return null;
        }
        await sleep(POLL_INTERVAL);
    }
    logERR('Timed out waiting for mgnrega_monthly insert');
    return null;
}

/* ---------------- MAIN TEST ---------------- */
(async function run() {
    console.log('\n=== FULL BACKEND INTEGRATION TEST ===');

    // 1. Health
    const ok = await waitForHealth();
    if (!ok) {
        console.error('Server not ready. Start backend with npm run dev');
        process.exit(1);
    }

    // 2. Basic endpoints
    await api('get', '/api/states');
    await api('get', '/api/districts');

    // 3. DB connect
    let conn;
    try {
        conn = await mysql.createConnection(DB);
        logOK('Connected to MySQL');
    } catch (e) {
        logERR('MySQL connection failed: ' + e.message);
        process.exit(1);
    }

    // 4. Seed
    let seed;
    try {
        seed = await seedStateAndDistrict(conn);
    } catch (e) {
        logERR(e.message);
        process.exit(1);
    }

    // 5. Trigger fetch (background)
    const trigger = await api('post', '/api/admin/trigger_fetch', {
        state_id: seed.state_id
    });
    if (!trigger || !trigger.success) {
        logERR('Admin trigger failed');
    }

    // 6. Wait for DB insert
    const row = await waitForMonthlyRow(conn, seed.state_id);
    if (!row) {
        logERR('No data inserted into mgnrega_monthly');
    }

    // 7. Test state endpoints
    await api('get', `/api/state-overview/${seed.state_id}`);
    await api('get', `/api/state-history/${seed.state_id}?months=6`);

    // 8. Fetch logs
    try {
        const [logs] = await conn.query(
            "SELECT `id`,`year_month`,`status_code` FROM `fetch_logs` ORDER BY `attempted_at` DESC LIMIT 5"
        );
        logOK(`fetch_logs entries found: ${logs.length}`);
    } catch (e) {
        logERR('fetch_logs read failed: ' + e.message);
    }

    await conn.end();

    console.log('\n----------------------------------');
    if (failures.length === 0) {
        console.log('>>> ALL CHECKS PASSED ✓');
        process.exit(0);
    } else {
        console.error('>>> TESTS FAILED');
        failures.forEach((f, i) => console.error(`${i + 1}. ${f}`));
        process.exit(1);
    }
})();

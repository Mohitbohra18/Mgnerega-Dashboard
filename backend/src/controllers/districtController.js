const pool = require('../db');
const logger = require('../utils/logger');

async function getStates(req, res) {
    try {
        const [rows] = await pool.query('SELECT id, name, code FROM states ORDER BY name');
        res.json({ success: true, states: rows });
    } catch (e) {
        logger.error('getStates error', e.message);
        res.status(500).json({ success: false, error: 'DB error' });
    }
}

async function getDistricts(req, res) {
    const state_id = req.query.state_id ? Number(req.query.state_id) : null;
    try {
        if (!state_id) {
            const [rows] = await pool.query('SELECT * FROM districts ORDER BY name');
            return res.json({ success: true, districts: rows });
        }
        const [rows] = await pool.query('SELECT * FROM districts WHERE state_id = ?', [state_id]);
        res.json({ success: true, districts: rows });
    } catch (e) {
        logger.error('getDistricts error', e.message);
        res.status(500).json({ success: false, error: 'DB error' });
    }
}

async function getDistrictOverview(req, res) {
    const district_id = Number(req.params.district_id);
    try {
        const [rows] = await pool.query(
            'SELECT * FROM mgnrega_monthly WHERE district_id = ? ORDER BY year_month DESC LIMIT 1',
            [district_id]
        );

        if (rows.length) return res.json({ success: true, data: rows[0] });

        const [[d]] = await pool.query('SELECT state_id FROM districts WHERE id = ?', [district_id]);
        if (!d) return res.json({ success: true, data: null });

        const [srows] = await pool.query(
            'SELECT * FROM mgnrega_monthly WHERE state_id = ? ORDER BY year_month DESC LIMIT 1',
            [d.state_id]
        );

        return res.json({ success: true, data: srows[0] || null, note: 'State-level fallback used' });
    } catch (e) {
        logger.error('getDistrictOverview error', e.message);
        res.status(500).json({ success: false, error: 'DB error' });
    }
}

async function getDistrictHistory(req, res) {
    const district_id = Number(req.params.district_id);
    const months = Number(req.query.months) || 12;

    try {
        const [rows] = await pool.query(
            'SELECT year_month, workers_paid, person_days FROM mgnrega_monthly WHERE district_id = ? ORDER BY year_month DESC LIMIT ?',
            [district_id, months]
        );

        if (rows.length) return res.json({ success: true, history: rows.reverse() });

        const [[d]] = await pool.query('SELECT state_id FROM districts WHERE id = ?', [district_id]);
        if (!d) return res.json({ success: true, history: [] });

        const [srows] = await pool.query(
            'SELECT year_month, workers_paid, person_days FROM mgnrega_monthly WHERE state_id = ? ORDER BY year_month DESC LIMIT ?',
            [d.state_id, months]
        );

        res.json({ success: true, history: srows.reverse() });
    } catch (e) {
        logger.error('getDistrictHistory error', e.message);
        res.status(500).json({ success: false, error: 'DB error' });
    }
}

module.exports = {
    getStates,
    getDistricts,
    getDistrictOverview,
    getDistrictHistory
};

const pool = require('../db');
const logger = require('../utils/logger');

async function getStateOverview(req, res) {
    const state_id = Number(req.params.state_id);
    if (!state_id) {
        return res.status(400).json({ success: false, error: 'state_id required' });
    }

    try {
        const [rows] = await pool.query(
            "SELECT * FROM `mgnrega_monthly` WHERE `state_id` = ? ORDER BY `year_month` DESC LIMIT 1",
            [state_id]
        );

        return res.json({ success: true, data: rows[0] || null });
    } catch (err) {
        logger.error('getStateOverview DB error:', err.message);
        return res.status(500).json({ success: false, error: err.message });
    }
}

async function getStateHistory(req, res) {
    const state_id = Number(req.params.state_id);
    const months = Number(req.query.months) || 12;

    if (!state_id) {
        return res.status(400).json({ success: false, error: 'state_id required' });
    }

    try {
        const [rows] = await pool.query(
            "SELECT `year_month`,`workers_paid`,`person_days`,`funds_released`,`avg_days_per_worker` FROM `mgnrega_monthly` WHERE `state_id` = ? ORDER BY `year_month` DESC LIMIT ?",
            [state_id, months]
        );

        return res.json({ success: true, history: rows.reverse() });
    } catch (err) {
        logger.error('getStateHistory DB error:', err.message);
        return res.status(500).json({ success: false, error: err.message });
    }
}

module.exports = { getStateOverview, getStateHistory };

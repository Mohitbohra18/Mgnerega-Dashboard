const pool = require('../db');
const { fetchForState } = require('../services/fetcher');
const logger = require('../utils/logger');

async function triggerFetch(req, res) {
    const { state_id } = req.body;
    if (!state_id) return res.status(400).json({ success: false, error: 'state_id required' });

    const [[state]] = await pool.query('SELECT * FROM states WHERE id = ?', [state_id]);
    if (!state) return res.status(404).json({ success: false, error: 'state not found' });

    res.json({ success: true, triggered: 'started' });

    setImmediate(async () => {
        try {
            await fetchForState(state.name, state.id);
            logger.info('Background fetch complete', state.name);
        } catch (e) {
            logger.error('Background fetch failed', e.message);
        }
    });
}

module.exports = { triggerFetch };

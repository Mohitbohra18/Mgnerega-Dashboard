require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const routes = require('./routes');
const logger = require('./utils/logger');
const { mainFetchAll } = require('./services/fetcher');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// API routes
app.use('/api', routes);

// Root health (for tests)
app.get('/health', (req, res) => res.json({ ok: true }));

// Swagger docs (optional)
try {
    const swaggerRouter = require('./swagger');
    app.use('/docs', swaggerRouter);
} catch (e) {
    // swagger not installed — ignore
}

app.listen(PORT, () => {
    logger.info(`Server running on port ${PORT}`);
});

// cron job (daily 1 AM)
cron.schedule('0 1 * * *', async () => {
    logger.info('Cron fetch started');
    await mainFetchAll();
});

// fetch once on startup (dev convenience)
(async () => {
    try {
        await mainFetchAll();
    } catch (e) {
        logger.error('Initial fetch failed', e.message);
    }
})();

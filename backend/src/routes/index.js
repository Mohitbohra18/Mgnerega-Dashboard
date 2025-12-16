const express = require('express');
const router = express.Router();

const districtCtrl = require('../controllers/districtController');
const stateCtrl = require('../controllers/stateController');
const adminCtrl = require('../controllers/adminController');

// health
router.get('/health', (req, res) => res.json({ ok: true }));

// master data
router.get('/states', districtCtrl.getStates);
router.get('/districts', districtCtrl.getDistricts);

// district endpoints
router.get('/overview/:district_id', districtCtrl.getDistrictOverview);
router.get('/history/:district_id', districtCtrl.getDistrictHistory);

// ✅ state endpoints (NEW)
router.get('/state-overview/:state_id', stateCtrl.getStateOverview);
router.get('/state-history/:state_id', stateCtrl.getStateHistory);

// admin
router.post('/admin/trigger_fetch', adminCtrl.triggerFetch);

module.exports = router;

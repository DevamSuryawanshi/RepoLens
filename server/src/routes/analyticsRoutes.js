const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { getAnalyticsOverview } = require('../controllers/analyticsController');

const router = express.Router();

router.use(requireAuth);
router.get('/overview', getAnalyticsOverview);

module.exports = router;

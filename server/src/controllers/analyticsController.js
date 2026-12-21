const asyncHandler = require('../utils/asyncHandler');
const { getUserAnalyticsOverview } = require('../services/analyticsService');

/**
 * GET /api/analytics/overview
 * Returns real user-scoped analytics aggregated across all owned repositories.
 */
const getAnalyticsOverview = asyncHandler(async (req, res) => {
  const analytics = await getUserAnalyticsOverview(req.user._id);

  res.status(200).json({
    success: true,
    data: analytics,
  });
});

module.exports = { getAnalyticsOverview };

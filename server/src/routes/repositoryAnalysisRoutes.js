const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const {
  listRepositoryFiles,
  getRepositoryFileDetail,
  listRepositoryDependencies,
  getRepositoryAnalysisSummary,
} = require('../controllers/repositoryAnalysisController');

const router = express.Router();

// Every analysis endpoint requires authentication; controllers also verify repo ownership
router.use(requireAuth);

router.get('/:id/files', listRepositoryFiles);
router.get('/:id/files/:fileId', getRepositoryFileDetail);
router.get('/:id/dependencies', listRepositoryDependencies);
router.get('/:id/analysis', getRepositoryAnalysisSummary);

module.exports = router;

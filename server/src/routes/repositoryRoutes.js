const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { requireAuth } = require('../middleware/authMiddleware');
const { uploadZip, cleanupUploadedFileOnError } = require('../middleware/uploadMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const { uploadRepositorySchema } = require('../utils/repositorySchemas');
const {
  uploadRepository,
  listRepositories,
  getRepository,
  deleteRepository,
} = require('../controllers/repositoryController');

const router = express.Router();

// Protect uploads against disk/CPU abuse (10 uploads per 15 min per IP)
const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many repository uploads. Please try again in 15 minutes.',
  },
});

// Authenticate EVERY repository route before processing files or querying MongoDB
router.use(requireAuth);

// Order: authenticate -> rate-limit -> process ZIP -> validate metadata -> handle upload
router.post(
  '/upload',
  uploadRateLimiter,
  uploadZip,
  validateBody(uploadRepositorySchema),
  uploadRepository
);

router.get('/', listRepositories);
router.get('/:id', getRepository);
router.delete('/:id', deleteRepository);

// Ensure temp Multer file is deleted if metadata validation or downstream middleware fails
router.use(cleanupUploadedFileOnError);

module.exports = router;

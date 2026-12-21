const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { register, login, getMe } = require('../controllers/authController');
const { validateBody } = require('../middleware/validateMiddleware');
const { requireAuth } = require('../middleware/authMiddleware');
const { registerSchema, loginSchema } = require('../utils/authSchemas');

const router = express.Router();

// Limits brute-force password guessing and spam sign-ups per IP
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 20, // max 20 auth attempts per IP per 15-minute window
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again in 15 minutes.',
  },
});

router.post('/register', authRateLimiter, validateBody(registerSchema), register);
router.post('/login', authRateLimiter, validateBody(loginSchema), login);
router.get('/me', requireAuth, getMe);

module.exports = router;

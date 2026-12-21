const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { hashPassword, comparePassword } = require('../utils/passwordUtils');
const { signToken } = require('../utils/tokenUtils');

/**
 * POST /api/auth/register
 * Creates a new user account, hashes the password, and returns a JWT.
 */
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const passwordHash = await hashPassword(password);
  const user = await User.create({ name, email, passwordHash });
  const token = signToken(user._id);

  res.status(201).json({
    success: true,
    message: 'Account registered successfully',
    data: {
      user: user.toJSON(),
      token,
    },
  });
});

/**
 * POST /api/auth/login
 * Verifies user credentials and returns a JWT.
 * Uses the same generic error message for unknown email and wrong password
 * so attackers cannot discover which emails are registered.
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // passwordHash has select: false on the schema, so we opt in explicitly here
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isPasswordValid = await comparePassword(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = signToken(user._id);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: user.toJSON(),
      token,
    },
  });
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user's profile.
 */
const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: req.user.toJSON(),
    },
  });
});

module.exports = { register, login, getMe };

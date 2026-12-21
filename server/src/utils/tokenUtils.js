const jwt = require('jsonwebtoken');
const env = require('../config/env');

const getSecret = (overrideSecret) => {
  const secret = overrideSecret || env.jwtSecret;
  if (!secret) {
    throw new Error(
      'JWT_SECRET is missing. Add a strong random JWT_SECRET to server/.env.'
    );
  }
  return secret;
};

/**
 * Signs a short payload identifying the authenticated user.
 * Never store sensitive data (like passwords or emails) inside a JWT —
 * JWTs are signed, NOT encrypted, so anyone can base64-decode their payload.
 */
const signToken = (userId, options = {}) => {
  const secret = getSecret(options.secret);
  const expiresIn = options.expiresIn || env.jwtExpiresIn;

  return jwt.sign({ sub: String(userId) }, secret, {
    expiresIn,
    algorithm: 'HS256',
  });
};

/**
 * Verifies a JWT signature and expiry, returning the decoded payload.
 * Throws JsonWebTokenError or TokenExpiredError if invalid/expired.
 */
const verifyToken = (token, options = {}) => {
  const secret = getSecret(options.secret);
  return jwt.verify(token, secret, { algorithms: ['HS256'] });
};

module.exports = { signToken, verifyToken };

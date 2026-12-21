const bcrypt = require('bcryptjs');

// Cost factor 12 is a strong, practical default (~250ms per hash on modern CPUs).
// High enough to slow brute-force attacks without hurting login responsiveness.
const SALT_ROUNDS = 12;

/**
 * Hashes a plain-text password with a unique random salt.
 */
const hashPassword = async (plainPassword) => {
  if (typeof plainPassword !== 'string' || plainPassword.length === 0) {
    throw new Error('Password must be a non-empty string');
  }
  const salt = await bcrypt.genSalt(SALT_ROUNDS);
  return bcrypt.hash(plainPassword, salt);
};

/**
 * Compares a plain-text password attempt against a stored bcrypt hash.
 */
const comparePassword = async (plainPassword, passwordHash) => {
  if (typeof plainPassword !== 'string' || typeof passwordHash !== 'string') {
    return false;
  }
  return bcrypt.compare(plainPassword, passwordHash);
};

module.exports = { hashPassword, comparePassword };

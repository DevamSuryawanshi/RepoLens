const mongoose = require('mongoose');

/**
 * User model representing a registered RepoLens developer account.
 *
 * Security design:
 * - Stores only `passwordHash` (bcrypt hash), never the plain-text password.
 * - `select: false` stops Mongoose from returning `passwordHash` in normal queries.
 * - `toJSON` / `toObject` transforms also delete `passwordHash` and `__v`
 *   as a second safety net if a query explicitly selected it (e.g. during login).
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [160, 'Email cannot exceed 160 characters'],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

const sanitizeUser = (_doc, ret) => {
  delete ret.passwordHash;
  delete ret.__v;
  return ret;
};

userSchema.set('toJSON', { transform: sanitizeUser });
userSchema.set('toObject', { transform: sanitizeUser });

const User = mongoose.model('User', userSchema);

module.exports = User;

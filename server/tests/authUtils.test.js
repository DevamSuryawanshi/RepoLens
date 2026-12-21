const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const User = require('../src/models/User');
const { hashPassword, comparePassword } = require('../src/utils/passwordUtils');
const { signToken, verifyToken } = require('../src/utils/tokenUtils');

const TEST_SECRET = 'test-only-jwt-secret-key-for-unit-tests-123456';

describe('Password utilities (bcryptjs)', () => {
  it('hashes passwords securely and never matches the plain-text string directly', async () => {
    const plain = 'StrongPass!123';
    const hash = await hashPassword(plain);

    assert.notEqual(hash, plain);
    assert.ok(hash.startsWith('$2'), 'Expected a bcrypt hash prefix');
    assert.equal(await comparePassword(plain, hash), true);
    assert.equal(await comparePassword('WrongPass!123', hash), false);
  });

  it('produces unique salted hashes for the same password', async () => {
    const plain = 'SamePassword!1';
    const hashA = await hashPassword(plain);
    const hashB = await hashPassword(plain);

    assert.notEqual(hashA, hashB);
  });
});

describe('JWT utilities', () => {
  it('signs and verifies a valid token containing the user id in sub', () => {
    const token = signToken('6765f1234567890abcdef123', {
      secret: TEST_SECRET,
      expiresIn: '1h',
    });

    const decoded = verifyToken(token, { secret: TEST_SECRET });
    assert.equal(decoded.sub, '6765f1234567890abcdef123');
    assert.ok(decoded.exp > decoded.iat);
  });

  it('rejects a token verified with a different secret', () => {
    const token = signToken('6765f1234567890abcdef123', {
      secret: TEST_SECRET,
      expiresIn: '1h',
    });

    assert.throws(() => verifyToken(token, { secret: 'different-secret-key' }));
  });

  it('rejects a tampered token', () => {
    const token = signToken('6765f1234567890abcdef123', {
      secret: TEST_SECRET,
      expiresIn: '1h',
    });
    const parts = token.split('.');
    parts[2] = parts[2].slice(0, -2) + 'xx';

    assert.throws(() => verifyToken(parts.join('.'), { secret: TEST_SECRET }));
  });

  it('throws when signing without a secret', () => {
    assert.throws(() => signToken('user-id', { secret: '' }), /JWT_SECRET is missing/);
  });
});

describe('User model schema & sanitization', () => {
  it('normalizes email and strips passwordHash when serialized to JSON', () => {
    const user = new User({
      name: '  Aarav Mehta  ',
      email: '  AARAV@Example.com  ',
      passwordHash: '$2b$12$fakehashvalue',
    });

    const json = user.toJSON();
    assert.equal(json.name, 'Aarav Mehta');
    assert.equal(json.email, 'aarav@example.com');
    assert.equal('passwordHash' in json, false);
    assert.equal('__v' in json, false);
  });

  it('fails validation when required fields or valid email format are missing', () => {
    const invalidUser = new User({ name: 'A', email: 'not-an-email' });
    const err = invalidUser.validateSync();

    assert.ok(err);
    assert.ok(err.errors.name);
    assert.ok(err.errors.email);
    assert.ok(err.errors.passwordHash);
  });

  it('marks passwordHash with select: false at schema level', () => {
    const pathConfig = User.schema.path('passwordHash');
    assert.equal(pathConfig.options.select, false);
  });
});

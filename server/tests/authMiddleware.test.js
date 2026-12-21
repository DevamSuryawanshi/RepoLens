const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { validateBody } = require('../src/middleware/validateMiddleware');
const { registerSchema } = require('../src/utils/authSchemas');
const { signToken } = require('../src/utils/tokenUtils');

describe('validateBody middleware', () => {
  it('sanitizes input, normalizes email, and strips unexpected extra fields', () => {
    const req = {
      body: {
        name: '  Priya Shah  ',
        email: '  PRIYA@Example.com ',
        password: 'Password1',
        role: 'admin', // unexpected field should be stripped
      },
    };

    let nextError = null;
    validateBody(registerSchema)(req, {}, (err) => {
      nextError = err || null;
    });

    assert.equal(nextError, null);
    assert.equal(req.body.name, 'Priya Shah');
    assert.equal(req.body.email, 'priya@example.com');
    assert.equal('role' in req.body, false);
  });

  it('forwards an ApiError(400) with field details for invalid input', () => {
    const req = { body: { name: 'A', email: 'invalid', password: 'short' } };

    let nextError = null;
    validateBody(registerSchema)(req, {}, (err) => {
      nextError = err;
    });

    assert.ok(nextError);
    assert.equal(nextError.statusCode, 400);
    assert.equal(nextError.message, 'Validation failed');
    assert.ok(Array.isArray(nextError.details));
    assert.ok(nextError.details.length >= 3);
  });
});

describe('Auth routes HTTP validation & protection', () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('POST /api/auth/register rejects weak password and invalid email with 400', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Dev', email: 'bad-email', password: 'weak' }),
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.ok(body.details.some((d) => d.field === 'email'));
    assert.ok(body.details.some((d) => d.field === 'password'));
  });

  it('POST /api/auth/login rejects missing password with 400', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'dev@example.com' }),
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.ok(body.details.some((d) => d.field === 'password'));
  });

  it('GET /api/auth/me returns 401 when Authorization header is missing', async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`);
    const body = await res.json();

    assert.equal(res.status, 401);
    assert.equal(body.success, false);
  });

  it('GET /api/auth/me returns 401 for non-Bearer Authorization scheme', async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Basic abc123' },
    });
    const body = await res.json();

    assert.equal(res.status, 401);
    assert.equal(body.success, false);
  });

  it('GET /api/auth/me returns 401 for a token signed with the wrong secret', async () => {
    const fakeToken = signToken('6765f1234567890abcdef123', {
      secret: 'wrong-secret-not-matching-env',
      expiresIn: '5m',
    });

    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${fakeToken}` },
    });
    const body = await res.json();

    assert.equal(res.status, 401);
    assert.equal(body.success, false);
    assert.match(body.message, /Invalid authentication token/);
  });
});

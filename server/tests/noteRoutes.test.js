const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const env = require('../src/config/env');
const originalJwtSecret = env.jwtSecret;
env.jwtSecret = 'step-5a-test-only-jwt-secret-key-1234567890';

const app = require('../src/app');
const User = require('../src/models/User');
const Repository = require('../src/models/Repository');
const Note = require('../src/models/Note');
const { signToken } = require('../src/utils/tokenUtils');

const withJson = (doc) => ({
  ...doc,
  toJSON() {
    const copy = { ...this };
    delete copy.toJSON;
    return copy;
  },
});

describe('Note model validation & indexes', () => {
  it('validates a valid Note document and removes __v on toJSON', () => {
    const note = new Note({
      user: new mongoose.Types.ObjectId(),
      repository: new mongoose.Types.ObjectId(),
      title: '  Auth Flow Notes  ',
      content: '  JWT verified before Multer executes.  ',
    });

    assert.equal(note.validateSync(), undefined);
    const json = note.toJSON();
    assert.equal(json.title, 'Auth Flow Notes');
    assert.equal('__v' in json, false);
  });

  it('rejects missing fields, short title, and oversized content', () => {
    const invalid = new Note({
      title: 'A',
      content: 'x'.repeat(5001),
    });
    const err = invalid.validateSync();

    assert.ok(err);
    assert.ok(err.errors.user);
    assert.ok(err.errors.repository);
    assert.ok(err.errors.title);
    assert.ok(err.errors.content);
  });

  it('defines a compound index on { repository: 1, user: 1, updatedAt: -1 }', () => {
    const indexes = Note.schema.indexes();
    const hasCompoundIdx = indexes.some(
      ([fields]) => fields.repository === 1 && fields.user === 1 && fields.updatedAt === -1
    );
    assert.equal(hasCompoundIdx, true);
  });
});

describe('Technical Notes REST API (mocked Mongoose models)', () => {
  let server;
  let baseUrl;
  const userAId = new mongoose.Types.ObjectId();
  const userBId = new mongoose.Types.ObjectId();
  const repoAId = new mongoose.Types.ObjectId();
  const tokenA = signToken(userAId, { secret: env.jwtSecret, expiresIn: '1h' });
  const tokenB = signToken(userBId, { secret: env.jwtSecret, expiresIn: '1h' });

  let noteStore = [];
  const originals = {};

  before(async () => {
    originals.userFindById = User.findById;
    originals.repoFindOne = Repository.findOne;
    originals.noteCreate = Note.create;
    originals.noteFind = Note.find;
    originals.noteFindOne = Note.findOne;
    originals.noteFindOneAndUpdate = Note.findOneAndUpdate;
    originals.noteFindOneAndDelete = Note.findOneAndDelete;

    User.findById = async (id) => {
      if (String(id) === String(userAId)) return { _id: userAId, name: 'A', email: 'a@example.com' };
      if (String(id) === String(userBId)) return { _id: userBId, name: 'B', email: 'b@example.com' };
      return null;
    };

    Repository.findOne = async (query) => {
      if (String(query._id) === String(repoAId) && String(query.owner) === String(userAId)) {
        return { _id: repoAId, owner: userAId, name: 'Repo A' };
      }
      return null;
    };

    Note.create = async (doc) => {
      const now = new Date();
      const created = withJson({
        _id: new mongoose.Types.ObjectId(),
        ...doc,
        createdAt: now,
        updatedAt: now,
      });
      noteStore.push(created);
      return created;
    };

    Note.find = (query) => ({
      sort: async () =>
        noteStore
          .filter(
            (n) =>
              String(n.repository) === String(query.repository) &&
              String(n.user) === String(query.user)
          )
          .sort((a, b) => b.updatedAt - a.updatedAt),
    });

    Note.findOne = async (query) =>
      noteStore.find(
        (n) =>
          String(n._id) === String(query._id) &&
          String(n.repository) === String(query.repository) &&
          String(n.user) === String(query.user)
      ) || null;

    Note.findOneAndUpdate = async (query, updates) => {
      const idx = noteStore.findIndex(
        (n) =>
          String(n._id) === String(query._id) &&
          String(n.repository) === String(query.repository) &&
          String(n.user) === String(query.user)
      );
      if (idx === -1) return null;
      noteStore[idx] = withJson({
        ...noteStore[idx],
        ...updates,
        updatedAt: new Date(),
      });
      return noteStore[idx];
    };

    Note.findOneAndDelete = async (query) => {
      const idx = noteStore.findIndex(
        (n) =>
          String(n._id) === String(query._id) &&
          String(n.repository) === String(query.repository) &&
          String(n.user) === String(query.user)
      );
      return idx === -1 ? null : noteStore.splice(idx, 1)[0];
    };

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    noteStore = [];
  });

  after(async () => {
    User.findById = originals.userFindById;
    Repository.findOne = originals.repoFindOne;
    Note.create = originals.noteCreate;
    Note.find = originals.noteFind;
    Note.findOne = originals.noteFindOne;
    Note.findOneAndUpdate = originals.noteFindOneAndUpdate;
    Note.findOneAndDelete = originals.noteFindOneAndDelete;
    env.jwtSecret = originalJwtSecret;

    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('rejects unauthenticated requests to all note endpoints with 401', async () => {
    const fakeNoteId = new mongoose.Types.ObjectId();
    const responses = await Promise.all([
      fetch(`${baseUrl}/api/repositories/${repoAId}/notes`, { method: 'POST' }),
      fetch(`${baseUrl}/api/repositories/${repoAId}/notes`),
      fetch(`${baseUrl}/api/repositories/${repoAId}/notes/${fakeNoteId}`),
      fetch(`${baseUrl}/api/repositories/${repoAId}/notes/${fakeNoteId}`, { method: 'PATCH' }),
      fetch(`${baseUrl}/api/repositories/${repoAId}/notes/${fakeNoteId}`, { method: 'DELETE' }),
    ]);

    for (const res of responses) {
      assert.equal(res.status, 401);
    }
  });

  it('supports full CRUD for owner, validates input, and blocks cross-user access with 404', async () => {
    // Invalid create payload -> 400
    const badCreateRes = await fetch(`${baseUrl}/api/repositories/${repoAId}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'A', content: '   ' }),
    });
    assert.equal(badCreateRes.status, 400);

    // Valid create -> 201
    const createRes = await fetch(`${baseUrl}/api/repositories/${repoAId}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: 'Entry Point Analysis',
        content: 'src/index.js coordinates auth and routes.',
      }),
    });
    const createBody = await createRes.json();
    assert.equal(createRes.status, 201);
    const noteId = createBody.data.note._id;
    assert.equal(createBody.data.note.title, 'Entry Point Analysis');

    // Empty PATCH -> 400
    const badPatchRes = await fetch(`${baseUrl}/api/repositories/${repoAId}/notes/${noteId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({}),
    });
    assert.equal(badPatchRes.status, 400);

    // Invalid noteId -> 400
    const badIdRes = await fetch(`${baseUrl}/api/repositories/${repoAId}/notes/invalid-id`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(badIdRes.status, 400);

    // Cross-user MUST get 404 on ALL 5 endpoints
    const crossChecks = await Promise.all([
      fetch(`${baseUrl}/api/repositories/${repoAId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
        body: JSON.stringify({ title: 'Intruder', content: 'Should fail' }),
      }),
      fetch(`${baseUrl}/api/repositories/${repoAId}/notes`, {
        headers: { Authorization: `Bearer ${tokenB}` },
      }),
      fetch(`${baseUrl}/api/repositories/${repoAId}/notes/${noteId}`, {
        headers: { Authorization: `Bearer ${tokenB}` },
      }),
      fetch(`${baseUrl}/api/repositories/${repoAId}/notes/${noteId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
        body: JSON.stringify({ title: 'Hacked' }),
      }),
      fetch(`${baseUrl}/api/repositories/${repoAId}/notes/${noteId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenB}` },
      }),
    ]);
    for (const res of crossChecks) {
      assert.equal(res.status, 404);
    }

    // Owner list, get, update, delete
    const listRes = await fetch(`${baseUrl}/api/repositories/${repoAId}/notes`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal((await listRes.json()).data.notes.length, 1);

    const getRes = await fetch(`${baseUrl}/api/repositories/${repoAId}/notes/${noteId}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(getRes.status, 200);

    const patchRes = await fetch(`${baseUrl}/api/repositories/${repoAId}/notes/${noteId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Updated Analysis' }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal((await patchRes.json()).data.note.title, 'Updated Analysis');

    const deleteRes = await fetch(`${baseUrl}/api/repositories/${repoAId}/notes/${noteId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(deleteRes.status, 200);
    assert.equal(noteStore.length, 0);
  });
});

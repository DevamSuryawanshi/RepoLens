const { describe, it, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('fs/promises');
const mongoose = require('mongoose');
const zlib = require('zlib');

// Set a test-only JWT secret before loading app/auth modules that read env.jwtSecret
const env = require('../src/config/env');
const originalJwtSecret = env.jwtSecret;
env.jwtSecret = 'step-3b-test-only-jwt-secret-key-1234567890';

const app = require('../src/app');
const User = require('../src/models/User');
const Repository = require('../src/models/Repository');
const RepositoryFile = require('../src/models/RepositoryFile');
const Dependency = require('../src/models/Dependency');
const Note = require('../src/models/Note');
const ApiError = require('../src/utils/ApiError');
const { errorHandler } = require('../src/middleware/errorMiddleware');
const { TEMP_UPLOAD_DIR } = require('../src/middleware/uploadMiddleware');
const { signToken } = require('../src/utils/tokenUtils');
const {
  uploadAndAnalyzeRepository,
  listRepositoriesByOwner,
  getRepositoryByOwner,
  deleteRepositoryByOwner,
  sanitizeDisplayFileName,
} = require('../src/services/repositoryService');

// Minimal pure-Node valid ZIP builder (reuses built-in zlib only)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
};

const createValidZipBuffer = (entries) => {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const item of entries) {
    const nameBuf = Buffer.from(item.name, 'utf8');
    const rawData = Buffer.from(item.content, 'utf8');
    const compressed = zlib.deflateRawSync(rawData);
    const checksum = crc32(rawData);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(rawData.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);

    localParts.push(local, nameBuf, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(rawData.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);

    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + compressed.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
};

const listDirSafe = async (dirPath) => {
  try {
    return await fsp.readdir(dirPath);
  } catch {
    return [];
  }
};

describe('Repository model validation & indexes', () => {
  it('validates a proper repository document and removes __v in toJSON', () => {
    const ownerId = new mongoose.Types.ObjectId();
    const repo = new Repository({
      owner: ownerId,
      name: '  Demo Repo  ',
      description: '  Test project  ',
      originalFileName: 'demo.zip',
      archiveSizeBytes: 1234,
      status: 'completed',
      stats: {
        totalFiles: 5,
        totalFolders: 2,
        supportedFiles: 3,
        skippedFiles: 2,
        totalSizeBytes: 900,
      },
    });

    assert.equal(repo.validateSync(), undefined);
    const json = repo.toJSON();
    assert.equal(json.name, 'Demo Repo');
    assert.equal(json.description, 'Test project');
    assert.equal('__v' in json, false);
  });

  it('rejects missing required fields, invalid name/description length, and invalid status', () => {
    const invalid = new Repository({
      name: 'A',
      description: 'x'.repeat(501),
      archiveSizeBytes: 0,
      status: 'unknown',
    });

    const err = invalid.validateSync();
    assert.ok(err);
    assert.ok(err.errors.owner);
    assert.ok(err.errors.name);
    assert.ok(err.errors.description);
    assert.ok(err.errors.originalFileName);
    assert.ok(err.errors.archiveSizeBytes);
    assert.ok(err.errors.status);
  });

  it('defines a compound index on { owner: 1, createdAt: -1 }', () => {
    const indexes = Repository.schema.indexes();
    const hasOwnerCreatedIdx = indexes.some(
      ([fields]) => fields.owner === 1 && fields.createdAt === -1
    );
    assert.equal(hasOwnerCreatedIdx, true);
  });
});

describe('repositoryService unit tests (mocked DB boundaries)', () => {
  it('sanitizes display filenames without preserving directory paths', () => {
    assert.equal(sanitizeDisplayFileName('..\\..\\evil\\my-repo.zip'), 'my-repo.zip');
    assert.equal(sanitizeDisplayFileName('bad\0name\r\n.zip'), 'badname.zip');
  });

  it('cleans up both extracted dir and uploaded temp file on successful analysis', async () => {
    const cleanedPaths = [];
    let createdDoc = null;

    const fakeRepo = {
      create: async (doc) => {
        createdDoc = { _id: new mongoose.Types.ObjectId(), ...doc };
        return createdDoc;
      },
      findByIdAndUpdate: async (_id, update) => {
        createdDoc = { ...createdDoc, ...update };
        return createdDoc;
      },
      deleteOne: async () => ({ deletedCount: 1 }),
    };

    const fakeFileModel = {
      insertMany: async (docs) => docs.map((d) => ({ _id: new mongoose.Types.ObjectId(), ...d })),
      deleteMany: async () => ({ deletedCount: 0 }),
    };

    const fakeDepModel = {
      insertMany: async (docs) => docs.map((d) => ({ _id: new mongoose.Types.ObjectId(), ...d })),
      deleteMany: async () => ({ deletedCount: 0 }),
    };

    const result = await uploadAndAnalyzeRepository(
      {
        ownerId: new mongoose.Types.ObjectId(),
        name: 'Sample',
        description: 'Desc',
        file: { path: '/tmp/upload-1.zip', originalname: 'sample.zip', size: 2048 },
      },
      {
        Repository: fakeRepo,
        RepositoryFile: fakeFileModel,
        Dependency: fakeDepModel,
        extractZipSafely: async () => ({
          extractedFiles: 3,
          ignoredEntries: 2,
          excludedSensitiveFiles: 1,
        }),
        analyzeRepositoryDirectory: async () => ({
          files: [],
          dependencies: [],
          parseErrors: [],
          stats: {
            totalFiles: 3,
            totalFolders: 1,
            supportedFiles: 2,
            skippedFiles: 1,
            ignoredEntries: 0,
            excludedSensitiveFiles: 0,
            totalSizeBytes: 512,
            totalDependencies: 0,
            internalDependencies: 0,
            externalDependencies: 0,
            unresolvedDependencies: 0,
            parseErrors: 0,
            isolatedFiles: 0,
          },
        }),
        cleanupTempPath: async (p) => cleanedPaths.push(p),
      }
    );

    assert.equal(result.status, 'completed');
    assert.equal(result.stats.totalFiles, 3);
    assert.equal(result.stats.ignoredEntries, 2);
    assert.equal(result.stats.excludedSensitiveFiles, 1);
    assert.equal(result.stats.skippedFiles, 2); // 1 scanned skip + 1 secret excluded during extract
    assert.equal(cleanedPaths.length, 2);
    assert.ok(cleanedPaths.includes('/tmp/upload-1.zip'));
  });

  it('does not create a DB record and still cleans up temp files when extraction fails', async () => {
    const cleanedPaths = [];
    let createCalled = false;

    await assert.rejects(
      () =>
        uploadAndAnalyzeRepository(
          {
            ownerId: new mongoose.Types.ObjectId(),
            name: 'Bad Zip',
            description: '',
            file: { path: '/tmp/bad.zip', originalname: 'bad.zip', size: 500 },
          },
          {
            Repository: {
              create: async () => {
                createCalled = true;
              },
            },
            extractZipSafely: async () => {
              throw new ApiError(400, 'Invalid or corrupted ZIP archive.');
            },
            cleanupTempPath: async (p) => cleanedPaths.push(p),
          }
        ),
      (err) => err.statusCode === 400
    );

    assert.equal(createCalled, false);
    assert.equal(cleanedPaths.length, 2);
    assert.ok(cleanedPaths.includes('/tmp/bad.zip'));
  });

  it('scopes list/get/delete strictly to owner and rejects invalid IDs', async () => {
    const ownerA = new mongoose.Types.ObjectId();
    const ownerB = new mongoose.Types.ObjectId();
    const repoAId = new mongoose.Types.ObjectId();
    const store = [
      { _id: repoAId, owner: ownerA, name: 'Repo A', createdAt: new Date() },
    ];

    const fakeModel = {
      find: (query) => ({
        sort: async () => store.filter((r) => String(r.owner) === String(query.owner)),
      }),
      findOne: async (query) =>
        store.find(
          (r) => String(r._id) === String(query._id) && String(r.owner) === String(query.owner)
        ) || null,
      findOneAndDelete: async (query) => {
        const idx = store.findIndex(
          (r) => String(r._id) === String(query._id) && String(r.owner) === String(query.owner)
        );
        return idx === -1 ? null : store.splice(idx, 1)[0];
      },
    };

    const listA = await listRepositoriesByOwner(ownerA, { Repository: fakeModel });
    const listB = await listRepositoriesByOwner(ownerB, { Repository: fakeModel });
    assert.equal(listA.length, 1);
    assert.equal(listB.length, 0);

    await assert.rejects(
      () => getRepositoryByOwner(ownerB, repoAId, { Repository: fakeModel }),
      (err) => err.statusCode === 404
    );

    await assert.rejects(
      () => getRepositoryByOwner(ownerA, 'not-an-object-id', { Repository: fakeModel }),
      (err) => err.statusCode === 400
    );

    await assert.rejects(
      () => deleteRepositoryByOwner(ownerB, repoAId, { Repository: fakeModel, RepositoryFile: { deleteMany: async () => ({}) }, Dependency: { deleteMany: async () => ({}) }, Note: { deleteMany: async () => ({}) } }),
      (err) => err.statusCode === 404
    );

    const deleted = await deleteRepositoryByOwner(ownerA, repoAId, { Repository: fakeModel, RepositoryFile: { deleteMany: async () => ({}) }, Dependency: { deleteMany: async () => ({}) }, Note: { deleteMany: async () => ({}) } });
    assert.equal(String(deleted._id), String(repoAId));
  });
});

describe('Repository REST API routes (mocked Mongoose models)', () => {
  let server;
  let baseUrl;
  const userAId = new mongoose.Types.ObjectId();
  const userBId = new mongoose.Types.ObjectId();
  const tokenA = signToken(userAId, { secret: env.jwtSecret, expiresIn: '1h' });
  const tokenB = signToken(userBId, { secret: env.jwtSecret, expiresIn: '1h' });
  let repoStore = [];

  const originals = {};

  before(async () => {
    originals.userFindById = User.findById;
    originals.repoCreate = Repository.create;
    originals.repoFind = Repository.find;
    originals.repoFindOne = Repository.findOne;
    originals.repoFindByIdAndUpdate = Repository.findByIdAndUpdate;
    originals.repoFindOneAndDelete = Repository.findOneAndDelete;
    originals.repoDeleteOne = Repository.deleteOne;
    originals.fileInsertMany = RepositoryFile.insertMany;
    originals.fileDeleteMany = RepositoryFile.deleteMany;
    originals.depInsertMany = Dependency.insertMany;
    originals.depDeleteMany = Dependency.deleteMany;
    originals.noteDeleteMany = Note.deleteMany;

    User.findById = async (id) => {
      if (String(id) === String(userAId)) {
        return { _id: userAId, name: 'User A', email: 'a@example.com' };
      }
      if (String(id) === String(userBId)) {
        return { _id: userBId, name: 'User B', email: 'b@example.com' };
      }
      return null;
    };

    Repository.create = async (doc) => {
      const created = {
        _id: new mongoose.Types.ObjectId(),
        ...doc,
        createdAt: new Date(),
        updatedAt: new Date(),
        toJSON() {
          const copy = { ...this };
          delete copy.toJSON;
          return copy;
        },
      };
      repoStore.push(created);
      return created;
    };

    Repository.find = (query) => ({
      sort: async () => repoStore.filter((r) => String(r.owner) === String(query.owner)),
    });

    Repository.findOne = async (query) =>
      repoStore.find(
        (r) => String(r._id) === String(query._id) && String(r.owner) === String(query.owner)
      ) || null;

    Repository.findByIdAndUpdate = async (id, update) => {
      const idx = repoStore.findIndex((r) => String(r._id) === String(id));
      if (idx === -1) return null;
      repoStore[idx] = { ...repoStore[idx], ...update };
      return repoStore[idx];
    };

    Repository.deleteOne = async (query) => {
      repoStore = repoStore.filter((r) => String(r._id) !== String(query._id));
      return { deletedCount: 1 };
    };

    RepositoryFile.insertMany = async (docs) =>
      docs.map((d) => ({ _id: new mongoose.Types.ObjectId(), ...d }));
    RepositoryFile.deleteMany = async () => ({ deletedCount: 0 });
    Dependency.insertMany = async (docs) =>
      docs.map((d) => ({ _id: new mongoose.Types.ObjectId(), ...d }));
    Dependency.deleteMany = async () => ({ deletedCount: 0 });
    Note.deleteMany = async () => ({ deletedCount: 0 });

    Repository.findOneAndDelete = async (query) => {
      const idx = repoStore.findIndex(
        (r) => String(r._id) === String(query._id) && String(r.owner) === String(query.owner)
      );
      return idx === -1 ? null : repoStore.splice(idx, 1)[0];
    };

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  beforeEach(() => {
    repoStore = [];
  });

  afterEach(async () => {
    const leftovers = await listDirSafe(TEMP_UPLOAD_DIR);
    assert.equal(leftovers.length, 0, `Expected no temp upload files left behind, found: ${leftovers}`);
  });

  after(async () => {
    User.findById = originals.userFindById;
    Repository.create = originals.repoCreate;
    Repository.find = originals.repoFind;
    Repository.findOne = originals.repoFindOne;
    Repository.findByIdAndUpdate = originals.repoFindByIdAndUpdate;
    Repository.findOneAndDelete = originals.repoFindOneAndDelete;
    Repository.deleteOne = originals.repoDeleteOne;
    RepositoryFile.insertMany = originals.fileInsertMany;
    RepositoryFile.deleteMany = originals.fileDeleteMany;
    Dependency.insertMany = originals.depInsertMany;
    Dependency.deleteMany = originals.depDeleteMany;
    Note.deleteMany = originals.noteDeleteMany;
    env.jwtSecret = originalJwtSecret;

    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('rejects unauthenticated requests to all repository endpoints with 401', async () => {
    const dummyId = new mongoose.Types.ObjectId();
    const checks = [
      fetch(`${baseUrl}/api/repositories/upload`, { method: 'POST' }),
      fetch(`${baseUrl}/api/repositories`),
      fetch(`${baseUrl}/api/repositories/${dummyId}`),
      fetch(`${baseUrl}/api/repositories/${dummyId}`, { method: 'DELETE' }),
    ];

    const responses = await Promise.all(checks);
    for (const res of responses) {
      assert.equal(res.status, 401);
    }
  });

  it('uploads a valid ZIP, saves metadata, lists only owner repos, enforces 404 cross-user isolation, and deletes', async () => {
    const zipBuf = createValidZipBuffer([
      { name: 'demo-main/src/index.js', content: 'export const x = 1;' },
      { name: 'demo-main/README.md', content: '# Demo' },
    ]);

    const form = new FormData();
    form.append('name', 'Demo Project');
    form.append('description', 'Assessment test archive');
    form.append('file', new Blob([zipBuf], { type: 'application/zip' }), 'demo.zip');

    const uploadRes = await fetch(`${baseUrl}/api/repositories/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: form,
    });
    const uploadBody = await uploadRes.json();

    assert.equal(uploadRes.status, 201);
    assert.equal(uploadBody.success, true);
    assert.equal(uploadBody.data.repository.name, 'Demo Project');
    assert.equal(uploadBody.data.repository.status, 'completed');
    assert.equal(uploadBody.data.repository.stats.totalFiles, 2);
    assert.equal(uploadBody.data.repository.stats.supportedFiles, 1);

    const repoId = uploadBody.data.repository._id;

    // User A sees 1 repo; User B sees 0
    const listARes = await fetch(`${baseUrl}/api/repositories`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const listBRes = await fetch(`${baseUrl}/api/repositories`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal((await listARes.json()).data.repositories.length, 1);
    assert.equal((await listBRes.json()).data.repositories.length, 0);

    // Cross-user GET and DELETE must return 404
    const getBRes = await fetch(`${baseUrl}/api/repositories/${repoId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(getBRes.status, 404);

    const delBRes = await fetch(`${baseUrl}/api/repositories/${repoId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(delBRes.status, 404);

    // Owner GET and DELETE succeed
    const getARes = await fetch(`${baseUrl}/api/repositories/${repoId}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(getARes.status, 200);

    const delARes = await fetch(`${baseUrl}/api/repositories/${repoId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(delARes.status, 200);
  });

  it('rejects non-ZIP file uploads with 400', async () => {
    const form = new FormData();
    form.append('name', 'Text File');
    form.append('file', new Blob(['hello'], { type: 'text/plain' }), 'notes.txt');

    const res = await fetch(`${baseUrl}/api/repositories/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: form,
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.match(body.message, /\.zip/i);
  });

  it('rejects invalid name/description with 400 and cleans up the uploaded temp ZIP', async () => {
    const zipBuf = createValidZipBuffer([{ name: 'a.js', content: 'const a = 1;' }]);
    const form = new FormData();
    form.append('name', 'X'); // too short (< 2 chars)
    form.append('description', 'd'.repeat(501)); // too long (> 500 chars)
    form.append('file', new Blob([zipBuf], { type: 'application/zip' }), 'valid.zip');

    const res = await fetch(`${baseUrl}/api/repositories/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: form,
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.ok(body.details.some((d) => d.field === 'name'));
    assert.ok(body.details.some((d) => d.field === 'description'));
    // afterEach asserts TEMP_UPLOAD_DIR is completely empty!
  });

  it('maps Multer LIMIT_FILE_SIZE errors to HTTP 413 in errorMiddleware', () => {
    const multerErr = new Error('File too large');
    multerErr.name = 'MulterError';
    multerErr.code = 'LIMIT_FILE_SIZE';

    let statusCode = null;
    let payload = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        payload = body;
      },
    };

    errorHandler(multerErr, {}, res, () => {});

    assert.equal(statusCode, 413);
    assert.equal(payload.success, false);
    assert.match(payload.message, /25 MB/);
  });
});

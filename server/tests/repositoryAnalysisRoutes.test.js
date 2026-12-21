const { describe, it, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('fs/promises');
const path = require('path');
const zlib = require('zlib');
const mongoose = require('mongoose');

const env = require('../src/config/env');
const originalJwtSecret = env.jwtSecret;
env.jwtSecret = 'step-4b-test-only-jwt-secret-key-1234567890';

const app = require('../src/app');
const User = require('../src/models/User');
const Repository = require('../src/models/Repository');
const RepositoryFile = require('../src/models/RepositoryFile');
const Dependency = require('../src/models/Dependency');
const Note = require('../src/models/Note');
const { TEMP_UPLOAD_DIR } = require('../src/middleware/uploadMiddleware');
const { signToken } = require('../src/utils/tokenUtils');
const {
  uploadAndAnalyzeRepository,
  deleteRepositoryByOwner,
} = require('../src/services/repositoryService');

const TEMP_EXTRACT_ROOT = path.resolve(__dirname, '../tmp/extracted');

// Pure-Node minimal ZIP builder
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

const createZipBuffer = (entries) => {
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

const listDirSafe = async (dir) => {
  try {
    return await fsp.readdir(dir);
  } catch {
    return [];
  }
};

const withJsonHelper = (doc) => ({
  ...doc,
  toJSON() {
    const copy = { ...this };
    delete copy.toJSON;
    return copy;
  },
});

describe('repositoryService Step 4B rollback & cascade deletion', () => {
  it('rolls back partial RepositoryFile/Dependency/Repository docs and cleans temp paths if Dependency.insertMany fails', async () => {
    const events = [];
    const repoId = new mongoose.Types.ObjectId();
    const fileId = new mongoose.Types.ObjectId();

    await assert.rejects(
      () =>
        uploadAndAnalyzeRepository(
          {
            ownerId: new mongoose.Types.ObjectId(),
            name: 'Rollback Test',
            description: '',
            file: { path: '/tmp/rollback.zip', originalname: 'rollback.zip', size: 1000 },
          },
          {
            Repository: {
              create: async (doc) => {
                events.push('repo.create');
                return { _id: repoId, ...doc };
              },
              deleteOne: async (query) => {
                events.push(`repo.deleteOne:${String(query._id)}`);
              },
            },
            RepositoryFile: {
              insertMany: async (docs) => {
                events.push(`file.insertMany:${docs.length}`);
                return docs.map((d) => ({ _id: fileId, ...d }));
              },
              deleteMany: async (query) => {
                events.push(`file.deleteMany:${String(query.repository)}`);
              },
            },
            Dependency: {
              insertMany: async () => {
                events.push('dep.insertMany:fail');
                throw new Error('Simulated DB write error');
              },
              deleteMany: async (query) => {
                events.push(`dep.deleteMany:${String(query.repository)}`);
              },
            },
            extractZipSafely: async () => ({ ignoredEntries: 0, excludedSensitiveFiles: 0 }),
            analyzeRepositoryDirectory: async () => ({
              files: [
                {
                  path: 'src/a.js',
                  name: 'a.js',
                  extension: '.js',
                  sizeBytes: 100,
                  isSupported: true,
                  parseStatus: 'parsed',
                  exports: ['a'],
                  importCount: 1,
                  exportCount: 1,
                },
              ],
              dependencies: [
                {
                  sourcePath: 'src/a.js',
                  targetPath: null,
                  importSource: 'react',
                  dependencyType: 'external',
                  kind: 'import',
                  importedNames: ['default'],
                },
              ],
              parseErrors: [],
              stats: { totalFiles: 1, totalFolders: 1, supportedFiles: 1, skippedFiles: 0, totalSizeBytes: 100 },
            }),
            cleanupTempPath: async (p) => events.push(`cleanup:${p}`),
          }
        ),
      (err) => err.statusCode === 500
    );

    assert.ok(events.includes('repo.create'));
    assert.ok(events.includes('file.insertMany:1'));
    assert.ok(events.includes(`dep.deleteMany:${String(repoId)}`));
    assert.ok(events.includes(`file.deleteMany:${String(repoId)}`));
    assert.ok(events.includes(`repo.deleteOne:${String(repoId)}`));
    assert.ok(events.includes('cleanup:/tmp/rollback.zip'));
  });

  it('deletes Dependency and RepositoryFile children BEFORE Repository and stops if child deletion fails', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const repoId = new mongoose.Types.ObjectId();
    let repoDeleted = false;
    const order = [];

    // Failure case: Dependency.deleteMany fails -> Repository must NOT be deleted
    await assert.rejects(() =>
      deleteRepositoryByOwner(ownerId, repoId, {
        Repository: {
          findOne: async () => ({ _id: repoId, owner: ownerId }),
          findOneAndDelete: async () => {
            repoDeleted = true;
            return { _id: repoId };
          },
        },
        Dependency: {
          deleteMany: async () => {
            throw new Error('Child delete failed');
          },
        },
        RepositoryFile: {
          deleteMany: async () => {},
        },
        Note: {
          deleteMany: async () => {},
        },
      })
    );
    assert.equal(repoDeleted, false);

    // Success case: child deletes happen before parent delete
    await deleteRepositoryByOwner(ownerId, repoId, {
      Repository: {
        findOne: async () => ({ _id: repoId, owner: ownerId }),
        findOneAndDelete: async () => {
          order.push('repo');
          return { _id: repoId };
        },
      },
      Note: {
        deleteMany: async () => order.push('notes'),
      },
      Dependency: {
        deleteMany: async () => order.push('dependencies'),
      },
      RepositoryFile: {
        deleteMany: async () => order.push('files'),
      },
    });
    assert.deepEqual(order, ['notes', 'dependencies', 'files', 'repo']);
  });
});

describe('Repository analysis integration & REST APIs (mocked Mongoose models)', () => {
  let server;
  let baseUrl;
  const userAId = new mongoose.Types.ObjectId();
  const userBId = new mongoose.Types.ObjectId();
  const tokenA = signToken(userAId, { secret: env.jwtSecret, expiresIn: '1h' });
  const tokenB = signToken(userBId, { secret: env.jwtSecret, expiresIn: '1h' });

  let repoStore = [];
  let fileStore = [];
  let depStore = [];

  const originals = {};

  const createQueryChain = (items) => {
    let working = [...items];
    const chain = {
      populate(field) {
        working = working.map((item) => {
          const id = item[field];
          if (!id) return item;
          const match = fileStore.find((f) => String(f._id) === String(id));
          return {
            ...item,
            [field]: match
              ? { _id: match._id, path: match.path, name: match.name, extension: match.extension, language: match.language }
              : null,
          };
        });
        return chain;
      },
      sort(sortObj = {}) {
        const keys = Object.keys(sortObj);
        if (keys.length > 0) {
          working.sort((a, b) => {
            for (const key of keys) {
              const cmp = String(a[key] || '').localeCompare(String(b[key] || ''));
              if (cmp !== 0) return sortObj[key] < 0 ? -cmp : cmp;
            }
            return 0;
          });
        }
        return chain;
      },
      skip(n) {
        working = working.slice(n);
        return chain;
      },
      limit(n) {
        working = working.slice(0, n);
        return chain;
      },
      then(resolve, reject) {
        return Promise.resolve(working.map(withJsonHelper)).then(resolve, reject);
      },
    };
    return chain;
  };

  const matchFilter = (item, filter = {}) =>
    Object.entries(filter).every(([k, v]) => {
      if (v === undefined) return true;
      return String(item[k]) === String(v);
    });

  before(async () => {
    originals.userFindById = User.findById;
    originals.repoCreate = Repository.create;
    originals.repoFindOne = Repository.findOne;
    originals.repoFindByIdAndUpdate = Repository.findByIdAndUpdate;
    originals.repoFindOneAndDelete = Repository.findOneAndDelete;
    originals.repoDeleteOne = Repository.deleteOne;
    originals.fileInsertMany = RepositoryFile.insertMany;
    originals.fileFind = RepositoryFile.find;
    originals.fileFindOne = RepositoryFile.findOne;
    originals.fileCountDocuments = RepositoryFile.countDocuments;
    originals.fileDeleteMany = RepositoryFile.deleteMany;
    originals.depInsertMany = Dependency.insertMany;
    originals.depFind = Dependency.find;
    originals.depCountDocuments = Dependency.countDocuments;
    originals.depDeleteMany = Dependency.deleteMany;
    originals.noteDeleteMany = Note.deleteMany;

    User.findById = async (id) => {
      if (String(id) === String(userAId)) return { _id: userAId, name: 'A', email: 'a@example.com' };
      if (String(id) === String(userBId)) return { _id: userBId, name: 'B', email: 'b@example.com' };
      return null;
    };

    Repository.create = async (doc) => {
      const created = withJsonHelper({ _id: new mongoose.Types.ObjectId(), ...doc, createdAt: new Date() });
      repoStore.push(created);
      return created;
    };
    Repository.findOne = async (query) =>
      repoStore.find((r) => String(r._id) === String(query._id) && String(r.owner) === String(query.owner)) || null;
    Repository.findByIdAndUpdate = async (id, update) => {
      const idx = repoStore.findIndex((r) => String(r._id) === String(id));
      if (idx === -1) return null;
      repoStore[idx] = withJsonHelper({ ...repoStore[idx], ...update });
      return repoStore[idx];
    };
    Repository.findOneAndDelete = async (query) => {
      const idx = repoStore.findIndex(
        (r) => String(r._id) === String(query._id) && String(r.owner) === String(query.owner)
      );
      return idx === -1 ? null : repoStore.splice(idx, 1)[0];
    };
    Repository.deleteOne = async (query) => {
      repoStore = repoStore.filter((r) => String(r._id) !== String(query._id));
      return { deletedCount: 1 };
    };

    RepositoryFile.insertMany = async (docs) => {
      const inserted = docs.map((d) => ({ _id: new mongoose.Types.ObjectId(), ...d }));
      fileStore.push(...inserted);
      return inserted;
    };
    RepositoryFile.find = (filter) => createQueryChain(fileStore.filter((f) => matchFilter(f, filter)));
    RepositoryFile.findOne = async (filter) => {
      const found = fileStore.find((f) => matchFilter(f, filter));
      return found ? withJsonHelper(found) : null;
    };
    RepositoryFile.countDocuments = async (filter) => fileStore.filter((f) => matchFilter(f, filter)).length;
    RepositoryFile.deleteMany = async (filter) => {
      const beforeLen = fileStore.length;
      fileStore = fileStore.filter((f) => !matchFilter(f, filter));
      return { deletedCount: beforeLen - fileStore.length };
    };

    Dependency.insertMany = async (docs) => {
      const inserted = docs.map((d) => ({ _id: new mongoose.Types.ObjectId(), ...d }));
      depStore.push(...inserted);
      return inserted;
    };
    Dependency.find = (filter) => createQueryChain(depStore.filter((d) => matchFilter(d, filter)));
    Dependency.countDocuments = async (filter) => depStore.filter((d) => matchFilter(d, filter)).length;
    Dependency.deleteMany = async (filter) => {
      const beforeLen = depStore.length;
      depStore = depStore.filter((d) => !matchFilter(d, filter));
      return { deletedCount: beforeLen - depStore.length };
    };
    Note.deleteMany = async () => ({ deletedCount: 0 });

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  beforeEach(() => {
    repoStore = [];
    fileStore = [];
    depStore = [];
  });

  afterEach(async () => {
    assert.deepEqual(await listDirSafe(TEMP_UPLOAD_DIR), []);
    assert.deepEqual(await listDirSafe(TEMP_EXTRACT_ROOT), []);
  });

  after(async () => {
    User.findById = originals.userFindById;
    Repository.create = originals.repoCreate;
    Repository.findOne = originals.repoFindOne;
    Repository.findByIdAndUpdate = originals.repoFindByIdAndUpdate;
    Repository.findOneAndDelete = originals.repoFindOneAndDelete;
    Repository.deleteOne = originals.repoDeleteOne;
    RepositoryFile.insertMany = originals.fileInsertMany;
    RepositoryFile.find = originals.fileFind;
    RepositoryFile.findOne = originals.fileFindOne;
    RepositoryFile.countDocuments = originals.fileCountDocuments;
    RepositoryFile.deleteMany = originals.fileDeleteMany;
    Dependency.insertMany = originals.depInsertMany;
    Dependency.find = originals.depFind;
    Dependency.countDocuments = originals.depCountDocuments;
    Dependency.deleteMany = originals.depDeleteMany;
    Note.deleteMany = originals.noteDeleteMany;
    env.jwtSecret = originalJwtSecret;

    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('uploads ZIP, persists AST files & mapped dependencies, serves filtered/paginated APIs, enforces isolation, and cascades delete', async () => {
    const zipBuf = createZipBuffer([
      {
        name: 'app-main/src/index.js',
        content: `
          import express from 'express';
          import { add } from './utils/math';
          import './missing';
          export default function main() { return add(1, 2); }
        `,
      },
      {
        name: 'app-main/src/utils/math.ts',
        content: `export const add = (a: number, b: number) => a + b;`,
      },
      {
        name: 'app-main/src/isolated.js',
        content: `export const alone = true;`,
      },
      {
        name: 'app-main/src/broken.js',
        content: `export function invalid( { ;;;`,
      },
      {
        name: 'app-main/README.md',
        content: '# App',
      },
    ]);

    const form = new FormData();
    form.append('name', 'Full Analysis Demo');
    form.append('description', 'Tests AST persistence and APIs');
    form.append('file', new Blob([zipBuf], { type: 'application/zip' }), 'app.zip');

    const uploadRes = await fetch(`${baseUrl}/api/repositories/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: form,
    });
    const uploadBody = await uploadRes.json();
    assert.equal(uploadRes.status, 201);

    const repo = uploadBody.data.repository;
    const repoId = repo._id;
    assert.equal(repo.status, 'completed');
    assert.equal(repo.stats.totalFiles, 5);
    assert.equal(repo.stats.supportedFiles, 4);
    assert.equal(repo.stats.skippedFiles, 1);
    assert.equal(repo.stats.internalDependencies, 1);
    assert.equal(repo.stats.externalDependencies, 1);
    assert.equal(repo.stats.unresolvedDependencies, 1);
    assert.equal(repo.stats.totalDependencies, 3);
    assert.equal(repo.stats.parseErrors, 1);
    assert.equal(repo.stats.isolatedFiles, 2); // isolated.js & broken.js

    // Verify ObjectId mapping inside stored Dependency documents
    const indexFile = fileStore.find((f) => f.path === 'src/index.js');
    const mathFile = fileStore.find((f) => f.path === 'src/utils/math.ts');
    const internalDep = depStore.find((d) => d.dependencyType === 'internal');
    assert.equal(String(internalDep.sourceFile), String(indexFile._id));
    assert.equal(String(internalDep.targetFile), String(mathFile._id));
    assert.equal(depStore.find((d) => d.dependencyType === 'external').targetFile, null);
    assert.equal(depStore.find((d) => d.dependencyType === 'unresolved').targetFile, null);

    // 1. GET /files with extension filter and pagination (never exposes source code)
    const filesRes = await fetch(`${baseUrl}/api/repositories/${repoId}/files?extension=js&page=1&limit=2`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const filesBody = await filesRes.json();
    assert.equal(filesRes.status, 200);
    assert.equal(filesBody.data.files.length, 2);
    assert.equal(filesBody.data.pagination.total, 3);
    assert.equal(filesBody.data.pagination.totalPages, 2);
    assert.equal('content' in filesBody.data.files[0], false);

    // Invalid pagination rejected with 400
    const badPageRes = await fetch(`${baseUrl}/api/repositories/${repoId}/files?page=0`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(badPageRes.status, 400);

    // 2. GET /files/:fileId returns detail, outgoing/incoming dependencies, and exports
    const detailRes = await fetch(`${baseUrl}/api/repositories/${repoId}/files/${mathFile._id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const detailBody = await detailRes.json();
    assert.equal(detailRes.status, 200);
    assert.equal(detailBody.data.file.path, 'src/utils/math.ts');
    assert.deepEqual(detailBody.data.exports, ['add']);
    assert.equal(detailBody.data.incomingDependencies.length, 1);
    assert.equal(detailBody.data.incomingDependencies[0].sourceFile.path, 'src/index.js');

    const badFileIdRes = await fetch(`${baseUrl}/api/repositories/${repoId}/files/not-valid`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(badFileIdRes.status, 400);

    // 3. GET /dependencies filtering & pagination
    const depRes = await fetch(`${baseUrl}/api/repositories/${repoId}/dependencies?dependencyType=internal&page=1&limit=10`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const depBody = await depRes.json();
    assert.equal(depRes.status, 200);
    assert.equal(depBody.data.dependencies.length, 1);
    assert.equal(depBody.data.dependencies[0].sourceFile.path, 'src/index.js');
    assert.equal(depBody.data.dependencies[0].targetFile.path, 'src/utils/math.ts');

    const badDepRes = await fetch(`${baseUrl}/api/repositories/${repoId}/dependencies?dependencyType=bogus`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(badDepRes.status, 400);

    // 4. GET /analysis summary endpoint
    const summaryRes = await fetch(`${baseUrl}/api/repositories/${repoId}/analysis`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const summaryBody = await summaryRes.json();
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryBody.data.status, 'completed');
    assert.equal(summaryBody.data.stats.internalDependencies, 1);

    // 5. Cross-user access MUST return 404 on every analysis endpoint
    const crossUserUrls = [
      `${baseUrl}/api/repositories/${repoId}/files`,
      `${baseUrl}/api/repositories/${repoId}/files/${mathFile._id}`,
      `${baseUrl}/api/repositories/${repoId}/dependencies`,
      `${baseUrl}/api/repositories/${repoId}/analysis`,
    ];
    for (const url of crossUserUrls) {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${tokenB}` } });
      assert.equal(res.status, 404, `Expected 404 for cross-user request to ${url}`);
    }

    // 6. Unauthenticated access returns 401
    const unauthRes = await fetch(`${baseUrl}/api/repositories/${repoId}/analysis`);
    assert.equal(unauthRes.status, 401);

    // 7. Cascading DELETE removes Repo, RepositoryFile, and Dependency records
    const delRes = await fetch(`${baseUrl}/api/repositories/${repoId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(delRes.status, 200);
    assert.equal(repoStore.length, 0);
    assert.equal(fileStore.length, 0);
    assert.equal(depStore.length, 0);
  });
});

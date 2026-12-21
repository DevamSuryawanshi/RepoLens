const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { extractZipSafely, cleanupTempPath } = require('../src/services/zipService');

// Standard CRC-32 table for building real PKZIP test archives without extra packages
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

/**
 * Pure-Node minimal ZIP builder so tests can craft valid, symlink,
 * traversal, and lying-header ZIP-bomb archives deterministically.
 */
const buildZipBuffer = (entries) => {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const item of entries) {
    const nameBuf = Buffer.from(item.name, 'utf8');
    const rawData = Buffer.isBuffer(item.content)
      ? item.content
      : Buffer.from(item.content || '', 'utf8');

    const method = item.deflate ? 8 : 0;
    const compressedData = item.deflate ? zlib.deflateRawSync(rawData) : rawData;
    const checksum = crc32(rawData);
    const declaredUncompressed =
      item.declaredUncompressedSize !== undefined
        ? item.declaredUncompressedSize
        : rawData.length;
    const externalAttrs = item.externalFileAttributes || 0;
    const versionMadeBy = item.versionMadeBy || 0x0314; // Unix

    // Local File Header (30 bytes + name)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressedData.length, 18);
    localHeader.writeUInt32LE(declaredUncompressed, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressedData);

    // Central Directory Header (46 bytes + name)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(versionMadeBy, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressedData.length, 20);
    centralHeader.writeUInt32LE(declaredUncompressed, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(externalAttrs >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressedData.length;
  }

  const centralSize = centralParts.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
};

const pathExists = async (targetPath) => {
  try {
    await fsp.access(targetPath);
    return true;
  } catch {
    return false;
  }
};

describe('zipService security & extraction', () => {
  let tempRoot;
  let extractDir;

  beforeEach(async () => {
    tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'repolens-zip-test-'));
    extractDir = path.join(tempRoot, 'extracted');
  });

  afterEach(async () => {
    await cleanupTempPath(tempRoot);
  });

  const writeTempFile = async (name, data) => {
    const filePath = path.join(tempRoot, name);
    await fsp.writeFile(filePath, data);
    return filePath;
  };

  it('extracts a valid repository ZIP and skips ignored folders and sensitive files', async () => {
    const zipBuf = buildZipBuffer([
      { name: 'repo/src/', content: '' },
      { name: 'repo/src/index.js', content: 'export const ok = true;\n', deflate: true },
      { name: 'repo/.env.example', content: 'PORT=5000\n' },
      { name: 'repo/.env', content: 'JWT_SECRET=supersecret\n' },
      { name: 'repo/.env.local', content: 'API_KEY=secret\n' },
      { name: 'repo/certs/server.key', content: 'PRIVATE KEY' },
      { name: 'repo/node_modules/pkg/index.js', content: 'module.exports = {};' },
      { name: 'repo/.git/config', content: '[core]' },
      { name: 'repo/dist/bundle.js', content: 'console.log(1);' },
      { name: 'repo/build/out.js', content: 'console.log(2);' },
      { name: 'repo/coverage/lcov.info', content: 'SF:' },
    ]);

    const zipPath = await writeTempFile('valid.zip', zipBuf);
    const result = await extractZipSafely(zipPath, extractDir);

    assert.equal(result.extractedFiles, 2);
    assert.equal(result.ignoredEntries, 5);
    assert.equal(result.excludedSensitiveFiles, 3);
    assert.equal(await pathExists(path.join(extractDir, 'repo/src/index.js')), true);
    assert.equal(await pathExists(path.join(extractDir, 'repo/.env.example')), true);
    assert.equal(await pathExists(path.join(extractDir, 'repo/.env')), false);
    assert.equal(await pathExists(path.join(extractDir, 'repo/certs/server.key')), false);
    assert.equal(await pathExists(path.join(extractDir, 'repo/node_modules')), false);
  });

  it('rejects a non-ZIP file disguised with a .zip extension (magic bytes check)', async () => {
    const zipPath = await writeTempFile('fake.zip', Buffer.from('not really a zip file'));
    await assert.rejects(
      () => extractZipSafely(zipPath, extractDir),
      (err) => err.statusCode === 400 && /signature/i.test(err.message)
    );
  });

  it('rejects an empty ZIP file', async () => {
    const zipPath = await writeTempFile('empty.zip', Buffer.alloc(0));
    await assert.rejects(
      () => extractZipSafely(zipPath, extractDir),
      (err) => err.statusCode === 400 && /empty/i.test(err.message)
    );
  });

  it('rejects a corrupted archive that starts with valid PK magic bytes', async () => {
    const corrupted = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('corrupted random bytes without central directory'),
    ]);
    const zipPath = await writeTempFile('corrupted.zip', corrupted);
    await assert.rejects(
      () => extractZipSafely(zipPath, extractDir),
      (err) => err.statusCode === 400 && /corrupted|invalid/i.test(err.message)
    );
  });

  it('rejects Zip Slip path traversal attempts and cleans up temp output', async () => {
    const maliciousPaths = [
      '../../evil.js',
      'src/../../escape.js',
      'node_modules/../../sneaky.js',
      '/etc/passwd',
      'C:\\Windows\\evil.txt',
      'src/bad\0name.js',
    ];

    for (const badPath of maliciousPaths) {
      const zipBuf = buildZipBuffer([{ name: badPath, content: 'pwned' }]);
      const zipPath = await writeTempFile('slip.zip', zipBuf);
      await assert.rejects(
        () => extractZipSafely(zipPath, extractDir),
        (err) => err.statusCode === 400,
        `Expected rejection for path: ${badPath}`
      );
      assert.equal(await pathExists(extractDir), false);
    }
  });

  it('rejects ZIP archives containing symbolic links', async () => {
    const symlinkAttrs = (0o120777 << 16) >>> 0;
    const zipBuf = buildZipBuffer([
      {
        name: 'repo/link-to-etc',
        content: '/etc/passwd',
        externalFileAttributes: symlinkAttrs,
      },
    ]);
    const zipPath = await writeTempFile('symlink.zip', zipBuf);

    await assert.rejects(
      () => extractZipSafely(zipPath, extractDir),
      (err) => err.statusCode === 400 && /symbolic link/i.test(err.message)
    );
    assert.equal(await pathExists(extractDir), false);
  });

  it('rejects a ZIP bomb that lies about its declared uncompressedSize header', async () => {
    const realPayload = Buffer.alloc(4096, 'A'); // compresses tiny, expands to 4096 bytes
    const zipBuf = buildZipBuffer([
      {
        name: 'repo/bomb.js',
        content: realPayload,
        deflate: true,
        declaredUncompressedSize: 10, // lies to naive header-only checks!
      },
    ]);
    const zipPath = await writeTempFile('bomb.zip', zipBuf);

    await assert.rejects(
      () =>
        extractZipSafely(zipPath, extractDir, {
          limits: { maxFileSizeBytes: 1024, maxExtractedSizeBytes: 10 * 1024 },
        }),
      (err) => err.statusCode === 400 && /file size/i.test(err.message)
    );
    assert.equal(await pathExists(extractDir), false);
  });

  it('enforces total extracted size limit across multiple files and cleans up', async () => {
    const zipBuf = buildZipBuffer([
      { name: 'repo/a.js', content: Buffer.alloc(700, 'a'), deflate: true },
      { name: 'repo/b.js', content: Buffer.alloc(700, 'b'), deflate: true },
    ]);
    const zipPath = await writeTempFile('total-limit.zip', zipBuf);

    await assert.rejects(
      () =>
        extractZipSafely(zipPath, extractDir, {
          limits: { maxFileSizeBytes: 1024, maxExtractedSizeBytes: 1000 },
        }),
      (err) => err.statusCode === 400 && /total extracted size/i.test(err.message)
    );
    assert.equal(await pathExists(extractDir), false);
  });

  it('enforces maximum archive entry count limit', async () => {
    const zipBuf = buildZipBuffer([
      { name: 'repo/1.js', content: '1' },
      { name: 'repo/2.js', content: '2' },
      { name: 'repo/3.js', content: '3' },
      { name: 'repo/4.js', content: '4' },
    ]);
    const zipPath = await writeTempFile('entries.zip', zipBuf);

    await assert.rejects(
      () => extractZipSafely(zipPath, extractDir, { limits: { maxEntryCount: 3 } }),
      (err) => err.statusCode === 400 && /exceeding the maximum allowed limit/i.test(err.message)
    );
  });

  it('enforces maximum archive upload size limit with HTTP 413', async () => {
    const zipBuf = buildZipBuffer([{ name: 'repo/a.js', content: Buffer.alloc(2000, 'x') }]);
    const zipPath = await writeTempFile('oversized.zip', zipBuf);

    await assert.rejects(
      () => extractZipSafely(zipPath, extractDir, { limits: { maxUploadSizeBytes: 512 } }),
      (err) => err.statusCode === 413
    );
  });

  it('rejects duplicate/case-colliding file paths inside an archive', async () => {
    const zipBuf = buildZipBuffer([
      { name: 'repo/src/App.js', content: 'export const A = 1;' },
      { name: 'repo/src/app.js', content: 'export const B = 2;' },
    ]);
    const zipPath = await writeTempFile('dup.zip', zipBuf);

    await assert.rejects(
      () => extractZipSafely(zipPath, extractDir),
      (err) => err.statusCode === 400 && /duplicate/i.test(err.message)
    );
    assert.equal(await pathExists(extractDir), false);
  });
});

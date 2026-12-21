const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { scanDirectory } = require('../src/services/scanService');
const { cleanupTempPath } = require('../src/services/zipService');

const writeFile = async (root, relPath, content) => {
  const fullPath = path.join(root, ...relPath.split('/'));
  await fsp.mkdir(path.dirname(fullPath), { recursive: true });
  await fsp.writeFile(fullPath, content);
};

describe('scanService directory scanning & metadata', () => {
  let tempRoot;

  beforeEach(async () => {
    tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'repolens-scan-test-'));
  });

  afterEach(async () => {
    await cleanupTempPath(tempRoot);
  });

  it('strips single wrapper folder, ignores generated folders, excludes secrets, and classifies extensions', async () => {
    await writeFile(tempRoot, 'demo-repo-main/src/index.js', 'import a from "./a";');
    await writeFile(tempRoot, 'demo-repo-main/src/components/App.tsx', 'export const App = () => null;');
    await writeFile(tempRoot, 'demo-repo-main/src/utils/helper.ts', 'export const x: number = 1;');
    await writeFile(tempRoot, 'demo-repo-main/src/legacy.cjs', 'module.exports = 1;');
    await writeFile(tempRoot, 'demo-repo-main/README.md', '# Demo');
    await writeFile(tempRoot, 'demo-repo-main/.env.example', 'PORT=5000');
    await writeFile(tempRoot, 'demo-repo-main/package-lock.json', '{}');
    await writeFile(tempRoot, 'demo-repo-main/assets/logo.png', Buffer.from([1, 2, 3, 4]));

    // Sensitive files — must be excluded from results
    await writeFile(tempRoot, 'demo-repo-main/.env', 'SECRET=123');
    await writeFile(tempRoot, 'demo-repo-main/.env.production', 'SECRET=456');
    await writeFile(tempRoot, 'demo-repo-main/keys/id_rsa', 'PRIVATE');
    await writeFile(tempRoot, 'demo-repo-main/credentials.json', '{}');

    // Ignored directories — must be skipped completely
    await writeFile(tempRoot, 'demo-repo-main/node_modules/react/index.js', 'module.exports = {}');
    await writeFile(tempRoot, 'demo-repo-main/.git/HEAD', 'ref: refs/heads/main');
    await writeFile(tempRoot, 'demo-repo-main/dist/main.js', 'compiled');
    await writeFile(tempRoot, 'demo-repo-main/build/app.js', 'compiled');
    await writeFile(tempRoot, 'demo-repo-main/coverage/index.html', '<html></html>');

    const result = await scanDirectory(tempRoot);

    assert.equal(result.rootWrapper, 'demo-repo-main');

    // Folders: src, src/components, src/utils, assets, keys (wrapper stripped!)
    const folderPaths = result.folders.map((f) => f.path);
    assert.deepEqual(folderPaths, ['assets', 'keys', 'src', 'src/components', 'src/utils']);

    // Verify normalized POSIX paths and no sensitive/ignored entries leaked
    const filePaths = result.files.map((f) => f.path);
    assert.equal(filePaths.includes('.env.example'), true);
    assert.equal(filePaths.includes('.env'), false);
    assert.equal(filePaths.includes('.env.production'), false);
    assert.equal(filePaths.includes('keys/id_rsa'), false);
    assert.equal(filePaths.includes('credentials.json'), false);
    assert.equal(filePaths.some((p) => p.includes('node_modules')), false);

    // 4 supported JS/TS files (.js, .tsx, .ts, .cjs)
    // 4 non-supported kept files (README.md, .env.example, package-lock.json, assets/logo.png)
    // + 4 excluded sensitive files counted in skippedFiles
    assert.equal(result.stats.totalFiles, 8);
    assert.equal(result.stats.totalFolders, 5);
    assert.equal(result.stats.supportedFiles, 4);
    assert.equal(result.stats.excludedSensitiveFiles, 4);
    assert.equal(result.stats.ignoredEntries, 5);
    assert.equal(result.stats.skippedFiles, 8);

    const tsxFile = result.files.find((f) => f.path === 'src/components/App.tsx');
    assert.equal(tsxFile.language, 'typescript');
    assert.equal(tsxFile.isSupported, true);
    assert.equal(tsxFile.directory, 'src/components');

    const lockFile = result.files.find((f) => f.path === 'package-lock.json');
    assert.equal(lockFile.skipReason, 'lockfile');
    assert.equal(lockFile.isSupported, false);

    const pngFile = result.files.find((f) => f.path === 'assets/logo.png');
    assert.equal(pngFile.skipReason, 'binary');
    assert.equal(pngFile.isSupported, false);

    const expectedTotalBytes = result.files.reduce((sum, f) => sum + f.sizeBytes, 0);
    assert.equal(result.stats.totalSizeBytes, expectedTotalBytes);
  });

  it('marks files larger than maxFileSizeBytes as oversized and unsupported', async () => {
    await writeFile(tempRoot, 'small.js', 'const a = 1;');
    await writeFile(tempRoot, 'huge.js', Buffer.alloc(2048, 'a'));

    const result = await scanDirectory(tempRoot, { limits: { maxFileSizeBytes: 1024 } });

    assert.equal(result.rootWrapper, null);
    assert.equal(result.stats.totalFiles, 2);
    assert.equal(result.stats.supportedFiles, 1);

    const huge = result.files.find((f) => f.path === 'huge.js');
    assert.equal(huge.isSupported, false);
    assert.equal(huge.skipReason, 'oversized');
  });
});

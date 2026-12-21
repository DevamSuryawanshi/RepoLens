const fsp = require('fs/promises');
const path = require('path');
const env = require('../config/env');
const {
  toPosixPath,
  detectSingleRootWrapper,
  stripRootWrapper,
} = require('../utils/pathUtils');
const {
  isIgnoredPath,
  isSensitiveFile,
  isBinaryFile,
  isLockFile,
  getLanguageForFile,
  isSupportedSourceFile,
} = require('../utils/ignoreRules');

/**
 * Safely scans an already-extracted repository directory and returns normalized
 * file/folder metadata plus accurate summary counts.
 *
 * Does NOT execute or evaluate any repository file.
 */
const scanDirectory = async (rootDir, options = {}) => {
  const maxFileSizeBytes = options.limits?.maxFileSizeBytes ?? env.limits.maxFileSizeBytes;
  const resolvedRoot = path.resolve(rootDir);

  const rawFiles = [];
  const rawFolders = [];
  let ignoredEntries = 0;
  let excludedSensitiveFiles = 0;
  let skippedFiles = 0;

  const walk = async (currentDir, relPrefix) => {
    const dirents = await fsp.readdir(currentDir, { withFileTypes: true });

    // Sort for deterministic scanning order across operating systems
    dirents.sort((a, b) => a.name.localeCompare(b.name));

    for (const dirent of dirents) {
      const relPath = relPrefix ? `${relPrefix}/${dirent.name}` : dirent.name;
      const posixRelPath = toPosixPath(relPath);
      const fullPath = path.join(currentDir, dirent.name);

      // Defensively skip symlinks even though zipService already rejects them
      if (dirent.isSymbolicLink()) {
        skippedFiles += 1;
        continue;
      }

      if (dirent.isDirectory()) {
        if (isIgnoredPath(posixRelPath)) {
          ignoredEntries += 1;
          continue;
        }
        rawFolders.push(posixRelPath);
        await walk(fullPath, posixRelPath);
        continue;
      }

      if (!dirent.isFile()) {
        continue;
      }

      if (isIgnoredPath(posixRelPath)) {
        ignoredEntries += 1;
        continue;
      }

      if (isSensitiveFile(posixRelPath)) {
        excludedSensitiveFiles += 1;
        skippedFiles += 1;
        continue;
      }

      const stat = await fsp.stat(fullPath);
      rawFiles.push({
        rawPath: posixRelPath,
        sizeBytes: stat.size,
      });
    }
  };

  await walk(resolvedRoot, '');

  // Strip a single top-level wrapper folder (common in GitHub ZIP downloads)
  const allRelativePaths = [...rawFolders, ...rawFiles.map((f) => f.rawPath)];
  const rootWrapper = detectSingleRootWrapper(allRelativePaths);

  const folders = rawFolders
    .map((folderPath) => stripRootWrapper(folderPath, rootWrapper))
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .map((normalizedPath) => {
      const directory = path.posix.dirname(normalizedPath);
      return {
        path: normalizedPath,
        name: path.posix.basename(normalizedPath),
        directory: directory === '.' ? '' : directory,
      };
    });

  let supportedFiles = 0;
  let totalSizeBytes = 0;

  const files = rawFiles
    .map(({ rawPath, sizeBytes }) => {
      const normalizedPath = stripRootWrapper(rawPath, rootWrapper);
      const name = path.posix.basename(normalizedPath);
      const directory = path.posix.dirname(normalizedPath);
      const extension = path.posix.extname(normalizedPath).toLowerCase();
      const language = getLanguageForFile(normalizedPath);

      let skipReason = null;
      if (isBinaryFile(normalizedPath)) {
        skipReason = 'binary';
      } else if (isLockFile(normalizedPath)) {
        skipReason = 'lockfile';
      } else if (sizeBytes > maxFileSizeBytes) {
        skipReason = 'oversized';
      } else if (!isSupportedSourceFile(normalizedPath)) {
        skipReason = 'unsupported_extension';
      }

      const isSupported = skipReason === null;
      if (isSupported) {
        supportedFiles += 1;
      } else {
        skippedFiles += 1;
      }

      totalSizeBytes += sizeBytes;

      return {
        path: normalizedPath,
        name,
        directory: directory === '.' ? '' : directory,
        extension,
        language,
        sizeBytes,
        isSupported,
        skipReason,
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));

  return {
    rootWrapper,
    files,
    folders,
    stats: {
      totalFiles: files.length,
      totalFolders: folders.length,
      supportedFiles,
      skippedFiles,
      ignoredEntries,
      excludedSensitiveFiles,
      totalSizeBytes,
    },
  };
};

module.exports = { scanDirectory };

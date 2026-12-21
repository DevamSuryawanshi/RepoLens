const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const unzipper = require('unzipper');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const {
  validateArchiveEntryPath,
  resolveSafeExtractionPath,
} = require('../utils/pathUtils');
const { isIgnoredPath, isSensitiveFile } = require('../utils/ignoreRules');

// Standard PKZIP magic byte signatures (first 4 bytes of a valid ZIP archive)
const ZIP_SIGNATURES = [
  Buffer.from([0x50, 0x4b, 0x03, 0x04]), // Local file header (standard non-empty ZIP)
  Buffer.from([0x50, 0x4b, 0x05, 0x06]), // End of central directory (empty ZIP)
  Buffer.from([0x50, 0x4b, 0x07, 0x08]), // Spanned archive signature
];

// Unix file-type bitmask in externalFileAttributes (upper 16 bits)
const UNIX_FILE_TYPE_MASK = 0o170000;
const UNIX_SYMLINK_MODE = 0o120000;

/**
 * Deletes a temporary file or directory safely. Never throws if already removed.
 */
const cleanupTempPath = async (targetPath) => {
  if (!targetPath) return;
  try {
    await fsp.rm(targetPath, { recursive: true, force: true });
  } catch (err) {
    console.warn(`[RepoLens] Failed to clean up temp path "${targetPath}":`, err.message);
  }
};

/**
 * Reads only the first 4 bytes of a file to verify it begins with a ZIP signature.
 * Prevents renamed non-ZIP files (e.g. .exe or .txt renamed to .zip) from being parsed.
 */
const hasValidZipSignature = async (filePath) => {
  let fileHandle;
  try {
    fileHandle = await fsp.open(filePath, 'r');
    const header = Buffer.alloc(4);
    const { bytesRead } = await fileHandle.read(header, 0, 4, 0);
    if (bytesRead < 4) return false;
    return ZIP_SIGNATURES.some((sig) => header.equals(sig));
  } finally {
    if (fileHandle) {
      await fileHandle.close();
    }
  }
};

/**
 * Detects Unix symbolic link entries stored in ZIP externalFileAttributes.
 * Uses unsigned right shift (>>> 16) so bit 31 is never treated as a sign bit.
 */
const isSymlinkEntry = (entry) => {
  const attrs = Number(entry?.externalFileAttributes || 0);
  const unixMode = (attrs >>> 16) & UNIX_FILE_TYPE_MASK;
  return unixMode === UNIX_SYMLINK_MODE;
};

/**
 * Safely validates and extracts a ZIP archive to `extractDir`.
 *
 * Security guarantees:
 * 1. Verifies archive size > 0 and <= limits.maxUploadSizeBytes.
 * 2. Verifies PKZIP magic bytes.
 * 3. Rejects corrupted/unreadable archives cleanly.
 * 4. Enforces limits.maxEntryCount before extracting any file.
 * 5. Rejects symlinks and Zip Slip traversal on ALL entries (including ignored paths).
 * 6. Skips ignored folders (node_modules, .git, dist, build, ...) and sensitive files (.env, keys)
 *    without writing them to disk.
 * 7. Meters ACTUAL streamed decompressed bytes (never trusts declared header uncompressedSize).
 * 8. Deletes `extractDir` immediately if any check or stream fails.
 */
const extractZipSafely = async (zipPath, extractDir, options = {}) => {
  const limits = {
    ...env.limits,
    ...(options.limits || {}),
  };

  let stat;
  try {
    stat = await fsp.stat(zipPath);
  } catch {
    throw new ApiError(400, 'Uploaded ZIP file could not be accessed.');
  }

  if (stat.size === 0) {
    throw new ApiError(400, 'Uploaded ZIP file is empty.');
  }

  if (stat.size > limits.maxUploadSizeBytes) {
    throw new ApiError(
      413,
      `ZIP archive exceeds the maximum allowed upload size of ${Math.round(
        limits.maxUploadSizeBytes / (1024 * 1024)
      )} MB.`
    );
  }

  const validSignature = await hasValidZipSignature(zipPath);
  if (!validSignature) {
    throw new ApiError(400, 'Uploaded file is not a valid ZIP archive (invalid file signature).');
  }

  let directory;
  try {
    directory = await unzipper.Open.file(zipPath);
  } catch {
    throw new ApiError(400, 'Invalid or corrupted ZIP archive.');
  }

  const entries = directory.files || [];
  if (entries.length > limits.maxEntryCount) {
    throw new ApiError(
      400,
      `ZIP archive contains ${entries.length} entries, exceeding the maximum allowed limit of ${limits.maxEntryCount}.`
    );
  }

  // Pass 1: Validate every entry BEFORE writing a single byte to disk
  const safeEntriesToExtract = [];
  const seenFilePaths = new Set();
  let ignoredEntries = 0;
  let excludedSensitiveFiles = 0;

  for (const entry of entries) {
    if (isSymlinkEntry(entry)) {
      throw new ApiError(400, `ZIP archive contains a disallowed symbolic link: "${entry.path}"`);
    }

    let parsedPath;
    try {
      parsedPath = validateArchiveEntryPath(entry.path);
    } catch (err) {
      throw new ApiError(400, err.message);
    }

    if (!parsedPath.normalizedPath) {
      continue; // Skip "." root entry
    }

    const isDir = parsedPath.isDirectory || entry.type === 'Directory';

    // Always verify containment against extractDir even for entries we will skip
    let targetPath;
    try {
      targetPath = resolveSafeExtractionPath(extractDir, parsedPath.normalizedPath);
    } catch (err) {
      throw new ApiError(400, err.message);
    }

    if (isIgnoredPath(parsedPath.normalizedPath)) {
      ignoredEntries += 1;
      continue;
    }

    if (!isDir && isSensitiveFile(parsedPath.normalizedPath)) {
      excludedSensitiveFiles += 1;
      continue;
    }

    if (!isDir) {
      // Catch case-insensitive collisions (e.g. "Index.js" vs "index.js" on Windows)
      const dedupeKey = parsedPath.normalizedPath.toLowerCase();
      if (seenFilePaths.has(dedupeKey)) {
        throw new ApiError(
          400,
          `ZIP archive contains duplicate or colliding file path: "${parsedPath.normalizedPath}"`
        );
      }
      seenFilePaths.add(dedupeKey);
    }

    safeEntriesToExtract.push({
      entry,
      normalizedPath: parsedPath.normalizedPath,
      targetPath,
      isDir,
    });
  }

  // Pass 2: Extract validated entries with live byte metering
  let extractedFiles = 0;
  let extractedDirs = 0;
  let totalExtractedBytes = 0;

  try {
    await fsp.mkdir(extractDir, { recursive: true });

    for (const item of safeEntriesToExtract) {
      if (item.isDir) {
        await fsp.mkdir(item.targetPath, { recursive: true });
        extractedDirs += 1;
        continue;
      }

      await fsp.mkdir(path.dirname(item.targetPath), { recursive: true });

      let fileBytes = 0;
      const byteMeter = new Transform({
        transform(chunk, _encoding, callback) {
          fileBytes += chunk.length;
          totalExtractedBytes += chunk.length;

          if (fileBytes > limits.maxFileSizeBytes) {
            callback(
              new ApiError(
                400,
                `File "${item.normalizedPath}" exceeds the maximum allowed extracted file size of ${limits.maxFileSizeBytes} bytes.`
              )
            );
            return;
          }

          if (totalExtractedBytes > limits.maxExtractedSizeBytes) {
            callback(
              new ApiError(
                400,
                `Archive exceeds the maximum allowed total extracted size of ${limits.maxExtractedSizeBytes} bytes.`
              )
            );
            return;
          }

          callback(null, chunk);
        },
      });

      const sourceStream = item.entry.stream();
      // flags: 'wx' guarantees we never overwrite an existing file or follow pre-existing targets
      const writeStream = fs.createWriteStream(item.targetPath, { flags: 'wx' });

      try {
        await pipeline(sourceStream, byteMeter, writeStream);
      } catch (err) {
        if (err instanceof ApiError) {
          throw err;
        }
        throw new ApiError(
          400,
          `Failed to extract "${item.normalizedPath}" — archive may be corrupted or unsupported.`
        );
      }

      extractedFiles += 1;
    }

    return {
      extractedFiles,
      extractedDirs,
      totalExtractedBytes,
      ignoredEntries,
      excludedSensitiveFiles,
    };
  } catch (err) {
    // Always remove partially extracted files when extraction fails
    await cleanupTempPath(extractDir);
    throw err;
  }
};

module.exports = {
  extractZipSafely,
  hasValidZipSignature,
  isSymlinkEntry,
  cleanupTempPath,
};

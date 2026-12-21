const path = require('path');

/**
 * Converts backslashes to forward slashes and collapses repeated slashes
 * so paths behave consistently across Windows, macOS, and Linux.
 */
const toPosixPath = (inputPath) =>
  String(inputPath || '')
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/');

/**
 * Validates a raw ZIP archive entry path against Zip Slip and malformed path attacks.
 * Returns { normalizedPath, isDirectory } or throws an Error with a clear reason.
 */
const validateArchiveEntryPath = (rawPath) => {
  if (typeof rawPath !== 'string' || rawPath.length === 0) {
    throw new Error('Archive entry has an empty or invalid path.');
  }

  // Null bytes can truncate paths in low-level file APIs
  if (rawPath.includes('\0')) {
    throw new Error('Archive entry path contains a null byte.');
  }

  // Reject Windows drive prefixes (e.g. "C:\foo" or "C:/foo")
  if (/^[A-Za-z]:/.test(rawPath)) {
    throw new Error(`Archive entry uses a disallowed drive path: "${rawPath}"`);
  }

  const posix = toPosixPath(rawPath);

  // Reject absolute paths (e.g. "/etc/passwd" or "\windows\system32")
  if (posix.startsWith('/')) {
    throw new Error(`Archive entry uses a disallowed absolute path: "${rawPath}"`);
  }

  const isDirectory = posix.endsWith('/');
  const rawSegments = posix.split('/');

  // Check raw segments BEFORE normalization so "src/../../evil.js" is always caught
  if (rawSegments.some((segment) => segment === '..')) {
    throw new Error(`Archive entry attempts path traversal: "${rawPath}"`);
  }

  const cleanSegments = rawSegments.filter((segment) => segment !== '' && segment !== '.');
  if (cleanSegments.length === 0) {
    return { normalizedPath: '', isDirectory: true };
  }

  return {
    normalizedPath: cleanSegments.join('/'),
    isDirectory,
  };
};

/**
 * Resolves a validated relative POSIX path inside `extractRoot`
 * and double-checks containment using path.resolve().
 */
const resolveSafeExtractionPath = (extractRoot, normalizedRelativePath) => {
  const resolvedRoot = path.resolve(extractRoot);
  const resolvedTarget = path.resolve(resolvedRoot, ...normalizedRelativePath.split('/'));

  const rootWithSep = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`;
  if (!resolvedTarget.startsWith(rootWithSep)) {
    throw new Error(`Extraction path escapes target directory: "${normalizedRelativePath}"`);
  }

  return resolvedTarget;
};

/**
 * Detects a single top-level wrapper folder (common in GitHub ZIP downloads
 * such as "my-repo-main/src/index.js"). Returns the folder name or null.
 */
const detectSingleRootWrapper = (relativePaths) => {
  if (!Array.isArray(relativePaths) || relativePaths.length === 0) {
    return null;
  }

  let candidate = null;
  let hasNestedChild = false;

  for (const raw of relativePaths) {
    const posix = toPosixPath(raw).replace(/^\/+|\/+$/g, '');
    if (!posix) continue;

    const slashIdx = posix.indexOf('/');
    if (slashIdx === -1) {
      // A root-level file (or standalone top-level folder) exists
      if (candidate === null) {
        candidate = posix;
      } else if (candidate !== posix) {
        return null;
      }
      continue;
    }

    const firstSegment = posix.slice(0, slashIdx);
    hasNestedChild = true;

    if (candidate === null) {
      candidate = firstSegment;
    } else if (candidate !== firstSegment) {
      return null;
    }
  }

  return hasNestedChild ? candidate : null;
};

/**
 * Strips a detected wrapper folder prefix from a POSIX relative path.
 */
const stripRootWrapper = (posixPath, wrapper) => {
  if (!wrapper) return posixPath;
  if (posixPath === wrapper) return '';
  const prefix = `${wrapper}/`;
  return posixPath.startsWith(prefix) ? posixPath.slice(prefix.length) : posixPath;
};

module.exports = {
  toPosixPath,
  validateArchiveEntryPath,
  resolveSafeExtractionPath,
  detectSingleRootWrapper,
  stripRootWrapper,
};

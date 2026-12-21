const path = require('path');
const { toPosixPath } = require('./pathUtils');

// Generated, vendor, cache, and editor directories ignored during extraction and scanning
const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  'coverage',
  '.cache',
  '.parcel-cache',
  '.turbo',
  '__pycache__',
  'vendor',
  '.idea',
  '.vscode',
]);

// Explicitly allowed environment template files (contain no real secrets)
const ALLOWED_ENV_FILES = new Set(['.env.example', '.env.sample', '.env.template']);

// Sensitive filenames excluded from extraction and scanning
const SENSITIVE_FILE_NAMES = new Set([
  '.env',
  'id_rsa',
  'id_dsa',
  'id_ecdsa',
  'id_ed25519',
  'credentials.json',
  'serviceaccountkey.json',
  'service-account.json',
  '.npmrc',
  '.pypirc',
  '.netrc',
  'secrets.json',
  'secrets.yml',
  'secrets.yaml',
]);

// Sensitive certificate / private key file extensions
const SENSITIVE_EXTENSIONS = new Set(['.pem', '.key', '.pfx', '.p12', '.jks', '.keystore']);

// Non-source binary / media / archive files excluded from AST parsing
const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.svg',
  '.bmp',
  '.tiff',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  '.mp3',
  '.wav',
  '.ogg',
  '.mp4',
  '.mov',
  '.avi',
  '.webm',
  '.zip',
  '.tar',
  '.gz',
  '.rar',
  '.7z',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin',
  '.wasm',
  '.sqlite',
  '.db',
]);

// Dependency lockfiles (large generated files; not parsed for module dependencies)
const LOCK_FILES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'composer.lock',
  'cargo.lock',
  'poetry.lock',
]);

// Supported JS/TS source extensions for Milestone 4 @babel/parser AST analysis
const SUPPORTED_EXTENSIONS = new Map([
  ['.js', 'javascript'],
  ['.jsx', 'javascript'],
  ['.mjs', 'javascript'],
  ['.cjs', 'javascript'],
  ['.ts', 'typescript'],
  ['.tsx', 'typescript'],
]);

const getBaseNameLower = (filePath) => path.posix.basename(toPosixPath(filePath)).toLowerCase();

const getExtensionLower = (filePath) => path.posix.extname(toPosixPath(filePath)).toLowerCase();

/**
 * Returns true if any directory segment in the path is in IGNORED_DIRS.
 */
const isIgnoredPath = (posixPath) => {
  const segments = toPosixPath(posixPath).split('/').filter(Boolean);
  return segments.some((segment) => IGNORED_DIRS.has(segment.toLowerCase()));
};

/**
 * Returns true if the filename represents a secret / credential / private key file.
 * Explicitly allows harmless templates such as `.env.example`.
 */
const isSensitiveFile = (filePath) => {
  const baseName = getBaseNameLower(filePath);
  if (ALLOWED_ENV_FILES.has(baseName)) {
    return false;
  }

  // Catch .env, .env.local, .env.production, .env.development, etc.
  if (baseName === '.env' || baseName.startsWith('.env.')) {
    return true;
  }

  if (SENSITIVE_FILE_NAMES.has(baseName)) {
    return true;
  }

  const ext = getExtensionLower(baseName);
  return SENSITIVE_EXTENSIONS.has(ext);
};

const isBinaryFile = (filePath) => BINARY_EXTENSIONS.has(getExtensionLower(filePath));

const isLockFile = (filePath) => LOCK_FILES.has(getBaseNameLower(filePath));

const getLanguageForFile = (filePath) => {
  const ext = getExtensionLower(filePath);
  if (SUPPORTED_EXTENSIONS.has(ext)) {
    return SUPPORTED_EXTENSIONS.get(ext);
  }
  const map = {
    '.json': 'json',
    '.md': 'markdown',
    '.css': 'css',
    '.scss': 'scss',
    '.html': 'html',
    '.yml': 'yaml',
    '.yaml': 'yaml',
    '.txt': 'text',
  };
  return map[ext] || 'other';
};

const isSupportedSourceFile = (filePath) => SUPPORTED_EXTENSIONS.has(getExtensionLower(filePath));

module.exports = {
  IGNORED_DIRS,
  ALLOWED_ENV_FILES,
  SENSITIVE_FILE_NAMES,
  SENSITIVE_EXTENSIONS,
  BINARY_EXTENSIONS,
  LOCK_FILES,
  SUPPORTED_EXTENSIONS,
  isIgnoredPath,
  isSensitiveFile,
  isBinaryFile,
  isLockFile,
  getLanguageForFile,
  isSupportedSourceFile,
};

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { cleanupTempPath } = require('../services/zipService');

const TEMP_UPLOAD_DIR = path.resolve(__dirname, '../../tmp/uploads');

// Early MIME allowlist only — actual archive verification happens via magic bytes
// and unzipper.Open.file() inside zipService.extractZipSafely().
const ALLOWED_ZIP_MIMES = new Set([
  'application/zip',
  'application/x-zip-compressed',
  'application/x-zip',
  'multipart/x-zip',
  'application/octet-stream', // some browsers/OSes send this for .zip
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    try {
      fs.mkdirSync(TEMP_UPLOAD_DIR, { recursive: true });
      cb(null, TEMP_UPLOAD_DIR);
    } catch (err) {
      cb(err);
    }
  },
  filename: (_req, _file, cb) => {
    // Always use a random server-generated filename, never the user's originalname
    cb(null, `${crypto.randomUUID()}.zip`);
  },
});

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();

  if (ext !== '.zip') {
    return cb(new ApiError(400, 'Only .zip repository archives are allowed.'));
  }

  if (mime && !ALLOWED_ZIP_MIMES.has(mime)) {
    return cb(new ApiError(400, 'Unsupported file MIME type. Please upload a valid ZIP archive.'));
  }

  return cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.limits.maxUploadSizeBytes,
    files: 1,
    fields: 5,
    fieldSize: 4 * 1024, // 4 KB per metadata field
  },
});

const uploadZip = upload.single('file');

/**
 * Cleans up a Multer temporary file if any error occurs before the service's
 * finally block executes (for example, Zod metadata validation failure).
 */
const cleanupUploadedFileOnError = async (err, req, _res, next) => {
  if (req?.file?.path) {
    await cleanupTempPath(req.file.path);
  }
  next(err);
};

module.exports = { uploadZip, cleanupUploadedFileOnError, TEMP_UPLOAD_DIR };

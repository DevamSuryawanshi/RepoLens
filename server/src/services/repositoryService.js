const crypto = require('crypto');
const path = require('path');
const mongoose = require('mongoose');
const Repository = require('../models/Repository');
const ApiError = require('../utils/ApiError');
const { extractZipSafely, cleanupTempPath } = require('./zipService');
const { scanDirectory } = require('./scanService');

const TEMP_EXTRACT_ROOT = path.resolve(__dirname, '../../tmp/extracted');

/**
 * Strips any directory path or control characters from the uploaded filename
 * before storing it for display only. Never used on the filesystem.
 */
const sanitizeDisplayFileName = (originalName) => {
  const base = path.basename(String(originalName || 'repository.zip').replace(/\\/g, '/'));
  const cleaned = base.replace(/[\0\r\n]/g, '').trim();
  return (cleaned || 'repository.zip').slice(0, 255);
};

/**
 * Validates and scans an uploaded ZIP archive, saves Repository metadata
 * and scanner stats in MongoDB, and guarantees temporary file cleanup.
 *
 * Notice we validate & extract BEFORE creating the MongoDB record so
 * invalid, malicious, or fake ZIPs never leave junk records in the database.
 */
const uploadAndAnalyzeRepository = async ({ ownerId, name, description, file }, deps = {}) => {
  const RepoModel = deps.Repository || Repository;
  const extract = deps.extractZipSafely || extractZipSafely;
  const scan = deps.scanDirectory || scanDirectory;
  const cleanup = deps.cleanupTempPath || cleanupTempPath;

  if (!file || !file.path) {
    throw new ApiError(400, 'Please attach a .zip repository archive under the "file" field.');
  }

  const extractDir = path.join(TEMP_EXTRACT_ROOT, crypto.randomUUID());

  try {
    const extractResult = await extract(file.path, extractDir);
    const scanResult = await scan(extractDir);

    const ignoredEntries =
      (extractResult?.ignoredEntries || 0) + (scanResult?.stats?.ignoredEntries || 0);
    const excludedSensitiveFiles =
      (extractResult?.excludedSensitiveFiles || 0) +
      (scanResult?.stats?.excludedSensitiveFiles || 0);
    const skippedFiles =
      (scanResult?.stats?.skippedFiles || 0) + (extractResult?.excludedSensitiveFiles || 0);

    const repository = await RepoModel.create({
      owner: ownerId,
      name,
      description: description || '',
      originalFileName: sanitizeDisplayFileName(file.originalname),
      archiveSizeBytes: file.size,
      status: 'completed',
      errorMessage: null,
      stats: {
        totalFiles: scanResult.stats.totalFiles,
        totalFolders: scanResult.stats.totalFolders,
        supportedFiles: scanResult.stats.supportedFiles,
        skippedFiles,
        ignoredEntries,
        excludedSensitiveFiles,
        totalSizeBytes: scanResult.stats.totalSizeBytes,
      },
      analyzedAt: new Date(),
    });

    return repository;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(500, 'Failed to process repository archive.');
  } finally {
    // Always remove both the extracted folder and the uploaded temp ZIP
    await cleanup(extractDir);
    await cleanup(file.path);
  }
};

/**
 * Lists all repositories belonging strictly to the authenticated user.
 */
const listRepositoriesByOwner = async (ownerId, deps = {}) => {
  const RepoModel = deps.Repository || Repository;
  return RepoModel.find({ owner: ownerId }).sort({ createdAt: -1 });
};

/**
 * Retrieves one repository scoped strictly to its owner.
 * Returns 404 for both missing IDs and repositories owned by another user
 * so callers cannot probe whether another user's repository ID exists.
 */
const getRepositoryByOwner = async (ownerId, repositoryId, deps = {}) => {
  const RepoModel = deps.Repository || Repository;

  if (!mongoose.isValidObjectId(repositoryId)) {
    throw new ApiError(400, 'Invalid repository ID format.');
  }

  const repository = await RepoModel.findOne({ _id: repositoryId, owner: ownerId });
  if (!repository) {
    throw new ApiError(404, 'Repository not found.');
  }

  return repository;
};

/**
 * Deletes one repository scoped strictly to its owner.
 * Returns 404 if the repository does not exist or belongs to another user.
 */
const deleteRepositoryByOwner = async (ownerId, repositoryId, deps = {}) => {
  const RepoModel = deps.Repository || Repository;

  if (!mongoose.isValidObjectId(repositoryId)) {
    throw new ApiError(400, 'Invalid repository ID format.');
  }

  const deleted = await RepoModel.findOneAndDelete({ _id: repositoryId, owner: ownerId });
  if (!deleted) {
    throw new ApiError(404, 'Repository not found.');
  }

  // Milestones 4 & 7 will cascade-delete RepositoryFile, Dependency, and Note records here.
  return deleted;
};

module.exports = {
  uploadAndAnalyzeRepository,
  listRepositoriesByOwner,
  getRepositoryByOwner,
  deleteRepositoryByOwner,
  sanitizeDisplayFileName,
};

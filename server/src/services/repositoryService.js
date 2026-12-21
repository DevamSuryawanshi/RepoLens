const crypto = require('crypto');
const path = require('path');
const mongoose = require('mongoose');
const Repository = require('../models/Repository');
const RepositoryFile = require('../models/RepositoryFile');
const Dependency = require('../models/Dependency');
const Note = require('../models/Note');
const ApiError = require('../utils/ApiError');
const { extractZipSafely, cleanupTempPath } = require('./zipService');
const { analyzeRepositoryDirectory } = require('./dependencyAnalysisService');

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
 * Best-effort compensating rollback for standalone MongoDB / non-transaction setups.
 * Removes partial RepositoryFile, Dependency, and Repository documents created
 * during a failed upload-analysis run.
 */
const rollbackPartialPersistence = async (repositoryId, { RepoModel, FileModel, DepModel }) => {
  if (!repositoryId) return;

  const cleanupTasks = [
    () => DepModel.deleteMany({ repository: repositoryId }),
    () => FileModel.deleteMany({ repository: repositoryId }),
    () => RepoModel.deleteOne({ _id: repositoryId }),
  ];

  for (const task of cleanupTasks) {
    try {
      await task();
    } catch (cleanupErr) {
      console.warn(
        `[RepoLens] Partial rollback cleanup warning for repository ${repositoryId}:`,
        cleanupErr.message
      );
    }
  }
};

/**
 * End-to-end repository upload, safe extraction, scan, AST dependency analysis,
 * and MongoDB persistence pipeline.
 *
 * Flow:
 * 1. Validate & safely extract ZIP (temp folder).
 * 2. Scan files + run @babel/parser AST analysis while extracted files still exist.
 * 3. Create Repository record (status: 'analyzing').
 * 4. Bulk insert RepositoryFile metadata docs (no source code stored).
 * 5. Map resolved internal paths -> RepositoryFile ObjectIds.
 * 6. Bulk insert deduplicated Dependency docs.
 * 7. Update Repository stats and mark status: 'completed'.
 * 8. On persistence failure, roll back partial DB docs (no transactions assumed).
 * 9. Always delete uploaded ZIP and extracted temp dir in finally.
 */
const uploadAndAnalyzeRepository = async ({ ownerId, name, description, file }, deps = {}) => {
  const RepoModel = deps.Repository || Repository;
  const FileModel = deps.RepositoryFile || RepositoryFile;
  const DepModel = deps.Dependency || Dependency;
  const extract = deps.extractZipSafely || extractZipSafely;
  const analyze = deps.analyzeRepositoryDirectory || analyzeRepositoryDirectory;
  const cleanup = deps.cleanupTempPath || cleanupTempPath;

  if (!file || !file.path) {
    throw new ApiError(400, 'Please attach a .zip repository archive under the "file" field.');
  }

  const extractDir = path.join(TEMP_EXTRACT_ROOT, crypto.randomUUID());
  let createdRepoId = null;

  try {
    // 1. Validate and safely extract the uploaded ZIP
    const extractResult = await extract(file.path, extractDir);

    // 2. Scan + AST-analyze BEFORE temp extracted files are deleted
    const analysisResult = await analyze(extractDir);
    const analyzedFiles = analysisResult.files || [];
    const analyzedDeps = analysisResult.dependencies || [];
    const rawStats = analysisResult.stats || {};

    // Deduplicate file documents defensively by normalized POSIX path
    const uniqueFileMap = new Map();
    for (const f of analyzedFiles) {
      if (!uniqueFileMap.has(f.path)) {
        uniqueFileMap.set(f.path, f);
      }
    }
    const dedupedFiles = Array.from(uniqueFileMap.values());

    // 3. Create Repository metadata record now that archive validation & analysis succeeded
    const initialRepo = await RepoModel.create({
      owner: ownerId,
      name,
      description: description || '',
      originalFileName: sanitizeDisplayFileName(file.originalname),
      archiveSizeBytes: file.size,
      status: 'analyzing',
      errorMessage: null,
    });
    createdRepoId = initialRepo._id;

    // 4. Bulk insert RepositoryFile documents (metadata only — never source code)
    const fileDocs = dedupedFiles.map((f) => ({
      repository: createdRepoId,
      path: f.path,
      name: f.name,
      directory: f.directory || '',
      extension: f.extension || '',
      language: f.language || 'other',
      sizeBytes: f.sizeBytes,
      isSupported: Boolean(f.isSupported),
      parseStatus: f.parseStatus || 'skipped',
      parseError: f.parseError || null,
      importCount: f.importCount || 0,
      exportCount: f.exportCount || 0,
      exports: Array.isArray(f.exports) ? f.exports : [],
    }));

    const insertedFiles = fileDocs.length > 0 ? await FileModel.insertMany(fileDocs, { ordered: true }) : [];

    // 5. Map normalized file paths -> inserted RepositoryFile ObjectIds
    const fileIdByPath = new Map();
    for (const inserted of insertedFiles) {
      fileIdByPath.set(inserted.path, inserted._id);
    }

    // 6. Build deduplicated Dependency documents with real ObjectId references
    const depMap = new Map();
    const connectedInternalIds = new Set();

    for (const dep of analyzedDeps) {
      const sourceFileId = fileIdByPath.get(dep.sourcePath);
      if (!sourceFileId) continue;

      let dependencyType = dep.dependencyType;
      let targetFileId = null;

      if (dependencyType === 'internal') {
        targetFileId = dep.targetPath ? fileIdByPath.get(dep.targetPath) || null : null;
        if (!targetFileId) {
          // Maintain Dependency invariant: internal edges must always reference targetFile
          dependencyType = 'unresolved';
        }
      }

      const dedupeKey = `${String(sourceFileId)}::${dep.importSource}::${dependencyType}`;
      if (!depMap.has(dedupeKey)) {
        depMap.set(dedupeKey, {
          repository: createdRepoId,
          sourceFile: sourceFileId,
          targetFile: targetFileId,
          importSource: dep.importSource,
          dependencyType,
          kind: dep.kind || 'import',
          importedNames: new Set(Array.isArray(dep.importedNames) ? dep.importedNames : []),
        });
      } else {
        const existing = depMap.get(dedupeKey);
        for (const importedName of dep.importedNames || []) {
          existing.importedNames.add(importedName);
        }
      }
    }

    const depDocs = Array.from(depMap.values()).map((d) => ({
      repository: d.repository,
      sourceFile: d.sourceFile,
      targetFile: d.targetFile,
      importSource: d.importSource,
      dependencyType: d.dependencyType,
      kind: d.kind,
      importedNames: Array.from(d.importedNames).sort((a, b) => a.localeCompare(b)),
    }));

    // 7. Bulk insert Dependency documents
    if (depDocs.length > 0) {
      await DepModel.insertMany(depDocs, { ordered: true });
    }

    // Compute final authoritative statistics from persisted dependency docs
    let internalDependencies = 0;
    let externalDependencies = 0;
    let unresolvedDependencies = 0;

    for (const dep of depDocs) {
      if (dep.dependencyType === 'internal') {
        internalDependencies += 1;
        connectedInternalIds.add(String(dep.sourceFile));
        connectedInternalIds.add(String(dep.targetFile));
      } else if (dep.dependencyType === 'external') {
        externalDependencies += 1;
      } else {
        unresolvedDependencies += 1;
      }
    }

    const isolatedFiles = insertedFiles.filter(
      (f) => f.isSupported && !connectedInternalIds.has(String(f._id))
    ).length;

    const ignoredEntries = (extractResult?.ignoredEntries || 0) + (rawStats.ignoredEntries || 0);
    const excludedSensitiveFiles =
      (extractResult?.excludedSensitiveFiles || 0) + (rawStats.excludedSensitiveFiles || 0);
    const skippedFiles = (rawStats.skippedFiles || 0) + (extractResult?.excludedSensitiveFiles || 0);

    const finalStats = {
      totalFiles: rawStats.totalFiles ?? dedupedFiles.length,
      totalFolders: rawStats.totalFolders ?? 0,
      supportedFiles: rawStats.supportedFiles ?? dedupedFiles.filter((f) => f.isSupported).length,
      skippedFiles,
      ignoredEntries,
      excludedSensitiveFiles,
      totalSizeBytes: rawStats.totalSizeBytes ?? 0,
      totalDependencies: depDocs.length,
      internalDependencies,
      externalDependencies,
      unresolvedDependencies,
      parseErrors: rawStats.parseErrors ?? (analysisResult.parseErrors?.length || 0),
      isolatedFiles,
    };

    const analyzedAt = new Date();

    // 8. Update Repository with final stats and completed status
    const updatedRepo = await RepoModel.findByIdAndUpdate(
      createdRepoId,
      {
        status: 'completed',
        errorMessage: null,
        stats: finalStats,
        analyzedAt,
      },
      { new: true }
    );

    return updatedRepo || initialRepo;
  } catch (err) {
    // Compensating rollback for standalone / non-transaction MongoDB setups
    await rollbackPartialPersistence(createdRepoId, { RepoModel, FileModel, DepModel });

    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(500, 'Failed to process and analyze repository archive.');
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
 * Deletes one repository and all associated RepositoryFile and Dependency records.
 * Verifies ownership first and deletes child records BEFORE deleting the parent
 * so a failure never silently leaves orphaned analysis documents behind.
 */
const deleteRepositoryByOwner = async (ownerId, repositoryId, deps = {}) => {
  const RepoModel = deps.Repository || Repository;
  const FileModel = deps.RepositoryFile || RepositoryFile;
  const DepModel = deps.Dependency || Dependency;
  const NoteModel = deps.Note || Note;

  if (!mongoose.isValidObjectId(repositoryId)) {
    throw new ApiError(400, 'Invalid repository ID format.');
  }

  const existing = await RepoModel.findOne({ _id: repositoryId, owner: ownerId });
  if (!existing) {
    throw new ApiError(404, 'Repository not found.');
  }

  await NoteModel.deleteMany({ repository: existing._id });
  await DepModel.deleteMany({ repository: existing._id });
  await FileModel.deleteMany({ repository: existing._id });

  const deleted = await RepoModel.findOneAndDelete({ _id: existing._id, owner: ownerId });
  if (!deleted) {
    throw new ApiError(404, 'Repository not found.');
  }

  return deleted;
};

module.exports = {
  uploadAndAnalyzeRepository,
  listRepositoriesByOwner,
  getRepositoryByOwner,
  deleteRepositoryByOwner,
  sanitizeDisplayFileName,
};

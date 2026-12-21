const mongoose = require('mongoose');
const RepositoryFile = require('../models/RepositoryFile');
const Dependency = require('../models/Dependency');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getRepositoryByOwner } = require('../services/repositoryService');

const ALLOWED_DEPENDENCY_TYPES = new Set(['internal', 'external', 'unresolved']);
const EXTENSION_PATTERN = /^\.[a-z0-9._-]+$/i;

const parsePagination = (query = {}) => {
  let page = 1;
  let limit = 50;

  if (query.page !== undefined) {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      throw new ApiError(400, 'Query parameter "page" must be a positive integer.');
    }
    page = parsedPage;
  }

  if (query.limit !== undefined) {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 200) {
      throw new ApiError(400, 'Query parameter "limit" must be an integer between 1 and 200.');
    }
    limit = parsedLimit;
  }

  return { page, limit, skip: (page - 1) * limit };
};

const normalizeExtensionFilter = (rawExt) => {
  const trimmed = String(rawExt || '').trim().toLowerCase();
  if (!trimmed) return null;

  const normalized = trimmed.startsWith('.') ? trimmed : `.${trimmed}`;
  if (normalized.length > 32 || !EXTENSION_PATTERN.test(normalized)) {
    throw new ApiError(400, 'Query parameter "extension" contains invalid characters.');
  }
  return normalized;
};

const serializeDoc = (doc) => (doc && typeof doc.toJSON === 'function' ? doc.toJSON() : doc);

/**
 * GET /api/repositories/:id/files
 * Lists metadata for files in an owned repository (never returns source code).
 * Supports optional ?extension=js&page=1&limit=50 filtering and pagination.
 */
const listRepositoryFiles = asyncHandler(async (req, res) => {
  const repository = await getRepositoryByOwner(req.user._id, req.params.id);
  const { page, limit, skip } = parsePagination(req.query);

  const filter = { repository: repository._id };
  if (req.query.extension !== undefined && String(req.query.extension).trim() !== '') {
    filter.extension = normalizeExtensionFilter(req.query.extension);
  }

  const [files, total] = await Promise.all([
    RepositoryFile.find(filter).sort({ path: 1 }).skip(skip).limit(limit),
    RepositoryFile.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: {
      files: files.map(serializeDoc),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    },
  });
});

/**
 * GET /api/repositories/:id/files/:fileId
 * Returns one file's metadata plus its outgoing imports, incoming dependents, and exports.
 */
const getRepositoryFileDetail = asyncHandler(async (req, res) => {
  const repository = await getRepositoryByOwner(req.user._id, req.params.id);

  if (!mongoose.isValidObjectId(req.params.fileId)) {
    throw new ApiError(400, 'Invalid file ID format.');
  }

  const file = await RepositoryFile.findOne({
    _id: req.params.fileId,
    repository: repository._id,
  });

  if (!file) {
    throw new ApiError(404, 'File not found in this repository.');
  }

  const [outgoingDependencies, incomingDependencies] = await Promise.all([
    Dependency.find({ repository: repository._id, sourceFile: file._id })
      .populate('targetFile', 'path name extension language')
      .sort({ importSource: 1 }),
    Dependency.find({ repository: repository._id, targetFile: file._id })
      .populate('sourceFile', 'path name extension language')
      .sort({ importSource: 1 }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      file: serializeDoc(file),
      outgoingDependencies: outgoingDependencies.map(serializeDoc),
      incomingDependencies: incomingDependencies.map(serializeDoc),
      exports: file.exports || [],
    },
  });
});

/**
 * GET /api/repositories/:id/dependencies
 * Lists dependency relationships in an owned repository.
 * Supports optional ?dependencyType=internal|external|unresolved&page=1&limit=50.
 */
const listRepositoryDependencies = asyncHandler(async (req, res) => {
  const repository = await getRepositoryByOwner(req.user._id, req.params.id);
  const { page, limit, skip } = parsePagination(req.query);

  const filter = { repository: repository._id };
  if (req.query.dependencyType !== undefined && String(req.query.dependencyType).trim() !== '') {
    const depType = String(req.query.dependencyType).trim().toLowerCase();
    if (!ALLOWED_DEPENDENCY_TYPES.has(depType)) {
      throw new ApiError(
        400,
        'Query parameter "dependencyType" must be internal, external, or unresolved.'
      );
    }
    filter.dependencyType = depType;
  }

  const [dependencies, total] = await Promise.all([
    Dependency.find(filter)
      .populate('sourceFile', 'path name extension language')
      .populate('targetFile', 'path name extension language')
      .sort({ dependencyType: 1, importSource: 1 })
      .skip(skip)
      .limit(limit),
    Dependency.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: {
      dependencies: dependencies.map(serializeDoc),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    },
  });
});

/**
 * GET /api/repositories/:id/analysis
 * Returns analysis summary and statistics for an owned repository.
 */
const getRepositoryAnalysisSummary = asyncHandler(async (req, res) => {
  const repository = await getRepositoryByOwner(req.user._id, req.params.id);
  const repoObj = serializeDoc(repository);

  res.status(200).json({
    success: true,
    data: {
      repositoryId: repoObj._id,
      name: repoObj.name,
      status: repoObj.status,
      errorMessage: repoObj.errorMessage || null,
      analyzedAt: repoObj.analyzedAt || null,
      stats: repoObj.stats || {},
    },
  });
});

module.exports = {
  listRepositoryFiles,
  getRepositoryFileDetail,
  listRepositoryDependencies,
  getRepositoryAnalysisSummary,
};

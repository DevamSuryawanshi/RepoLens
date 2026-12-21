const asyncHandler = require('../utils/asyncHandler');
const {
  uploadAndAnalyzeRepository,
  listRepositoriesByOwner,
  getRepositoryByOwner,
  deleteRepositoryByOwner,
} = require('../services/repositoryService');

/**
 * POST /api/repositories/upload
 */
const uploadRepository = asyncHandler(async (req, res) => {
  const repository = await uploadAndAnalyzeRepository({
    ownerId: req.user._id,
    name: req.body.name,
    description: req.body.description,
    file: req.file,
  });

  res.status(201).json({
    success: true,
    message: 'Repository uploaded and scanned successfully.',
    data: {
      repository: repository.toJSON ? repository.toJSON() : repository,
    },
  });
});

/**
 * GET /api/repositories
 */
const listRepositories = asyncHandler(async (req, res) => {
  const repositories = await listRepositoriesByOwner(req.user._id);

  res.status(200).json({
    success: true,
    data: {
      repositories: repositories.map((repo) => (repo.toJSON ? repo.toJSON() : repo)),
    },
  });
});

/**
 * GET /api/repositories/:id
 */
const getRepository = asyncHandler(async (req, res) => {
  const repository = await getRepositoryByOwner(req.user._id, req.params.id);

  res.status(200).json({
    success: true,
    data: {
      repository: repository.toJSON ? repository.toJSON() : repository,
    },
  });
});

/**
 * DELETE /api/repositories/:id
 */
const deleteRepository = asyncHandler(async (req, res) => {
  const deleted = await deleteRepositoryByOwner(req.user._id, req.params.id);

  res.status(200).json({
    success: true,
    message: 'Repository deleted successfully.',
    data: {
      id: deleted._id,
    },
  });
});

module.exports = {
  uploadRepository,
  listRepositories,
  getRepository,
  deleteRepository,
};

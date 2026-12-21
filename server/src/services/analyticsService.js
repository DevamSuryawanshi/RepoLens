const Repository = require('../models/Repository');
const RepositoryFile = require('../models/RepositoryFile');
const Dependency = require('../models/Dependency');

const MAX_FILE_TYPES = 12;
const MAX_CONNECTED_MODULES = 10;
const MAX_COMPARED_REPOS = 10;

/**
 * Generates real, user-scoped dashboard analytics using MongoDB aggregations
 * rather than loading unlimited files or dependencies into Node/browser memory.
 */
const getUserAnalyticsOverview = async (ownerId, deps = {}) => {
  const RepoModel = deps.Repository || Repository;
  const FileModel = deps.RepositoryFile || RepositoryFile;
  const DepModel = deps.Dependency || Dependency;

  const repositories = await RepoModel.find({ owner: ownerId }).sort({ createdAt: -1 });

  const summary = {
    totalRepositories: repositories.length,
    totalFiles: 0,
    totalFolders: 0,
    supportedFiles: 0,
    totalDependencies: 0,
    internalDependencies: 0,
    externalDependencies: 0,
    unresolvedDependencies: 0,
    parseErrors: 0,
    isolatedFiles: 0,
  };

  const statusBreakdown = {
    pending: 0,
    analyzing: 0,
    completed: 0,
    failed: 0,
  };

  const repoNameById = new Map();
  const repoIds = [];

  for (const repo of repositories) {
    const repoId = repo._id;
    repoIds.push(repoId);
    repoNameById.set(String(repoId), repo.name);

    const status = repo.status || 'pending';
    if (status in statusBreakdown) {
      statusBreakdown[status] += 1;
    }

    const s = repo.stats || {};
    summary.totalFiles += s.totalFiles || 0;
    summary.totalFolders += s.totalFolders || 0;
    summary.supportedFiles += s.supportedFiles || 0;
    summary.totalDependencies += s.totalDependencies || 0;
    summary.internalDependencies += s.internalDependencies || 0;
    summary.externalDependencies += s.externalDependencies || 0;
    summary.unresolvedDependencies += s.unresolvedDependencies || 0;
    summary.parseErrors += s.parseErrors || 0;
    summary.isolatedFiles += s.isolatedFiles || 0;
  }

  const repositoryComparison = repositories.slice(0, MAX_COMPARED_REPOS).map((repo) => {
    const s = repo.stats || {};
    return {
      id: repo._id,
      name: repo.name,
      status: repo.status,
      totalFiles: s.totalFiles || 0,
      supportedFiles: s.supportedFiles || 0,
      totalDependencies: s.totalDependencies || 0,
      internalDependencies: s.internalDependencies || 0,
      externalDependencies: s.externalDependencies || 0,
      unresolvedDependencies: s.unresolvedDependencies || 0,
    };
  });

  if (repoIds.length === 0) {
    return {
      summary,
      statusBreakdown,
      fileTypeDistribution: [],
      mostConnectedFiles: [],
      repositoryComparison: [],
    };
  }

  const [rawFileTypes, connectivityFacetResult] = await Promise.all([
    FileModel.aggregate([
      { $match: { repository: { $in: repoIds } } },
      {
        $group: {
          _id: {
            $cond: [{ $or: [{ $eq: ['$extension', ''] }, { $eq: ['$extension', null] }] }, '(no ext)', '$extension'],
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1, _id: 1 } },
      { $limit: MAX_FILE_TYPES },
    ]),
    DepModel.aggregate([
      {
        $match: {
          repository: { $in: repoIds },
          dependencyType: 'internal',
          targetFile: { $ne: null },
        },
      },
      {
        $facet: {
          outgoing: [{ $group: { _id: '$sourceFile', count: { $sum: 1 } } }],
          incoming: [{ $group: { _id: '$targetFile', count: { $sum: 1 } } }],
        },
      },
    ]),
  ]);

  const fileTypeDistribution = rawFileTypes.map((item) => ({
    extension: item._id,
    count: item.count,
  }));

  // Combine incoming and outgoing counts per fileId from the single $facet query
  const facetDoc = connectivityFacetResult?.[0] || { outgoing: [], incoming: [] };
  const connectionMap = new Map();

  const ensureEntry = (fileId) => {
    const key = String(fileId);
    if (!connectionMap.has(key)) {
      connectionMap.set(key, { fileId, incomingCount: 0, outgoingCount: 0 });
    }
    return connectionMap.get(key);
  };

  for (const row of facetDoc.outgoing || []) {
    if (row._id) ensureEntry(row._id).outgoingCount += row.count;
  }
  for (const row of facetDoc.incoming || []) {
    if (row._id) ensureEntry(row._id).incomingCount += row.count;
  }

  const topEntries = Array.from(connectionMap.values())
    .map((entry) => ({
      ...entry,
      totalConnections: entry.incomingCount + entry.outgoingCount,
    }))
    .sort((a, b) => {
      if (b.totalConnections !== a.totalConnections) return b.totalConnections - a.totalConnections;
      return b.incomingCount - a.incomingCount;
    })
    .slice(0, MAX_CONNECTED_MODULES);

  let mostConnectedFiles = [];
  if (topEntries.length > 0) {
    const topFileIds = topEntries.map((entry) => entry.fileId);
    const fileDocs = await FileModel.find({
      _id: { $in: topFileIds },
      repository: { $in: repoIds },
    }).select('repository path name extension language');

    const fileMap = new Map(fileDocs.map((doc) => [String(doc._id), doc]));

    mostConnectedFiles = topEntries
      .map((entry) => {
        const doc = fileMap.get(String(entry.fileId));
        if (!doc) return null;
        return {
          fileId: doc._id,
          repositoryId: doc.repository,
          repositoryName: repoNameById.get(String(doc.repository)) || 'Repository',
          path: doc.path,
          name: doc.name,
          extension: doc.extension || '',
          incomingCount: entry.incomingCount,
          outgoingCount: entry.outgoingCount,
          totalConnections: entry.totalConnections,
        };
      })
      .filter(Boolean);
  }

  return {
    summary,
    statusBreakdown,
    fileTypeDistribution,
    mostConnectedFiles,
    repositoryComparison,
  };
};

module.exports = { getUserAnalyticsOverview };

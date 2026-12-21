const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const env = require('../src/config/env');
const originalJwtSecret = env.jwtSecret;
env.jwtSecret = 'step-5c-test-only-jwt-secret-key-1234567890';

const app = require('../src/app');
const User = require('../src/models/User');
const { signToken } = require('../src/utils/tokenUtils');
const { getUserAnalyticsOverview } = require('../src/services/analyticsService');

describe('analyticsService user-scoped MongoDB aggregations', () => {
  it('returns empty zeroed analytics when user has no repositories', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const result = await getUserAnalyticsOverview(ownerId, {
      Repository: { find: () => ({ sort: async () => [] }) },
      RepositoryFile: {
        aggregate: async () => {
          throw new Error('Should not aggregate when user has no repositories');
        },
      },
      Dependency: {
        aggregate: async () => {
          throw new Error('Should not aggregate when user has no repositories');
        },
      },
    });

    assert.equal(result.summary.totalRepositories, 0);
    assert.equal(result.summary.totalFiles, 0);
    assert.deepEqual(result.fileTypeDistribution, []);
    assert.deepEqual(result.mostConnectedFiles, []);
    assert.deepEqual(result.repositoryComparison, []);
  });

  it('aggregates totals, status breakdown, file types, most connected modules, and repo comparison', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const repo1Id = new mongoose.Types.ObjectId();
    const repo2Id = new mongoose.Types.ObjectId();
    const fileHubId = new mongoose.Types.ObjectId();
    const fileEntryId = new mongoose.Types.ObjectId();

    const repos = [
      {
        _id: repo1Id,
        owner: ownerId,
        name: 'API Service',
        status: 'completed',
        stats: {
          totalFiles: 12,
          totalFolders: 4,
          supportedFiles: 9,
          totalDependencies: 15,
          internalDependencies: 7,
          externalDependencies: 6,
          unresolvedDependencies: 2,
          parseErrors: 1,
          isolatedFiles: 2,
        },
      },
      {
        _id: repo2Id,
        owner: ownerId,
        name: 'Web UI',
        status: 'completed',
        stats: {
          totalFiles: 8,
          totalFolders: 3,
          supportedFiles: 6,
          totalDependencies: 10,
          internalDependencies: 4,
          externalDependencies: 5,
          unresolvedDependencies: 1,
          parseErrors: 0,
          isolatedFiles: 1,
        },
      },
    ];

    const result = await getUserAnalyticsOverview(ownerId, {
      Repository: {
        find: (query) => {
          assert.equal(String(query.owner), String(ownerId));
          return { sort: async () => repos };
        },
      },
      RepositoryFile: {
        aggregate: async () => [
          { _id: '.js', count: 10 },
          { _id: '.ts', count: 5 },
          { _id: '.json', count: 3 },
        ],
        find: () => ({
          select: async () => [
            { _id: fileHubId, repository: repo1Id, path: 'src/utils/auth.js', name: 'auth.js', extension: '.js' },
            { _id: fileEntryId, repository: repo1Id, path: 'src/app.js', name: 'app.js', extension: '.js' },
          ],
        }),
      },
      Dependency: {
        aggregate: async () => [
          {
            outgoing: [
              { _id: fileEntryId, count: 3 },
              { _id: fileHubId, count: 1 },
            ],
            incoming: [
              { _id: fileHubId, count: 5 },
              { _id: fileEntryId, count: 0 },
            ],
          },
        ],
      },
    });

    assert.equal(result.summary.totalRepositories, 2);
    assert.equal(result.summary.totalFiles, 20);
    assert.equal(result.summary.supportedFiles, 15);
    assert.equal(result.summary.internalDependencies, 11);
    assert.equal(result.summary.externalDependencies, 11);
    assert.equal(result.summary.unresolvedDependencies, 3);
    assert.equal(result.statusBreakdown.completed, 2);
    assert.equal(result.fileTypeDistribution.length, 3);
    assert.equal(result.mostConnectedFiles[0].path, 'src/utils/auth.js');
    assert.equal(result.mostConnectedFiles[0].totalConnections, 6);
    assert.equal(result.mostConnectedFiles[0].incomingCount, 5);
    assert.equal(result.mostConnectedFiles[0].outgoingCount, 1);
    assert.equal(result.mostConnectedFiles[0].repositoryName, 'API Service');
    assert.equal(result.repositoryComparison.length, 2);
  });
});

describe('Analytics REST API auth guard', () => {
  let server;
  let baseUrl;
  const origFindById = User.findById;

  before(async () => {
    User.findById = async () => null;
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    User.findById = origFindById;
    env.jwtSecret = originalJwtSecret;
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('rejects unauthenticated GET /api/analytics/overview with 401', async () => {
    const res = await fetch(`${baseUrl}/api/analytics/overview`);
    assert.equal(res.status, 401);
  });

  it('rejects token for deleted/non-existent user with 401', async () => {
    const token = signToken(new mongoose.Types.ObjectId(), { secret: env.jwtSecret, expiresIn: '1h' });
    const res = await fetch(`${baseUrl}/api/analytics/overview`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 401);
  });
});

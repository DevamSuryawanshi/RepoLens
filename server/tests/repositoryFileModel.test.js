const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const RepositoryFile = require('../src/models/RepositoryFile');

describe('RepositoryFile model validation & indexes', () => {
  it('validates a valid RepositoryFile document and removes __v on toJSON', () => {
    const fileDoc = new RepositoryFile({
      repository: new mongoose.Types.ObjectId(),
      path: 'src/utils/helper.js',
      name: 'helper.js',
      directory: 'src/utils',
      extension: '.JS',
      language: 'javascript',
      sizeBytes: 420,
      isSupported: true,
      parseStatus: 'parsed',
      importCount: 2,
      exportCount: 3,
      exports: ['a', 'b', 'default'],
    });

    assert.equal(fileDoc.validateSync(), undefined);
    const json = fileDoc.toJSON();
    assert.equal(json.extension, '.js'); // lowercased by schema
    assert.equal(json.importCount, 2);
    assert.equal(json.exportCount, 3);
    assert.equal('__v' in json, false);
  });

  it('rejects missing required fields, negative counts, and invalid parseStatus', () => {
    const invalid = new RepositoryFile({
      sizeBytes: -10,
      importCount: -1,
      exportCount: -2,
      parseStatus: 'unknown',
    });

    const err = invalid.validateSync();
    assert.ok(err);
    assert.ok(err.errors.repository);
    assert.ok(err.errors.path);
    assert.ok(err.errors.name);
    assert.ok(err.errors.sizeBytes);
    assert.ok(err.errors.importCount);
    assert.ok(err.errors.exportCount);
    assert.ok(err.errors.parseStatus);
  });

  it('defines a unique compound index preventing duplicate paths in the same repository', () => {
    const indexes = RepositoryFile.schema.indexes();
    const uniqueRepoPathIdx = indexes.find(
      ([fields, options]) => fields.repository === 1 && fields.path === 1 && options?.unique === true
    );
    assert.ok(uniqueRepoPathIdx, 'Expected unique compound index on { repository: 1, path: 1 }');
  });

  it('defines an extension index for Repository Explorer filtering', () => {
    const indexes = RepositoryFile.schema.indexes();
    const hasExtensionIdx = indexes.some(
      ([fields]) => fields.repository === 1 && fields.extension === 1
    );
    assert.equal(hasExtensionIdx, true);
  });
});

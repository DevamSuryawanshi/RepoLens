const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Dependency = require('../src/models/Dependency');

describe('Dependency model validation & indexes', () => {
  it('validates internal, external, and unresolved dependency documents', async () => {
    const repoId = new mongoose.Types.ObjectId();
    const sourceId = new mongoose.Types.ObjectId();
    const targetId = new mongoose.Types.ObjectId();

    const internalDep = new Dependency({
      repository: repoId,
      sourceFile: sourceId,
      targetFile: targetId,
      importSource: './utils/math',
      dependencyType: 'internal',
      kind: 'import',
      importedNames: ['add', 'subtract'],
    });
    await internalDep.validate();
    assert.equal('__v' in internalDep.toJSON(), false);

    const externalDep = new Dependency({
      repository: repoId,
      sourceFile: sourceId,
      targetFile: null,
      importSource: 'express',
      dependencyType: 'external',
      kind: 'require',
    });
    await externalDep.validate();

    const unresolvedDep = new Dependency({
      repository: repoId,
      sourceFile: sourceId,
      targetFile: null,
      importSource: './missing',
      dependencyType: 'unresolved',
      kind: 'dynamic-import',
    });
    await unresolvedDep.validate();
  });

  it('requires targetFile when dependencyType is internal', async () => {
    const invalidInternal = new Dependency({
      repository: new mongoose.Types.ObjectId(),
      sourceFile: new mongoose.Types.ObjectId(),
      targetFile: null,
      importSource: './utils',
      dependencyType: 'internal',
    });

    await assert.rejects(
      () => invalidInternal.validate(),
      (err) => Boolean(err.errors?.targetFile)
    );
  });

  it('rejects missing required fields and invalid enums', () => {
    const invalid = new Dependency({
      dependencyType: 'magic',
      kind: 'eval',
    });

    const err = invalid.validateSync();
    assert.ok(err);
    assert.ok(err.errors.repository);
    assert.ok(err.errors.sourceFile);
    assert.ok(err.errors.importSource);
    assert.ok(err.errors.dependencyType);
    assert.ok(err.errors.kind);
  });

  it('defines query and unique deduplication indexes', () => {
    const indexes = Dependency.schema.indexes();
    const hasUniqueEdgeIdx = indexes.some(
      ([fields, options]) =>
        fields.repository === 1 &&
        fields.sourceFile === 1 &&
        fields.importSource === 1 &&
        fields.dependencyType === 1 &&
        options?.unique === true
    );
    const hasTargetIdx = indexes.some(
      ([fields]) => fields.repository === 1 && fields.targetFile === 1
    );
    assert.equal(hasUniqueEdgeIdx, true);
    assert.equal(hasTargetIdx, true);
  });
});

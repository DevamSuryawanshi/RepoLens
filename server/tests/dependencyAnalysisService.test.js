const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const {
  analyzeRepositoryDirectory,
  extractImportsAndExports,
  resolveRelativeImport,
  classifyDependency,
} = require('../src/services/dependencyAnalysisService');
const { cleanupTempPath } = require('../src/services/zipService');

const writeFile = async (root, relPath, content) => {
  const fullPath = path.join(root, ...relPath.split('/'));
  await fsp.mkdir(path.dirname(fullPath), { recursive: true });
  await fsp.writeFile(fullPath, content, 'utf8');
};

describe('dependencyAnalysisService AST parsing & resolution', () => {
  let tempRoot;

  beforeEach(async () => {
    tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'repolens-ast-test-'));
  });

  afterEach(async () => {
    await cleanupTempPath(tempRoot);
  });

  it('extracts ES imports, named/default/destructured exports, re-exports, require(), and dynamic import()', () => {
    const code = `
      import React, { useState, useEffect as onEffect } from 'react';
      import * as utils from './utils';
      import './styles.css';

      const express = require('express');
      const dynName = 'ignored';
      require(dynName);

      export const answer = 42;
      export const { alpha, beta: gamma } = { alpha: 1, beta: 2 };
      export function greet() {
        return import('./lazy-module');
      }
      export { helper } from './helpers';
      export * from './shared';
      export default class App {}
    `;

    const result = extractImportsAndExports(code, '.jsx');

    assert.deepEqual(result.exports, ['*', 'alpha', 'answer', 'default', 'gamma', 'greet', 'helper']);

    const bySource = new Map(result.imports.map((i) => [i.importSource, i]));
    assert.deepEqual(bySource.get('react').importedNames, ['default', 'useState', 'useEffect']);
    assert.equal(bySource.get('react').kind, 'import');
    assert.deepEqual(bySource.get('./utils').importedNames, ['* as utils']);
    assert.equal(bySource.get('./styles.css').kind, 'import');
    assert.equal(bySource.get('express').kind, 'require');
    assert.equal(bySource.get('./lazy-module').kind, 'dynamic-import');
    assert.equal(bySource.get('./helpers').kind, 'export-from');
    assert.deepEqual(bySource.get('./shared').importedNames, ['*']);
    // Dynamic variable require(dynName) must be ignored
    assert.equal(bySource.has('ignored'), false);
  });

  it('resolves exact paths, extensions, and index files, and classifies external/unresolved imports', () => {
    const known = new Set([
      'src/app.js',
      'src/utils/math.ts',
      'src/components/index.tsx',
      'src/lib/index.js',
      'src/styles.css',
    ]);

    assert.equal(resolveRelativeImport('src/app.js', './styles.css', known), 'src/styles.css');
    assert.equal(resolveRelativeImport('src/app.js', './utils/math', known), 'src/utils/math.ts');
    assert.equal(resolveRelativeImport('src/app.js', './components', known), 'src/components/index.tsx');
    assert.equal(resolveRelativeImport('src/utils/math.ts', '../lib', known), 'src/lib/index.js');
    assert.equal(resolveRelativeImport('src/app.js', '../../outside', known), null);

    assert.deepEqual(classifyDependency('src/app.js', 'react', known), {
      dependencyType: 'external',
      targetPath: null,
    });
    assert.deepEqual(classifyDependency('src/app.js', 'node:fs', known), {
      dependencyType: 'external',
      targetPath: null,
    });
    assert.deepEqual(classifyDependency('src/app.js', './missing', known), {
      dependencyType: 'unresolved',
      targetPath: null,
    });
    assert.deepEqual(classifyDependency('src/app.js', './utils/math', known), {
      dependencyType: 'internal',
      targetPath: 'src/utils/math.ts',
    });
  });

  it('analyzes a full repo with TS/JSX, deduplicates imports, survives syntax errors, and never executes code or reads secrets', async () => {
    // Wrap inside a single GitHub-style root folder to test wrapper-aware disk reads
    await writeFile(
      tempRoot,
      'repo-main/src/index.tsx',
      `
      import React from 'react';
      import { useMemo } from 'react';
      import { Button } from './components';
      import { add } from './utils/math';
      import './missing-file';
      export default function Root() {
        return <Button label={String(add(1, 2))} />;
      }
      `
    );
    await writeFile(
      tempRoot,
      'repo-main/src/components/index.tsx',
      `
      export { Button } from './Button';
      `
    );
    await writeFile(
      tempRoot,
      'repo-main/src/components/Button.tsx',
      `
      type Props = { label: string };
      export const Button = ({ label }: Props) => <button>{label}</button>;
      `
    );
    await writeFile(
      tempRoot,
      'repo-main/src/utils/math.ts',
      `
      export interface Calc { total: number }
      export const add = (a: number, b: number): number => a + b;
      // Malicious-looking runtime throw — proves AST analysis NEVER executes code!
      throw new Error('THIS MUST NEVER EXECUTE');
      `
    );
    await writeFile(
      tempRoot,
      'repo-main/src/broken.js',
      `
      import x from './utils/math';
      export function broken( { return ;;;
      `
    );
    await writeFile(
      tempRoot,
      'repo-main/src/standalone.mjs',
      `export const lone = true;`
    );
    await writeFile(
      tempRoot,
      'repo-main/src/server.cjs',
      `const fs = require('fs'); module.exports = fs;`
    );

    // Ignored folders & sensitive files — must never be analyzed or returned
    await writeFile(tempRoot, 'repo-main/node_modules/pkg/index.js', 'import "evil";');
    await writeFile(tempRoot, 'repo-main/.git/config', '[core]');
    await writeFile(tempRoot, 'repo-main/dist/bundle.js', 'import "bundled";');
    await writeFile(tempRoot, 'repo-main/.env', 'JWT_SECRET=topsecret');
    await writeFile(tempRoot, 'repo-main/private.key', 'PRIVATE KEY');
    await writeFile(tempRoot, 'repo-main/README.md', '# Sample Repo');

    const result = await analyzeRepositoryDirectory(tempRoot);

    assert.equal(result.rootWrapper, 'repo-main');

    // Check parse error captured gracefully without aborting analysis
    assert.equal(result.parseErrors.length, 1);
    assert.equal(result.parseErrors[0].path, 'src/broken.js');

    const brokenFile = result.files.find((f) => f.path === 'src/broken.js');
    assert.equal(brokenFile.parseStatus, 'failed');
    assert.ok(brokenFile.parseError);

    // Duplicate 'react' imports merged into one dependency edge with both names
    const reactEdges = result.dependencies.filter(
      (d) => d.sourcePath === 'src/index.tsx' && d.importSource === 'react'
    );
    assert.equal(reactEdges.length, 1);
    assert.deepEqual(reactEdges[0].importedNames, ['default', 'useMemo']);
    assert.equal(reactEdges[0].dependencyType, 'external');

    // Internal resolution checks (index.tsx, .ts extension, re-export)
    const internalPairs = result.dependencies
      .filter((d) => d.dependencyType === 'internal')
      .map((d) => `${d.sourcePath} -> ${d.targetPath}`);
    assert.ok(internalPairs.includes('src/index.tsx -> src/components/index.tsx'));
    assert.ok(internalPairs.includes('src/index.tsx -> src/utils/math.ts'));
    assert.ok(internalPairs.includes('src/components/index.tsx -> src/components/Button.tsx'));

    // Unresolved relative import check
    const unresolved = result.dependencies.filter((d) => d.dependencyType === 'unresolved');
    assert.equal(unresolved.length, 1);
    assert.equal(unresolved[0].importSource, './missing-file');

    // External packages: react (index.tsx, deduped), fs (server.cjs)
    assert.equal(result.stats.externalDependencies, 2);
    assert.equal(result.stats.internalDependencies, 3);
    assert.equal(result.stats.unresolvedDependencies, 1);
    assert.equal(result.stats.totalDependencies, 6);
    assert.equal(result.stats.parseErrors, 1);

    // Isolated supported files: broken.js (failed), standalone.mjs, server.cjs = 3
    assert.equal(result.stats.isolatedFiles, 3);

    // Ignored & sensitive files never appeared in files or dependencies
    const filePaths = result.files.map((f) => f.path);
    assert.equal(filePaths.includes('.env'), false);
    assert.equal(filePaths.includes('private.key'), false);
    assert.equal(filePaths.some((p) => p.includes('node_modules')), false);
    assert.equal(filePaths.some((p) => p.includes('dist/')), false);
  });
});

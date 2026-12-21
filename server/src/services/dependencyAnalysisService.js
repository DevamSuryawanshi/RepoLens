const fsp = require('fs/promises');
const path = require('path');
const parser = require('@babel/parser');
const { scanDirectory } = require('./scanService');
const {
  SUPPORTED_EXTENSIONS,
  isIgnoredPath,
  isSensitiveFile,
} = require('../utils/ignoreRules');

const RESOLUTION_EXTENSIONS = Array.from(SUPPORTED_EXTENSIONS.keys());

// Metadata keys on Babel AST nodes that never contain child syntax nodes
const IGNORED_AST_KEYS = new Set([
  'loc',
  'start',
  'end',
  'extra',
  'leadingComments',
  'trailingComments',
  'innerComments',
  'comments',
  'tokens',
  'errors',
]);

/**
 * Selects @babel/parser plugins appropriate for the file extension.
 * Uses sourceType: "unambiguous" so both ESM and CommonJS files parse cleanly.
 */
const getParserOptions = (extension) => {
  const plugins = ['decorators-legacy', 'importAttributes'];

  if (extension === '.ts') {
    plugins.push('typescript');
  } else if (extension === '.tsx') {
    plugins.push('typescript', 'jsx');
  } else {
    // Allow JSX in .js / .jsx / .mjs / .cjs (common in React projects)
    plugins.push('jsx');
  }

  return {
    sourceType: 'unambiguous',
    errorRecovery: false,
    plugins,
  };
};

/**
 * Extracts a static string value from a StringLiteral or a TemplateLiteral
 * with zero interpolated expressions (e.g. `./utils`).
 */
const getStaticStringValue = (node) => {
  if (!node) return null;
  if (node.type === 'StringLiteral' && typeof node.value === 'string') {
    return node.value;
  }
  if (
    node.type === 'TemplateLiteral' &&
    node.expressions.length === 0 &&
    node.quasis.length === 1
  ) {
    return node.quasis[0].value.cooked ?? node.quasis[0].value.raw ?? null;
  }
  return null;
};

/**
 * Collects exported identifier names from a binding pattern
 * (supports `export const a = 1`, `export const { b, c: d } = obj`, `export const [e] = arr`).
 */
const collectPatternNames = (pattern, targetSet) => {
  if (!pattern) return;

  if (pattern.type === 'Identifier') {
    targetSet.add(pattern.name);
    return;
  }

  if (pattern.type === 'AssignmentPattern') {
    collectPatternNames(pattern.left, targetSet);
    return;
  }

  if (pattern.type === 'RestElement') {
    collectPatternNames(pattern.argument, targetSet);
    return;
  }

  if (pattern.type === 'ObjectPattern' && Array.isArray(pattern.properties)) {
    for (const prop of pattern.properties) {
      if (prop.type === 'ObjectProperty') {
        collectPatternNames(prop.value, targetSet);
      } else if (prop.type === 'RestElement') {
        collectPatternNames(prop.argument, targetSet);
      }
    }
    return;
  }

  if (pattern.type === 'ArrayPattern' && Array.isArray(pattern.elements)) {
    for (const elem of pattern.elements) {
      if (elem) collectPatternNames(elem, targetSet);
    }
  }
};

const getExportedName = (node) => {
  if (!node) return null;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'StringLiteral') return node.value;
  return null;
};

/**
 * Parses a single JS/TS/JSX/TSX source string using @babel/parser and extracts
 * imports, exports, re-exports, CommonJS require() calls, and dynamic import() calls.
 *
 * Strictly static analysis: code is tokenized and parsed into an AST, NEVER executed.
 */
const extractImportsAndExports = (sourceCode, extension) => {
  const ast = parser.parse(sourceCode, getParserOptions(extension));

  const rawImports = [];
  const exportSet = new Set();

  // Iterative stack traversal avoids deep-recursion stack overflows on nested files
  const stack = [ast.program];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;

    if (node.type === 'ImportDeclaration') {
      const importSource = getStaticStringValue(node.source);
      if (importSource) {
        const importedNames = [];
        for (const spec of node.specifiers || []) {
          if (spec.type === 'ImportDefaultSpecifier') {
            importedNames.push('default');
          } else if (spec.type === 'ImportNamespaceSpecifier') {
            importedNames.push(`* as ${spec.local?.name || 'ns'}`);
          } else if (spec.type === 'ImportSpecifier') {
            const name = getExportedName(spec.imported);
            if (name) importedNames.push(name);
          }
        }
        rawImports.push({ importSource, kind: 'import', importedNames });
      }
      continue; // ImportDeclaration has no nested require()/import() calls
    }

    if (node.type === 'ExportDefaultDeclaration') {
      exportSet.add('default');
      // Still traverse the exported declaration in case it contains dynamic import()/require()
    } else if (node.type === 'ExportAllDeclaration') {
      const importSource = getStaticStringValue(node.source);
      const exportedName = getExportedName(node.exported) || '*';
      exportSet.add(exportedName);
      if (importSource) {
        rawImports.push({
          importSource,
          kind: 'export-from',
          importedNames: ['*'],
        });
      }
      continue;
    } else if (node.type === 'ExportNamedDeclaration') {
      const importSource = getStaticStringValue(node.source);
      const reExportedNames = [];

      if (Array.isArray(node.specifiers)) {
        for (const spec of node.specifiers) {
          const exported = getExportedName(spec.exported);
          if (exported) exportSet.add(exported);
          if (importSource) {
            const local = getExportedName(spec.local);
            if (local) reExportedNames.push(local);
          }
        }
      }

      if (node.declaration) {
        const decl = node.declaration;
        if (decl.type === 'VariableDeclaration') {
          for (const declarator of decl.declarations || []) {
            collectPatternNames(declarator.id, exportSet);
          }
        } else if (decl.id?.name) {
          exportSet.add(decl.id.name);
        }
      }

      if (importSource) {
        rawImports.push({
          importSource,
          kind: 'export-from',
          importedNames: reExportedNames,
        });
      }
    } else if (node.type === 'CallExpression' && Array.isArray(node.arguments) && node.arguments.length >= 1) {
      const firstArg = getStaticStringValue(node.arguments[0]);
      if (firstArg) {
        if (node.callee?.type === 'Identifier' && node.callee.name === 'require') {
          rawImports.push({ importSource: firstArg, kind: 'require', importedNames: [] });
        } else if (node.callee?.type === 'Import') {
          rawImports.push({ importSource: firstArg, kind: 'dynamic-import', importedNames: [] });
        }
      }
    }

    // Push child AST nodes onto the stack
    for (const key of Object.keys(node)) {
      if (IGNORED_AST_KEYS.has(key)) continue;
      const value = node[key];
      if (Array.isArray(value)) {
        for (let i = value.length - 1; i >= 0; i -= 1) {
          const item = value[i];
          if (item && typeof item === 'object' && item.type) {
            stack.push(item);
          }
        }
      } else if (value && typeof value === 'object' && value.type) {
        stack.push(value);
      }
    }
  }

  return {
    imports: rawImports,
    exports: Array.from(exportSet).sort((a, b) => a.localeCompare(b)),
  };
};

/**
 * Checks whether an import specifier refers to a relative repository path
 * (as opposed to an external npm or Node built-in package).
 */
const isRelativeImport = (importSource) =>
  importSource === '.' ||
  importSource === '..' ||
  importSource.startsWith('./') ||
  importSource.startsWith('../');

/**
 * Resolves a relative import specifier against the set of scanned repository files.
 *
 * Resolution order:
 * 1. Exact path (e.g. "./styles.css", "./helper.js")
 * 2. Appending supported JS/TS extensions (e.g. "./helper" -> "src/helper.ts")
 * 3. Folder index files (e.g. "./components" -> "src/components/index.tsx")
 */
const resolveRelativeImport = (fromFilePath, importSource, knownFilePaths) => {
  // Remove query/hash suffixes (e.g. "./logo.png?url") before path resolution
  const cleanSpecifier = importSource.split(/[?#]/)[0];
  const fromDir = path.posix.dirname(fromFilePath);
  const joined = path.posix.join(fromDir === '.' ? '' : fromDir, cleanSpecifier);
  const normalizedTarget = path.posix.normalize(joined).replace(/^\/+/, '');

  // Prevent escaping above repository root
  if (!normalizedTarget || normalizedTarget === '..' || normalizedTarget.startsWith('../')) {
    return null;
  }

  // 1. Exact match
  if (knownFilePaths.has(normalizedTarget)) {
    return normalizedTarget;
  }

  // 2. Append supported extensions
  for (const ext of RESOLUTION_EXTENSIONS) {
    const withExt = `${normalizedTarget}${ext}`;
    if (knownFilePaths.has(withExt)) {
      return withExt;
    }
  }

  // 3. Index files inside directory
  for (const ext of RESOLUTION_EXTENSIONS) {
    const indexCandidate = `${normalizedTarget}/index${ext}`;
    if (knownFilePaths.has(indexCandidate)) {
      return indexCandidate;
    }
  }

  return null;
};

/**
 * Classifies an import specifier as internal, external, or unresolved.
 */
const classifyDependency = (fromFilePath, importSource, knownFilePaths) => {
  if (!isRelativeImport(importSource)) {
    return { dependencyType: 'external', targetPath: null };
  }

  const resolvedTarget = resolveRelativeImport(fromFilePath, importSource, knownFilePaths);
  if (resolvedTarget) {
    return { dependencyType: 'internal', targetPath: resolvedTarget };
  }

  return { dependencyType: 'unresolved', targetPath: null };
};

/**
 * Analyzes an extracted repository directory using scanService + @babel/parser.
 *
 * Returns file metadata, per-file imports/exports, deduplicated dependency edges,
 * parse errors, and calculated dependency statistics without executing any code.
 */
const analyzeRepositoryDirectory = async (rootDir, options = {}) => {
  const scanResult = await scanDirectory(rootDir, options);
  const resolvedRoot = path.resolve(rootDir);
  const baseDir = scanResult.rootWrapper
    ? path.join(resolvedRoot, scanResult.rootWrapper)
    : resolvedRoot;

  // Lookup set containing all non-ignored, non-sensitive repository file paths
  const knownFilePaths = new Set(scanResult.files.map((f) => f.path));

  const analyzedFiles = [];
  const dependencies = [];
  const parseErrors = [];

  // Track internal connectivity to compute isolatedFiles accurately
  const connectedInternalFiles = new Set();

  for (const file of scanResult.files) {
    // Defensive double-check so excluded/sensitive files are never read
    if (!file.isSupported || isIgnoredPath(file.path) || isSensitiveFile(file.path)) {
      analyzedFiles.push({
        ...file,
        parseStatus: 'skipped',
        parseError: null,
        imports: [],
        exports: [],
        importCount: 0,
        exportCount: 0,
      });
      continue;
    }

    const diskPath = path.join(baseDir, ...file.path.split('/'));
    let sourceCode;
    try {
      sourceCode = await fsp.readFile(diskPath, 'utf8');
    } catch (err) {
      const message = `Failed to read source file: ${err.message}`.slice(0, 500);
      parseErrors.push({ path: file.path, message });
      analyzedFiles.push({
        ...file,
        parseStatus: 'failed',
        parseError: message,
        imports: [],
        exports: [],
        importCount: 0,
        exportCount: 0,
      });
      continue;
    }

    let extracted;
    try {
      extracted = extractImportsAndExports(sourceCode, file.extension);
    } catch (err) {
      const message = String(err.message || 'Syntax parse error').slice(0, 500);
      parseErrors.push({ path: file.path, message });
      analyzedFiles.push({
        ...file,
        parseStatus: 'failed',
        parseError: message,
        imports: [],
        exports: [],
        importCount: 0,
        exportCount: 0,
      });
      continue;
    }

    // Deduplicate per (importSource, dependencyType) to match Dependency unique index
    const fileDepMap = new Map();
    for (const rawImport of extracted.imports) {
      const { dependencyType, targetPath } = classifyDependency(
        file.path,
        rawImport.importSource,
        knownFilePaths
      );

      const dedupeKey = `${dependencyType}::${rawImport.importSource}`;
      if (!fileDepMap.has(dedupeKey)) {
        fileDepMap.set(dedupeKey, {
          sourcePath: file.path,
          targetPath,
          importSource: rawImport.importSource,
          dependencyType,
          kind: rawImport.kind,
          importedNameSet: new Set(rawImport.importedNames || []),
        });
      } else {
        const existing = fileDepMap.get(dedupeKey);
        for (const name of rawImport.importedNames || []) {
          existing.importedNameSet.add(name);
        }
      }
    }

    const fileDependencies = Array.from(fileDepMap.values()).map((dep) => ({
      sourcePath: dep.sourcePath,
      targetPath: dep.targetPath,
      importSource: dep.importSource,
      dependencyType: dep.dependencyType,
      kind: dep.kind,
      importedNames: Array.from(dep.importedNameSet).sort((a, b) => a.localeCompare(b)),
    }));

    for (const dep of fileDependencies) {
      dependencies.push(dep);
      if (dep.dependencyType === 'internal' && dep.targetPath) {
        connectedInternalFiles.add(dep.sourcePath);
        connectedInternalFiles.add(dep.targetPath);
      }
    }

    analyzedFiles.push({
      ...file,
      parseStatus: 'parsed',
      parseError: null,
      imports: fileDependencies,
      exports: extracted.exports,
      importCount: fileDependencies.length,
      exportCount: extracted.exports.length,
    });
  }

  let internalDependencies = 0;
  let externalDependencies = 0;
  let unresolvedDependencies = 0;

  for (const dep of dependencies) {
    if (dep.dependencyType === 'internal') internalDependencies += 1;
    else if (dep.dependencyType === 'external') externalDependencies += 1;
    else unresolvedDependencies += 1;
  }

  const isolatedFiles = analyzedFiles.filter(
    (f) => f.isSupported && !connectedInternalFiles.has(f.path)
  ).length;

  return {
    rootWrapper: scanResult.rootWrapper,
    files: analyzedFiles,
    folders: scanResult.folders,
    dependencies,
    parseErrors,
    stats: {
      ...scanResult.stats,
      totalDependencies: dependencies.length,
      internalDependencies,
      externalDependencies,
      unresolvedDependencies,
      parseErrors: parseErrors.length,
      isolatedFiles,
    },
  };
};

module.exports = {
  analyzeRepositoryDirectory,
  extractImportsAndExports,
  resolveRelativeImport,
  classifyDependency,
};

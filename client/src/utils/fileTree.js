/**
 * Converts a flat array of RepositoryFile metadata objects (with normalized
 * POSIX `path` strings) into a nested folder/file tree sorted folders-first.
 */
export const buildFileTree = (files = []) => {
  const root = {
    type: 'folder',
    name: '',
    path: '',
    childrenMap: new Map(),
  };

  for (const file of files) {
    const cleanPath = String(file.path || '').replace(/^\/+|\/+$/g, '');
    if (!cleanPath) continue;

    const segments = cleanPath.split('/');
    let current = root;
    let runningPath = '';

    for (let i = 0; i < segments.length; i += 1) {
      const segment = segments[i];
      runningPath = runningPath ? `${runningPath}/${segment}` : segment;
      const isLeaf = i === segments.length - 1;

      if (isLeaf) {
        current.childrenMap.set(`file:${runningPath}`, {
          type: 'file',
          name: file.name || segment,
          path: cleanPath,
          file,
        });
      } else {
        const folderKey = `folder:${runningPath}`;
        if (!current.childrenMap.has(folderKey)) {
          current.childrenMap.set(folderKey, {
            type: 'folder',
            name: segment,
            path: runningPath,
            childrenMap: new Map(),
          });
        }
        current = current.childrenMap.get(folderKey);
      }
    }
  }

  const finalize = (node) => {
    const items = Array.from(node.childrenMap.values()).map((child) =>
      child.type === 'folder' ? finalize(child) : child
    );

    items.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'folder' ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });

    return {
      type: 'folder',
      name: node.name,
      path: node.path,
      children: items,
    };
  };

  return finalize(root).children;
};

/**
 * Collects all folder paths from a nested tree (for Expand All).
 */
export const collectFolderPaths = (nodes = []) => {
  const paths = [];
  const walk = (list) => {
    for (const node of list) {
      if (node.type === 'folder') {
        paths.push(node.path);
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return paths;
};

import { useMemo } from 'react';
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import DependencyNode from './DependencyNode';

// Defined outside component scope so React Flow keeps node instances stable across renders
const nodeTypes = {
  dependencyNode: DependencyNode,
};

const EDGE_COLORS = {
  internal: '#4f46e5',
  external: '#d97706',
  unresolved: '#e11d48',
};

const getFolderLabel = (filePath = '') => {
  const idx = filePath.lastIndexOf('/');
  return idx === -1 ? 'root' : filePath.slice(0, idx);
};

/**
 * Transforms real Dependency records from the backend into deduplicated
 * React Flow nodes and directed edges with a deterministic layered layout.
 */
const buildGraphElements = (dependencies) => {
  const nodeMap = new Map();
  const edgeMap = new Map();
  const incomingCounts = new Map();
  const outgoingCounts = new Map();

  const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);

  for (const dep of dependencies) {
    const source = dep.sourceFile;
    if (!source?._id) continue;

    const sourceId = `file:${source._id}`;
    if (!nodeMap.has(sourceId)) {
      nodeMap.set(sourceId, {
        id: sourceId,
        nodeKind: 'internal',
        fileId: source._id,
        label: source.name || source.path,
        subtitle: getFolderLabel(source.path),
        fullPath: source.path,
        extension: source.extension || '',
        language: source.language || '',
      });
    }

    let targetId = null;
    if (dep.dependencyType === 'internal' && dep.targetFile?._id) {
      targetId = `file:${dep.targetFile._id}`;
      if (!nodeMap.has(targetId)) {
        nodeMap.set(targetId, {
          id: targetId,
          nodeKind: 'internal',
          fileId: dep.targetFile._id,
          label: dep.targetFile.name || dep.targetFile.path,
          subtitle: getFolderLabel(dep.targetFile.path),
          fullPath: dep.targetFile.path,
          extension: dep.targetFile.extension || '',
          language: dep.targetFile.language || '',
        });
      }
    } else if (dep.dependencyType === 'external') {
      targetId = `ext:${dep.importSource}`;
      if (!nodeMap.has(targetId)) {
        nodeMap.set(targetId, {
          id: targetId,
          nodeKind: 'external',
          fileId: null,
          label: dep.importSource,
          subtitle: 'external package',
          fullPath: dep.importSource,
        });
      }
    } else {
      targetId = `unres:${dep.importSource}`;
      if (!nodeMap.has(targetId)) {
        nodeMap.set(targetId, {
          id: targetId,
          nodeKind: 'unresolved',
          fileId: null,
          label: dep.importSource,
          subtitle: 'unresolved import',
          fullPath: dep.importSource,
        });
      }
    }

    const edgeId = `${sourceId}->${targetId}::${dep.dependencyType}`;
    if (!edgeMap.has(edgeId)) {
      edgeMap.set(edgeId, {
        id: edgeId,
        source: sourceId,
        target: targetId,
        dependencyType: dep.dependencyType,
        kind: dep.kind || 'import',
        importSource: dep.importSource,
        importedNames: dep.importedNames || [],
      });
      bump(outgoingCounts, sourceId);
      bump(incomingCounts, targetId);
    }
  }

  // Deterministic grid/column layout so nodes don't overlap on load:
  // Internal files split cleanly across columns based on count; externals & unresolved on right.
  const internalNodes = [];
  const externalNodes = [];
  const unresolvedNodes = [];

  for (const node of nodeMap.values()) {
    if (node.nodeKind === 'internal') internalNodes.push(node);
    else if (node.nodeKind === 'external') externalNodes.push(node);
    else unresolvedNodes.push(node);
  }

  // Order internal files: sources with more outgoing imports further left
  internalNodes.sort((a, b) => {
    const scoreA = (outgoingCounts.get(a.id) || 0) - (incomingCounts.get(a.id) || 0);
    const scoreB = (outgoingCounts.get(b.id) || 0) - (incomingCounts.get(b.id) || 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.fullPath.localeCompare(b.fullPath);
  });
  externalNodes.sort((a, b) => a.label.localeCompare(b.label));
  unresolvedNodes.sort((a, b) => a.label.localeCompare(b.label));

  const internalCols = internalNodes.length > 10 ? 3 : internalNodes.length > 4 ? 2 : 1;
  const xGap = 275;
  const yGap = 86;

  const positionedNodes = [];

  internalNodes.forEach((node, index) => {
    const col = index % internalCols;
    const row = Math.floor(index / internalCols);
    positionedNodes.push({
      id: node.id,
      type: 'dependencyNode',
      position: { x: col * xGap, y: row * yGap },
      data: node,
    });
  });

  const externalColX = internalCols * xGap + 90;
  externalNodes.forEach((node, index) => {
    positionedNodes.push({
      id: node.id,
      type: 'dependencyNode',
      position: { x: externalColX, y: index * yGap },
      data: node,
    });
  });

  const unresolvedStartY =
    externalNodes.length > 0 ? externalNodes.length * yGap + 60 : 0;
  unresolvedNodes.forEach((node, index) => {
    positionedNodes.push({
      id: node.id,
      type: 'dependencyNode',
      position: { x: externalColX, y: unresolvedStartY + index * yGap },
      data: node,
    });
  });

  return {
    baseNodes: positionedNodes,
    baseEdges: Array.from(edgeMap.values()),
  };
};

export default function DependencyGraphView({
  dependencies,
  selectedNodeId,
  onSelectNode,
}) {
  const { baseNodes, baseEdges } = useMemo(
    () => buildGraphElements(dependencies),
    [dependencies]
  );

  // Highlight selected node and its direct incoming/outgoing neighbors
  const { nodes, edges } = useMemo(() => {
    const connectedNodeIds = new Set();
    const connectedEdgeIds = new Set();

    if (selectedNodeId) {
      connectedNodeIds.add(selectedNodeId);
      for (const edge of baseEdges) {
        if (edge.source === selectedNodeId || edge.target === selectedNodeId) {
          connectedEdgeIds.add(edge.id);
          connectedNodeIds.add(edge.source);
          connectedNodeIds.add(edge.target);
        }
      }
    }

    const styledNodes = baseNodes.map((node) => ({
      ...node,
      data: {
        ...node.data,
        isSelected: selectedNodeId === node.id,
        isConnected: Boolean(selectedNodeId) && selectedNodeId !== node.id && connectedNodeIds.has(node.id),
        isDimmed: Boolean(selectedNodeId) && !connectedNodeIds.has(node.id),
      },
    }));

    const styledEdges = baseEdges.map((edge) => {
      const color = EDGE_COLORS[edge.dependencyType] || EDGE_COLORS.unresolved;
      const isHighlighted = !selectedNodeId || connectedEdgeIds.has(edge.id);
      const isFocused = Boolean(selectedNodeId) && connectedEdgeIds.has(edge.id);
      const label =
        edge.dependencyType === 'external'
          ? 'pkg'
          : edge.dependencyType === 'unresolved'
          ? 'unresolved'
          : edge.importedNames?.length
          ? `${edge.importedNames.length}`
          : undefined;

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: 'smoothstep',
        animated: isFocused && edge.dependencyType === 'internal',
        label: isFocused || edge.dependencyType !== 'internal' ? label : undefined,
        labelStyle: { fontSize: 10, fill: color, fontWeight: 600 },
        labelBgStyle: { fill: '#ffffff', fillOpacity: 0.9 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color,
          width: 15,
          height: 15,
        },
        style: {
          stroke: color,
          strokeWidth: isFocused ? 2.4 : 1.5,
          strokeDasharray:
            edge.dependencyType === 'external'
              ? '6 4'
              : edge.dependencyType === 'unresolved'
              ? '2 4'
              : undefined,
          opacity: isHighlighted ? 1 : 0.16,
        },
      };
    });

    return { nodes: styledNodes, edges: styledEdges };
  }, [baseNodes, baseEdges, selectedNodeId]);

  return (
    <div className="h-[560px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-sm">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.2}
        maxZoom={1.8}
        onNodeClick={(_event, node) => onSelectNode(node)}
        onPaneClick={() => onSelectNode(null)}
        nodesDraggable
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#cbd5e1" gap={18} size={1} />
        <Controls />
        <MiniMap
          nodeColor={(node) => {
            if (node.data?.nodeKind === 'external') return '#f59e0b';
            if (node.data?.nodeKind === 'unresolved') return '#f43f5e';
            return '#4f46e5';
          }}
          maskColor="rgba(15, 23, 42, 0.08)"
        />
      </ReactFlow>
    </div>
  );
}

import { Handle, Position } from '@xyflow/react';
import { FileCode2, Package, Unlink2 } from 'lucide-react';

const NODE_STYLES = {
  internal: {
    base: 'border-indigo-300 bg-white text-slate-900',
    selected: 'border-brand-600 bg-brand-50 ring-2 ring-brand-500/30',
    connected: 'border-brand-400 bg-indigo-50/40',
    icon: FileCode2,
    iconClass: 'text-brand-600',
  },
  external: {
    base: 'border-amber-300 bg-amber-50 text-amber-900',
    selected: 'border-amber-500 bg-amber-100 ring-2 ring-amber-400/40',
    connected: 'border-amber-400 bg-amber-100/70',
    icon: Package,
    iconClass: 'text-amber-600',
  },
  unresolved: {
    base: 'border-dashed border-rose-400 bg-rose-50 text-rose-900',
    selected: 'border-solid border-rose-600 bg-rose-100 ring-2 ring-rose-400/40',
    connected: 'border-solid border-rose-500 bg-rose-100/70',
    icon: Unlink2,
    iconClass: 'text-rose-600',
  },
};

export default function DependencyNode({ data }) {
  const variant = NODE_STYLES[data.nodeKind] || NODE_STYLES.internal;
  const Icon = variant.icon;

  const stateClass = data.isSelected
    ? variant.selected
    : data.isConnected
    ? variant.connected
    : variant.base;

  return (
    <div
      className={`min-w-[170px] max-w-[220px] rounded-lg border px-3 py-2 shadow-sm transition-opacity duration-150 ${stateClass} ${
        data.isDimmed ? 'opacity-25' : 'opacity-100'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-white !bg-slate-400"
      />

      <div className="flex items-start gap-2">
        <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${variant.iconClass}`} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold leading-tight">{data.label}</p>
          {data.subtitle && (
            <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">{data.subtitle}</p>
          )}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-white !bg-slate-400"
      />
    </div>
  );
}

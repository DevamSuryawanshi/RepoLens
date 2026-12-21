import { AlertCircle, CheckCircle2, Clock, Loader2 } from 'lucide-react';

const STATUS_STYLES = {
  pending: {
    label: 'Pending',
    className: 'bg-slate-100 text-slate-700 ring-slate-200',
    icon: Clock,
    spin: false,
  },
  analyzing: {
    label: 'Analyzing',
    className: 'bg-amber-50 text-amber-700 ring-amber-200',
    icon: Loader2,
    spin: true,
  },
  completed: {
    label: 'Completed',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    icon: CheckCircle2,
    spin: false,
  },
  failed: {
    label: 'Failed',
    className: 'bg-rose-50 text-rose-700 ring-rose-200',
    icon: AlertCircle,
    spin: false,
  },
};

export default function RepoStatusBadge({ status = 'pending' }) {
  const config = STATUS_STYLES[status] || STATUS_STYLES.pending;
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${config.className}`}
    >
      <Icon className={`h-3.5 w-3.5 ${config.spin ? 'animate-spin' : ''}`} />
      {config.label}
    </span>
  );
}

import type { LucideIcon } from 'lucide-react';
import type { BadgeVariant } from '../ui/Badge.tsx';
import { Badge } from '../ui/Badge.tsx';
import { Card } from '../ui/Card.tsx';

export interface MetricCardProps {
  readonly label: string;
  readonly value: string;
  readonly valueTone?: 'default' | 'warning';
  readonly tooltip?: string;
  readonly detail?: string;
  readonly statusLabel?: string;
  readonly statusVariant?: BadgeVariant;
  readonly caption: string;
  readonly icon: LucideIcon;
  readonly iconTone?: 'blue' | 'emerald' | 'amber' | 'red' | 'slate';
}

const ICON_TONE_CLASSES: Record<
  NonNullable<MetricCardProps['iconTone']>,
  string
> = {
  blue: 'bg-blue-50 text-blue-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-600',
  slate: 'bg-slate-100 text-slate-600',
};

/** Reusable KPI card for key financial metrics and status summaries. */
export function MetricCard({
  label,
  value,
  valueTone = 'default',
  tooltip,
  detail,
  statusLabel,
  statusVariant = 'neutral',
  caption,
  icon: Icon,
  iconTone = 'blue',
}: MetricCardProps) {
  const valueClassName =
    valueTone === 'warning'
      ? 'mt-2 text-lg leading-snug font-semibold tracking-tight text-amber-800'
      : 'mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums';

  return (
    <Card className="flex h-full flex-col justify-between p-5" title={tooltip}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            {label}
          </p>
          <p className={valueClassName}>{value}</p>
          {detail && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-amber-800">
              {detail}
            </p>
          )}
        </div>

        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ICON_TONE_CLASSES[iconTone]}`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <p className="text-xs text-slate-500">{caption}</p>
        {statusLabel && <Badge variant={statusVariant}>{statusLabel}</Badge>}
      </div>
    </Card>
  );
}

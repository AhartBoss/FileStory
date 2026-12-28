import type { ReactNode } from 'react';

export type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'positive'
  | 'warning'
  | 'negative';

export interface BadgeProps {
  readonly variant?: BadgeVariant;
  readonly children: ReactNode;
  readonly className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-100 text-slate-600 ring-slate-200',
  primary: 'bg-blue-50 text-blue-700 ring-blue-200',
  positive: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200',
  negative: 'bg-red-50 text-red-700 ring-red-200',
};

/** Compact status pill for financial indicators and data-quality tags. */
export function Badge({
  variant = 'neutral',
  children,
  className = '',
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${VARIANT_CLASSES[variant]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}

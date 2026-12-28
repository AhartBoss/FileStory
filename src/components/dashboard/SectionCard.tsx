import type { ReactNode } from 'react';
import { Card } from '../ui/Card.tsx';

export interface SectionCardProps {
  readonly title: string;
  readonly description?: string;
  readonly action?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

/** Standard titled card container for dashboard narratives, charts, and tables. */
export function SectionCard({
  title,
  description,
  action,
  children,
  className = '',
}: SectionCardProps) {
  return (
    <Card className={`flex flex-col ${className}`.trim()}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              {description}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      <div className="flex-1 p-5 sm:p-6">{children}</div>
    </Card>
  );
}

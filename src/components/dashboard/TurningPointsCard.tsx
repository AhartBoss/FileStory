import {
  AlertTriangle,
  CalendarX2,
  FilePenLine,
  TrendingUp,
} from 'lucide-react';
import type { StoryClaim, StorySection } from '../../storytelling/types.ts';
import type { BadgeVariant } from '../ui/Badge.tsx';
import { Badge } from '../ui/Badge.tsx';
import { SectionCard } from './SectionCard.tsx';

export interface TurningPointsCardProps {
  readonly section: StorySection;
}

type TurningPointCategory =
  | 'financial_event'
  | 'revised_filing'
  | 'missing_data'
  | 'reporting_anomaly';

function classifyTurningPoint(claim: StoryClaim): TurningPointCategory {
  if (claim.evidence.issueCodes.includes('SUSPECTED_UNIT_MISMATCH')) {
    return 'reporting_anomaly';
  }
  if (claim.evidence.issueCodes.includes('MISSING_FINANCIAL_YEAR')) {
    return 'missing_data';
  }
  if (claim.evidence.issueCodes.includes('MULTIPLE_ACCOUNTS_FOR_FY')) {
    return 'revised_filing';
  }
  return 'financial_event';
}

const CATEGORY_META: Record<
  TurningPointCategory,
  {
    readonly label: string;
    readonly badgeVariant: BadgeVariant;
    readonly icon: typeof TrendingUp;
    readonly iconBg: string;
  }
> = {
  financial_event: {
    label: 'Financial Event',
    badgeVariant: 'positive',
    icon: TrendingUp,
    iconBg: 'bg-emerald-50 text-emerald-600',
  },
  revised_filing: {
    label: 'Revised Filing',
    badgeVariant: 'primary',
    icon: FilePenLine,
    iconBg: 'bg-blue-50 text-blue-600',
  },
  missing_data: {
    label: 'Missing Data',
    badgeVariant: 'neutral',
    icon: CalendarX2,
    iconBg: 'bg-slate-100 text-slate-600',
  },
  reporting_anomaly: {
    label: 'Reporting Anomaly',
    badgeVariant: 'warning',
    icon: AlertTriangle,
    iconBg: 'bg-amber-50 text-amber-600',
  },
};

/** Timeline-style turning points list distinguishing financial events from data issues. */
export function TurningPointsCard({ section }: TurningPointsCardProps) {
  return (
    <SectionCard
      title={section.title}
      description={section.summary}
      action={<Badge variant="neutral">{section.claims.length} items</Badge>}
    >
      {section.claims.length === 0 ? (
        <p className="text-sm text-slate-500">
          No major turning points were detected in the available records.
        </p>
      ) : (
        <ol className="space-y-3">
          {section.claims.map((claim) => {
            const category = classifyTurningPoint(claim);
            const meta = CATEGORY_META[category];
            const Icon = meta.icon;

            return (
              <li
                key={claim.id}
                className={`flex items-start gap-3 rounded-lg border p-3.5 ${
                  category === 'reporting_anomaly'
                    ? 'border-amber-200 bg-amber-50/40'
                    : category === 'missing_data'
                      ? 'border-dashed border-slate-300 bg-slate-50/70'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.iconBg}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {claim.headline}
                    </h3>
                    <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                  </div>

                  <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
                    {claim.text}
                  </p>

                  {(claim.evidence.financialYears.length > 0 ||
                    claim.evidence.filingIds.length > 0) && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {claim.evidence.financialYears.map((fy) => (
                        <span
                          key={fy}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600"
                        >
                          FY {fy}
                        </span>
                      ))}
                      {claim.evidence.filingIds.map((filingId) => (
                        <span
                          key={filingId}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600"
                        >
                          {filingId}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </SectionCard>
  );
}

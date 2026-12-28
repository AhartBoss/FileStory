import {
  AlertTriangle,
  CalendarX2,
  CopyCheck,
  FilePenLine,
  FileWarning,
  Info,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import type { FinancialMetricsResult } from '../../data/metrics.ts';
import type { DataIssue, DataIssueCode } from '../../data/types.ts';
import type { StoryClaim, StorySection } from '../../storytelling/types.ts';
import type { BadgeVariant } from '../ui/Badge.tsx';
import { Badge } from '../ui/Badge.tsx';
import { SectionCard } from './SectionCard.tsx';

export interface DataQualityCardProps {
  readonly section: StorySection;
  readonly metrics: FinancialMetricsResult;
  readonly filingLevelIssues: readonly DataIssue[];
}

interface QualityCategoryMeta {
  readonly label: string;
  readonly badgeVariant: BadgeVariant;
  readonly icon: typeof AlertTriangle;
  readonly iconBg: string;
  readonly rowClass: string;
}

function getClaimCategoryMeta(claim: StoryClaim): QualityCategoryMeta {
  const codes = claim.evidence.issueCodes;

  if (codes.includes('SUSPECTED_UNIT_MISMATCH')) {
    return {
      label: 'Reporting Anomaly',
      badgeVariant: 'warning',
      icon: AlertTriangle,
      iconBg: 'bg-amber-50 text-amber-600',
      rowClass: 'border-amber-200 bg-amber-50/40',
    };
  }
  if (codes.includes('MISSING_FINANCIAL_YEAR')) {
    return {
      label: 'Missing Data',
      badgeVariant: 'neutral',
      icon: CalendarX2,
      iconBg: 'bg-slate-100 text-slate-600',
      rowClass: 'border-dashed border-slate-300 bg-slate-50/70',
    };
  }
  if (codes.includes('MULTIPLE_ACCOUNTS_FOR_FY')) {
    return {
      label: claim.id.startsWith('dq-ambiguous-') ? 'Unresolved Conflict' : 'Revised Filing',
      badgeVariant: claim.id.startsWith('dq-ambiguous-') ? 'negative' : 'primary',
      icon: FilePenLine,
      iconBg: claim.id.startsWith('dq-ambiguous-')
        ? 'bg-red-50 text-red-600'
        : 'bg-blue-50 text-blue-600',
      rowClass: 'border-slate-200 bg-white',
    };
  }
  if (codes.includes('DUPLICATE_FILING_ID')) {
    return {
      label: 'Duplicate Record',
      badgeVariant: 'neutral',
      icon: CopyCheck,
      iconBg: 'bg-slate-100 text-slate-600',
      rowClass: 'border-slate-200 bg-white',
    };
  }
  if (codes.includes('MIXED_UNIT_REPORTING')) {
    return {
      label: 'Unit Normalization',
      badgeVariant: 'warning',
      icon: Scale,
      iconBg: 'bg-amber-50 text-amber-600',
      rowClass: 'border-amber-100 bg-white',
    };
  }
  return {
    label: 'Evidence Scope',
    badgeVariant: 'neutral',
    icon: Info,
    iconBg: 'bg-slate-100 text-slate-600',
    rowClass: 'border-slate-200 bg-slate-50/60',
  };
}

const ISSUE_CODE_LABELS: Partial<Record<DataIssueCode, string>> = {
  NON_ISO_DATE_FORMAT: 'Non-ISO Date Format',
  INVALID_DATE: 'Invalid Date',
  OUT_OF_ORDER_DATE: 'Out-of-Order Date',
  LOAN_REPAID_BEFORE_REGISTERED: 'Loan Repayment Chronology',
  DUPLICATE_FILING_ID: 'Duplicate Filing ID',
  MIXED_UNIT_REPORTING: 'Mixed Unit Reporting',
  MISSING_FINANCIAL_YEAR: 'Missing Financial Year',
  MULTIPLE_ACCOUNTS_FOR_FY: 'Multiple Accounts for FY',
  SUSPECTED_UNIT_MISMATCH: 'Suspected Unit Mismatch',
};

function getSeverityBadgeVariant(severity: DataIssue['severity']): BadgeVariant {
  if (severity === 'error') return 'negative';
  if (severity === 'warning') return 'warning';
  return 'primary';
}

/**
 * Renders the story's Data Quality & Cautions section alongside a separate
 * Filing-Level Warnings subsection drawn directly from `NormalizedDataset.issues`.
 */
export function DataQualityCard({
  section,
  metrics,
  filingLevelIssues,
}: DataQualityCardProps) {
  const revisedCount = metrics.years.filter((year) => year.status === 'revised').length;
  const totalFlags =
    metrics.summary.missingYears.length +
    metrics.summary.flaggedYears.length +
    metrics.summary.ambiguousYears.length +
    filingLevelIssues.length;

  return (
    <SectionCard
      title={section.title}
      description={section.summary}
      action={
        <Badge variant={totalFlags > 0 ? 'warning' : 'positive'}>
          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
          {totalFlags} {totalFlags === 1 ? 'flag' : 'flags'}
        </Badge>
      }
    >
      <div className="space-y-6">
        {/* Summary counts */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
              Missing FYs
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
              {metrics.summary.missingYears.length}
            </p>
          </div>
          <div className="rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2.5">
            <p className="text-[11px] font-medium tracking-wide text-blue-700 uppercase">
              Revised Filings
            </p>
            <p className="mt-1 text-lg font-semibold text-blue-900 tabular-nums">
              {revisedCount}
            </p>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2.5">
            <p className="text-[11px] font-medium tracking-wide text-amber-800 uppercase">
              Reporting Anomalies
            </p>
            <p className="mt-1 text-lg font-semibold text-amber-900 tabular-nums">
              {metrics.summary.flaggedYears.length}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
              Filing Warnings
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
              {filingLevelIssues.length}
            </p>
          </div>
        </div>

        {/* Accounts / FY-level story data quality claims */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Financial Statement Checks
          </h3>
          <ul className="space-y-2.5">
            {section.claims.map((claim) => {
              const meta = getClaimCategoryMeta(claim);
              const Icon = meta.icon;

              return (
                <li
                  key={claim.id}
                  className={`flex items-start gap-3 rounded-lg border p-3.5 ${meta.rowClass}`}
                >
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${meta.iconBg}`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">{claim.headline}</p>
                      <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{claim.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Separate Filing-level warnings subsection sourced from NormalizedDataset.issues */}
        <div className="space-y-3 border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileWarning className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                Filing-Level Warnings
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              From normalized filing audit checks
            </span>
          </div>

          {filingLevelIssues.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
              No additional filing-level warnings detected outside FY Accounts checks.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {filingLevelIssues.map((issue, idx) => {
                const isAnomaly = issue.kind === 'potential_anomaly';
                const label = ISSUE_CODE_LABELS[issue.code] ?? issue.code;

                return (
                  <li
                    key={`${issue.code}-${issue.affectedFilingIds.join('-')}-${idx}`}
                    className={`rounded-lg border p-3.5 ${
                      isAnomaly
                        ? 'border-amber-200 bg-amber-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-slate-900">{label}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                          {issue.code}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={isAnomaly ? 'warning' : 'neutral'}>
                          {isAnomaly ? 'Potential Anomaly' : 'Confirmed Issue'}
                        </Badge>
                        <Badge variant={getSeverityBadgeVariant(issue.severity)}>
                          {issue.severity}
                        </Badge>
                      </div>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {issue.message}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      {issue.affectedFilingIds.length > 0 && (
                        <span className="inline-flex flex-wrap items-center gap-1">
                          Filings:
                          {issue.affectedFilingIds.map((id) => (
                            <span
                              key={id}
                              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700"
                            >
                              {id}
                            </span>
                          ))}
                        </span>
                      )}
                      {issue.affectedSourceIndices.length > 0 && (
                        <span className="font-mono text-slate-400">
                          sourceIndex: [{issue.affectedSourceIndices.join(', ')}]
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </SectionCard>
  );
}

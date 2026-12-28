import { AlertTriangle, CheckCircle2, Info, Sparkles } from 'lucide-react';
import type { ClaimKind, FinancialStory, StoryTone } from '../../storytelling/types.ts';
import type { BadgeVariant } from '../ui/Badge.tsx';
import { Badge } from '../ui/Badge.tsx';
import { SectionCard } from './SectionCard.tsx';

export interface ExecutiveSummaryCardProps {
  readonly story: FinancialStory;
}

const TONE_META: Record<
  StoryTone,
  { readonly label: string; readonly variant: BadgeVariant }
> = {
  positive: { label: 'Positive Trend', variant: 'positive' },
  mixed: { label: 'Mixed Signals', variant: 'primary' },
  negative: { label: 'Weak Trend', variant: 'negative' },
  cautious: { label: 'Cautious Reading', variant: 'warning' },
  insufficient_data: { label: 'Insufficient Data', variant: 'neutral' },
};

const CLAIM_META: Record<
  ClaimKind,
  {
    readonly label: string;
    readonly variant: BadgeVariant;
    readonly containerClass: string;
    readonly icon: typeof CheckCircle2;
    readonly iconClass: string;
  }
> = {
  fact: {
    label: 'Fact',
    variant: 'positive',
    containerClass: 'border-slate-200 bg-white',
    icon: CheckCircle2,
    iconClass: 'text-emerald-600',
  },
  interpretation: {
    label: 'Reading',
    variant: 'primary',
    containerClass: 'border-blue-100 bg-blue-50/40',
    icon: Sparkles,
    iconClass: 'text-blue-600',
  },
  caveat: {
    label: 'Caveat',
    variant: 'warning',
    containerClass: 'border-amber-200 bg-amber-50/60',
    icon: AlertTriangle,
    iconClass: 'text-amber-600',
  },
};

/** Displays the deterministic, evidence-backed Executive Summary and scope limitations. */
export function ExecutiveSummaryCard({ story }: ExecutiveSummaryCardProps) {
  const toneMeta = TONE_META[story.overallTone];

  return (
    <SectionCard
      title={story.executiveSummary.title}
      description={story.executiveSummary.summary}
      action={<Badge variant={toneMeta.variant}>{toneMeta.label}</Badge>}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {story.executiveSummary.claims.map((claim) => {
            const meta = CLAIM_META[claim.kind];
            const Icon = meta.icon;
            const isCaveat = claim.kind === 'caveat';

            return (
              <div
                key={claim.id}
                className={`rounded-lg border p-4 ${meta.containerClass} ${
                  isCaveat ? 'md:col-span-2' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 shrink-0 ${meta.iconClass}`} aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      {claim.headline}
                    </h3>
                  </div>
                  <Badge variant={meta.variant}>{meta.label}</Badge>
                </div>

                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {claim.text}
                </p>

                {claim.evidence.filingIds.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-400">
                      Evidence filings:
                    </span>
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
            );
          })}
        </div>

        {/* Scope & source disclosure */}
        <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <div className="space-y-1">
            <p>{story.unavailableMetricsNotice}</p>
            <p className="text-slate-500">
              Dataset note: {story.sourceNote}
            </p>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

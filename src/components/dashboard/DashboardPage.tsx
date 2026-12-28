import type { LucideIcon } from 'lucide-react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Loader2,
  Percent,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { lazy, Suspense } from 'react';
import type { DashboardData, DashboardDataResult, DashboardLoadError } from '../../data/dashboardData.ts';
import type { DatasetSource } from '../../data/uploadParser.ts';
import type { StorySection } from '../../storytelling/types.ts';
import type { NavItemId } from '../layout/navigation.ts';
import { Badge } from '../ui/Badge.tsx';
import { CompanyTimelineView } from './CompanyTimelineView.tsx';
import { DataQualityCard } from './DataQualityCard.tsx';
import { ExecutiveSummaryCard } from './ExecutiveSummaryCard.tsx';
import { FilingExplorerView } from './FilingExplorerView.tsx';
import type { KpiIconId } from './kpiViewModels.ts';
import { buildKpiViewModels } from './kpiViewModels.ts';
import { MetricCard } from './MetricCard.tsx';
import { SectionCard } from './SectionCard.tsx';
import { TurningPointsCard } from './TurningPointsCard.tsx';

const RevenueChartCard = lazy(() =>
  import('./RevenueChartCard.tsx').then((module) => ({
    default: module.RevenueChartCard,
  })),
);

const ProfitabilityChartCard = lazy(() =>
  import('./ProfitabilityChartCard.tsx').then((module) => ({
    default: module.ProfitabilityChartCard,
  })),
);

function ChartLoadingCard({ title }: { readonly title: string }) {
  return (
    <SectionCard title={title} description="Loading interactive chart…">
      <div
        role="status"
        aria-live="polite"
        className="flex h-64 w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-600 sm:h-72"
      >
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
        <span className="mt-2">Preparing {title.toLowerCase()}…</span>
      </div>
    </SectionCard>
  );
}

export interface DashboardPageProps {
  readonly activeSection: NavItemId;
  readonly dashboardResult: DashboardDataResult;
  readonly activeSource: DatasetSource;
  readonly datasetRevision: number;
}

const KPI_ICONS: Record<KpiIconId, LucideIcon> = {
  revenue: Wallet,
  profit: TrendingUp,
  loss: TrendingDown,
  margin: Percent,
  growth: ArrowUpRight,
  warning: AlertTriangle,
};

function ErrorStateView({ error }: { readonly error: DashboardLoadError }) {
  return (
    <SectionCard
      title="Unable to Load Financial Dataset"
      description="Validation prevented the dashboard from computing metrics on invalid input."
      action={<Badge variant="negative">Load Error</Badge>}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p>{error.message}</p>
        </div>

        {error.validationErrors.length > 0 && (
          <ul className="space-y-2">
            {error.validationErrors.map((err, index) => (
              <li
                key={`${err.path}-${err.code}-${index}`}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700"
              >
                <span className="font-mono font-semibold text-slate-900">{err.path}</span>
                <span className="mx-1.5 text-slate-500">·</span>
                <span>{err.message}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  );
}

function StoryClaimsSectionCard({ section }: { readonly section: StorySection }) {
  return (
    <SectionCard title={section.title} description={section.summary}>
      {section.claims.length === 0 ? (
        <p className="text-sm text-slate-600">No narrative observations available.</p>
      ) : (
        <ul className="space-y-3">
          {section.claims.map((claim) => (
            <li
              key={claim.id}
              className={`rounded-lg border p-3.5 ${
                claim.kind === 'caveat'
                  ? 'border-amber-200 bg-amber-50/50'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{claim.headline}</h3>
                <Badge
                  variant={
                    claim.kind === 'caveat'
                      ? 'warning'
                      : claim.kind === 'interpretation'
                        ? 'primary'
                        : 'positive'
                  }
                >
                  {claim.kind === 'caveat'
                    ? 'Caveat'
                    : claim.kind === 'interpretation'
                      ? 'Reading'
                      : 'Fact'}
                </Badge>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                {claim.text}
              </p>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function OverviewContent({
  data,
  activeSource,
}: {
  readonly data: DashboardData;
  readonly activeSource: DatasetSource;
}) {
  const kpiCards = buildKpiViewModels(data);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Dashboard Overview
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {data.metrics.summary.reportedYears} of {data.metrics.summary.totalYears}{' '}
            financial years reported ({data.story.periodRange ?? 'period unavailable'})
            {data.metrics.summary.missingYears.length > 0
              ? ` · ${data.metrics.summary.missingYears.length} missing`
              : ''}
            {data.metrics.summary.flaggedYears.length > 0
              ? ` · ${data.metrics.summary.flaggedYears.length} flagged`
              : ''}
          </p>
        </div>
        <Badge variant={activeSource.kind === 'uploaded' ? 'positive' : 'primary'}>
          {activeSource.kind === 'uploaded' ? 'Uploaded Dataset' : 'Sample Dataset'}
        </Badge>
      </div>

      {/* Four KPI cards */}
      <section
        aria-label="Key financial metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {kpiCards.map((metric) => (
          <MetricCard
            key={metric.id}
            label={metric.label}
            value={metric.value}
            valueTone={metric.valueTone}
            tooltip={metric.tooltip}
            detail={metric.detail}
            statusLabel={metric.statusLabel}
            statusVariant={metric.statusVariant}
            caption={metric.caption}
            icon={KPI_ICONS[metric.iconId]}
            iconTone={metric.iconTone}
          />
        ))}
      </section>

      {/* Executive Summary */}
      <ExecutiveSummaryCard story={data.story} />

      {/* Revenue and Profitability Recharts visualizations (lazy-loaded) */}
      <section
        aria-label="Financial performance charts"
        className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      >
        <Suspense fallback={<ChartLoadingCard title="Revenue Trend" />}>
          <RevenueChartCard
            metrics={data.metrics}
            timeline={data.normalized.accountsTimeline}
          />
        </Suspense>
        <Suspense fallback={<ChartLoadingCard title="Profitability Trend" />}>
          <ProfitabilityChartCard
            metrics={data.metrics}
            timeline={data.normalized.accountsTimeline}
          />
        </Suspense>
      </section>

      {/* Turning points & Data quality (including filing-level warnings) */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <TurningPointsCard section={data.story.turningPoints} />
        <DataQualityCard
          section={data.story.dataQualityAndCautions}
          metrics={data.metrics}
          filingLevelIssues={data.filingLevelIssues}
        />
      </section>
    </div>
  );
}

/** Primary dashboard view wired to all five FileStory sections. */
export function DashboardPage({
  activeSection,
  dashboardResult,
  activeSource,
  datasetRevision,
}: DashboardPageProps) {
  if (!dashboardResult.ok) {
    return <ErrorStateView error={dashboardResult.error} />;
  }

  const { data } = dashboardResult;

  switch (activeSection) {
    case 'overview':
      return <OverviewContent data={data} activeSource={activeSource} />;

    case 'financial-performance':
      return (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                Financial Performance
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Normalized annual revenue, profitability, and year-over-year narrative in ₹
                lakhs ({data.story.periodRange ?? 'period unavailable'}).
              </p>
            </div>
            <Badge variant="primary">₹ lakhs</Badge>
          </div>

          <section
            aria-label="Financial performance charts"
            className="grid grid-cols-1 gap-6 lg:grid-cols-2"
          >
            <Suspense fallback={<ChartLoadingCard title="Revenue Trend" />}>
              <RevenueChartCard
                metrics={data.metrics}
                timeline={data.normalized.accountsTimeline}
              />
            </Suspense>
            <Suspense fallback={<ChartLoadingCard title="Profitability Trend" />}>
              <ProfitabilityChartCard
                metrics={data.metrics}
                timeline={data.normalized.accountsTimeline}
              />
            </Suspense>
          </section>

          <section
            aria-label="Revenue and profitability narratives"
            className="grid grid-cols-1 gap-6 lg:grid-cols-2"
          >
            <StoryClaimsSectionCard section={data.story.revenueStory} />
            <StoryClaimsSectionCard section={data.story.profitabilityStory} />
          </section>
        </div>
      );

    case 'company-timeline':
      return <CompanyTimelineView key={datasetRevision} normalized={data.normalized} />;

    case 'data-quality':
      return (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                Data Quality
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Confirmed data issues, potential anomalies, revisions, and filing-level
                audit warnings.
              </p>
            </div>
            <Badge variant="warning">Audit View</Badge>
          </div>

          <DataQualityCard
            section={data.story.dataQualityAndCautions}
            metrics={data.metrics}
            filingLevelIssues={data.filingLevelIssues}
          />
        </div>
      );

    case 'filing-explorer':
      return <FilingExplorerView key={datasetRevision} normalized={data.normalized} />;
  }
}

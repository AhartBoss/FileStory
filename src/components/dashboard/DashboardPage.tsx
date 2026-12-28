import type { LucideIcon } from 'lucide-react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  FileSearch,
  Percent,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { DashboardData, DashboardDataResult, DashboardLoadError } from '../../data/dashboardData.ts';
import type { NavItemId } from '../layout/Sidebar.tsx';
import { Badge } from '../ui/Badge.tsx';
import { DataQualityCard } from './DataQualityCard.tsx';
import { ExecutiveSummaryCard } from './ExecutiveSummaryCard.tsx';
import type { KpiIconId } from './kpiViewModels.ts';
import { buildKpiViewModels } from './kpiViewModels.ts';
import { MetricCard } from './MetricCard.tsx';
import { ProfitabilityChartCard } from './ProfitabilityChartCard.tsx';
import { RevenueChartCard } from './RevenueChartCard.tsx';
import { SectionCard } from './SectionCard.tsx';
import { TurningPointsCard } from './TurningPointsCard.tsx';

export interface DashboardPageProps {
  readonly activeSection: NavItemId;
  readonly dashboardResult: DashboardDataResult;
}

const KPI_ICONS: Record<KpiIconId, LucideIcon> = {
  revenue: Wallet,
  profit: TrendingUp,
  loss: TrendingDown,
  margin: Percent,
  growth: ArrowUpRight,
  warning: AlertTriangle,
};

const PLACEHOLDER_SECTION_COPY: Record<
  'company-timeline' | 'filing-explorer',
  { readonly title: string; readonly description: string; readonly note: string }
> = {
  'company-timeline': {
    title: 'Company Timeline',
    description:
      'Placeholder view for chronological corporate and financial filings.',
    note: 'Full chronological event filtering and timeline view will be implemented in a later stage.',
  },
  'filing-explorer': {
    title: 'Filing Explorer',
    description:
      'Placeholder view for inspecting normalized records alongside raw JSON.',
    note: 'Search, filtering, and raw-vs-normalized record comparison will be added in a later stage.',
  },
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
                <span className="mx-1.5 text-slate-400">·</span>
                <span>{err.message}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  );
}

function OverviewContent({ data }: { readonly data: DashboardData }) {
  const kpiCards = buildKpiViewModels(data);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Dashboard Overview
          </h2>
          <p className="mt-1 text-sm text-slate-500">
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
        <Badge variant="primary">Stage 6.2 · Sample Dataset</Badge>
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

      {/* Revenue and Profitability Recharts visualizations */}
      <section
        aria-label="Financial performance charts"
        className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      >
        <RevenueChartCard
          metrics={data.metrics}
          timeline={data.normalized.accountsTimeline}
        />
        <ProfitabilityChartCard
          metrics={data.metrics}
          timeline={data.normalized.accountsTimeline}
        />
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

/** Primary dashboard view wired to the validated FileStory pipeline. */
export function DashboardPage({
  activeSection,
  dashboardResult,
}: DashboardPageProps) {
  if (!dashboardResult.ok) {
    return <ErrorStateView error={dashboardResult.error} />;
  }

  const { data } = dashboardResult;

  if (activeSection === 'overview') {
    return <OverviewContent data={data} />;
  }

  if (activeSection === 'financial-performance') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Financial Performance
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Normalized annual revenue and net profit/loss in ₹ lakhs ({data.story.periodRange ?? 'period unavailable'}).
            </p>
          </div>
          <Badge variant="primary">₹ lakhs</Badge>
        </div>

        <section
          aria-label="Financial performance charts"
          className="grid grid-cols-1 gap-6 lg:grid-cols-2"
        >
          <RevenueChartCard
            metrics={data.metrics}
            timeline={data.normalized.accountsTimeline}
          />
          <ProfitabilityChartCard
            metrics={data.metrics}
            timeline={data.normalized.accountsTimeline}
          />
        </section>
      </div>
    );
  }

  if (activeSection === 'data-quality') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Data Quality
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Confirmed data issues, potential anomalies, revisions, and filing-level audit warnings.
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
  }

  const copy = PLACEHOLDER_SECTION_COPY[activeSection];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            {copy.title}
          </h2>
          <p className="mt-1 text-sm text-slate-500">{copy.description}</p>
        </div>
        <Badge variant="neutral">Placeholder View</Badge>
      </div>

      <SectionCard title={copy.title} description={copy.description}>
        <div className="flex min-h-72 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <FileSearch className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-800">
            {copy.title} section placeholder
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            {copy.note}
          </p>
        </div>
      </SectionCard>
    </div>
  );
}

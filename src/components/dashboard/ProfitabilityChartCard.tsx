import { AlertTriangle, TrendingUp } from 'lucide-react';
import { useId } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FinancialMetricsResult, FinancialYearMetrics } from '../../data/metrics.ts';
import type { AccountsTimelineEntry, TimelineEntryStatus } from '../../data/types.ts';
import {
  formatInrFull,
  formatInrLakhs,
  formatLakhsAxisTick,
  formatPercent,
  inrToLakhs,
} from '../../utils/format.ts';
import { Badge } from '../ui/Badge.tsx';
import { SectionCard } from './SectionCard.tsx';

export interface ProfitabilityChartCardProps {
  readonly metrics: FinancialMetricsResult;
  readonly timeline: readonly AccountsTimelineEntry[];
}

interface ProfitChartPoint {
  readonly financialYear: string;
  readonly fyShort: string;
  readonly valueLakhs: number | null;
  readonly valueInr: number | null;
  readonly netProfitMarginPct: number | null;
  readonly rawValue: number | null;
  readonly rawUnit: string | null;
  readonly status: TimelineEntryStatus;
  readonly isMissing: boolean;
  readonly activeFilingId: string | null;
  readonly hasAnomaly: boolean;
}

function getBarColor(point: ProfitChartPoint): string {
  if (point.hasAnomaly) {
    return '#d97706';
  }
  if (point.valueLakhs !== null && point.valueLakhs < 0) {
    return '#dc2626';
  }
  return '#059669';
}

interface CustomTooltipProps {
  readonly active?: boolean;
  readonly payload?: ReadonlyArray<{ readonly payload: ProfitChartPoint }>;
}

function ProfitTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0].payload;
  const isLoss = point.valueInr !== null && point.valueInr < 0;

  return (
    <div className="max-w-xs rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-900">FY {point.financialYear}</span>
        {point.activeFilingId && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
            {point.activeFilingId}
          </span>
        )}
      </div>

      {point.isMissing || point.valueInr === null ? (
        <div className="mt-2 space-y-1">
          <p className="font-medium text-slate-700">Unavailable (Missing FY)</p>
          <p className="text-slate-500">
            No Accounts filing recorded. Left blank — never treated as zero.
          </p>
        </div>
      ) : (
        <div className="mt-2 space-y-1.5">
          <div>
            <p
              className={`text-sm font-semibold tabular-nums ${
                point.hasAnomaly
                  ? 'text-amber-700'
                  : isLoss
                    ? 'text-red-600'
                    : 'text-emerald-700'
              }`}
            >
              {formatInrLakhs(point.valueInr)}
            </p>
            <p className="text-slate-500 tabular-nums">{formatInrFull(point.valueInr)}</p>
          </div>

          <p className="text-slate-600">
            Net profit margin:{' '}
            <span className="font-medium text-slate-900 tabular-nums">
              {formatPercent(point.netProfitMarginPct)}
            </span>
          </p>

          {point.rawValue !== null && point.rawUnit !== null && (
            <p className="text-slate-500">
              Declared: <span className="font-medium text-slate-700">{point.rawValue} {point.rawUnit}</span>
            </p>
          )}

          {point.status === 'revised' && (
            <p className="rounded bg-blue-50 px-2 py-1 text-blue-700">
              Uses explicit revised Accounts filing.
            </p>
          )}

          {point.hasAnomaly && (
            <div className="flex items-start gap-1.5 rounded bg-amber-50 px-2 py-1.5 text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                Suspected unit mismatch. Verify source filing before interpreting this profit or
                margin figure.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Responsive Net Profit / Loss bar chart in INR lakhs with zero baseline and loss bars below zero. */
export function ProfitabilityChartCard({
  metrics,
  timeline,
}: ProfitabilityChartCardProps) {
  const descriptionId = useId();
  const yearsByFy = new Map<string, FinancialYearMetrics>();
  for (const year of metrics.years) {
    yearsByFy.set(year.financialYear, year);
  }

  const timelineByFy = new Map<string, AccountsTimelineEntry>();
  for (const entry of timeline) {
    timelineByFy.set(entry.financialYear, entry);
  }

  const data: ProfitChartPoint[] = metrics.profitTrend.map((point) => {
    const year = yearsByFy.get(point.financialYear);
    const entry = timelineByFy.get(point.financialYear);
    return {
      financialYear: point.financialYear,
      fyShort: point.financialYear,
      valueLakhs: inrToLakhs(point.valueInr),
      valueInr: point.valueInr,
      netProfitMarginPct: year?.netProfitMarginPct ?? null,
      rawValue: entry?.profit?.rawValue ?? null,
      rawUnit: entry?.profit?.rawUnit ?? null,
      status: point.status,
      isMissing: point.isMissing,
      activeFilingId: point.activeFilingId,
      hasAnomaly: point.hasAnomaly,
    };
  });

  const missingPoints = data.filter((point) => point.isMissing);
  const lossPoints = data.filter((point) => point.valueInr !== null && point.valueInr < 0);
  const flaggedPoints = data.filter((point) => point.hasAnomaly);
  const hasAnyReported = data.some((point) => point.valueLakhs !== null);

  return (
    <SectionCard
      title="Profitability Trend"
      description="Net profit and loss in ₹ lakhs with zero baseline (losses plotted below ₹0)."
      action={
        <Badge variant="positive">
          <TrendingUp className="h-3 w-3" aria-hidden="true" />
          ₹ lakhs
        </Badge>
      }
    >
      {!hasAnyReported ? (
        <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 text-center text-sm text-slate-500">
          No reported profit or loss figures are available to plot.
        </div>
      ) : (
        <div className="space-y-4">
          <p id={descriptionId} className="sr-only">
            Profitability bar chart in INR lakhs across {data.length} financial years with a zero
            reference line.{' '}
            {lossPoints.length > 0
              ? `Loss years below zero: ${lossPoints.map((point) => `FY ${point.financialYear} (${formatInrLakhs(point.valueInr)})`).join(', ')}. `
              : ''}
            {missingPoints.length > 0
              ? `Missing filings left blank: ${missingPoints.map((point) => `FY ${point.financialYear}`).join(', ')}. `
              : ''}
            {flaggedPoints.length > 0
              ? `Flagged unit-mismatch values preserved unchanged: ${flaggedPoints.map((point) => `FY ${point.financialYear} (${formatInrLakhs(point.valueInr)})`).join(', ')}.`
              : ''}
          </p>
          <div
            className="h-64 w-full min-w-0 sm:h-72"
            role="img"
            aria-label="Profitability bar chart in INR lakhs with zero reference line"
            aria-describedby={descriptionId}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 20, right: 16, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />

                {missingPoints.map((point) => (
                  <ReferenceLine
                    key={`gap-line-${point.financialYear}`}
                    x={point.fyShort}
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                    label={{
                      value: 'Missing',
                      position: 'insideTop',
                      offset: 4,
                      fill: '#64748b',
                      fontSize: 9,
                      fontWeight: 500,
                    }}
                  />
                ))}

                <ReferenceLine y={0} stroke="#475569" strokeWidth={1.5} />

                <XAxis
                  dataKey="fyShort"
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                  tickMargin={8}
                  minTickGap={10}
                  padding={{ left: 8, right: 8 }}
                />
                <YAxis
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={58}
                  tickFormatter={formatLakhsAxisTick}
                />
                <Tooltip content={<ProfitTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }} />
                <Bar dataKey="valueLakhs" name="Net Profit / Loss" radius={[4, 4, 4, 4]} maxBarSize={44} isAnimationActive={false}>
                  {data.map((point) => (
                    <Cell
                      key={`cell-${point.financialYear}`}
                      fill={getBarColor(point)}
                      stroke={point.hasAnomaly ? '#92400e' : undefined}
                      strokeDasharray={point.hasAnomaly ? '3 2' : undefined}
                      strokeWidth={point.hasAnomaly ? 1.5 : 0}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Inline legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
              Profit
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-red-600" aria-hidden="true" />
              Loss (below ₹0)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-dashed border-amber-800 bg-amber-500" aria-hidden="true" />
              Suspected unit mismatch
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-0 border-l border-dashed border-slate-400" aria-hidden="true" />
              Missing FY gap
            </span>
          </div>

          <div className="space-y-1.5 text-xs text-slate-500">
            {lossPoints.length > 0 && (
              <p>
                Loss years plotted below ₹0:{' '}
                {lossPoints
                  .map(
                    (point) =>
                      `FY ${point.financialYear} (${formatInrLakhs(point.valueInr)})`,
                  )
                  .join(', ')}
                .
              </p>
            )}
            {missingPoints.length > 0 && (
              <p>
                Missing record gap:{' '}
                {missingPoints.map((point) => `FY ${point.financialYear}`).join(', ')} is left
                blank instead of zero.
              </p>
            )}
            {flaggedPoints.length > 0 && (
              <p className="text-amber-800">
                Caution:{' '}
                {flaggedPoints
                  .map(
                    (point) =>
                      `FY ${point.financialYear} (${formatInrLakhs(point.valueInr)})`,
                  )
                  .join(', ')}{' '}
                carries a suspected unit mismatch flag; declared figure is kept unchanged.
              </p>
            )}
          </div>
        </div>
      )}
    </SectionCard>
  );
}

import { AlertTriangle, BarChart3 } from 'lucide-react';
import { useId } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FinancialMetricsResult } from '../../data/metrics.ts';
import type {
  AccountsTimelineEntry,
  DataIssueCode,
  TimelineEntryStatus,
} from '../../data/types.ts';
import {
  formatInrFull,
  formatInrLakhs,
  formatLakhsAxisTick,
  inrToLakhs,
} from '../../utils/format.ts';
import { Badge } from '../ui/Badge.tsx';
import { SectionCard } from './SectionCard.tsx';

export interface RevenueChartCardProps {
  readonly metrics: FinancialMetricsResult;
  readonly timeline: readonly AccountsTimelineEntry[];
}

interface RevenueChartPoint {
  readonly financialYear: string;
  readonly fyShort: string;
  readonly valueLakhs: number | null;
  readonly valueInr: number | null;
  readonly rawValue: number | null;
  readonly rawUnit: string | null;
  readonly status: TimelineEntryStatus;
  readonly isMissing: boolean;
  readonly activeFilingId: string | null;
  readonly hasAnomaly: boolean;
  readonly issueCodes: readonly DataIssueCode[];
}

interface CustomDotProps {
  readonly cx?: number;
  readonly cy?: number;
  readonly payload?: RevenueChartPoint;
  readonly index?: number;
}

function RevenueDot({ cx, cy, payload, index }: CustomDotProps) {
  if (
    cx === undefined ||
    cy === undefined ||
    !payload ||
    payload.isMissing ||
    payload.valueLakhs === null
  ) {
    return <g key={`empty-${index ?? 'x'}`} />;
  }

  if (payload.hasAnomaly) {
    return (
      <g key={`anomaly-${payload.financialYear}`}>
        <circle
          cx={cx}
          cy={cy}
          r={9}
          fill="#fef3c7"
          stroke="#d97706"
          strokeWidth={1.5}
          strokeDasharray="3 2"
        />
        <circle cx={cx} cy={cy} r={4.5} fill="#d97706" stroke="#ffffff" strokeWidth={1.5} />
      </g>
    );
  }

  if (payload.status === 'revised') {
    return (
      <g key={`revised-${payload.financialYear}`}>
        <circle cx={cx} cy={cy} r={7} fill="#dbeafe" stroke="#1d4ed8" strokeWidth={1.5} />
        <circle cx={cx} cy={cy} r={3.5} fill="#1d4ed8" stroke="#ffffff" strokeWidth={1.5} />
      </g>
    );
  }

  return (
    <circle
      key={`normal-${payload.financialYear}`}
      cx={cx}
      cy={cy}
      r={4}
      fill="#2563eb"
      stroke="#ffffff"
      strokeWidth={1.5}
    />
  );
}

interface CustomTooltipProps {
  readonly active?: boolean;
  readonly payload?: ReadonlyArray<{ readonly payload: RevenueChartPoint }>;
}

function RevenueTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0].payload;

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
            No Accounts filing recorded. Preserved as a gap — never treated as zero.
          </p>
        </div>
      ) : (
        <div className="mt-2 space-y-1.5">
          <div>
            <p className="text-sm font-semibold text-slate-900 tabular-nums">
              {formatInrLakhs(point.valueInr)}
            </p>
            <p className="text-slate-500 tabular-nums">{formatInrFull(point.valueInr)}</p>
          </div>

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
                Suspected unit mismatch. Declared value is preserved unchanged; verify the source filing.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Responsive Revenue trend visualization in INR lakhs preserving missing gaps and anomaly warnings. */
export function RevenueChartCard({ metrics, timeline }: RevenueChartCardProps) {
  const descriptionId = useId();
  const timelineByFy = new Map<string, AccountsTimelineEntry>();
  for (const entry of timeline) {
    timelineByFy.set(entry.financialYear, entry);
  }

  const data: RevenueChartPoint[] = metrics.revenueTrend.map((point) => {
    const entry = timelineByFy.get(point.financialYear);
    return {
      financialYear: point.financialYear,
      fyShort: point.financialYear,
      valueLakhs: inrToLakhs(point.valueInr),
      valueInr: point.valueInr,
      rawValue: entry?.revenue?.rawValue ?? null,
      rawUnit: entry?.revenue?.rawUnit ?? null,
      status: point.status,
      isMissing: point.isMissing,
      activeFilingId: point.activeFilingId,
      hasAnomaly: point.hasAnomaly,
      issueCodes: point.issueCodes,
    };
  });

  const missingPoints = data.filter((point) => point.isMissing);
  const flaggedPoints = data.filter((point) => point.hasAnomaly);
  const hasAnyReported = data.some((point) => point.valueLakhs !== null);

  return (
    <SectionCard
      title="Revenue Trend"
      description="Declared annual revenue normalized to ₹ lakhs (missing years kept as explicit gaps)."
      action={
        <Badge variant="primary">
          <BarChart3 className="h-3 w-3" aria-hidden="true" />
          ₹ lakhs
        </Badge>
      }
    >
      {!hasAnyReported ? (
        <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 text-center text-sm text-slate-500">
          No reported revenue figures are available to plot.
        </div>
      ) : (
        <div className="space-y-4">
          <p id={descriptionId} className="sr-only">
            Revenue trend in INR lakhs across {data.length} financial years
            {data.length > 0
              ? ` from FY ${data[0].financialYear} to FY ${data[data.length - 1].financialYear}`
              : ''}
            .{' '}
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
            aria-label="Revenue trend chart in INR lakhs"
            aria-describedby={descriptionId}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 20, right: 16, left: 4, bottom: 8 }}>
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
                <Tooltip content={<RevenueTooltip />} />
                <Line
                  type="monotone"
                  dataKey="valueLakhs"
                  name="Declared Revenue"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  connectNulls={false}
                  dot={<RevenueDot />}
                  activeDot={{ r: 6, fill: '#1d4ed8', stroke: '#ffffff', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Inline legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600" aria-hidden="true" />
              Declared revenue
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-blue-700 bg-blue-100" aria-hidden="true" />
              Revised filing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-dashed border-amber-600 bg-amber-400" aria-hidden="true" />
              Suspected unit mismatch
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-0 border-l border-dashed border-slate-400" aria-hidden="true" />
              Missing FY gap
            </span>
          </div>

          {/* Visible warning callout for preserved anomalous values */}
          {flaggedPoints.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <div>
                <p className="font-semibold">Unit-mismatch warning (declared value preserved)</p>
                <p className="mt-0.5 text-amber-800">
                  {flaggedPoints
                    .map(
                      (point) =>
                        `FY ${point.financialYear} (${point.activeFilingId ?? 'filing'}) declares ${formatInrLakhs(point.valueInr)}${point.rawValue !== null && point.rawUnit ? ` (${point.rawValue} ${point.rawUnit})` : ''}`,
                    )
                    .join('; ')}
                  . This point is plotted as filed without substitution or rescaling; verify the
                  original Accounts filing before comparing against neighboring years.
                </p>
              </div>
            </div>
          )}

          {missingPoints.length > 0 && (
            <p className="text-xs text-slate-500">
              Missing record gap:{' '}
              {missingPoints.map((point) => `FY ${point.financialYear}`).join(', ')} has no
              Accounts filing, so the line breaks explicitly instead of plotting zero or
              interpolating.
            </p>
          )}
        </div>
      )}
    </SectionCard>
  );
}

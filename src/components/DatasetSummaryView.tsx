import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import {
  ColumnProfile,
  DatasetProfile,
  InferredDataType,
} from '../types/analytics';
import { formatBytes } from '../utils/fileParser';

interface DatasetSummaryViewProps {
  profile: DatasetProfile;
  onGoToQuality: () => void;
}

const TYPE_LABELS: Record<InferredDataType, string> = {
  numeric: 'Numeric',
  categorical: 'Categorical',
  datetime: 'Datetime',
  boolean: 'Boolean',
  text_id: 'Text / ID',
};

const TYPE_TEXT_COLOR: Record<InferredDataType, string> = {
  numeric: 'text-blue-700',
  categorical: 'text-violet-700',
  datetime: 'text-teal-700',
  boolean: 'text-amber-700',
  text_id: 'text-slate-600',
};

function formatStatNumber(val: number): string {
  if (!Number.isFinite(val)) return '—';
  const abs = Math.abs(val);
  if (abs === 0) return '0';
  if (abs >= 1000000) return val.toLocaleString(undefined, { maximumFractionDigits: 1 });
  if (abs >= 100) return val.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (abs >= 1) return val.toLocaleString(undefined, { maximumFractionDigits: 3 });
  return val.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

export const DatasetSummaryView: React.FC<DatasetSummaryViewProps> = ({
  profile,
  onGoToQuality,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<InferredDataType | 'all'>('all');
  const [expandedCol, setExpandedCol] = useState<string | null>(
    profile.columns[0]?.name ?? null
  );

  const filteredColumns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profile.columns.filter((col) => {
      if (typeFilter !== 'all' && col.inferredType !== typeFilter) return false;
      if (q && !col.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [profile.columns, searchQuery, typeFilter]);

  const criticalCount = profile.issues.filter((i) => i.severity === 'critical').length;
  const warningCount = profile.issues.filter((i) => i.severity === 'warning').length;

  const renderInlineSummary = (col: ColumnProfile) => {
    if (col.nonNullCount === 0) {
      return <span className="text-slate-400">All values missing</span>;
    }
    if (col.inferredType === 'numeric' && col.numericStats) {
      return (
        <span className="font-mono text-xs tabular-nums text-slate-700">
          min {formatStatNumber(col.numericStats.min)} · med{' '}
          {formatStatNumber(col.numericStats.median)} · mean{' '}
          {formatStatNumber(col.numericStats.mean)} · max{' '}
          {formatStatNumber(col.numericStats.max)}
        </span>
      );
    }
    if (col.inferredType === 'datetime' && col.datetimeStats) {
      return (
        <span className="font-mono text-xs tabular-nums text-slate-700">
          {col.datetimeStats.earliestIso} to {col.datetimeStats.latestIso} (
          {col.datetimeStats.spanDays.toLocaleString()}d)
        </span>
      );
    }
    if (col.topCategories.length > 0) {
      return (
        <span className="text-xs text-slate-700">
          {col.topCategories
            .slice(0, 2)
            .map((cat) => `${cat.value} (${cat.percentage.toFixed(0)}%)`)
            .join(' · ')}
          {col.otherCategoryCount > 0 ? ` · +${col.otherCategoryCount} more` : ''}
        </span>
      );
    }
    return <span className="text-xs text-slate-500">—</span>;
  };

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip in single flat surface */}
      <section
        aria-label="Dataset key metrics"
        className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <div className="px-5 py-4 sm:border-b sm:border-slate-200 lg:border-b-0 sm:border-r lg:border-r-0">
          <p className="text-xs font-medium text-slate-500">Total Rows</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {profile.rowCount.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {formatBytes(profile.fileSizeBytes)} source · {formatBytes(profile.memoryEstimateBytes)} in memory
          </p>
        </div>

        <div className="px-5 py-4 sm:border-b sm:border-slate-200 lg:border-b-0">
          <p className="text-xs font-medium text-slate-500">Columns</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {profile.columnCount.toLocaleString()}
          </p>
          <p className="mt-1 truncate text-xs text-slate-500 tabular-nums">
            {profile.typeBreakdown.numeric} num · {profile.typeBreakdown.categorical} cat ·{' '}
            {profile.typeBreakdown.datetime} date · {profile.typeBreakdown.boolean + profile.typeBreakdown.text_id} other
          </p>
        </div>

        <div className="px-5 py-4 sm:border-r sm:border-slate-200 lg:border-r-0">
          <p className="text-xs font-medium text-slate-500">Missing Cells</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              profile.totalMissingPct >= 10
                ? 'text-red-700'
                : profile.totalMissingPct > 0
                ? 'text-amber-700'
                : 'text-emerald-700'
            }`}
          >
            {profile.totalMissingPct.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {profile.totalMissingCells.toLocaleString()} of {profile.totalCells.toLocaleString()} cells
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Duplicate Rows &amp; Quality</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              profile.duplicateRowCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {profile.duplicateRowCount.toLocaleString()}
          </p>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 tabular-nums">
              {criticalCount} critical · {warningCount} warning
            </span>
            <button
              type="button"
              onClick={onGoToQuality}
              className="font-medium text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap shrink-0"
            >
              View report
            </button>
          </div>
        </div>
      </section>

      {/* Column Schema & Statistics Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Column Schema &amp; Statistical Profile
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select any column row to inspect quartiles, outlier fences, value frequencies, and preprocessing actions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter columns..."
                aria-label="Filter columns by name"
                className="h-9 w-48 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div
              role="group"
              aria-label="Filter columns by data type"
              className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              {(['all', 'numeric', 'categorical', 'datetime', 'boolean', 'text_id'] as const).map(
                (t) => {
                  const count =
                    t === 'all' ? profile.columnCount : profile.typeBreakdown[t];
                  if (t !== 'all' && count === 0) return null;
                  const active = typeFilter === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTypeFilter(t)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t === 'all' ? 'All' : TYPE_LABELS[t]} ({count})
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="w-8 py-2.5 pl-4 pr-1" aria-label="Expand" />
                <th className="py-2.5 px-3">Column</th>
                <th className="py-2.5 px-3">Inferred Type</th>
                <th className="py-2.5 px-3 text-right">Missing</th>
                <th className="py-2.5 px-3 text-right">Unique</th>
                <th className="py-2.5 pl-3 pr-5">Distribution &amp; Summary Stats</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredColumns.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    No columns match your current filter.
                  </td>
                </tr>
              ) : (
                filteredColumns.map((col) => {
                  const isExpanded = expandedCol === col.name;
                  return (
                    <React.Fragment key={col.name}>
                      <tr
                        onClick={() =>
                          setExpandedCol(isExpanded ? null : col.name)
                        }
                        className={`cursor-pointer transition-colors hover:bg-slate-50/80 ${
                          isExpanded ? 'bg-slate-50/70' : ''
                        }`}
                      >
                        <td className="py-3 pl-4 pr-1 text-slate-400">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          )}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-900">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-slate-400 tabular-nums">
                              {String(col.index + 1).padStart(2, '0')}
                            </span>
                            <span>{col.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                          <span className={TYPE_TEXT_COLOR[col.inferredType]}>
                            {TYPE_LABELS[col.inferredType]}
                          </span>
                          {col.hasMixedTypes && (
                            <span className="text-red-700"> · Mixed</span>
                          )}
                          {col.isIdLike && (
                            <span className="text-slate-500"> · Identifier</span>
                          )}
                          {col.isConstant && (
                            <span className="text-amber-700"> · Constant</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          <span
                            className={
                              col.missingPct > 50
                                ? 'font-semibold text-red-700'
                                : col.missingPct >= 10
                                ? 'font-medium text-amber-700'
                                : col.missingCount > 0
                                ? 'text-slate-700'
                                : 'text-slate-400'
                            }
                          >
                            {col.missingCount.toLocaleString()} ({col.missingPct.toFixed(1)}%)
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                          {col.uniqueCount.toLocaleString()} ({col.uniquePct.toFixed(0)}%)
                        </td>
                        <td className="py-3 pl-3 pr-5">{renderInlineSummary(col)}</td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/50">
                          <td colSpan={6} className="px-6 py-5 border-t border-slate-100">
                            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                              {/* Column 1: Detailed Stats or Date Range */}
                              <div>
                                <h3 className="text-xs font-semibold text-slate-900">
                                  {col.numericStats
                                    ? 'Numeric Distribution'
                                    : col.datetimeStats
                                    ? 'Temporal Coverage'
                                    : 'Cardinality & Completeness'}
                                </h3>
                                {col.numericStats ? (
                                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Min</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {formatStatNumber(col.numericStats.min)}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Max</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {formatStatNumber(col.numericStats.max)}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Q1 (25%)</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {formatStatNumber(col.numericStats.q1)}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Q3 (75%)</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {formatStatNumber(col.numericStats.q3)}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Mean</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {formatStatNumber(col.numericStats.mean)}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Median</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {formatStatNumber(col.numericStats.median)}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Std Dev</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {formatStatNumber(col.numericStats.stdDev)}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Skewness</dt>
                                      <dd
                                        className={`font-mono tabular-nums ${
                                          Math.abs(col.numericStats.skewness) > 1
                                            ? 'font-medium text-amber-700'
                                            : 'text-slate-900'
                                        }`}
                                      >
                                        {col.numericStats.skewness.toFixed(2)}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between">
                                      <dt className="text-slate-500">IQR Outliers</dt>
                                      <dd
                                        className={`font-mono tabular-nums ${
                                          col.numericStats.outlierCount > 0
                                            ? 'font-medium text-amber-700'
                                            : 'text-slate-900'
                                        }`}
                                      >
                                        {col.numericStats.outlierCount} (
                                        {col.numericStats.outlierPct.toFixed(1)}%)
                                      </dd>
                                    </div>
                                    <div className="flex justify-between">
                                      <dt className="text-slate-500">Zeros / Neg</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {col.numericStats.zeroCount} / {col.numericStats.negativeCount}
                                      </dd>
                                    </div>
                                  </dl>
                                ) : col.datetimeStats ? (
                                  <dl className="mt-3 space-y-2 text-xs">
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Earliest Date</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {col.datetimeStats.earliestIso}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Latest Date</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {col.datetimeStats.latestIso}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between">
                                      <dt className="text-slate-500">Range Span</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {col.datetimeStats.spanDays.toLocaleString()} days
                                      </dd>
                                    </div>
                                  </dl>
                                ) : (
                                  <dl className="mt-3 space-y-2 text-xs">
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Populated Rows</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {col.nonNullCount.toLocaleString()}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-200/70 pb-1">
                                      <dt className="text-slate-500">Unique Values</dt>
                                      <dd className="font-mono tabular-nums text-slate-900">
                                        {col.uniqueCount.toLocaleString()}
                                      </dd>
                                    </div>
                                    <div className="flex justify-between">
                                      <dt className="text-slate-500">Sample Values</dt>
                                      <dd className="truncate pl-4 font-mono text-slate-700 max-w-52">
                                        {col.sampleValues.join(', ') || '—'}
                                      </dd>
                                    </div>
                                  </dl>
                                )}
                              </div>

                              {/* Column 2: Top Values / Frequencies */}
                              <div>
                                <h3 className="text-xs font-semibold text-slate-900">
                                  Most Frequent Values
                                </h3>
                                {col.topCategories.length === 0 ? (
                                  <p className="mt-3 text-xs text-slate-500">
                                    No populated values available.
                                  </p>
                                ) : (
                                  <div className="mt-3 space-y-2">
                                    {col.topCategories.map((cat) => (
                                      <div key={cat.value} className="text-xs">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="truncate font-mono text-slate-800 max-w-44">
                                            {cat.value}
                                          </span>
                                          <span className="font-mono tabular-nums text-slate-500 shrink-0">
                                            {cat.count.toLocaleString()} ({cat.percentage.toFixed(1)}%)
                                          </span>
                                        </div>
                                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                                          <div
                                            className="h-full rounded-full bg-slate-700"
                                            style={{
                                              width: `${Math.min(100, Math.max(2, cat.percentage))}%`,
                                            }}
                                          />
                                        </div>
                                      </div>
                                    ))}
                                    {col.otherCategoryCount > 0 && (
                                      <p className="pt-1 text-xs text-slate-500 tabular-nums">
                                        +{col.otherCategoryCount.toLocaleString()} additional distinct value(s)
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Column 3: Preprocessing Notes */}
                              <div>
                                <h3 className="text-xs font-semibold text-slate-900">
                                  Detected Diagnostics &amp; Preprocessing
                                </h3>
                                {col.hasMixedTypes && col.mixedTypeDetail && (
                                  <p className="mt-2 text-xs text-red-700">
                                    Mixed type signal: {col.mixedTypeDetail}
                                  </p>
                                )}
                                {col.placeholderMissingCount > 0 && (
                                  <p className="mt-2 text-xs text-amber-700">
                                    {col.placeholderMissingCount} placeholder string(s) (e.g., N/A) counted as missing.
                                  </p>
                                )}
                                {col.preprocessingNeeds.length === 0 ? (
                                  <p className="mt-3 text-xs text-emerald-700">
                                    Clean column — no immediate preprocessing required.
                                  </p>
                                ) : (
                                  <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
                                    {col.preprocessingNeeds.map((need) => (
                                      <li key={need} className="flex items-start gap-2">
                                        <span className="mt-1 text-slate-400" aria-hidden="true">
                                          —
                                        </span>
                                        <span>{need}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

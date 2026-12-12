import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Cpu,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  DataRow,
  DatasetProfile,
  ObjectivePriority,
  Phase2AnalysisResult,
} from '../types/analytics';
import { buildCompactDatasetPayload } from '../utils/compactProfile';
import { formatBytes } from '../utils/fileParser';

interface Phase2ObjectivesViewProps {
  profile: DatasetProfile | null;
  rows: DataRow[];
  analysis: Phase2AnalysisResult | null;
  selectedObjectiveId: string | null;
  isLoading: boolean;
  errorMessage: string | null;
  onGenerate: () => void;
  onSelectObjective: (objectiveId: string) => void;
  onReturnToUpload: () => void;
  onGoToPhase3: () => void;
}

const PRIORITY_STYLES: Record<ObjectivePriority, string> = {
  High: 'text-emerald-700',
  Medium: 'text-blue-700',
  Exploratory: 'text-slate-600',
};

export const Phase2ObjectivesView: React.FC<Phase2ObjectivesViewProps> = ({
  profile,
  rows,
  analysis,
  selectedObjectiveId,
  isLoading,
  errorMessage,
  onGenerate,
  onSelectObjective,
  onReturnToUpload,
  onGoToPhase3,
}) => {
  const [priorityFilter, setPriorityFilter] = useState<'All' | ObjectivePriority>('All');

  const compactStats = useMemo(() => {
    if (!profile) return null;
    const payload = buildCompactDatasetPayload(profile, rows);
    const payloadBytes = new Blob([JSON.stringify(payload)]).size;
    return {
      columnsSent: payload.columns.length,
      issuesSent: payload.qualityIssues.length,
      sampleRowsSent: payload.sampleRows.length,
      payloadBytes,
      columnsTruncated: payload.columnsTruncated,
    };
  }, [profile, rows]);

  const filteredObjectives = useMemo(() => {
    if (!analysis) return [];
    if (priorityFilter === 'All') return analysis.objectives;
    return analysis.objectives.filter((o) => o.priority === priorityFilter);
  }, [analysis, priorityFilter]);

  if (!profile) {
    return (
      <div className="mx-auto max-w-4xl py-8">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center sm:px-10">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Upload a dataset to generate AI analytical objectives
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
            Phase 2 inspects your Phase 1 schema profile, summary statistics, and quality findings to recommend tailored modeling objectives and variable mappings.
          </p>
          <button
            type="button"
            onClick={onReturnToUpload}
            className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Go to Dataset Upload
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Phase 2 · Analytical Objectives &amp; Variable Mapping</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">{profile.fileName}</span>
            {compactStats && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {compactStats.columnsSent} cols · {compactStats.sampleRowsSent} sample rows (
                  {formatBytes(compactStats.payloadBytes)} compact profile)
                </span>
              </>
            )}
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 text-balance">
            {analysis ? analysis.datasetDomain : 'AI Analytical Strategy & Objectives'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
          {analysis && !isLoading && (
            <button
              type="button"
              onClick={onGoToPhase3}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              ML &amp; Statistical Plan
            </button>
          )}
          <button
            type="button"
            disabled={isLoading}
            onClick={onGenerate}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isLoading ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isLoading
              ? 'Analyzing Schema...'
              : analysis
              ? 'Regenerate Objectives'
              : 'Generate Analytical Objectives'}
          </button>
        </div>
      </div>

      {/* Error State Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <div>
              <p className="font-semibold text-red-900">
                Unable to generate analytical objectives
              </p>
              <p className="mt-0.5 text-red-800">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={onGenerate}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-1.5 text-xs font-medium text-red-800 transition-colors hover:bg-red-100 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry Analysis
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="space-y-4" aria-busy="true" aria-label="Generating objectives">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="mt-2 h-4 w-5/6 animate-pulse rounded bg-slate-100" />
          </div>
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="h-3.5 w-52 animate-pulse rounded bg-slate-200" />
              <div className="mt-3 h-5 w-72 animate-pulse rounded bg-slate-200" />
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="h-24 animate-pulse rounded bg-slate-100" />
                <div className="h-24 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Initial Ready State (before first generation) */}
      {!isLoading && !analysis && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="px-6 py-8 sm:px-8">
            <h2 className="text-base font-semibold text-slate-900">
              Ready to synthesize objectives for {profile.fileName}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
              Instead of uploading raw multi-megabyte spreadsheets, Phase 2 sends only a compact statistical profile to the Gemini API to propose tailored business objectives, target variables, and feature mappings grounded in your exact column names.
            </p>

            {compactStats && (
              <dl className="mt-6 grid grid-cols-2 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70 sm:grid-cols-4">
                <div className="px-4 py-3">
                  <dt className="text-xs text-slate-500">Profiled Columns</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {compactStats.columnsSent}
                    {compactStats.columnsTruncated ? ` / ${profile.columnCount}` : ''}
                  </dd>
                </div>
                <div className="px-4 py-3">
                  <dt className="text-xs text-slate-500">Quality Signals</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {compactStats.issuesSent}
                  </dd>
                </div>
                <div className="px-4 py-3 border-t border-slate-200 sm:border-t-0">
                  <dt className="text-xs text-slate-500">Sample Rows</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {compactStats.sampleRowsSent}
                  </dd>
                </div>
                <div className="px-4 py-3 border-t border-slate-200 sm:border-t-0">
                  <dt className="text-xs text-slate-500">Payload Size</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {formatBytes(compactStats.payloadBytes)}
                  </dd>
                </div>
              </dl>
            )}

            <div className="mt-6">
              <button
                type="button"
                onClick={onGenerate}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Generate Analytical Objectives
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Populated Analysis Results */}
      {!isLoading && analysis && (
        <>
          {/* Executive Summary Panel */}
          <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="max-w-4xl">
                <p className="text-xs font-medium text-slate-500">
                  Executive Dataset Brief
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                  {analysis.executiveSummary}
                </p>
                {analysis.keyAnalyticalThemes.length > 0 && (
                  <p className="mt-3 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">Key Themes: </span>
                    {analysis.keyAnalyticalThemes.join(' · ')}
                  </p>
                )}
              </div>
              <div className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
                {analysis.objectives.length} objectives generated
              </div>
            </div>
          </section>

          {/* Priority Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Recommended Objectives &amp; Variable Mappings
            </h2>
            <div
              role="group"
              aria-label="Filter objectives by priority"
              className="flex items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              {(['All', 'High', 'Medium', 'Exploratory'] as const).map((p) => {
                const count =
                  p === 'All'
                    ? analysis.objectives.length
                    : analysis.objectives.filter((o) => o.priority === p).length;
                if (p !== 'All' && count === 0) return null;
                const active = priorityFilter === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriorityFilter(p)}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Objective Cards */}
          <div className="space-y-5">
            {filteredObjectives.map((obj, idx) => {
              const isSelected = selectedObjectiveId === obj.id;
              return (
                <article
                  key={obj.id}
                  className={`rounded-xl border bg-white transition-colors ${
                    isSelected
                      ? 'border-slate-900 ring-1 ring-slate-900/10'
                      : 'border-slate-200'
                  }`}
                >
                  {/* Objective Header */}
                  <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span className="font-mono font-semibold text-slate-400 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-medium text-slate-700">
                          {obj.taskType}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className={`font-semibold ${PRIORITY_STYLES[obj.priority]}`}>
                          {obj.priority} Priority
                        </span>
                      </div>
                      <h3 className="mt-1 text-lg font-semibold text-slate-900">
                        {obj.title}
                      </h3>
                      <p className="mt-1 text-sm text-slate-700">
                        {obj.businessQuestion}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">Impact: </span>
                        {obj.businessImpact}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectObjective(obj.id)}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 self-start ${
                        isSelected
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Selected Objective
                        </>
                      ) : (
                        <>
                          <Target className="h-3.5 w-3.5" aria-hidden="true" />
                          Select Objective
                        </>
                      )}
                    </button>
                  </div>

                  {/* Target & Feature Mapping Grid */}
                  <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                    {/* Left Column: Target Variable + Metrics + Exclusions */}
                    <div className="space-y-4 px-6 py-5 lg:col-span-5">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          Target Variable
                        </p>
                        <div className="mt-2">
                          <p className="font-mono text-sm font-semibold text-blue-700">
                            {obj.targetVariable.columnName ?? 'Unsupervised (No Target Column)'}
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-slate-600">
                            {obj.targetVariable.problemSubtype}
                          </p>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                            {obj.targetVariable.rationale}
                          </p>
                        </div>
                      </div>

                      {obj.recommendedMetrics.length > 0 && (
                        <div className="border-t border-slate-200/80 pt-3.5">
                          <p className="text-xs font-semibold text-slate-900">
                            Evaluation Metrics
                          </p>
                          <p className="mt-1 font-mono text-xs text-slate-700">
                            {obj.recommendedMetrics.join(' · ')}
                          </p>
                        </div>
                      )}

                      {obj.excludedColumns.length > 0 && (
                        <div className="border-t border-slate-200/80 pt-3.5">
                          <p className="text-xs font-semibold text-slate-900">
                            Excluded Columns
                          </p>
                          <ul className="mt-2 space-y-1.5 text-xs">
                            {obj.excludedColumns.map((ex) => (
                              <li key={ex.columnName} className="text-slate-600">
                                <span className="font-mono font-medium text-slate-800">
                                  {ex.columnName}
                                </span>
                                <span className="text-slate-400"> — </span>
                                <span>{ex.reason}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Right Column: Recommended Input Features Table */}
                    <div className="px-6 py-5 lg:col-span-7">
                      <p className="text-xs font-semibold text-slate-900">
                        Recommended Input / Feature Variables ({obj.inputFeatures.length})
                      </p>
                      {obj.inputFeatures.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">
                          No specific predictor columns mapped for this objective.
                        </p>
                      ) : (
                        <div className="mt-3 overflow-x-auto">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500">
                                <th className="py-2 pr-3 font-medium">Column</th>
                                <th className="py-2 px-3 font-medium">Role</th>
                                <th className="py-2 pl-3 font-medium">Rationale</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/70">
                              {obj.inputFeatures.map((feat) => (
                                <tr key={feat.columnName}>
                                  <td className="py-2.5 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">
                                    {feat.columnName}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                    {feat.role}
                                  </td>
                                  <td className="py-2.5 pl-3 leading-relaxed text-slate-600">
                                    {feat.rationale}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {obj.dataReadinessCaveats.length > 0 && (
                        <div className="mt-4 border-t border-slate-200/80 pt-3.5">
                          <p className="text-xs font-semibold text-amber-800">
                            Data Readiness Caveats
                          </p>
                          <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                            {obj.dataReadinessCaveats.map((caveat, cIdx) => (
                              <li key={cIdx} className="flex items-start gap-2">
                                <span className="text-amber-700" aria-hidden="true">
                                  —
                                </span>
                                <span>{caveat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

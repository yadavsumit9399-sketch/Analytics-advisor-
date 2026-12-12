import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BarChart3,
  Briefcase,
  Cpu,
  FlaskConical,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  DatasetProfile,
  Phase2AnalysisResult,
  Phase3AdvisoryResult,
} from '../types/analytics';

interface Phase3AdvisoryViewProps {
  profile: DatasetProfile | null;
  phase2Analysis: Phase2AnalysisResult | null;
  selectedObjectiveId: string | null;
  advisory: Phase3AdvisoryResult | null;
  isLoading: boolean;
  errorMessage: string | null;
  onGenerate: () => void;
  onGoToPhase1: () => void;
  onGoToPhase2: () => void;
  onGoToPhase4: () => void;
}

type Phase3SubTab = 'algorithms' | 'statistics';

export const Phase3AdvisoryView: React.FC<Phase3AdvisoryViewProps> = ({
  profile,
  phase2Analysis,
  selectedObjectiveId,
  advisory,
  isLoading,
  errorMessage,
  onGenerate,
  onGoToPhase1,
  onGoToPhase2,
  onGoToPhase4,
}) => {
  const [subTab, setSubTab] = useState<Phase3SubTab>('algorithms');
  const [objectiveFilter, setObjectiveFilter] = useState<string>('all');
  const [statCategoryFilter, setStatCategoryFilter] = useState<string>('all');
  const [statSearch, setStatSearch] = useState('');

  const statCategories = useMemo(() => {
    if (!advisory) return [];
    return Array.from(new Set(advisory.statisticalTechniques.map((t) => t.category)));
  }, [advisory]);

  const filteredObjectiveRecs = useMemo(() => {
    if (!advisory) return [];
    if (objectiveFilter === 'all') return advisory.objectiveRecommendations;
    return advisory.objectiveRecommendations.filter(
      (rec) => rec.objectiveId === objectiveFilter
    );
  }, [advisory, objectiveFilter]);

  const filteredStatTechniques = useMemo(() => {
    if (!advisory) return [];
    const q = statSearch.trim().toLowerCase();
    return advisory.statisticalTechniques.filter((tech) => {
      if (statCategoryFilter !== 'all' && tech.category !== statCategoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${tech.techniqueName} ${tech.category} ${tech.applicableColumns.join(' ')} ${tech.applicationToDataset}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [advisory, statCategoryFilter, statSearch]);

  if (!profile) {
    return (
      <div className="mx-auto max-w-4xl py-8">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center sm:px-10">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            <Cpu className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Upload a dataset before requesting ML &amp; statistical advice
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
            Phase 3 evaluates your dataset dimensions, column types, data quality caveats, and Phase 2 objectives to rank suitable ML algorithms and statistical tests.
          </p>
          <button
            type="button"
            onClick={onGoToPhase1}
            className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Go to Dataset Upload
          </button>
        </div>
      </div>
    );
  }

  if (!phase2Analysis || phase2Analysis.objectives.length === 0) {
    return (
      <div className="mx-auto max-w-4xl py-8">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center sm:px-10">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Generate Phase 2 Analytical Objectives first
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
            Algorithm rankings and statistical test recommendations depend on the target variables and business objectives established in Phase 2 for{' '}
            <span className="font-medium text-slate-900">{profile.fileName}</span>.
          </p>
          <button
            type="button"
            onClick={onGoToPhase2}
            className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Go to Phase 2 Objectives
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
            <span>Phase 3 · ML Algorithm Ranking &amp; Statistical Advisory</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">{profile.fileName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {profile.rowCount.toLocaleString()} rows × {profile.columnCount} cols
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {phase2Analysis.objectives.length} objectives
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Recommended Models &amp; Statistical Methods
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
          {advisory && !isLoading && (
            <button
              type="button"
              onClick={onGoToPhase4}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              Business Impact &amp; Export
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
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isLoading
              ? 'Ranking Algorithms...'
              : advisory
              ? 'Regenerate Recommendations'
              : 'Recommend Algorithms & Methods'}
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
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-red-900">
                Unable to generate methodology recommendations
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
            Retry Recommendations
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div
          className="space-y-4"
          aria-busy="true"
          aria-label="Generating ML and statistical recommendations"
        >
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="h-4 w-56 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-slate-100" />
          </div>
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="h-4 w-64 animate-pulse rounded bg-slate-200" />
              <div className="mt-4 h-24 animate-pulse rounded bg-slate-100" />
              <div className="mt-4 h-32 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {/* Ready State before first generation */}
      {!isLoading && !advisory && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="px-6 py-8 sm:px-8">
            <h2 className="text-base font-semibold text-slate-900">
              Ready to evaluate algorithms and statistical methods
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
              Gemini will dynamically propose and rank suitable ML algorithms for each of your{' '}
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {phase2Analysis.objectives.length}
              </span>{' '}
              Phase 2 objectives—factoring in sample size, feature types, skewness, outliers, and cardinality—along with tailored statistical tests. All outputs are advisory guidance; no model training runs in the browser.
            </p>

            <div className="mt-6 grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="px-4 py-3.5">
                <p className="text-xs font-semibold text-slate-900">
                  01. Dynamic Algorithm Ranking
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Unconstrained model selection ranked 1st, 2nd, and 3rd with dataset-specific suitability scores.
                </p>
              </div>
              <div className="px-4 py-3.5">
                <p className="text-xs font-semibold text-slate-900">
                  02. #1 Pick per Objective
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Highlights the top algorithm for each objective with justification tied to data shape and quality.
                </p>
              </div>
              <div className="px-4 py-3.5">
                <p className="text-xs font-semibold text-slate-900">
                  03. Statistical Techniques
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Hypothesis tests, correlation/ANOVA, decomposition, or dimensionality reduction mapped to columns.
                </p>
              </div>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={onGenerate}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Cpu className="h-4 w-4" aria-hidden="true" />
                Recommend Algorithms &amp; Methods
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Populated Advisory Results */}
      {!isLoading && advisory && (
        <>
          {/* Advisory Overview Panel */}
          <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="max-w-4xl">
                <p className="text-xs font-medium text-slate-500">
                  Methodology Advisory Overview · Guidance Only (No Model Execution)
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                  {advisory.advisoryOverview}
                </p>
                {advisory.datasetModelingConstraints.length > 0 && (
                  <p className="mt-3 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">
                      Key Dataset Constraints:{' '}
                    </span>
                    {advisory.datasetModelingConstraints.join(' · ')}
                  </p>
                )}
              </div>
              <div className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                {advisory.objectiveRecommendations.length} objectives ·{' '}
                {advisory.statisticalTechniques.length} statistical methods
              </div>
            </div>
          </section>

          {/* Phase 3 Sub-Navigation */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label="Phase 3 advisory sections"
              className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start"
            >
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'algorithms'}
                onClick={() => setSubTab('algorithms')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'algorithms'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                ML Algorithm Rankings ({advisory.objectiveRecommendations.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'statistics'}
                onClick={() => setSubTab('statistics')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'statistics'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                Statistical &amp; Analytical Methods ({advisory.statisticalTechniques.length})
              </button>
            </div>

            {subTab === 'algorithms' &&
              advisory.objectiveRecommendations.length > 1 && (
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="whitespace-nowrap">Objective</span>
                  <select
                    value={objectiveFilter}
                    onChange={(e) => setObjectiveFilter(e.target.value)}
                    className="h-9 max-w-xs rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="all">
                      All Objectives ({advisory.objectiveRecommendations.length})
                    </option>
                    {advisory.objectiveRecommendations.map((rec, idx) => (
                      <option key={rec.objectiveId} value={rec.objectiveId}>
                        {String(idx + 1).padStart(2, '0')}. {rec.objectiveTitle}
                      </option>
                    ))}
                  </select>
                </label>
              )}

            {subTab === 'statistics' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={statSearch}
                    onChange={(e) => setStatSearch(e.target.value)}
                    placeholder="Filter methods or columns..."
                    aria-label="Filter statistical methods"
                    className="h-9 w-52 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                {statCategories.length > 1 && (
                  <select
                    value={statCategoryFilter}
                    onChange={(e) => setStatCategoryFilter(e.target.value)}
                    aria-label="Filter by method category"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="all">All Categories</option>
                    {statCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* Sub-Tab 1: ML Algorithm Ranking & Best Pick per Objective */}
          {subTab === 'algorithms' && (
            <div className="space-y-6">
              {filteredObjectiveRecs.map((rec, recIdx) => {
                const isPhase2Selected =
                  selectedObjectiveId === rec.objectiveId;
                const bestAlg = rec.rankedAlgorithms[0];

                return (
                  <article
                    key={rec.objectiveId}
                    className={`rounded-xl border bg-white ${
                      isPhase2Selected
                        ? 'border-slate-900 ring-1 ring-slate-900/10'
                        : 'border-slate-200'
                    }`}
                  >
                    {/* Objective Header */}
                    <div className="border-b border-slate-200 px-6 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span className="font-mono font-semibold text-slate-400 tabular-nums">
                            {String(recIdx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-medium text-slate-700">
                            {rec.taskType}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-600">
                            Target:{' '}
                            {rec.targetColumn ?? 'Unsupervised (No Target)'}
                          </span>
                          {isPhase2Selected && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-semibold text-blue-700">
                                Selected in Phase 2
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <h2 className="mt-1 text-lg font-semibold text-slate-900">
                        {rec.objectiveTitle}
                      </h2>
                      {rec.datasetCharacteristicsConsidered.length > 0 && (
                        <p className="mt-1.5 text-xs text-slate-500">
                          <span className="font-medium text-slate-700">
                            Dataset Signals Factored:{' '}
                          </span>
                          {rec.datasetCharacteristicsConsidered.join(' · ')}
                        </p>
                      )}
                    </div>

                    {/* #1 Best-Suited Algorithm Highlight */}
                    {bestAlg && (
                      <div className="border-b border-slate-200 bg-slate-50/70 px-6 py-5">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex items-start gap-3">
                            <Award
                              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
                              aria-hidden="true"
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                <span className="font-semibold text-emerald-700">
                                  Rank #1 · Best-Suited Algorithm
                                </span>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-600">
                                  {bestAlg.algorithmFamily}
                                </span>
                              </div>
                              <h3 className="mt-1 text-base font-bold text-slate-900">
                                {bestAlg.algorithmName}
                              </h3>
                              <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-700">
                                {rec.bestAlgorithmSummary}
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0 text-left sm:text-right">
                            <p className="text-[11px] font-medium text-slate-500">
                              Suitability Score
                            </p>
                            <p className="font-mono text-2xl font-bold tabular-nums text-emerald-700">
                              {bestAlg.suitabilityScore}
                              <span className="text-xs font-normal text-slate-400">
                                /100
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-4 pl-8 text-xs md:grid-cols-3">
                          <div>
                            <p className="font-semibold text-slate-900">
                              Dataset Strengths
                            </p>
                            <ul className="mt-1.5 space-y-1 text-slate-600">
                              {bestAlg.strengthsForDataset.map((s, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <span className="text-emerald-700" aria-hidden="true">
                                    —
                                  </span>
                                  <span>{s}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">
                              Trade-offs &amp; Risks
                            </p>
                            <ul className="mt-1.5 space-y-1 text-slate-600">
                              {bestAlg.tradeoffsAndRisks.map((t, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <span className="text-amber-700" aria-hidden="true">
                                    —
                                  </span>
                                  <span>{t}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">
                              Preprocessing Prerequisites
                            </p>
                            <ul className="mt-1.5 space-y-1 text-slate-600">
                              {bestAlg.keyPreprocessingPrerequisites.map(
                                (p, i) => (
                                  <li key={i} className="flex items-start gap-1.5">
                                    <span className="text-slate-400" aria-hidden="true">
                                      —
                                    </span>
                                    <span>{p}</span>
                                  </li>
                                )
                              )}
                            </ul>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Full Ranked Candidates Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-white text-slate-500">
                            <th className="py-2.5 pl-6 pr-3 font-medium whitespace-nowrap">
                              Rank
                            </th>
                            <th className="py-2.5 px-3 font-medium">
                              Algorithm &amp; Family
                            </th>
                            <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">
                              Suitability
                            </th>
                            <th className="py-2.5 px-3 font-medium">
                              Dataset Fit Rationale
                            </th>
                            <th className="py-2.5 pl-3 pr-6 font-medium">
                              Trade-offs &amp; Prerequisites
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {rec.rankedAlgorithms.map((alg) => (
                            <tr
                              key={`${rec.objectiveId}-rank-${alg.rank}`}
                              className={
                                alg.rank === 1
                                  ? 'bg-emerald-50/20'
                                  : 'hover:bg-slate-50/70'
                              }
                            >
                              <td className="py-3.5 pl-6 pr-3 align-top font-mono font-semibold tabular-nums whitespace-nowrap">
                                <span
                                  className={
                                    alg.rank === 1
                                      ? 'text-emerald-700'
                                      : 'text-slate-500'
                                  }
                                >
                                  #{alg.rank}
                                </span>
                              </td>
                              <td className="py-3.5 px-3 align-top whitespace-nowrap">
                                <p className="font-semibold text-slate-900">
                                  {alg.algorithmName}
                                </p>
                                <p className="mt-0.5 text-slate-500">
                                  {alg.algorithmFamily}
                                </p>
                              </td>
                              <td className="py-3.5 px-3 align-top text-right font-mono font-semibold tabular-nums whitespace-nowrap text-slate-900">
                                {alg.suitabilityScore}/100
                              </td>
                              <td className="py-3.5 px-3 align-top leading-relaxed text-slate-700 max-w-md">
                                {alg.justification}
                              </td>
                              <td className="py-3.5 pl-3 pr-6 align-top leading-relaxed text-slate-600 max-w-sm">
                                {alg.tradeoffsAndRisks.length > 0 && (
                                  <p>
                                    <span className="font-medium text-slate-800">
                                      Trade-off:{' '}
                                    </span>
                                    {alg.tradeoffsAndRisks[0]}
                                  </p>
                                )}
                                {alg.keyPreprocessingPrerequisites.length > 0 && (
                                  <p className="mt-1">
                                    <span className="font-medium text-slate-800">
                                      Prep:{' '}
                                    </span>
                                    {alg.keyPreprocessingPrerequisites.join('; ')}
                                  </p>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Sub-Tab 2: Statistical & Analytical Techniques */}
          {subTab === 'statistics' && (
            <section className="rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-6 py-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Recommended Statistical Tests &amp; Analytical Techniques
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Hypothesis tests, association metrics, decomposition, and multivariate methods mapped directly to your dataset columns.
                </p>
              </div>

              {filteredStatTechniques.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-slate-500">
                  No statistical techniques match your current filter.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {filteredStatTechniques.map((tech, idx) => {
                    const linkedObjective = tech.relatedObjectiveId
                      ? phase2Analysis.objectives.find(
                          (o) => o.id === tech.relatedObjectiveId
                        )
                      : null;

                    return (
                      <article key={tech.id} className="px-6 py-5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span className="font-mono font-semibold text-slate-400 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-semibold text-blue-700">
                            {tech.category}
                          </span>
                          {linkedObjective && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-500">
                                Supports: {linkedObjective.title}
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className="mt-1 text-base font-semibold text-slate-900">
                          {tech.techniqueName}
                        </h3>
                        <p className="mt-1 text-sm text-slate-600">
                          {tech.purposeAndInsight}
                        </p>

                        <div className="mt-4 grid grid-cols-1 gap-4 text-xs lg:grid-cols-12">
                          <div className="lg:col-span-5">
                            <p className="font-semibold text-slate-900">
                              Applicable Columns
                            </p>
                            <p className="mt-1 font-mono text-slate-800">
                              {tech.applicableColumns.length > 0
                                ? tech.applicableColumns.join(', ')
                                : 'Dataset-wide'}
                            </p>
                          </div>

                          <div className="lg:col-span-7">
                            <p className="font-semibold text-slate-900">
                              How It Applies to This Dataset
                            </p>
                            <p className="mt-1 leading-relaxed text-slate-700">
                              {tech.applicationToDataset}
                            </p>
                          </div>
                        </div>

                        {tech.assumptionsAndDataChecks.length > 0 && (
                          <div className="mt-3.5 border-t border-slate-200/70 pt-3 text-xs">
                            <span className="font-semibold text-slate-700">
                              Assumptions &amp; Preconditions:{' '}
                            </span>
                            <span className="text-slate-600">
                              {tech.assumptionsAndDataChecks.join(' · ')}
                            </span>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};

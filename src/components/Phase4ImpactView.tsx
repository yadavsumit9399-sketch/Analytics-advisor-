import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Check,
  Copy,
  Download,
  Info,
  Printer,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  DatasetProfile,
  IssueSeverity,
  Phase2AnalysisResult,
  Phase3AdvisoryResult,
  Phase4BusinessImpactResult,
} from '../types/analytics';
import {
  buildAdvisoryMarkdown,
  copyTextToClipboard,
  downloadTextFile,
  sanitizeBaseFileName,
} from '../utils/reportExporter';

interface Phase4ImpactViewProps {
  profile: DatasetProfile | null;
  phase2Analysis: Phase2AnalysisResult | null;
  phase3Advisory: Phase3AdvisoryResult | null;
  phase4Result: Phase4BusinessImpactResult | null;
  isLoading: boolean;
  errorMessage: string | null;
  onGenerate: () => void;
  onGoToPhase1: () => void;
  onGoToPhase2: () => void;
  onGoToPhase3: () => void;
}

const RISK_SEVERITY_META: Record<
  IssueSeverity,
  {
    label: string;
    textColor: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  critical: { label: 'Critical Risk', textColor: 'text-red-700', Icon: AlertCircle },
  warning: { label: 'Caution', textColor: 'text-amber-700', Icon: AlertTriangle },
  info: { label: 'Consideration', textColor: 'text-blue-700', Icon: Info },
};

export const Phase4ImpactView: React.FC<Phase4ImpactViewProps> = ({
  profile,
  phase2Analysis,
  phase3Advisory,
  phase4Result,
  isLoading,
  errorMessage,
  onGenerate,
  onGoToPhase1,
  onGoToPhase2,
  onGoToPhase3,
}) => {
  const [riskFilter, setRiskFilter] = useState<'all' | IssueSeverity>('all');
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const filteredRisks = useMemo(() => {
    if (!phase4Result) return [];
    if (riskFilter === 'all') return phase4Result.limitationsAndRisks;
    return phase4Result.limitationsAndRisks.filter((r) => r.severity === riskFilter);
  }, [phase4Result, riskFilter]);

  const buildBundle = () => {
    if (!profile) return null;
    return {
      exportedAtIso: new Date().toISOString(),
      datasetProfile: profile,
      phase2Objectives: phase2Analysis,
      phase3Methodology: phase3Advisory,
      phase4BusinessImpact: phase4Result,
    };
  };

  const handleCopyMarkdown = async () => {
    const bundle = buildBundle();
    if (!bundle) return;
    const md = buildAdvisoryMarkdown(bundle);
    const success = await copyTextToClipboard(md);
    if (success) {
      setCopiedMarkdown(true);
      window.setTimeout(() => setCopiedMarkdown(false), 2200);
    }
  };

  const handleDownloadMarkdown = () => {
    const bundle = buildBundle();
    if (!bundle || !profile) return;
    const md = buildAdvisoryMarkdown(bundle);
    const base = sanitizeBaseFileName(profile.fileName);
    downloadTextFile(md, `${base}_analytics_advisory.md`, 'text/markdown;charset=utf-8');
  };

  const handleDownloadJson = () => {
    const bundle = buildBundle();
    if (!bundle || !profile) return;
    const json = JSON.stringify(bundle, null, 2);
    const base = sanitizeBaseFileName(profile.fileName);
    downloadTextFile(
      json,
      `${base}_analytics_advisory.json`,
      'application/json;charset=utf-8'
    );
  };

  const handlePrintReport = () => {
    window.print();
  };

  if (!profile) {
    return (
      <div className="mx-auto max-w-4xl py-8">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center sm:px-10">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            <Briefcase className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Upload a dataset to generate business impact &amp; risk insights
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
            Phase 4 synthesizes stakeholder use cases, measurable KPIs, and dataset-specific limitations once Phases 1 and 2 are complete.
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
            Business applications, expected KPIs, and limitations build directly on the analytical objectives identified in Phase 2 for{' '}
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
      {/* Header & Export Toolbar */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Phase 4 · Business Impact, KPIs &amp; Limitations</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">{profile.fileName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {phase2Analysis.objectives.length} objectives
              {phase3Advisory
                ? ` · ${phase3Advisory.objectiveRecommendations.length} ranked plans`
                : ''}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Business Applications, Expected Outcomes &amp; Risks
          </h1>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2 self-start lg:self-auto shrink-0">
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            {copiedMarkdown ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedMarkdown ? 'Copied Markdown' : 'Copy Markdown'}
          </button>

          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export .md
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export .json
          </button>

          <button
            type="button"
            onClick={handlePrintReport}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={onGenerate}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isLoading ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isLoading
              ? 'Generating Brief...'
              : phase4Result
              ? 'Regenerate Brief'
              : 'Generate Business Brief'}
          </button>
        </div>
      </div>

      {/* Error State Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="no-print flex flex-col justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-red-900">
                Unable to generate business impact brief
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
            Retry Brief
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div
          className="space-y-4"
          aria-busy="true"
          aria-label="Generating business impact and limitations brief"
        >
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="h-4 w-56 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="mt-2 h-4 w-4/5 animate-pulse rounded bg-slate-100" />
          </div>
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="h-4 w-60 animate-pulse rounded bg-slate-200" />
              <div className="mt-4 h-28 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {/* Ready State before first generation */}
      {!isLoading && !phase4Result && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="px-6 py-8 sm:px-8">
            <h2 className="text-base font-semibold text-slate-900">
              Ready to synthesize business outcomes and risk caveats
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
              Phase 4 translates your dataset profile and analytical objectives
              {phase3Advisory
                ? ' (alongside Phase 3 model rankings)'
                : ''}{' '}
              into concrete stakeholder workflows, measurable KPIs, and candid analytical caveats such as leakage, bias, small sample size, missing confounders, and drift.
            </p>

            {!phase3Advisory && (
              <p className="mt-3 text-xs text-amber-800">
                Tip: Generating Phase 3 ML &amp; Statistical recommendations first enriches this brief with model-specific constraints, or you can generate Phase 4 directly now.{' '}
                <button
                  type="button"
                  onClick={onGoToPhase3}
                  className="font-semibold underline hover:text-amber-900"
                >
                  Open Phase 3
                </button>
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onGenerate}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Briefcase className="h-4 w-4" aria-hidden="true" />
                Generate Business Brief
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Populated Phase 4 View */}
      {!isLoading && phase4Result && (
        <>
          {/* Executive Takeaway */}
          <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
            <p className="text-xs font-medium text-slate-500">
              Executive Business Takeaway
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
              {phase4Result.executiveTakeaway}
            </p>
          </section>

          {/* 01. Potential Business Applications */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2.5 border-b border-slate-200 px-6 py-4">
              <Briefcase className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  01. Potential Business Applications
                </h2>
                <p className="text-xs text-slate-500">
                  Actionable operational workflows for domain stakeholders grounded in dataset fields.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {phase4Result.businessApplications.map((app, idx) => (
                <article key={app.id} className="px-6 py-4">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-mono font-semibold text-slate-400 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-semibold text-blue-700">
                      {app.targetAudience}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-500">
                      Objective: {app.relatedObjectiveTitle}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">
                    {app.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">
                    {app.operationalWorkflow}
                  </p>
                  {app.referencedColumns.length > 0 && (
                    <p className="mt-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        Key Fields:{' '}
                      </span>
                      <span className="font-mono text-slate-800">
                        {app.referencedColumns.join(', ')}
                      </span>
                    </p>
                  )}
                </article>
              ))}
            </div>
          </section>

          {/* 02. Expected Outcomes & KPIs */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2.5 border-b border-slate-200 px-6 py-4">
              <TrendingUp className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  02. Expected Outcomes &amp; Value KPIs
                </h2>
                <p className="text-xs text-slate-500">
                  Measurable success indicators and validation designs to track realized business value.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                    <th className="py-2.5 pl-6 pr-3 font-medium">KPI</th>
                    <th className="py-2.5 px-3 font-medium">Expected Value / Impact</th>
                    <th className="py-2.5 px-3 font-medium">Measurement Approach</th>
                    <th className="py-2.5 pl-3 pr-6 font-medium whitespace-nowrap">
                      Cadence
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {phase4Result.expectedOutcomes.map((kpi) => (
                    <tr key={kpi.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pl-6 pr-3 align-top font-semibold text-slate-900">
                        {kpi.kpiName}
                      </td>
                      <td className="py-3.5 px-3 align-top leading-relaxed text-slate-700">
                        {kpi.expectedImpact}
                      </td>
                      <td className="py-3.5 px-3 align-top leading-relaxed text-slate-600">
                        {kpi.measurementApproach}
                      </td>
                      <td className="py-3.5 pl-3 pr-6 align-top font-mono text-slate-600 whitespace-nowrap">
                        {kpi.timeframeOrCadence}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 03. Limitations, Risks & Caveats */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    03. Limitations, Analytical Risks &amp; Caveats
                  </h2>
                  <p className="text-xs text-slate-500">
                    Leakage, bias, sample power, confounding, causality, and drift safeguards specific to this dataset.
                  </p>
                </div>
              </div>

              <div
                role="group"
                aria-label="Filter risks by severity"
                className="no-print flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto"
              >
                {(['all', 'critical', 'warning', 'info'] as const).map((sev) => {
                  const count =
                    sev === 'all'
                      ? phase4Result.limitationsAndRisks.length
                      : phase4Result.limitationsAndRisks.filter(
                          (r) => r.severity === sev
                        ).length;
                  const label =
                    sev === 'all'
                      ? 'All'
                      : sev === 'critical'
                      ? 'Critical'
                      : sev === 'warning'
                      ? 'Caution'
                      : 'Consideration';
                  return (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setRiskFilter(sev)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        riskFilter === sev
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredRisks.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-slate-500">
                No risks match the selected severity filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {filteredRisks.map((risk) => {
                  const meta = RISK_SEVERITY_META[risk.severity];
                  const Icon = meta.Icon;
                  return (
                    <article key={risk.id} className="px-6 py-4">
                      <div className="flex items-start gap-3">
                        <Icon
                          className={`mt-0.5 h-4 w-4 shrink-0 ${meta.textColor}`}
                          aria-hidden="true"
                        />
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            <span className={`font-semibold ${meta.textColor}`}>
                              {meta.label}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-medium text-slate-600">
                              {risk.category}
                            </span>
                          </div>
                          <h3 className="mt-1 text-sm font-semibold text-slate-900">
                            {risk.title}
                          </h3>
                          <div className="mt-2 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                            <div>
                              <span className="font-medium text-slate-500">
                                Dataset Evidence:{' '}
                              </span>
                              <span className="text-slate-700">
                                {risk.datasetEvidence}
                              </span>
                            </div>
                            <div>
                              <span className="font-medium text-slate-500">
                                Mitigation:{' '}
                              </span>
                              <span className="text-slate-800">
                                {risk.mitigationStrategy}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* 04. Recommended Next Steps & Concise Platform Feature Summary */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
              <h2 className="text-base font-semibold text-slate-900">
                04. Recommended Implementation Sequence
              </h2>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700">
                {phase4Result.recommendedNextSteps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono font-semibold text-slate-400 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
              <h2 className="text-base font-semibold text-slate-900">
                Advisory Pipeline Summary
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                End-to-end capabilities executed for {profile.fileName}
              </p>
              <dl className="mt-3 divide-y divide-slate-200/80 text-xs">
                <div className="flex justify-between gap-4 py-2">
                  <dt className="font-medium text-slate-700">
                    Phase 1 · Ingestion &amp; Profiling
                  </dt>
                  <dd className="font-mono tabular-nums text-slate-600 text-right">
                    {profile.rowCount.toLocaleString()} rows × {profile.columnCount} cols ·{' '}
                    {profile.issues.length} findings
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="font-medium text-slate-700">
                    Phase 2 · Objectives &amp; Variables
                  </dt>
                  <dd className="font-mono tabular-nums text-slate-600 text-right">
                    {phase2Analysis.objectives.length} objectives ({phase2Analysis.datasetDomain})
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="font-medium text-slate-700">
                    Phase 3 · ML &amp; Statistical Advisory
                  </dt>
                  <dd className="font-mono tabular-nums text-slate-600 text-right">
                    {phase3Advisory
                      ? `${phase3Advisory.objectiveRecommendations.length} model rankings · ${phase3Advisory.statisticalTechniques.length} tests`
                      : 'Optional — not yet run'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="font-medium text-slate-700">
                    Phase 4 · Impact &amp; Governance
                  </dt>
                  <dd className="font-mono tabular-nums text-slate-600 text-right">
                    {phase4Result.businessApplications.length} use cases ·{' '}
                    {phase4Result.limitationsAndRisks.length} risks
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </>
      )}
    </div>
  );
};

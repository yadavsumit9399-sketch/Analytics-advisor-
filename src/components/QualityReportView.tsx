import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { DatasetProfile, IssueSeverity } from '../types/analytics';

interface QualityReportViewProps {
  profile: DatasetProfile;
}

const SEVERITY_META: Record<
  IssueSeverity,
  {
    label: string;
    textColor: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  critical: {
    label: 'Critical',
    textColor: 'text-red-700',
    Icon: AlertCircle,
  },
  warning: {
    label: 'Warning',
    textColor: 'text-amber-700',
    Icon: AlertTriangle,
  },
  info: {
    label: 'Advisory',
    textColor: 'text-blue-700',
    Icon: Info,
  },
};

export const QualityReportView: React.FC<QualityReportViewProps> = ({ profile }) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | IssueSeverity>('all');

  const counts = useMemo(() => {
    return {
      all: profile.issues.length,
      critical: profile.issues.filter((i) => i.severity === 'critical').length,
      warning: profile.issues.filter((i) => i.severity === 'warning').length,
      info: profile.issues.filter((i) => i.severity === 'info').length,
    };
  }, [profile.issues]);

  const filteredIssues = useMemo(() => {
    if (severityFilter === 'all') return profile.issues;
    return profile.issues.filter((i) => i.severity === severityFilter);
  }, [profile.issues, severityFilter]);

  return (
    <div className="space-y-6">
      {/* Issues List Section */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Data Quality &amp; Anomaly Report
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Automated checks across completeness, schema consistency, distributions, and modeling readiness.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter issues by severity"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto"
          >
            {(['all', 'critical', 'warning', 'info'] as const).map((sev) => {
              const active = severityFilter === sev;
              const label =
                sev === 'all'
                  ? 'All'
                  : sev === 'critical'
                  ? 'Critical'
                  : sev === 'warning'
                  ? 'Warning'
                  : 'Advisory';
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label} ({counts[sev]})
                </button>
              );
            })}
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <CheckCircle2 className="h-8 w-8 text-emerald-700" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-900">
              {profile.issues.length === 0
                ? 'No data quality issues detected'
                : 'No findings match the selected severity filter'}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              {profile.issues.length === 0
                ? 'Your dataset passed completeness, duplicate, and type consistency checks.'
                : 'Select another severity filter above to review remaining advisories.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredIssues.map((issue) => {
              const meta = SEVERITY_META[issue.severity];
              const Icon = meta.Icon;
              return (
                <article key={issue.id} className="px-5 py-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <Icon
                        className={`mt-0.5 h-4 w-4 shrink-0 ${meta.textColor}`}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span className={`font-semibold ${meta.textColor}`}>
                            {meta.label}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-medium text-slate-600">{issue.category}</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {issue.metricSummary}
                          </span>
                        </div>
                        <h3 className="mt-1 text-sm font-semibold text-slate-900">
                          {issue.title}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">
                          {issue.description}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 pl-7 text-xs sm:grid-cols-2">
                    <div>
                      <span className="font-medium text-slate-500">Affected Columns: </span>
                      <span className="font-mono text-slate-800">
                        {issue.affectedColumns.join(', ')}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-slate-500">Recommended Action: </span>
                      <span className="text-slate-800">{issue.recommendation}</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Preprocessing Plan Summary Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Preprocessing Pipeline Checklist
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Grouped remediation steps derived from the automated audit for downstream AI analysis and modeling.
          </p>
        </div>

        {profile.preprocessingSummary.length === 0 ? (
          <div className="px-5 py-8 text-sm text-slate-500">
            No preprocessing transformations are required based on current dataset heuristics.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Pipeline Stage</th>
                  <th className="py-2.5 px-3">Target Columns</th>
                  <th className="py-2.5 pl-3 pr-5">Primary Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {profile.preprocessingSummary.map((item) => (
                  <tr key={item.category} className="hover:bg-slate-50/60">
                    <td className="py-3 pl-5 pr-3 font-medium text-slate-900 whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-700">
                      {item.columns.join(', ')}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-xs leading-relaxed text-slate-600">
                      {item.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

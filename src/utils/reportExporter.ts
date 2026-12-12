import {
  DatasetProfile,
  Phase2AnalysisResult,
  Phase3AdvisoryResult,
  Phase4BusinessImpactResult,
} from '../types/analytics';
import { formatBytes } from './fileParser';

export interface AdvisoryExportBundle {
  exportedAtIso: string;
  datasetProfile: DatasetProfile;
  phase2Objectives: Phase2AnalysisResult | null;
  phase3Methodology: Phase3AdvisoryResult | null;
  phase4BusinessImpact: Phase4BusinessImpactResult | null;
}

export function buildAdvisoryMarkdown(bundle: AdvisoryExportBundle): string {
  const {
    datasetProfile,
    phase2Objectives,
    phase3Methodology,
    phase4BusinessImpact,
  } = bundle;

  const lines: string[] = [];

  lines.push(`# AI-Powered Data Analytics Advisory Report`);
  lines.push('');
  lines.push(`- **Dataset:** \`${datasetProfile.fileName}\``);
  lines.push(
    `- **Dimensions:** ${datasetProfile.rowCount.toLocaleString()} rows × ${datasetProfile.columnCount} columns (${formatBytes(datasetProfile.fileSizeBytes)})`
  );
  lines.push(
    `- **Completeness:** ${(100 - datasetProfile.totalMissingPct).toFixed(1)}% populated (${datasetProfile.totalMissingCells.toLocaleString()} missing cells)`
  );
  lines.push(
    `- **Duplicate Rows:** ${datasetProfile.duplicateRowCount.toLocaleString()} (${datasetProfile.duplicateRowPct.toFixed(1)}%)`
  );
  lines.push(`- **Generated:** ${new Date(bundle.exportedAtIso).toUTCString()}`);
  lines.push('');

  // Phase 1
  lines.push(`## 1. Automated Data Profile & Quality Findings`);
  lines.push('');
  lines.push(`| Column | Type | Missing | Unique | Notes |`);
  lines.push(`| --- | --- | --- | --- | --- |`);
  datasetProfile.columns.forEach((col) => {
    const safeName = col.name.replace(/\|/g, '\\|');
    const notes = col.preprocessingNeeds.slice(0, 2).join('; ') || 'Clean';
    lines.push(
      `| \`${safeName}\` | ${col.inferredType} | ${col.missingCount} (${col.missingPct.toFixed(1)}%) | ${col.uniqueCount} | ${notes.replace(/\|/g, '\\|')} |`
    );
  });
  lines.push('');

  if (datasetProfile.issues.length > 0) {
    lines.push(`### Detected Quality & Preprocessing Issues`);
    lines.push('');
    datasetProfile.issues.forEach((issue) => {
      lines.push(
        `- **[${issue.severity.toUpperCase()}] ${issue.title}** (${issue.category}): ${issue.description} *Action:* ${issue.recommendation}`
      );
    });
    lines.push('');
  }

  // Phase 2
  if (phase2Objectives) {
    lines.push(`## 2. Analytical Objectives & Variable Mapping`);
    lines.push('');
    lines.push(`**Inferred Domain:** ${phase2Objectives.datasetDomain}`);
    lines.push('');
    lines.push(phase2Objectives.executiveSummary);
    lines.push('');

    phase2Objectives.objectives.forEach((obj, idx) => {
      lines.push(`### 2.${idx + 1}. ${obj.title} (${obj.taskType} · ${obj.priority} Priority)`);
      lines.push(`- **Business Question:** ${obj.businessQuestion}`);
      lines.push(`- **Expected Impact:** ${obj.businessImpact}`);
      lines.push(
        `- **Target Variable:** ${obj.targetVariable.columnName ? `\`${obj.targetVariable.columnName}\`` : 'Unsupervised (No Target Column)'} — ${obj.targetVariable.problemSubtype}`
      );
      if (obj.inputFeatures.length > 0) {
        lines.push(
          `- **Input Features:** ${obj.inputFeatures
            .map((f) => `\`${f.columnName}\` (${f.role})`)
            .join(', ')}`
        );
      }
      if (obj.excludedColumns.length > 0) {
        lines.push(
          `- **Excluded Columns:** ${obj.excludedColumns
            .map((e) => `\`${e.columnName}\` (${e.reason})`)
            .join('; ')}`
        );
      }
      if (obj.recommendedMetrics.length > 0) {
        lines.push(`- **Evaluation Metrics:** ${obj.recommendedMetrics.join(', ')}`);
      }
      lines.push('');
    });
  }

  // Phase 3
  if (phase3Methodology) {
    lines.push(`## 3. ML Algorithm Rankings & Statistical Methods (Advisory)`);
    lines.push('');
    lines.push(phase3Methodology.advisoryOverview);
    lines.push('');

    phase3Methodology.objectiveRecommendations.forEach((rec) => {
      lines.push(`### ${rec.objectiveTitle}`);
      if (rec.rankedAlgorithms[0]) {
        lines.push(
          `**#1 Best-Suited Algorithm:** ${rec.rankedAlgorithms[0].algorithmName} (${rec.rankedAlgorithms[0].suitabilityScore}/100) — ${rec.bestAlgorithmSummary}`
        );
        lines.push('');
      }
      rec.rankedAlgorithms.forEach((alg) => {
        lines.push(
          `- **Rank #${alg.rank}: ${alg.algorithmName}** (${alg.algorithmFamily}, ${alg.suitabilityScore}/100) — ${alg.justification}`
        );
      });
      lines.push('');
    });

    if (phase3Methodology.statisticalTechniques.length > 0) {
      lines.push(`### Recommended Statistical & Analytical Techniques`);
      lines.push('');
      phase3Methodology.statisticalTechniques.forEach((tech) => {
        const cols =
          tech.applicableColumns.length > 0
            ? tech.applicableColumns.map((c) => `\`${c}\``).join(', ')
            : 'Dataset-wide';
        lines.push(
          `- **${tech.techniqueName}** (${tech.category} · Columns: ${cols}): ${tech.applicationToDataset}`
        );
      });
      lines.push('');
    }
  }

  // Phase 4
  if (phase4BusinessImpact) {
    lines.push(`## 4. Business Applications, Expected Outcomes & Limitations`);
    lines.push('');
    lines.push(phase4BusinessImpact.executiveTakeaway);
    lines.push('');

    if (phase4BusinessImpact.businessApplications.length > 0) {
      lines.push(`### Potential Business Applications`);
      lines.push('');
      phase4BusinessImpact.businessApplications.forEach((app) => {
        lines.push(
          `- **${app.title}** (*${app.targetAudience}*): ${app.operationalWorkflow}`
        );
      });
      lines.push('');
    }

    if (phase4BusinessImpact.expectedOutcomes.length > 0) {
      lines.push(`### Expected Outcomes & KPIs`);
      lines.push('');
      phase4BusinessImpact.expectedOutcomes.forEach((kpi) => {
        lines.push(
          `- **${kpi.kpiName}** (${kpi.timeframeOrCadence}): ${kpi.expectedImpact} *Measurement:* ${kpi.measurementApproach}`
        );
      });
      lines.push('');
    }

    if (phase4BusinessImpact.limitationsAndRisks.length > 0) {
      lines.push(`### Limitations, Risks & Caveats`);
      lines.push('');
      phase4BusinessImpact.limitationsAndRisks.forEach((risk) => {
        lines.push(
          `- **[${risk.severity.toUpperCase()}] ${risk.title}** (${risk.category}): ${risk.datasetEvidence} *Mitigation:* ${risk.mitigationStrategy}`
        );
      });
      lines.push('');
    }

    if (phase4BusinessImpact.recommendedNextSteps.length > 0) {
      lines.push(`### Recommended Next Steps`);
      lines.push('');
      phase4BusinessImpact.recommendedNextSteps.forEach((step, idx) => {
        lines.push(`${idx + 1}. ${step}`);
      });
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function downloadTextFile(
  content: string,
  fileName: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function sanitizeBaseFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
  return base || 'dataset';
}

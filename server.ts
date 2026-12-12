import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const REQUEST_TIMEOUT_MS = 45000;
const MAX_RETRIES = 2;

interface CompactColumnInput {
  name: string;
  inferredType: string;
  missingPct: number;
  uniqueCount: number;
  isConstant: boolean;
  isIdLike: boolean;
  hasMixedTypes: boolean;
}

interface CompactProfileInput {
  fileName: string;
  fileExtension: string;
  rowCount: number;
  columnCount: number;
  totalColumnsInSource: number;
  columnsTruncated: boolean;
  duplicateRowCount: number;
  totalMissingPct: number;
  typeBreakdown: Record<string, number>;
  columns: CompactColumnInput[];
  qualityIssues: unknown[];
  sampleRows: Record<string, unknown>[];
}

const OBJECTIVE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    datasetDomain: {
      type: Type.STRING,
      description:
        'Concise domain classification inferred from the dataset columns and sample values (e.g., SaaS Subscription & Churn, Retail Sales & Inventory, IoT Sensor Telemetry, Healthcare Patient Readmissions).',
    },
    executiveSummary: {
      type: Type.STRING,
      description:
        'Two to three sentence plain-English summary of what this dataset captures, its analytical strengths, and primary data readiness considerations.',
    },
    keyAnalyticalThemes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '3 to 5 short analytical themes supported by this schema (e.g., Customer Retention Drivers, Revenue Skew & VIP Outliers).',
    },
    objectives: {
      type: Type.ARRAY,
      description:
        '3 to 5 distinct, high-value analytical or predictive objectives tailored specifically to the uploaded dataset.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: {
            type: Type.STRING,
            description: 'Short kebab-case identifier such as obj-churn-prediction.',
          },
          title: {
            type: Type.STRING,
            description: 'Clear, specific objective title grounded in the dataset domain.',
          },
          taskType: {
            type: Type.STRING,
            enum: [
              'Classification',
              'Regression',
              'Time-Series Forecasting',
              'Clustering / Segmentation',
              'Anomaly Detection',
              'Root-Cause Analysis',
              'Optimization',
            ],
            description: 'Primary analytical or machine learning task category.',
          },
          priority: {
            type: Type.STRING,
            enum: ['High', 'Medium', 'Exploratory'],
            description: 'Recommended priority given business impact and data readiness.',
          },
          businessQuestion: {
            type: Type.STRING,
            description:
              'Specific decision-oriented question this analysis answers.',
          },
          businessImpact: {
            type: Type.STRING,
            description:
              'Concrete operational or financial decision enabled by this objective.',
          },
          targetVariable: {
            type: Type.OBJECT,
            properties: {
              columnName: {
                type: Type.STRING,
                nullable: true,
                description:
                  'Exact column name from the dataset to predict or explain, or null if unsupervised (e.g., Clustering / Segmentation or Anomaly Detection without labels).',
              },
              problemSubtype: {
                type: Type.STRING,
                description:
                  'Specific framing such as Binary Classification, Continuous Regression, Multi-Period Forecasting, or Unsupervised Clustering.',
              },
              rationale: {
                type: Type.STRING,
                description:
                  'Why this column is the appropriate target (or why unsupervised framing is recommended).',
              },
            },
            required: ['columnName', 'problemSubtype', 'rationale'],
          },
          inputFeatures: {
            type: Type.ARRAY,
            description:
              'Relevant predictor/grouping columns from the actual dataset schema.',
            items: {
              type: Type.OBJECT,
              properties: {
                columnName: {
                  type: Type.STRING,
                  description: 'Exact column name from the uploaded dataset.',
                },
                role: {
                  type: Type.STRING,
                  enum: [
                    'Primary Predictor',
                    'Contextual / Grouping',
                    'Temporal Index',
                    'Auxiliary / Post-Cleaning',
                  ],
                },
                rationale: {
                  type: Type.STRING,
                  description:
                    'Short explanation of how this column contributes and any cleaning needed.',
                },
              },
              required: ['columnName', 'role', 'rationale'],
            },
          },
          excludedColumns: {
            type: Type.ARRAY,
            description:
              'Columns from the dataset that should be excluded from this objective (e.g., IDs, constant columns, >50% missing, or post-outcome leakage fields).',
            items: {
              type: Type.OBJECT,
              properties: {
                columnName: {
                  type: Type.STRING,
                  description: 'Exact column name from the uploaded dataset.',
                },
                reason: {
                  type: Type.STRING,
                  description: 'Why this column should be excluded.',
                },
              },
              required: ['columnName', 'reason'],
            },
          },
          recommendedMetrics: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              '2 to 4 concrete evaluation metrics suited to the task type (e.g., ROC-AUC, PR-AUC, RMSE, Silhouette Score).',
          },
          dataReadinessCaveats: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Specific caveats derived from the Phase 1 quality findings that affect this objective.',
          },
        },
        required: [
          'id',
          'title',
          'taskType',
          'priority',
          'businessQuestion',
          'businessImpact',
          'targetVariable',
          'inputFeatures',
          'excludedColumns',
          'recommendedMetrics',
          'dataReadinessCaveats',
        ],
      },
    },
  },
  required: [
    'datasetDomain',
    'executiveSummary',
    'keyAnalyticalThemes',
    'objectives',
  ],
};

interface Phase2ObjectiveInput {
  id: string;
  title: string;
  taskType: string;
  priority: string;
  targetVariable?: { columnName?: string | null; problemSubtype?: string };
  inputFeatures?: { columnName: string; role: string }[];
  excludedColumns?: { columnName: string; reason: string }[];
}

const METHODOLOGY_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    advisoryOverview: {
      type: Type.STRING,
      description:
        'Concise overview of how the dataset size, feature composition, and quality profile shape algorithm and statistical method selection. Explicitly framed as advisory guidance.',
    },
    datasetModelingConstraints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '3 to 5 key dataset constraints (e.g., sample size, missingness, skew, outliers, high cardinality, mixed types) affecting modeling choices.',
    },
    objectiveRecommendations: {
      type: Type.ARRAY,
      description:
        'One recommendation block per Phase 2 analytical objective, ranking suitable ML algorithms dynamically without restricting to any fixed list.',
      items: {
        type: Type.OBJECT,
        properties: {
          objectiveId: {
            type: Type.STRING,
            description: 'Exact objective id from the provided Phase 2 objectives.',
          },
          objectiveTitle: {
            type: Type.STRING,
            description: 'Title of the Phase 2 objective.',
          },
          taskType: {
            type: Type.STRING,
            enum: [
              'Classification',
              'Regression',
              'Time-Series Forecasting',
              'Clustering / Segmentation',
              'Anomaly Detection',
              'Root-Cause Analysis',
              'Optimization',
            ],
          },
          targetColumn: {
            type: Type.STRING,
            nullable: true,
            description: 'Target column name or null if unsupervised.',
          },
          bestAlgorithmSummary: {
            type: Type.STRING,
            description:
              'Clear 2-3 sentence justification explaining why the Rank 1 algorithm is the #1 best fit for this objective given dataset characteristics (e.g. non-linearity, sample size, imbalance, cardinality, interpretability).',
          },
          datasetCharacteristicsConsidered: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              '3 to 5 concrete dataset traits factored into the ranking (e.g., small N, skewed numeric target, mixed categorical/numeric schema).',
          },
          rankedAlgorithms: {
            type: Type.ARRAY,
            description:
              '3 to 4 dynamically selected algorithms ranked from Rank 1 (best fit) downward.',
            items: {
              type: Type.OBJECT,
              properties: {
                rank: {
                  type: Type.INTEGER,
                  description: '1 for best-suited algorithm, 2 for runner-up, etc.',
                },
                algorithmName: {
                  type: Type.STRING,
                  description:
                    'Specific algorithm name dynamically chosen for this problem (e.g., LightGBM Classifier, CatBoost, Regularized Logistic Regression, Cox Proportional Hazards, Isolation Forest, Prophet, HDBSCAN).',
                },
                algorithmFamily: {
                  type: Type.STRING,
                  description:
                    'Broad family such as Gradient Boosted Trees, Linear / Generalized Linear, Time-Series State Space, Density Clustering, or Deep Sequence.',
                },
                suitabilityScore: {
                  type: Type.INTEGER,
                  description: 'Suitability score from 1 to 100 reflecting fit for this dataset.',
                },
                justification: {
                  type: Type.STRING,
                  description:
                    'Why this algorithm ranks here based on dataset shape, feature types, and objective requirements.',
                },
                strengthsForDataset: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                tradeoffsAndRisks: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                keyPreprocessingPrerequisites: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'rank',
                'algorithmName',
                'algorithmFamily',
                'suitabilityScore',
                'justification',
                'strengthsForDataset',
                'tradeoffsAndRisks',
                'keyPreprocessingPrerequisites',
              ],
            },
          },
        },
        required: [
          'objectiveId',
          'objectiveTitle',
          'taskType',
          'targetColumn',
          'bestAlgorithmSummary',
          'datasetCharacteristicsConsidered',
          'rankedAlgorithms',
        ],
      },
    },
    statisticalTechniques: {
      type: Type.ARRAY,
      description:
        '4 to 6 tailored statistical tests and analytical methods (e.g., hypothesis testing, ANOVA, Chi-Square, Spearman correlation, STL decomposition, PCA/UMAP, cohort or survival analysis).',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          techniqueName: { type: Type.STRING },
          category: {
            type: Type.STRING,
            description:
              'Method category such as Hypothesis Testing, Correlation & Association, Time-Series Analysis, Dimensionality Reduction, Cohort / Survival Analysis, or Variance Analysis.',
          },
          applicableColumns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Exact column names from the uploaded dataset where this technique applies.',
          },
          relatedObjectiveId: {
            type: Type.STRING,
            nullable: true,
            description: 'Matching Phase 2 objective id or null if dataset-wide.',
          },
          purposeAndInsight: {
            type: Type.STRING,
            description: 'What statistical question or pattern this method tests.',
          },
          applicationToDataset: {
            type: Type.STRING,
            description:
              'Concrete explanation of how to apply this technique to the specific uploaded columns and what decision it informs.',
          },
          assumptionsAndDataChecks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Assumptions or Phase 1 quality preconditions (e.g., non-normality, missing data, independence, minimum cell counts).',
          },
        },
        required: [
          'id',
          'techniqueName',
          'category',
          'applicableColumns',
          'relatedObjectiveId',
          'purposeAndInsight',
          'applicationToDataset',
          'assumptionsAndDataChecks',
        ],
      },
    },
  },
  required: [
    'advisoryOverview',
    'datasetModelingConstraints',
    'objectiveRecommendations',
    'statisticalTechniques',
  ],
};

const BUSINESS_IMPACT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    executiveTakeaway: {
      type: Type.STRING,
      description:
        'Concise 2-3 sentence executive synthesis connecting the analytical plan to real-world business value and key deployment caveats.',
    },
    businessApplications: {
      type: Type.ARRAY,
      description:
        '3 to 5 concrete, actionable business applications for stakeholders grounded in the dataset columns and objectives.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          targetAudience: {
            type: Type.STRING,
            description:
              'Primary stakeholder team (e.g., Customer Success & Retention, Pricing & Finance, Operations & Maintenance).',
          },
          relatedObjectiveTitle: { type: Type.STRING },
          operationalWorkflow: {
            type: Type.STRING,
            description:
              'How stakeholders act on the analytical outputs in day-to-day operations.',
          },
          referencedColumns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'id',
          'title',
          'targetAudience',
          'relatedObjectiveTitle',
          'operationalWorkflow',
          'referencedColumns',
        ],
      },
    },
    expectedOutcomes: {
      type: Type.ARRAY,
      description:
        '3 to 5 measurable KPIs and expected value outcomes (without inventing fake percentages; state directionality and measurement design honestly).',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          kpiName: { type: Type.STRING },
          measurementApproach: {
            type: Type.STRING,
            description:
              'How the organization measures this KPI (e.g., holdout A/B test, cohort tracking, pre/post baseline comparison).',
          },
          expectedImpact: {
            type: Type.STRING,
            description:
              'Concrete operational or financial value expected when acting on the analysis.',
          },
          timeframeOrCadence: {
            type: Type.STRING,
            description:
              'Monitoring cadence or evaluation horizon (e.g., Monthly cohort review, Weekly operational dashboard, Quarterly recalibration).',
          },
        },
        required: [
          'id',
          'kpiName',
          'measurementApproach',
          'expectedImpact',
          'timeframeOrCadence',
        ],
      },
    },
    limitationsAndRisks: {
      type: Type.ARRAY,
      description:
        '4 to 6 honest limitations, analytical risks, and caveats covering data leakage, bias, small sample size, missing features, correlation vs. causation, and drift as applicable to this dataset.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: [
              'Data Leakage',
              'Sample Size & Power',
              'Sampling & Selection Bias',
              'Missing Features & Confounders',
              'Correlation vs. Causation',
              'Distribution & Concept Drift',
              'Data Quality & Measurement',
            ],
          },
          severity: {
            type: Type.STRING,
            enum: ['critical', 'warning', 'info'],
          },
          title: { type: Type.STRING },
          datasetEvidence: {
            type: Type.STRING,
            description:
              'Specific evidence from this dataset profile (row count, missing columns, skew, duplicates, absent variables) backing this risk.',
          },
          mitigationStrategy: {
            type: Type.STRING,
            description:
              'Practical safeguard or validation step to mitigate the risk.',
          },
        },
        required: [
          'id',
          'category',
          'severity',
          'title',
          'datasetEvidence',
          'mitigationStrategy',
        ],
      },
    },
    recommendedNextSteps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '3 to 5 prioritized implementation steps to move from this advisory blueprint into production analysis.',
    },
  },
  required: [
    'executiveTakeaway',
    'businessApplications',
    'expectedOutcomes',
    'limitationsAndRisks',
    'recommendedNextSteps',
  ],
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorStatusAndMessage(err: unknown): {
  status: number;
  code: string;
  message: string;
  retryable: boolean;
} {
  const rawMessage =
    err instanceof Error ? err.message : typeof err === 'string' ? err : String(err);
  const lower = rawMessage.toLowerCase();

  const statusProp =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : NaN;

  if (
    statusProp === 401 ||
    statusProp === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied')
  ) {
    return {
      status: 403,
      code: 'AUTH_ERROR',
      message:
        'Gemini API authentication failed. Please verify your GEMINI_API_KEY in the Settings > Secrets panel.',
      retryable: false,
    };
  }

  if (
    statusProp === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      message:
        'Gemini API rate limit or quota reached. Wait a moment and retry, or check your API tier in Settings > Secrets.',
      retryable: true,
    };
  }

  if (statusProp === 404 || lower.includes('not_found')) {
    return {
      status: 502,
      code: 'MODEL_NOT_FOUND',
      message: `The configured model (${MODEL_NAME}) was not found or is unavailable for this API key.`,
      retryable: false,
    };
  }

  if (
    lower.includes('timeout') ||
    lower.includes('aborted') ||
    lower.includes('timed out')
  ) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message:
        'The Gemini analysis request timed out. Please retry in a few seconds.',
      retryable: true,
    };
  }

  if (
    statusProp >= 500 ||
    lower.includes('unavailable') ||
    lower.includes('internal') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset')
  ) {
    return {
      status: 503,
      code: 'UPSTREAM_UNAVAILABLE',
      message:
        'Gemini API service is temporarily unavailable. Please retry shortly.',
      retryable: true,
    };
  }

  return {
    status: 500,
    code: 'GENERATION_FAILED',
    message: `Unable to generate analytical objectives: ${rawMessage}`,
    retryable: true,
  };
}

function safeParseJsonPayload(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(withoutFences) as Record<string, unknown>;
}

function groundObjectivesToSchema(
  parsed: Record<string, unknown>,
  validColumns: string[]
) {
  const validSet = new Set(validColumns);
  const rawObjectives = Array.isArray(parsed.objectives) ? parsed.objectives : [];

  if (rawObjectives.length === 0) {
    throw new Error('Model returned an empty objectives list.');
  }

  const sanitizedObjectives = rawObjectives.map((objRaw, idx) => {
    const obj = (objRaw ?? {}) as Record<string, unknown>;
    const rawTarget = (obj.targetVariable ?? {}) as Record<string, unknown>;
    const rawTargetCol =
      typeof rawTarget.columnName === 'string' && rawTarget.columnName.trim() !== ''
        ? rawTarget.columnName.trim()
        : null;

    const groundedTargetCol =
      rawTargetCol && validSet.has(rawTargetCol) ? rawTargetCol : null;

    const rawFeatures = Array.isArray(obj.inputFeatures) ? obj.inputFeatures : [];
    const groundedFeatures = rawFeatures
      .map((fRaw) => {
        const f = (fRaw ?? {}) as Record<string, unknown>;
        const colName = typeof f.columnName === 'string' ? f.columnName.trim() : '';
        if (!colName || !validSet.has(colName) || colName === groundedTargetCol) {
          return null;
        }
        return {
          columnName: colName,
          role:
            typeof f.role === 'string' && f.role.trim()
              ? f.role.trim()
              : 'Primary Predictor',
          rationale:
            typeof f.rationale === 'string' ? f.rationale.trim() : '',
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const rawExcluded = Array.isArray(obj.excludedColumns)
      ? obj.excludedColumns
      : [];
    const groundedExcluded = rawExcluded
      .map((eRaw) => {
        const e = (eRaw ?? {}) as Record<string, unknown>;
        const colName = typeof e.columnName === 'string' ? e.columnName.trim() : '';
        if (!colName || !validSet.has(colName)) return null;
        return {
          columnName: colName,
          reason: typeof e.reason === 'string' ? e.reason.trim() : '',
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return {
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : `objective-${idx + 1}`,
      title:
        typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.trim()
          : `Analytical Objective ${idx + 1}`,
      taskType:
        typeof obj.taskType === 'string' && obj.taskType.trim()
          ? obj.taskType.trim()
          : 'Root-Cause Analysis',
      priority:
        obj.priority === 'High' ||
        obj.priority === 'Medium' ||
        obj.priority === 'Exploratory'
          ? obj.priority
          : 'Medium',
      businessQuestion:
        typeof obj.businessQuestion === 'string'
          ? obj.businessQuestion.trim()
          : '',
      businessImpact:
        typeof obj.businessImpact === 'string'
          ? obj.businessImpact.trim()
          : '',
      targetVariable: {
        columnName: groundedTargetCol,
        problemSubtype:
          typeof rawTarget.problemSubtype === 'string'
            ? rawTarget.problemSubtype.trim()
            : groundedTargetCol
            ? 'Supervised Modeling'
            : 'Unsupervised Discovery',
        rationale:
          typeof rawTarget.rationale === 'string'
            ? rawTarget.rationale.trim()
            : '',
      },
      inputFeatures: groundedFeatures,
      excludedColumns: groundedExcluded,
      recommendedMetrics: Array.isArray(obj.recommendedMetrics)
        ? obj.recommendedMetrics
            .filter((m): m is string => typeof m === 'string' && m.trim() !== '')
            .slice(0, 5)
        : [],
      dataReadinessCaveats: Array.isArray(obj.dataReadinessCaveats)
        ? obj.dataReadinessCaveats
            .filter((c): c is string => typeof c === 'string' && c.trim() !== '')
            .slice(0, 5)
        : [],
    };
  });

  return {
    datasetDomain:
      typeof parsed.datasetDomain === 'string' && parsed.datasetDomain.trim()
        ? parsed.datasetDomain.trim()
        : 'Tabular Dataset',
    executiveSummary:
      typeof parsed.executiveSummary === 'string' && parsed.executiveSummary.trim()
        ? parsed.executiveSummary.trim()
        : 'Automated analytical objectives generated from your dataset profile.',
    keyAnalyticalThemes: Array.isArray(parsed.keyAnalyticalThemes)
      ? parsed.keyAnalyticalThemes
          .filter((t): t is string => typeof t === 'string' && t.trim() !== '')
          .slice(0, 6)
      : [],
    objectives: sanitizedObjectives,
    generatedAtIso: new Date().toISOString(),
    modelUsed: MODEL_NAME,
  };
}

function groundMethodologyToSchema(
  parsed: Record<string, unknown>,
  validColumns: string[],
  objectives: Phase2ObjectiveInput[]
) {
  const validColSet = new Set(validColumns);
  const objectiveById = new Map(objectives.map((o) => [o.id, o]));

  const rawObjRecs = Array.isArray(parsed.objectiveRecommendations)
    ? parsed.objectiveRecommendations
    : [];

  if (rawObjRecs.length === 0) {
    throw new Error('Model returned no objective algorithm recommendations.');
  }

  const sanitizedObjRecs = rawObjRecs.map((recRaw, idx) => {
    const rec = (recRaw ?? {}) as Record<string, unknown>;
    const rawId = typeof rec.objectiveId === 'string' ? rec.objectiveId.trim() : '';
    const matchedObjective =
      (rawId && objectiveById.get(rawId)) || objectives[idx] || null;

    const rawTarget =
      typeof rec.targetColumn === 'string' && rec.targetColumn.trim() !== ''
        ? rec.targetColumn.trim()
        : null;
    const groundedTarget =
      rawTarget && validColSet.has(rawTarget)
        ? rawTarget
        : matchedObjective?.targetVariable?.columnName ?? null;

    const rawRanked = Array.isArray(rec.rankedAlgorithms)
      ? rec.rankedAlgorithms
      : [];

    const rankedAlgorithms = rawRanked
      .map((algRaw, aIdx) => {
        const alg = (algRaw ?? {}) as Record<string, unknown>;
        const rawScore = Number(alg.suitabilityScore);
        const clampedScore = Number.isFinite(rawScore)
          ? Math.max(1, Math.min(100, Math.round(rawScore)))
          : Math.max(60, 95 - aIdx * 8);

        return {
          rank:
            typeof alg.rank === 'number' && Number.isFinite(alg.rank) && alg.rank >= 1
              ? Math.round(alg.rank)
              : aIdx + 1,
          algorithmName:
            typeof alg.algorithmName === 'string' && alg.algorithmName.trim()
              ? alg.algorithmName.trim()
              : `Candidate Model ${aIdx + 1}`,
          algorithmFamily:
            typeof alg.algorithmFamily === 'string' && alg.algorithmFamily.trim()
              ? alg.algorithmFamily.trim()
              : 'Supervised / Statistical',
          suitabilityScore: clampedScore,
          justification:
            typeof alg.justification === 'string' ? alg.justification.trim() : '',
          strengthsForDataset: Array.isArray(alg.strengthsForDataset)
            ? alg.strengthsForDataset
                .filter((s): s is string => typeof s === 'string' && s.trim() !== '')
                .slice(0, 4)
            : [],
          tradeoffsAndRisks: Array.isArray(alg.tradeoffsAndRisks)
            ? alg.tradeoffsAndRisks
                .filter((t): t is string => typeof t === 'string' && t.trim() !== '')
                .slice(0, 4)
            : [],
          keyPreprocessingPrerequisites: Array.isArray(
            alg.keyPreprocessingPrerequisites
          )
            ? alg.keyPreprocessingPrerequisites
                .filter((p): p is string => typeof p === 'string' && p.trim() !== '')
                .slice(0, 4)
            : [],
        };
      })
      .sort((a, b) => a.rank - b.rank)
      .map((alg, sortedIdx) => ({ ...alg, rank: sortedIdx + 1 }));

    return {
      objectiveId: matchedObjective?.id ?? (rawId || `objective-${idx + 1}`),
      objectiveTitle:
        matchedObjective?.title ??
        (typeof rec.objectiveTitle === 'string' && rec.objectiveTitle.trim()
          ? rec.objectiveTitle.trim()
          : `Objective ${idx + 1}`),
      taskType:
        matchedObjective?.taskType ??
        (typeof rec.taskType === 'string' && rec.taskType.trim()
          ? rec.taskType.trim()
          : 'Root-Cause Analysis'),
      targetColumn: groundedTarget,
      bestAlgorithmSummary:
        typeof rec.bestAlgorithmSummary === 'string' &&
        rec.bestAlgorithmSummary.trim()
          ? rec.bestAlgorithmSummary.trim()
          : rankedAlgorithms[0]?.justification ?? '',
      datasetCharacteristicsConsidered: Array.isArray(
        rec.datasetCharacteristicsConsidered
      )
        ? rec.datasetCharacteristicsConsidered
            .filter((c): c is string => typeof c === 'string' && c.trim() !== '')
            .slice(0, 5)
        : [],
      rankedAlgorithms,
    };
  });

  const rawTechniques = Array.isArray(parsed.statisticalTechniques)
    ? parsed.statisticalTechniques
    : [];

  const statisticalTechniques = rawTechniques.map((techRaw, idx) => {
    const tech = (techRaw ?? {}) as Record<string, unknown>;
    const rawCols = Array.isArray(tech.applicableColumns)
      ? tech.applicableColumns
      : [];
    const groundedCols = rawCols
      .filter((c): c is string => typeof c === 'string' && validColSet.has(c.trim()))
      .map((c) => c.trim());

    const rawRelObjId =
      typeof tech.relatedObjectiveId === 'string' &&
      tech.relatedObjectiveId.trim() !== ''
        ? tech.relatedObjectiveId.trim()
        : null;

    return {
      id:
        typeof tech.id === 'string' && tech.id.trim()
          ? tech.id.trim()
          : `stat-tech-${idx + 1}`,
      techniqueName:
        typeof tech.techniqueName === 'string' && tech.techniqueName.trim()
          ? tech.techniqueName.trim()
          : `Statistical Technique ${idx + 1}`,
      category:
        typeof tech.category === 'string' && tech.category.trim()
          ? tech.category.trim()
          : 'Statistical Analysis',
      applicableColumns: groundedCols,
      relatedObjectiveId:
        rawRelObjId && objectiveById.has(rawRelObjId) ? rawRelObjId : null,
      purposeAndInsight:
        typeof tech.purposeAndInsight === 'string'
          ? tech.purposeAndInsight.trim()
          : '',
      applicationToDataset:
        typeof tech.applicationToDataset === 'string'
          ? tech.applicationToDataset.trim()
          : '',
      assumptionsAndDataChecks: Array.isArray(tech.assumptionsAndDataChecks)
        ? tech.assumptionsAndDataChecks
            .filter((a): a is string => typeof a === 'string' && a.trim() !== '')
            .slice(0, 5)
        : [],
    };
  });

  return {
    advisoryOverview:
      typeof parsed.advisoryOverview === 'string' && parsed.advisoryOverview.trim()
        ? parsed.advisoryOverview.trim()
        : 'Advisory ML algorithm rankings and statistical methods tailored to your dataset.',
    datasetModelingConstraints: Array.isArray(parsed.datasetModelingConstraints)
      ? parsed.datasetModelingConstraints
          .filter((c): c is string => typeof c === 'string' && c.trim() !== '')
          .slice(0, 6)
      : [],
    objectiveRecommendations: sanitizedObjRecs,
    statisticalTechniques,
    generatedAtIso: new Date().toISOString(),
    modelUsed: MODEL_NAME,
  };
}

function groundBusinessImpactToSchema(
  parsed: Record<string, unknown>,
  validColumns: string[]
) {
  const validColSet = new Set(validColumns);

  const rawApps = Array.isArray(parsed.businessApplications)
    ? parsed.businessApplications
    : [];
  const businessApplications = rawApps.map((itemRaw, idx) => {
    const item = (itemRaw ?? {}) as Record<string, unknown>;
    const rawCols = Array.isArray(item.referencedColumns)
      ? item.referencedColumns
      : [];
    const groundedCols = rawCols
      .filter((c): c is string => typeof c === 'string' && validColSet.has(c.trim()))
      .map((c) => c.trim());

    return {
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `app-${idx + 1}`,
      title:
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : `Business Application ${idx + 1}`,
      targetAudience:
        typeof item.targetAudience === 'string' && item.targetAudience.trim()
          ? item.targetAudience.trim()
          : 'Business Stakeholders',
      relatedObjectiveTitle:
        typeof item.relatedObjectiveTitle === 'string' &&
        item.relatedObjectiveTitle.trim()
          ? item.relatedObjectiveTitle.trim()
          : 'Dataset Analysis',
      operationalWorkflow:
        typeof item.operationalWorkflow === 'string'
          ? item.operationalWorkflow.trim()
          : '',
      referencedColumns: groundedCols,
    };
  });

  const rawOutcomes = Array.isArray(parsed.expectedOutcomes)
    ? parsed.expectedOutcomes
    : [];
  const expectedOutcomes = rawOutcomes.map((itemRaw, idx) => {
    const item = (itemRaw ?? {}) as Record<string, unknown>;
    return {
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `kpi-${idx + 1}`,
      kpiName:
        typeof item.kpiName === 'string' && item.kpiName.trim()
          ? item.kpiName.trim()
          : `Outcome KPI ${idx + 1}`,
      measurementApproach:
        typeof item.measurementApproach === 'string'
          ? item.measurementApproach.trim()
          : '',
      expectedImpact:
        typeof item.expectedImpact === 'string' ? item.expectedImpact.trim() : '',
      timeframeOrCadence:
        typeof item.timeframeOrCadence === 'string' &&
        item.timeframeOrCadence.trim()
          ? item.timeframeOrCadence.trim()
          : 'Ongoing Review',
    };
  });

  const rawRisks = Array.isArray(parsed.limitationsAndRisks)
    ? parsed.limitationsAndRisks
    : [];
  const limitationsAndRisks = rawRisks.map((itemRaw, idx) => {
    const item = (itemRaw ?? {}) as Record<string, unknown>;
    const sev =
      item.severity === 'critical' ||
      item.severity === 'warning' ||
      item.severity === 'info'
        ? item.severity
        : 'warning';
    return {
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `risk-${idx + 1}`,
      category:
        typeof item.category === 'string' && item.category.trim()
          ? item.category.trim()
          : 'Data Quality & Measurement',
      severity: sev,
      title:
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : `Analytical Risk ${idx + 1}`,
      datasetEvidence:
        typeof item.datasetEvidence === 'string'
          ? item.datasetEvidence.trim()
          : '',
      mitigationStrategy:
        typeof item.mitigationStrategy === 'string'
          ? item.mitigationStrategy.trim()
          : '',
    };
  });

  const severityOrder: Record<string, number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  limitationsAndRisks.sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity]
  );

  return {
    executiveTakeaway:
      typeof parsed.executiveTakeaway === 'string' &&
      parsed.executiveTakeaway.trim()
        ? parsed.executiveTakeaway.trim()
        : 'Business impact summary and governance caveats derived from your dataset profile and analytical plan.',
    businessApplications,
    expectedOutcomes,
    limitationsAndRisks,
    recommendedNextSteps: Array.isArray(parsed.recommendedNextSteps)
      ? parsed.recommendedNextSteps
          .filter((s): s is string => typeof s === 'string' && s.trim() !== '')
          .slice(0, 6)
      : [],
    generatedAtIso: new Date().toISOString(),
    modelUsed: MODEL_NAME,
  };
}

async function generateWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Request timed out waiting for Gemini API response.'));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
    const hasConfiguredKey =
      apiKey.length > 0 && apiKey !== 'MY_GEMINI_API_KEY';
    res.json({ status: 'ok', geminiConfigured: hasConfiguredKey });
  });

  app.post('/api/analyze-objectives', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in the Settings > Secrets panel and retry.',
      });
      return;
    }

    const body = req.body as { compactProfile?: CompactProfileInput } | undefined;
    const compactProfile = body?.compactProfile;

    if (
      !compactProfile ||
      !Array.isArray(compactProfile.columns) ||
      compactProfile.columns.length === 0 ||
      typeof compactProfile.rowCount !== 'number' ||
      compactProfile.rowCount <= 0
    ) {
      res.status(400).json({
        code: 'INVALID_REQUEST',
        error:
          'A valid compact dataset profile with columns and row count is required.',
      });
      return;
    }

    const validColumns = compactProfile.columns.map((c) => c.name);

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = `You are a principal data scientist and business analytics advisor.
Given a compact JSON dataset profile (schema, inferred types, column summary statistics, detected data quality issues, and up to 5 sample rows), design 3 to 5 distinct, practical, high-impact analytical objectives tailored specifically to this dataset's domain and columns.

Strict grounding rules:
1. Every columnName referenced in targetVariable, inputFeatures, and excludedColumns MUST match an exact column name from the provided "columns" array. Never invent or rename columns.
2. Adapt objectives genuinely to the dataset's structure:
   - If binary/categorical outcome columns exist (e.g., churn, default, readmitted, failure), propose Classification / Risk Scoring.
   - If continuous KPIs exist (e.g., revenue, price, duration, yield), propose Regression / Driver Analysis or Optimization.
   - If datetime columns exist alongside numeric metrics, consider Time-Series Forecasting if span and granularity support it.
   - Include unsupervised objectives (Clustering / Segmentation or Anomaly Detection) when behavioral/numeric attributes support them, setting targetVariable.columnName to null.
3. Explicitly exclude ID-like columns (isIdLike: true), constant columns (isConstant: true), and sparse columns (>50% missing) from inputFeatures and document them in excludedColumns.
4. Reflect detected data quality issues (mixed types, skewness, outliers, missingness, duplicate rows) in dataReadinessCaveats and feature rationales.
5. Keep all text concise, specific, and immediately actionable for an analyst.`;

    const promptText = `Analyze this dataset profile and produce structured analytical objectives and variable mappings:\n\n${JSON.stringify(
      compactProfile
    )}`;

    let lastError: unknown;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const response = await generateWithTimeout(
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: promptText,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: OBJECTIVE_RESPONSE_SCHEMA,
            },
          }),
          REQUEST_TIMEOUT_MS
        );

        const rawText = response.text;
        if (!rawText || !rawText.trim()) {
          throw new Error('Gemini returned an empty response.');
        }

        let parsedJson: Record<string, unknown>;
        try {
          parsedJson = safeParseJsonPayload(rawText);
        } catch {
          res.status(502).json({
            code: 'MALFORMED_RESPONSE',
            error:
              'Gemini returned an unexpected non-JSON format. Please retry the analysis.',
          });
          return;
        }

        const result = groundObjectivesToSchema(parsedJson, validColumns);
        res.json(result);
        return;
      } catch (err) {
        lastError = err;
        const mapped = getErrorStatusAndMessage(err);
        if (!mapped.retryable || attempt === MAX_RETRIES) {
          res.status(mapped.status).json({
            code: mapped.code,
            error: mapped.message,
          });
          return;
        }
        // Exponential backoff with small jitter before retry
        const delayMs = 600 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
        await sleep(delayMs);
      }
    }

    const fallback = getErrorStatusAndMessage(lastError);
    res.status(fallback.status).json({
      code: fallback.code,
      error: fallback.message,
    });
  });

  app.post('/api/recommend-methodology', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in the Settings > Secrets panel and retry.',
      });
      return;
    }

    const body = req.body as
      | {
          compactProfile?: CompactProfileInput;
          objectives?: Phase2ObjectiveInput[];
        }
      | undefined;

    const compactProfile = body?.compactProfile;
    const objectives = body?.objectives;

    if (
      !compactProfile ||
      !Array.isArray(compactProfile.columns) ||
      compactProfile.columns.length === 0 ||
      !Array.isArray(objectives) ||
      objectives.length === 0
    ) {
      res.status(400).json({
        code: 'INVALID_REQUEST',
        error:
          'Both a valid compact dataset profile and Phase 2 analytical objectives are required.',
      });
      return;
    }

    const validColumns = compactProfile.columns.map((c) => c.name);

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = `You are a principal machine learning architect and applied statistician providing advisory guidance (no model training or code execution occurs here).

Given a compact dataset profile (rowCount, columnCount, inferred feature types, summary stats, skew, outliers, missingness, quality issues) and the analytical objectives from Phase 2, do the following:
1. For EVERY Phase 2 objective provided, dynamically propose and rank 3 to 4 suitable machine learning or statistical algorithms tailored to THIS dataset's exact size, shape, feature mix, quality issues, and task type.
   - Do NOT rely on a fixed boilerplate list. Adapt genuinely to the dataset (e.g., for small N < 500, favor regularized linear models, Generalized Additive Models, Bayesian models, or shallow trees over data-hungry deep networks; for high-cardinality categoricals, consider CatBoost or target-encoded gradient boosting; for skewed/outlier-heavy tabular data, favor tree ensembles or Huber/quantile regression; for temporal sequences, consider Prophet, SARIMAX, LightGBM with lag features, or Exponential Smoothing; for anomaly detection, consider Isolation Forest, Robust Mahalanobis, or LOF; for clustering, consider HDBSCAN, Gaussian Mixture Models, or K-Prototypes for mixed types).
   - Clearly highlight Rank 1 as the #1 best-suited algorithm and write a concrete bestAlgorithmSummary tied to specific dataset traits (sample size, non-linearity, imbalance, cardinality, interpretability, missingness).
2. Propose 4 to 6 relevant statistical tests and analytical techniques (e.g., Welch's t-test / Mann-Whitney U, Kruskal-Wallis / ANOVA, Chi-Square / Fisher's Exact, Spearman rank correlation, STL seasonal decomposition, PCA / Factor Analysis, Cohort or Survival Analysis, Variance Inflation Factor / multicollinearity checks).
   - Reference ONLY exact column names present in the provided "columns" array.
   - Explain clearly how each test applies to the dataset and note any Phase 1 data assumptions (e.g., skewness, non-normality, missingness, small sample counts).`;

    const promptText = `Recommend and rank ML algorithms per objective and propose tailored statistical techniques for this dataset.\n\nDataset Profile:\n${JSON.stringify(
      compactProfile
    )}\n\nPhase 2 Objectives:\n${JSON.stringify(objectives)}`;

    let lastError: unknown;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const response = await generateWithTimeout(
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: promptText,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: METHODOLOGY_RESPONSE_SCHEMA,
            },
          }),
          REQUEST_TIMEOUT_MS
        );

        const rawText = response.text;
        if (!rawText || !rawText.trim()) {
          throw new Error('Gemini returned an empty response.');
        }

        let parsedJson: Record<string, unknown>;
        try {
          parsedJson = safeParseJsonPayload(rawText);
        } catch {
          res.status(502).json({
            code: 'MALFORMED_RESPONSE',
            error:
              'Gemini returned an unexpected non-JSON format for Phase 3 recommendations. Please retry.',
          });
          return;
        }

        const result = groundMethodologyToSchema(
          parsedJson,
          validColumns,
          objectives
        );
        res.json(result);
        return;
      } catch (err) {
        lastError = err;
        const mapped = getErrorStatusAndMessage(err);
        if (!mapped.retryable || attempt === MAX_RETRIES) {
          res.status(mapped.status).json({
            code: mapped.code,
            error: mapped.message,
          });
          return;
        }
        const delayMs = 600 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
        await sleep(delayMs);
      }
    }

    const fallback = getErrorStatusAndMessage(lastError);
    res.status(fallback.status).json({
      code: fallback.code,
      error: fallback.message,
    });
  });

  app.post('/api/generate-business-impact', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in the Settings > Secrets panel and retry.',
      });
      return;
    }

    const body = req.body as
      | {
          compactProfile?: CompactProfileInput;
          objectives?: Phase2ObjectiveInput[];
          methodologySummary?: unknown;
        }
      | undefined;

    const compactProfile = body?.compactProfile;
    const objectives = body?.objectives;
    const methodologySummary = body?.methodologySummary ?? null;

    if (
      !compactProfile ||
      !Array.isArray(compactProfile.columns) ||
      compactProfile.columns.length === 0 ||
      !Array.isArray(objectives) ||
      objectives.length === 0
    ) {
      res.status(400).json({
        code: 'INVALID_REQUEST',
        error:
          'A valid compact dataset profile and Phase 2 analytical objectives are required.',
      });
      return;
    }

    const validColumns = compactProfile.columns.map((c) => c.name);

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = `You are a principal analytics strategist and AI governance advisor.
Given a compact dataset profile, Phase 2 analytical objectives, and (if available) Phase 3 ML/statistical recommendations, synthesize:
1. Potential Business Applications: 3 to 5 concrete operational use cases showing which stakeholder team uses the insight, how it fits into their workflow, and which exact dataset columns power it.
2. Expected Outcomes & KPIs: 3 to 5 measurable KPIs and business value mechanisms. Do NOT fabricate fake ROI numbers or arbitrary percentage lifts; explain how impact is measured (e.g., A/B holdout, cohort tracking, error reduction) and what operational value is created.
3. Limitations, Risks & Caveats: 4 to 6 candid risks grounded specifically in this dataset's profile (evaluate Data Leakage, Sample Size & Power, Sampling & Selection Bias, Missing Features & Confounders, Correlation vs. Causation, and Distribution & Concept Drift). Cite concrete evidence from the dataset (e.g., exact rowCount, missingness %, skew, or missing contextual variables) and give actionable mitigation steps.
4. Recommended Next Steps: 3 to 5 sequential actions to execute after cleaning and validation.

Grounding rule: Only reference column names that exist in the provided "columns" array.`;

    const promptText = `Generate business applications, expected outcomes/KPIs, and analytical limitations & risks.\n\nDataset Profile:\n${JSON.stringify(
      compactProfile
    )}\n\nPhase 2 Objectives:\n${JSON.stringify(
      objectives
    )}\n\nPhase 3 Methodology Summary:\n${JSON.stringify(methodologySummary)}`;

    let lastError: unknown;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const response = await generateWithTimeout(
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: promptText,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: BUSINESS_IMPACT_RESPONSE_SCHEMA,
            },
          }),
          REQUEST_TIMEOUT_MS
        );

        const rawText = response.text;
        if (!rawText || !rawText.trim()) {
          throw new Error('Gemini returned an empty response.');
        }

        let parsedJson: Record<string, unknown>;
        try {
          parsedJson = safeParseJsonPayload(rawText);
        } catch {
          res.status(502).json({
            code: 'MALFORMED_RESPONSE',
            error:
              'Gemini returned an unexpected non-JSON format for Phase 4 business impact. Please retry.',
          });
          return;
        }

        const result = groundBusinessImpactToSchema(parsedJson, validColumns);
        res.json(result);
        return;
      } catch (err) {
        lastError = err;
        const mapped = getErrorStatusAndMessage(err);
        if (!mapped.retryable || attempt === MAX_RETRIES) {
          res.status(mapped.status).json({
            code: mapped.code,
            error: mapped.message,
          });
          return;
        }
        const delayMs = 600 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
        await sleep(delayMs);
      }
    }

    const fallback = getErrorStatusAndMessage(lastError);
    res.status(fallback.status).json({
      code: fallback.code,
      error: fallback.message,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

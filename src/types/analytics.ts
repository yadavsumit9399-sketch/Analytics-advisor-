export type InferredDataType =
  | 'numeric'
  | 'categorical'
  | 'datetime'
  | 'boolean'
  | 'text_id';

export type IssueSeverity = 'critical' | 'warning' | 'info';

export type PreprocessingCategory =
  | 'Imputation'
  | 'Deduplication'
  | 'Feature Exclusion'
  | 'Type Cleaning'
  | 'Outlier Handling'
  | 'Transformation & Scaling'
  | 'Encoding'
  | 'Standardization';

export type PhaseId = 'phase1' | 'phase2' | 'phase3' | 'phase4';

export type Phase1SubTab = 'overview' | 'quality' | 'preview';

export type CellValue = string | number | boolean | Date | null | undefined;

export interface DataRow {
  [key: string]: CellValue;
}

export interface ParsedDatasetResult {
  fileName: string;
  fileSizeBytes: number;
  fileExtension: 'csv' | 'xlsx' | 'xls';
  sheetNames: string[];
  activeSheetName: string;
  columns: string[];
  rows: DataRow[];
  headerWarnings: string[];
  raggedRowCount: number;
}

export interface CategoryFrequency {
  value: string;
  count: number;
  percentage: number;
}

export interface NumericStats {
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number;
  outlierCount: number;
  outlierPct: number;
  zeroCount: number;
  negativeCount: number;
}

export interface DatetimeStats {
  earliestIso: string;
  latestIso: string;
  spanDays: number;
}

export interface ColumnProfile {
  name: string;
  index: number;
  inferredType: InferredDataType;
  totalCount: number;
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  placeholderMissingCount: number;
  uniqueCount: number;
  uniquePct: number;
  isConstant: boolean;
  isIdLike: boolean;
  hasMixedTypes: boolean;
  mixedTypeDetail?: string;
  hasWhitespaceIssues: boolean;
  hasInconsistentCasing: boolean;
  numericStats?: NumericStats;
  datetimeStats?: DatetimeStats;
  topCategories: CategoryFrequency[];
  otherCategoryCount: number;
  sampleValues: string[];
  preprocessingNeeds: string[];
}

export interface DataQualityIssue {
  id: string;
  severity: IssueSeverity;
  category: PreprocessingCategory;
  title: string;
  affectedColumns: string[];
  description: string;
  recommendation: string;
  metricSummary: string;
}

export interface DatasetProfile {
  fileName: string;
  fileSizeBytes: number;
  fileExtension: 'csv' | 'xlsx' | 'xls';
  activeSheetName: string;
  sheetNames: string[];
  rowCount: number;
  columnCount: number;
  totalCells: number;
  totalMissingCells: number;
  totalMissingPct: number;
  duplicateRowCount: number;
  duplicateRowPct: number;
  memoryEstimateBytes: number;
  typeBreakdown: Record<InferredDataType, number>;
  columns: ColumnProfile[];
  issues: DataQualityIssue[];
  preprocessingSummary: {
    category: PreprocessingCategory;
    actionCount: number;
    columns: string[];
    summary: string;
  }[];
  profiledAtIso: string;
}

export type AnalyticalTaskType =
  | 'Classification'
  | 'Regression'
  | 'Time-Series Forecasting'
  | 'Clustering / Segmentation'
  | 'Anomaly Detection'
  | 'Root-Cause Analysis'
  | 'Optimization';

export type ObjectivePriority = 'High' | 'Medium' | 'Exploratory';

export type FeatureRole =
  | 'Primary Predictor'
  | 'Contextual / Grouping'
  | 'Temporal Index'
  | 'Auxiliary / Post-Cleaning';

export interface CompactColumnSummary {
  name: string;
  inferredType: InferredDataType;
  missingPct: number;
  uniqueCount: number;
  isConstant: boolean;
  isIdLike: boolean;
  hasMixedTypes: boolean;
  numericSummary?: {
    min: number;
    median: number;
    mean: number;
    max: number;
    skewness: number;
    outlierPct: number;
  };
  datetimeSummary?: {
    earliestIso: string;
    latestIso: string;
    spanDays: number;
  };
  topCategories?: { value: string; percentage: number }[];
  preprocessingNeeds: string[];
}

export interface CompactDatasetPayload {
  fileName: string;
  fileExtension: string;
  rowCount: number;
  columnCount: number;
  totalColumnsInSource: number;
  columnsTruncated: boolean;
  duplicateRowCount: number;
  totalMissingPct: number;
  typeBreakdown: Record<InferredDataType, number>;
  columns: CompactColumnSummary[];
  qualityIssues: {
    severity: IssueSeverity;
    category: PreprocessingCategory;
    title: string;
    affectedColumns: string[];
    metricSummary: string;
  }[];
  sampleRows: Record<string, string | number | boolean | null>[];
}

export interface TargetVariableMapping {
  columnName: string | null;
  problemSubtype: string;
  rationale: string;
}

export interface FeatureVariableMapping {
  columnName: string;
  role: FeatureRole;
  rationale: string;
}

export interface ExcludedVariableMapping {
  columnName: string;
  reason: string;
}

export interface AnalyticalObjective {
  id: string;
  title: string;
  taskType: AnalyticalTaskType;
  priority: ObjectivePriority;
  businessQuestion: string;
  businessImpact: string;
  targetVariable: TargetVariableMapping;
  inputFeatures: FeatureVariableMapping[];
  excludedColumns: ExcludedVariableMapping[];
  recommendedMetrics: string[];
  dataReadinessCaveats: string[];
}

export interface Phase2AnalysisResult {
  datasetDomain: string;
  executiveSummary: string;
  keyAnalyticalThemes: string[];
  objectives: AnalyticalObjective[];
  generatedAtIso: string;
  modelUsed: string;
}

export interface RankedAlgorithmCandidate {
  rank: number;
  algorithmName: string;
  algorithmFamily: string;
  suitabilityScore: number;
  justification: string;
  strengthsForDataset: string[];
  tradeoffsAndRisks: string[];
  keyPreprocessingPrerequisites: string[];
}

export interface ObjectiveAlgorithmRecommendation {
  objectiveId: string;
  objectiveTitle: string;
  taskType: AnalyticalTaskType;
  targetColumn: string | null;
  bestAlgorithmSummary: string;
  datasetCharacteristicsConsidered: string[];
  rankedAlgorithms: RankedAlgorithmCandidate[];
}

export interface StatisticalTechniqueRecommendation {
  id: string;
  techniqueName: string;
  category: string;
  applicableColumns: string[];
  relatedObjectiveId: string | null;
  purposeAndInsight: string;
  applicationToDataset: string;
  assumptionsAndDataChecks: string[];
}

export interface Phase3AdvisoryResult {
  advisoryOverview: string;
  datasetModelingConstraints: string[];
  objectiveRecommendations: ObjectiveAlgorithmRecommendation[];
  statisticalTechniques: StatisticalTechniqueRecommendation[];
  generatedAtIso: string;
  modelUsed: string;
}

export interface BusinessApplicationItem {
  id: string;
  title: string;
  targetAudience: string;
  relatedObjectiveTitle: string;
  operationalWorkflow: string;
  referencedColumns: string[];
}

export interface ExpectedOutcomeKpi {
  id: string;
  kpiName: string;
  measurementApproach: string;
  expectedImpact: string;
  timeframeOrCadence: string;
}

export type RiskCategory =
  | 'Data Leakage'
  | 'Sample Size & Power'
  | 'Sampling & Selection Bias'
  | 'Missing Features & Confounders'
  | 'Correlation vs. Causation'
  | 'Distribution & Concept Drift'
  | 'Data Quality & Measurement';

export interface LimitationRiskItem {
  id: string;
  category: RiskCategory;
  severity: IssueSeverity;
  title: string;
  datasetEvidence: string;
  mitigationStrategy: string;
}

export interface Phase4BusinessImpactResult {
  executiveTakeaway: string;
  businessApplications: BusinessApplicationItem[];
  expectedOutcomes: ExpectedOutcomeKpi[];
  limitationsAndRisks: LimitationRiskItem[];
  recommendedNextSteps: string[];
  generatedAtIso: string;
  modelUsed: string;
}


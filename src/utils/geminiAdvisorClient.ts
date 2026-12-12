import {
  AnalyticalObjective,
  CompactDatasetPayload,
  Phase2AnalysisResult,
  Phase3AdvisoryResult,
  Phase4BusinessImpactResult,
} from '../types/analytics';

export class AdvisorApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = 'API_ERROR', status = 500) {
    super(message);
    this.name = 'AdvisorApiError';
    this.code = code;
    this.status = status;
  }
}

async function postJsonWithTimeout<T>(
  url: string,
  body: unknown,
  validate: (data: unknown) => data is T,
  incompleteMessage: string
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 50000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new AdvisorApiError(
        `Server returned an unreadable response (HTTP ${response.status}). Please retry.`,
        'INVALID_JSON',
        response.status
      );
    }

    if (!response.ok) {
      const errObj = (payload ?? {}) as { error?: string; code?: string };
      throw new AdvisorApiError(
        errObj.error || `Request failed with status ${response.status}.`,
        errObj.code || 'SERVER_ERROR',
        response.status
      );
    }

    if (!validate(payload)) {
      throw new AdvisorApiError(incompleteMessage, 'INCOMPLETE_RESPONSE', 502);
    }

    return payload;
  } catch (err) {
    if (err instanceof AdvisorApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new AdvisorApiError(
        'The analysis request timed out after 50 seconds. Please retry.',
        'CLIENT_TIMEOUT',
        504
      );
    }
    throw new AdvisorApiError(
      err instanceof Error
        ? `Network error while contacting the analytics server: ${err.message}`
        : 'Network error while contacting the analytics server.',
      'NETWORK_ERROR',
      0
    );
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function analyzeDatasetObjectives(
  compactProfile: CompactDatasetPayload
): Promise<Phase2AnalysisResult> {
  return postJsonWithTimeout<Phase2AnalysisResult>(
    '/api/analyze-objectives',
    { compactProfile },
    (data): data is Phase2AnalysisResult =>
      Boolean(
        data &&
          typeof data === 'object' &&
          Array.isArray((data as Phase2AnalysisResult).objectives)
      ),
    'Received an incomplete analytical objective response from the server.'
  );
}

export async function recommendMethodology(
  compactProfile: CompactDatasetPayload,
  objectives: AnalyticalObjective[]
): Promise<Phase3AdvisoryResult> {
  const compactObjectives = objectives.map((obj) => ({
    id: obj.id,
    title: obj.title,
    taskType: obj.taskType,
    priority: obj.priority,
    targetVariable: obj.targetVariable,
    inputFeatures: obj.inputFeatures.map((f) => ({
      columnName: f.columnName,
      role: f.role,
    })),
    excludedColumns: obj.excludedColumns,
  }));

  return postJsonWithTimeout<Phase3AdvisoryResult>(
    '/api/recommend-methodology',
    { compactProfile, objectives: compactObjectives },
    (data): data is Phase3AdvisoryResult =>
      Boolean(
        data &&
          typeof data === 'object' &&
          Array.isArray(
            (data as Phase3AdvisoryResult).objectiveRecommendations
          ) &&
          Array.isArray((data as Phase3AdvisoryResult).statisticalTechniques)
      ),
    'Received an incomplete ML & statistical recommendation response from the server.'
  );
}

export async function generateBusinessImpact(
  compactProfile: CompactDatasetPayload,
  objectives: AnalyticalObjective[],
  phase3Advisory: Phase3AdvisoryResult | null
): Promise<Phase4BusinessImpactResult> {
  const compactObjectives = objectives.map((obj) => ({
    id: obj.id,
    title: obj.title,
    taskType: obj.taskType,
    priority: obj.priority,
    targetVariable: obj.targetVariable,
    inputFeatures: obj.inputFeatures.map((f) => ({
      columnName: f.columnName,
      role: f.role,
    })),
    excludedColumns: obj.excludedColumns,
  }));

  const methodologySummary = phase3Advisory
    ? {
        advisoryOverview: phase3Advisory.advisoryOverview,
        datasetModelingConstraints: phase3Advisory.datasetModelingConstraints,
        topAlgorithmsByObjective: phase3Advisory.objectiveRecommendations.map(
          (rec) => ({
            objectiveTitle: rec.objectiveTitle,
            bestAlgorithm: rec.rankedAlgorithms[0]?.algorithmName ?? null,
            suitabilityScore: rec.rankedAlgorithms[0]?.suitabilityScore ?? null,
          })
        ),
        statisticalTechniques: phase3Advisory.statisticalTechniques.map(
          (t) => t.techniqueName
        ),
      }
    : null;

  return postJsonWithTimeout<Phase4BusinessImpactResult>(
    '/api/generate-business-impact',
    {
      compactProfile,
      objectives: compactObjectives,
      methodologySummary,
    },
    (data): data is Phase4BusinessImpactResult =>
      Boolean(
        data &&
          typeof data === 'object' &&
          Array.isArray(
            (data as Phase4BusinessImpactResult).businessApplications
          ) &&
          Array.isArray((data as Phase4BusinessImpactResult).expectedOutcomes) &&
          Array.isArray(
            (data as Phase4BusinessImpactResult).limitationsAndRisks
          )
      ),
    'Received an incomplete business impact & limitations response from the server.'
  );
}

import {
  CategoryFrequency,
  CellValue,
  ColumnProfile,
  DataQualityIssue,
  DatasetProfile,
  DatetimeStats,
  InferredDataType,
  NumericStats,
  ParsedDatasetResult,
  PreprocessingCategory,
} from '../types/analytics';

const PLACEHOLDER_MISSING_VALUES = new Set([
  'na',
  'n/a',
  'null',
  'none',
  'nan',
  'nil',
  '-',
  '--',
  '?',
  '#n/a',
  '#na',
  '#null!',
  '#value!',
  '#ref!',
  '#div/0!',
]);

const BOOLEAN_STRINGS = new Set([
  'true',
  'false',
  'yes',
  'no',
  'y',
  'n',
  't',
  'f',
]);

const STRICT_NUMERIC_REGEX = /^[+-]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?([eE][+-]?\d+)?$/;
const DATE_PATTERN_REGEX =
  /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}([T\s]\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}(\s+\d{1,2}:\d{2}(:\d{2})?(\s*[APap][Mm])?)?|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}[-\s][A-Za-z]{3,9}[-\s]\d{2,4})$/;

const ID_COLUMN_NAME_REGEX = /^(id|.*_id|id_.*|uuid|guid|email|phone|mobile|ssn|account_number|customer_code|user_key)$/i;

function classifyMissing(val: CellValue): { isMissing: boolean; isPlaceholder: boolean } {
  if (val === null || val === undefined) {
    return { isMissing: true, isPlaceholder: false };
  }
  if (typeof val === 'number') {
    return Number.isFinite(val)
      ? { isMissing: false, isPlaceholder: false }
      : { isMissing: true, isPlaceholder: false };
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime())
      ? { isMissing: true, isPlaceholder: false }
      : { isMissing: false, isPlaceholder: false };
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '') {
      return { isMissing: true, isPlaceholder: false };
    }
    if (PLACEHOLDER_MISSING_VALUES.has(trimmed.toLowerCase())) {
      return { isMissing: true, isPlaceholder: true };
    }
  }
  return { isMissing: false, isPlaceholder: false };
}

function tryParseNumber(val: CellValue): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (STRICT_NUMERIC_REGEX.test(trimmed)) {
      const parsed = Number(trimmed.replace(/,/g, ''));
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
}

function isBooleanValue(val: CellValue): boolean {
  if (typeof val === 'boolean') return true;
  if (typeof val === 'string') {
    return BOOLEAN_STRINGS.has(val.trim().toLowerCase());
  }
  return false;
}

function tryParseDate(val: CellValue): Date | null {
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed || STRICT_NUMERIC_REGEX.test(trimmed)) {
      return null;
    }
    if (!DATE_PATTERN_REGEX.test(trimmed)) {
      return null;
    }
    const ms = Date.parse(trimmed);
    if (!Number.isFinite(ms)) return null;
    const d = new Date(ms);
    const year = d.getUTCFullYear();
    if (year < 1800 || year > 2200) return null;
    return d;
  }
  return null;
}

export function formatCellForDisplay(val: CellValue): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    return val.toISOString().slice(0, 10);
  }
  return String(val);
}

function computeQuantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * p;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function computeNumericStats(values: number[]): NumericStats | undefined {
  if (values.length === 0) return undefined;

  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];

  let sum = 0;
  let zeroCount = 0;
  let negativeCount = 0;
  for (let i = 0; i < n; i += 1) {
    const v = sorted[i];
    sum += v;
    if (v === 0) zeroCount += 1;
    if (v < 0) negativeCount += 1;
  }

  const mean = sum / n;
  const median = computeQuantile(sorted, 0.5);
  const q1 = computeQuantile(sorted, 0.25);
  const q3 = computeQuantile(sorted, 0.75);
  const iqr = q3 - q1;

  let varianceSum = 0;
  for (let i = 0; i < n; i += 1) {
    const diff = sorted[i] - mean;
    varianceSum += diff * diff;
  }
  const stdDev = n > 1 ? Math.sqrt(varianceSum / (n - 1)) : 0;

  let skewness = 0;
  if (n >= 3 && stdDev > 0) {
    let cubeSum = 0;
    for (let i = 0; i < n; i += 1) {
      cubeSum += Math.pow((sorted[i] - mean) / stdDev, 3);
    }
    skewness = (n / ((n - 1) * (n - 2))) * cubeSum;
  }

  let outlierCount = 0;
  if (n >= 4) {
    if (iqr > 0) {
      const lowerFence = q1 - 1.5 * iqr;
      const upperFence = q3 + 1.5 * iqr;
      for (let i = 0; i < n; i += 1) {
        if (sorted[i] < lowerFence || sorted[i] > upperFence) {
          outlierCount += 1;
        }
      }
    } else if (stdDev > 0) {
      for (let i = 0; i < n; i += 1) {
        if (Math.abs((sorted[i] - mean) / stdDev) > 3) {
          outlierCount += 1;
        }
      }
    }
  }

  return {
    min,
    max,
    mean,
    median,
    stdDev,
    q1,
    q3,
    iqr,
    skewness,
    outlierCount,
    outlierPct: (outlierCount / n) * 100,
    zeroCount,
    negativeCount,
  };
}

function computeDatetimeStats(dates: Date[]): DatetimeStats | undefined {
  if (dates.length === 0) return undefined;
  let minMs = dates[0].getTime();
  let maxMs = dates[0].getTime();
  for (let i = 1; i < dates.length; i += 1) {
    const t = dates[i].getTime();
    if (t < minMs) minMs = t;
    if (t > maxMs) maxMs = t;
  }
  const spanDays = Math.round((maxMs - minMs) / (1000 * 60 * 60 * 24));
  return {
    earliestIso: new Date(minMs).toISOString().slice(0, 10),
    latestIso: new Date(maxMs).toISOString().slice(0, 10),
    spanDays,
  };
}

function buildColumnProfile(
  colName: string,
  colIndex: number,
  rows: ParsedDatasetResult['rows']
): ColumnProfile {
  const totalCount = rows.length;
  let missingCount = 0;
  let placeholderMissingCount = 0;

  const nonNullRaw: CellValue[] = [];
  const parsedNumbers: number[] = [];
  const parsedDates: Date[] = [];
  let booleanCount = 0;
  let hasWhitespaceIssues = false;

  const exactCounts = new Map<string, number>();
  const lowerCaseVariants = new Map<string, Set<string>>();
  let totalCharLength = 0;

  for (let r = 0; r < totalCount; r += 1) {
    const row = rows[r];
    const val =
      row && Object.prototype.hasOwnProperty.call(row, colName)
        ? row[colName]
        : null;
    const { isMissing, isPlaceholder } = classifyMissing(val);
    if (isMissing) {
      missingCount += 1;
      if (isPlaceholder) placeholderMissingCount += 1;
      continue;
    }

    nonNullRaw.push(val);

    if (typeof val === 'string') {
      if (val !== val.trim()) {
        hasWhitespaceIssues = true;
      }
      const trimmed = val.trim();
      const lower = trimmed.toLowerCase();
      if (!lowerCaseVariants.has(lower)) {
        lowerCaseVariants.set(lower, new Set());
      }
      lowerCaseVariants.get(lower)!.add(trimmed);
    }

    const displayKey = formatCellForDisplay(val).trim();
    totalCharLength += displayKey.length;
    exactCounts.set(displayKey, (exactCounts.get(displayKey) ?? 0) + 1);

    if (isBooleanValue(val)) {
      booleanCount += 1;
    }

    const num = tryParseNumber(val);
    if (num !== null) {
      parsedNumbers.push(num);
    }

    const dt = tryParseDate(val);
    if (dt !== null) {
      parsedDates.push(dt);
    }
  }

  const nonNullCount = nonNullRaw.length;
  const missingPct = totalCount > 0 ? (missingCount / totalCount) * 100 : 0;
  const uniqueCount = exactCounts.size;
  const uniquePct = nonNullCount > 0 ? (uniqueCount / nonNullCount) * 100 : 0;
  const isConstant = nonNullCount > 0 && uniqueCount <= 1;

  // Detect inconsistent casing in non-numeric string values
  let hasInconsistentCasing = false;
  for (const variants of lowerCaseVariants.values()) {
    if (variants.size > 1) {
      hasInconsistentCasing = true;
      break;
    }
  }

  // Infer type
  let inferredType: InferredDataType = 'categorical';
  let hasMixedTypes = false;
  let mixedTypeDetail: string | undefined;

  if (nonNullCount === 0) {
    inferredType = 'text_id';
  } else if (booleanCount === nonNullCount && uniqueCount <= 2) {
    inferredType = 'boolean';
  } else if (parsedNumbers.length / nonNullCount >= 0.8 && parsedNumbers.length > 0) {
    inferredType = 'numeric';
    if (parsedNumbers.length < nonNullCount) {
      hasMixedTypes = true;
      const nonNumericCount = nonNullCount - parsedNumbers.length;
      mixedTypeDetail = `${parsedNumbers.length} numeric vs. ${nonNumericCount} non-numeric entries`;
    }
  } else if (parsedDates.length / nonNullCount >= 0.8 && parsedDates.length > 0) {
    inferredType = 'datetime';
    if (parsedDates.length < nonNullCount) {
      hasMixedTypes = true;
      const nonDateCount = nonNullCount - parsedDates.length;
      mixedTypeDetail = `${parsedDates.length} date vs. ${nonDateCount} non-date entries`;
    }
  } else {
    const avgLen = totalCharLength / nonNullCount;
    const uniqueRatio = uniqueCount / nonNullCount;
    const nameLooksLikeId = ID_COLUMN_NAME_REGEX.test(colName.trim());

    if (
      (nonNullCount >= 10 && uniqueRatio >= 0.9) ||
      (nameLooksLikeId && uniqueRatio >= 0.75) ||
      (avgLen > 45 && uniqueRatio > 0.5)
    ) {
      inferredType = 'text_id';
    } else if (uniqueCount <= 50 || uniqueRatio <= 0.5) {
      inferredType = 'categorical';
    } else {
      inferredType = 'text_id';
    }

    // Check if an otherwise categorical/text column has substantial numeric intrusion
    if (parsedNumbers.length > 0 && parsedNumbers.length / nonNullCount >= 0.15) {
      hasMixedTypes = true;
      mixedTypeDetail = `${parsedNumbers.length} numeric and ${nonNullCount - parsedNumbers.length} text entries`;
    }
  }

  const isIdLike =
    inferredType === 'text_id' &&
    nonNullCount >= 5 &&
    (uniqueCount / nonNullCount >= 0.9 || ID_COLUMN_NAME_REGEX.test(colName.trim()));

  const numericStats =
    inferredType === 'numeric' ? computeNumericStats(parsedNumbers) : undefined;
  const datetimeStats =
    inferredType === 'datetime' ? computeDatetimeStats(parsedDates) : undefined;

  const sortedCategories = Array.from(exactCounts.entries()).sort((a, b) => b[1] - a[1]);
  const topCategories: CategoryFrequency[] = sortedCategories.slice(0, 5).map(([value, count]) => ({
    value,
    count,
    percentage: nonNullCount > 0 ? (count / nonNullCount) * 100 : 0,
  }));
  const otherCategoryCount = Math.max(0, sortedCategories.length - 5);

  const sampleValues = Array.from(exactCounts.keys()).slice(0, 4);

  const preprocessingNeeds: string[] = [];
  if (missingPct > 50) {
    preprocessingNeeds.push('Consider dropping (>50% missing)');
  } else if (missingPct > 0) {
    preprocessingNeeds.push(
      inferredType === 'numeric' ? 'Impute missing (median/mean)' : 'Impute missing (mode/unknown)'
    );
  }
  if (isConstant) {
    preprocessingNeeds.push('Drop constant column');
  }
  if (isIdLike) {
    preprocessingNeeds.push('Exclude ID from model features');
  }
  if (hasMixedTypes) {
    preprocessingNeeds.push('Clean & coerce mixed types');
  }
  if (hasWhitespaceIssues || hasInconsistentCasing) {
    preprocessingNeeds.push('Trim whitespace / normalize casing');
  }
  if (numericStats && Math.abs(numericStats.skewness) > 1.0) {
    preprocessingNeeds.push('Apply log or power transform (skewed)');
  }
  if (numericStats && numericStats.outlierPct >= 2.0) {
    preprocessingNeeds.push('Cap or winsorize outliers');
  }
  if (inferredType === 'categorical' && !isConstant) {
    preprocessingNeeds.push(
      uniqueCount <= 10 ? 'One-hot encode categories' : 'Target or frequency encode'
    );
  }
  if (inferredType === 'boolean') {
    preprocessingNeeds.push('Map boolean to 0/1');
  }

  return {
    name: colName,
    index: colIndex,
    inferredType,
    totalCount,
    nonNullCount,
    missingCount,
    missingPct,
    placeholderMissingCount,
    uniqueCount,
    uniquePct,
    isConstant,
    isIdLike,
    hasMixedTypes,
    mixedTypeDetail,
    hasWhitespaceIssues,
    hasInconsistentCasing,
    numericStats,
    datetimeStats,
    topCategories,
    otherCategoryCount,
    sampleValues,
    preprocessingNeeds,
  };
}

export function profileDataset(parsed: ParsedDatasetResult): DatasetProfile {
  const { columns: columnNames, rows } = parsed;
  const rowCount = rows.length;
  const columnCount = columnNames.length;
  const totalCells = rowCount * columnCount;

  const columnProfiles = columnNames.map((colName, idx) =>
    buildColumnProfile(colName, idx, rows)
  );

  // Duplicate row calculation
  const seenRows = new Set<string>();
  let duplicateRowCount = 0;
  for (let r = 0; r < rowCount; r += 1) {
    const row = rows[r];
    const serialized = JSON.stringify(
      columnNames.map((col) => {
        const v = row[col];
        if (v instanceof Date) return v.toISOString();
        if (typeof v === 'string') return v.trim();
        return v ?? null;
      })
    );
    if (seenRows.has(serialized)) {
      duplicateRowCount += 1;
    } else {
      seenRows.add(serialized);
    }
  }

  const totalMissingCells = columnProfiles.reduce((acc, col) => acc + col.missingCount, 0);
  const totalMissingPct = totalCells > 0 ? (totalMissingCells / totalCells) * 100 : 0;
  const duplicateRowPct = rowCount > 0 ? (duplicateRowCount / rowCount) * 100 : 0;

  const typeBreakdown: Record<InferredDataType, number> = {
    numeric: 0,
    categorical: 0,
    datetime: 0,
    boolean: 0,
    text_id: 0,
  };
  columnProfiles.forEach((col) => {
    typeBreakdown[col.inferredType] += 1;
  });

  // Approximate in-memory footprint
  let memoryEstimateBytes = 0;
  for (let r = 0; r < Math.min(rowCount, 500); r += 1) {
    for (let c = 0; c < columnCount; c += 1) {
      const val = rows[r][columnNames[c]];
      if (typeof val === 'string') memoryEstimateBytes += val.length * 2 + 16;
      else memoryEstimateBytes += 8;
    }
  }
  if (rowCount > 500) {
    memoryEstimateBytes = Math.round((memoryEstimateBytes / 500) * rowCount);
  }

  // Generate Data Quality Issues & Preprocessing Recommendations
  const issues: DataQualityIssue[] = [];

  // 0. Header / structural import warnings
  if (parsed.headerWarnings.length > 0) {
    issues.push({
      id: 'header-normalization',
      severity: 'warning',
      category: 'Standardization',
      title: 'Column Header or Row Structure Adjusted on Import',
      affectedColumns: ['Dataset Schema'],
      description: parsed.headerWarnings.join(' '),
      recommendation:
        'Rename auto-generated or disambiguated headers in your source file before downstream modeling.',
      metricSummary: `${parsed.headerWarnings.length} structural adjustment(s)`,
    });
  }

  // 1. Duplicate Rows
  if (duplicateRowCount > 0) {
    issues.push({
      id: 'duplicate-rows',
      severity: duplicateRowPct >= 5 ? 'critical' : 'warning',
      category: 'Deduplication',
      title: 'Exact Duplicate Rows Detected',
      affectedColumns: ['All Columns'],
      description: `Found ${duplicateRowCount.toLocaleString()} exact duplicate row${duplicateRowCount === 1 ? '' : 's'} (${duplicateRowPct.toFixed(1)}% of rows). Duplicate records distort aggregations and cause data leakage in train/test splits.`,
      recommendation:
        'Deduplicate records prior to analysis while verifying whether repeated entries represent genuine repeat events.',
      metricSummary: `${duplicateRowCount.toLocaleString()} rows (${duplicateRowPct.toFixed(1)}%)`,
    });
  }

  // 2. High Missingness (>50% critical, 15-50% warning) & Moderate Missingness
  const criticalMissingCols = columnProfiles.filter((c) => c.missingPct > 50);
  const moderateHighMissingCols = columnProfiles.filter(
    (c) => c.missingPct >= 10 && c.missingPct <= 50
  );
  const lowMissingCols = columnProfiles.filter(
    (c) => c.missingPct > 0 && c.missingPct < 10
  );

  if (criticalMissingCols.length > 0) {
    issues.push({
      id: 'critical-missingness',
      severity: 'critical',
      category: 'Feature Exclusion',
      title: 'Columns Exceed 50% Missing Values',
      affectedColumns: criticalMissingCols.map((c) => c.name),
      description: `${criticalMissingCols.length} column(s) are missing more than half of their values. Heavy imputation on sparse columns can introduce severe bias.`,
      recommendation:
        'Drop these columns unless domain knowledge confirms missingness itself is an informative signal (in which case encode a missingness indicator flag).',
      metricSummary: criticalMissingCols
        .map((c) => `${c.name}: ${c.missingPct.toFixed(1)}%`)
        .join(', '),
    });
  }

  if (moderateHighMissingCols.length > 0) {
    issues.push({
      id: 'moderate-missingness',
      severity: 'warning',
      category: 'Imputation',
      title: 'Substantial Missingness (10%–50%)',
      affectedColumns: moderateHighMissingCols.map((c) => c.name),
      description: `${moderateHighMissingCols.length} column(s) contain between 10% and 50% missing values.`,
      recommendation:
        'Apply median imputation for skewed numeric features, mode or "Missing" category for categoricals, or multivariate/KNN imputation.',
      metricSummary: moderateHighMissingCols
        .map((c) => `${c.name}: ${c.missingPct.toFixed(1)}%`)
        .join(', '),
    });
  }

  if (lowMissingCols.length > 0) {
    issues.push({
      id: 'low-missingness',
      severity: 'info',
      category: 'Imputation',
      title: 'Minor Missing Values (<10%)',
      affectedColumns: lowMissingCols.map((c) => c.name),
      description: `${lowMissingCols.length} column(s) have occasional missing values below 10%.`,
      recommendation:
        'Impute with column median/mean (numeric) or most frequent category (categorical), or drop incomplete rows if sample size permits.',
      metricSummary: lowMissingCols
        .map((c) => `${c.name}: ${c.missingPct.toFixed(1)}%`)
        .join(', '),
    });
  }

  // Placeholder strings treated as missing
  const placeholderCols = columnProfiles.filter((c) => c.placeholderMissingCount > 0);
  if (placeholderCols.length > 0) {
    issues.push({
      id: 'placeholder-missing',
      severity: 'warning',
      category: 'Type Cleaning',
      title: 'String Placeholders Used for Missing Values',
      affectedColumns: placeholderCols.map((c) => c.name),
      description: `Detected literal placeholder strings such as "N/A", "null", "?", or "-" representing missing values.`,
      recommendation:
        'Standardize all sentinel strings to true NULL/NaN values before computing aggregations or fitting encoders.',
      metricSummary: placeholderCols
        .map((c) => `${c.name}: ${c.placeholderMissingCount}`)
        .join(', '),
    });
  }

  // 3. Constant / Zero-Variance Columns
  const constantCols = columnProfiles.filter((c) => c.isConstant);
  if (constantCols.length > 0) {
    issues.push({
      id: 'constant-columns',
      severity: 'warning',
      category: 'Feature Exclusion',
      title: 'Constant / Zero-Variance Columns',
      affectedColumns: constantCols.map((c) => c.name),
      description: `${constantCols.length} column(s) hold only a single unique value across all populated rows and carry zero predictive variance.`,
      recommendation: 'Remove constant columns from analytical and predictive feature sets.',
      metricSummary: `${constantCols.length} column(s) with 1 unique value`,
    });
  }

  // 4. ID-like High Cardinality Columns
  const idCols = columnProfiles.filter((c) => c.isIdLike);
  if (idCols.length > 0) {
    issues.push({
      id: 'id-like-columns',
      severity: 'info',
      category: 'Feature Exclusion',
      title: 'Identifier / High-Cardinality Columns Detected',
      affectedColumns: idCols.map((c) => c.name),
      description: `${idCols.length} column(s) appear to be unique identifiers or free-text keys (≥90% unique values). Including raw IDs in ML models leads to severe overfitting.`,
      recommendation:
        'Keep as join keys for reporting, but exclude from feature matrices during predictive modeling.',
      metricSummary: idCols
        .map((c) => `${c.name} (${c.uniquePct.toFixed(0)}% unique)`)
        .join(', '),
    });
  }

  // 5. Mixed Types
  const mixedCols = columnProfiles.filter((c) => c.hasMixedTypes);
  if (mixedCols.length > 0) {
    issues.push({
      id: 'mixed-types',
      severity: 'critical',
      category: 'Type Cleaning',
      title: 'Mixed Data Types Within Columns',
      affectedColumns: mixedCols.map((c) => c.name),
      description: `${mixedCols.length} column(s) mix numeric or date values with non-conforming text entries (e.g., status strings inside numeric columns).`,
      recommendation:
        'Inspect non-conforming entries, extract valid flags if meaningful, and coerce the column to a single canonical type.',
      metricSummary: mixedCols
        .map((c) => `${c.name} (${c.mixedTypeDetail})`)
        .join('; '),
    });
  }

  // 6. Whitespace & Casing Inconsistencies
  const formattingCols = columnProfiles.filter(
    (c) => (c.hasWhitespaceIssues || c.hasInconsistentCasing) && c.inferredType === 'categorical'
  );
  if (formattingCols.length > 0) {
    issues.push({
      id: 'string-formatting',
      severity: 'warning',
      category: 'Standardization',
      title: 'Inconsistent Casing or Trailing Whitespace in Categories',
      affectedColumns: formattingCols.map((c) => c.name),
      description: `Categorical values contain leading/trailing spaces or mixed letter casing (e.g., "Europe " vs "Europe", or "north america" vs "North America"), splitting identical groups.`,
      recommendation:
        'Apply .trim() and consistent case normalization (Title Case or lowercase) before grouping or encoding.',
      metricSummary: `${formattingCols.length} categorical column(s) affected`,
    });
  }

  // 7. Skewed Numeric Distributions
  const skewedCols = columnProfiles.filter(
    (c) => c.numericStats && Math.abs(c.numericStats.skewness) > 1.0
  );
  if (skewedCols.length > 0) {
    issues.push({
      id: 'skewed-distributions',
      severity: 'info',
      category: 'Transformation & Scaling',
      title: 'Highly Skewed Numeric Distributions',
      affectedColumns: skewedCols.map((c) => c.name),
      description: `${skewedCols.length} numeric column(s) exhibit strong skewness (|skew| > 1.0), which can degrade linear models and distance-based algorithms.`,
      recommendation:
        'Consider log1p, square-root, or Yeo-Johnson power transformations, or use tree-based models resilient to skew.',
      metricSummary: skewedCols
        .map((c) => `${c.name} (skew ${c.numericStats!.skewness.toFixed(2)})`)
        .join(', '),
    });
  }

  // 8. Potential Outliers
  const outlierCols = columnProfiles.filter(
    (c) => c.numericStats && c.numericStats.outlierCount > 0 && c.numericStats.outlierPct >= 1.5
  );
  if (outlierCols.length > 0) {
    issues.push({
      id: 'potential-outliers',
      severity: 'warning',
      category: 'Outlier Handling',
      title: 'Potential Statistical Outliers Detected (IQR Method)',
      affectedColumns: outlierCols.map((c) => c.name),
      description: `${outlierCols.length} numeric column(s) contain values beyond 1.5× IQR from Q1/Q3.`,
      recommendation:
        'Verify whether extreme values are genuine high-value events or measurement errors. Apply winsorization/capping or RobustScaler if sensitive.',
      metricSummary: outlierCols
        .map((c) => `${c.name}: ${c.numericStats!.outlierCount} (${c.numericStats!.outlierPct.toFixed(1)}%)`)
        .join(', '),
    });
  }

  // 9. Feature Scaling Need (range disparity > 100x across numeric columns)
  const numericColsWithRange = columnProfiles.filter(
    (c) => c.inferredType === 'numeric' && c.numericStats && c.numericStats.max > c.numericStats.min
  );
  if (numericColsWithRange.length >= 2) {
    const ranges = numericColsWithRange.map(
      (c) => c.numericStats!.max - c.numericStats!.min
    );
    const maxRange = Math.max(...ranges);
    const minRange = Math.min(...ranges);
    if (minRange > 0 && maxRange / minRange >= 50) {
      issues.push({
        id: 'scaling-disparity',
        severity: 'info',
        category: 'Transformation & Scaling',
        title: 'Numeric Features Span Different Magnitude Scales',
        affectedColumns: numericColsWithRange.map((c) => c.name),
        description: `Numeric column ranges differ by ${(maxRange / minRange).toFixed(0)}× across features. Unscaled magnitudes bias regression, SVM, k-NN, and clustering models.`,
        recommendation:
          'Apply StandardScaler (z-score) or RobustScaler (if outliers exist) to numeric inputs.',
        metricSummary: `Max/min range ratio: ${(maxRange / minRange).toFixed(0)}×`,
      });
    }
  }

  // 10. Categorical Encoding Need
  const categoricalCols = columnProfiles.filter(
    (c) => c.inferredType === 'categorical' && !c.isConstant
  );
  if (categoricalCols.length > 0) {
    const lowCard = categoricalCols.filter((c) => c.uniqueCount <= 10).map((c) => c.name);
    const highCard = categoricalCols.filter((c) => c.uniqueCount > 10).map((c) => c.name);
    const parts: string[] = [];
    if (lowCard.length > 0) parts.push(`One-hot encode ${lowCard.length} low-cardinality column(s)`);
    if (highCard.length > 0)
      parts.push(`Target/frequency encode ${highCard.length} higher-cardinality column(s)`);

    issues.push({
      id: 'categorical-encoding',
      severity: 'info',
      category: 'Encoding',
      title: 'Categorical Features Require Numeric Encoding',
      affectedColumns: categoricalCols.map((c) => c.name),
      description: `${categoricalCols.length} categorical column(s) must be encoded into numeric representations before model training.`,
      recommendation: `${parts.join('; ')}.`,
      metricSummary: `${categoricalCols.length} categorical feature(s)`,
    });
  }

  // Sort issues: critical -> warning -> info
  const severityOrder: Record<string, number> = { critical: 0, warning: 1, info: 2 };
  issues.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  // Build Preprocessing Summary grouped by category
  const summaryMap = new Map<
    PreprocessingCategory,
    { columns: Set<string>; summaries: string[] }
  >();
  issues.forEach((issue) => {
    if (!summaryMap.has(issue.category)) {
      summaryMap.set(issue.category, { columns: new Set(), summaries: [] });
    }
    const entry = summaryMap.get(issue.category)!;
    issue.affectedColumns.forEach((col) => entry.columns.add(col));
    entry.summaries.push(issue.recommendation);
  });

  const preprocessingSummary = Array.from(summaryMap.entries()).map(
    ([category, data]) => ({
      category,
      actionCount: data.summaries.length,
      columns: Array.from(data.columns),
      summary: data.summaries[0],
    })
  );

  return {
    fileName: parsed.fileName,
    fileSizeBytes: parsed.fileSizeBytes,
    fileExtension: parsed.fileExtension,
    activeSheetName: parsed.activeSheetName,
    sheetNames: parsed.sheetNames,
    rowCount,
    columnCount,
    totalCells,
    totalMissingCells,
    totalMissingPct,
    duplicateRowCount,
    duplicateRowPct,
    memoryEstimateBytes,
    typeBreakdown,
    columns: columnProfiles,
    issues,
    preprocessingSummary,
    profiledAtIso: new Date().toISOString(),
  };
}

import {
  CompactColumnSummary,
  CompactDatasetPayload,
  DataRow,
  DatasetProfile,
} from '../types/analytics';
import { formatCellForDisplay } from './dataProfiler';

const MAX_COLUMNS_FOR_LLM = 60;
const MAX_SAMPLE_ROWS = 5;
const MAX_CELL_CHAR_LEN = 80;

function truncateString(val: string, maxLen: number): string {
  if (val.length <= maxLen) return val;
  return `${val.slice(0, maxLen - 1)}…`;
}

function roundStat(num: number): number {
  if (!Number.isFinite(num)) return 0;
  return Number(num.toPrecision(5));
}

export function buildCompactDatasetPayload(
  profile: DatasetProfile,
  rows: DataRow[]
): CompactDatasetPayload {
  const columnsTruncated = profile.columns.length > MAX_COLUMNS_FOR_LLM;
  const selectedColumns = profile.columns.slice(0, MAX_COLUMNS_FOR_LLM);

  const compactColumns: CompactColumnSummary[] = selectedColumns.map((col) => {
    const summary: CompactColumnSummary = {
      name: col.name,
      inferredType: col.inferredType,
      missingPct: Number(col.missingPct.toFixed(1)),
      uniqueCount: col.uniqueCount,
      isConstant: col.isConstant,
      isIdLike: col.isIdLike,
      hasMixedTypes: col.hasMixedTypes,
      preprocessingNeeds: col.preprocessingNeeds.slice(0, 4),
    };

    if (col.numericStats) {
      summary.numericSummary = {
        min: roundStat(col.numericStats.min),
        median: roundStat(col.numericStats.median),
        mean: roundStat(col.numericStats.mean),
        max: roundStat(col.numericStats.max),
        skewness: Number(col.numericStats.skewness.toFixed(2)),
        outlierPct: Number(col.numericStats.outlierPct.toFixed(1)),
      };
    } else if (col.datetimeStats) {
      summary.datetimeSummary = {
        earliestIso: col.datetimeStats.earliestIso,
        latestIso: col.datetimeStats.latestIso,
        spanDays: col.datetimeStats.spanDays,
      };
    } else if (col.topCategories.length > 0) {
      summary.topCategories = col.topCategories.slice(0, 4).map((cat) => ({
        value: truncateString(cat.value, 40),
        percentage: Number(cat.percentage.toFixed(1)),
      }));
    }

    return summary;
  });

  // Sample up to 5 evenly spaced rows so we capture variety without sending raw files
  const sampleIndices: number[] = [];
  if (rows.length <= MAX_SAMPLE_ROWS) {
    for (let i = 0; i < rows.length; i += 1) sampleIndices.push(i);
  } else {
    const step = (rows.length - 1) / (MAX_SAMPLE_ROWS - 1);
    for (let i = 0; i < MAX_SAMPLE_ROWS; i += 1) {
      sampleIndices.push(Math.round(i * step));
    }
  }

  const sampleRows = sampleIndices.map((rowIdx) => {
    const rawRow = rows[rowIdx];
    const cleanRow: Record<string, string | number | boolean | null> = {};
    selectedColumns.forEach((col) => {
      const val =
        rawRow && Object.prototype.hasOwnProperty.call(rawRow, col.name)
          ? rawRow[col.name]
          : null;
      let cleanVal: string | number | boolean | null;
      if (val === null || val === undefined) {
        cleanVal = null;
      } else if (typeof val === 'number') {
        cleanVal = Number.isFinite(val) ? val : null;
      } else if (typeof val === 'boolean') {
        cleanVal = val;
      } else {
        const str = formatCellForDisplay(val).trim();
        cleanVal = str ? truncateString(str, MAX_CELL_CHAR_LEN) : null;
      }
      Object.defineProperty(cleanRow, col.name, {
        value: cleanVal,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    });
    return cleanRow;
  });

  return {
    fileName: profile.fileName,
    fileExtension: profile.fileExtension,
    rowCount: profile.rowCount,
    columnCount: selectedColumns.length,
    totalColumnsInSource: profile.columnCount,
    columnsTruncated,
    duplicateRowCount: profile.duplicateRowCount,
    totalMissingPct: Number(profile.totalMissingPct.toFixed(1)),
    typeBreakdown: profile.typeBreakdown,
    columns: compactColumns,
    qualityIssues: profile.issues.slice(0, 12).map((issue) => ({
      severity: issue.severity,
      category: issue.category,
      title: issue.title,
      affectedColumns: issue.affectedColumns.slice(0, 8),
      metricSummary: truncateString(issue.metricSummary, 80),
    })),
    sampleRows,
  };
}

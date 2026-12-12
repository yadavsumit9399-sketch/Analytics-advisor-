import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { CellValue, DataRow, ParsedDatasetResult } from '../types/analytics';

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB client-side safety limit
const SUPPORTED_EXTENSIONS = new Set(['csv', 'xlsx', 'xls']);

export class DatasetParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatasetParseError';
  }
}

export function getFileExtension(fileName: string): string {
  const parts = fileName.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

function normalizeCellValue(raw: unknown): CellValue {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'boolean') {
    return raw;
  }
  if (typeof raw === 'string') {
    return raw;
  }
  return String(raw);
}

function isMatrixRowEmpty(row: unknown[]): boolean {
  return row.every((cell) => {
    if (cell === null || cell === undefined) return true;
    if (typeof cell === 'string' && cell.trim() === '') return true;
    return false;
  });
}

function normalizeHeaders(rawHeaderRow: unknown[]): {
  columns: string[];
  headerWarnings: string[];
} {
  const seen = new Map<string, number>();
  const columns: string[] = [];
  const headerWarnings: string[] = [];
  let blankHeaderCount = 0;
  let duplicateHeaderCount = 0;

  rawHeaderRow.forEach((rawCell, index) => {
    const rawStr = rawCell === null || rawCell === undefined ? '' : String(rawCell).trim();
    let baseName = rawStr;

    if (!baseName) {
      blankHeaderCount += 1;
      baseName = `Unnamed_Column_${index + 1}`;
    }

    const currentCount = seen.get(baseName) ?? 0;
    if (currentCount > 0) {
      duplicateHeaderCount += 1;
      let suffix = currentCount + 1;
      let candidate = `${baseName} (${suffix})`;
      while (seen.has(candidate)) {
        suffix += 1;
        candidate = `${baseName} (${suffix})`;
      }
      seen.set(baseName, currentCount + 1);
      seen.set(candidate, 1);
      columns.push(candidate);
    } else {
      seen.set(baseName, 1);
      columns.push(baseName);
    }
  });

  if (blankHeaderCount > 0) {
    headerWarnings.push(
      `${blankHeaderCount} blank column ${blankHeaderCount === 1 ? 'header was' : 'headers were'} automatically named (e.g., Unnamed_Column_1).`
    );
  }
  if (duplicateHeaderCount > 0) {
    headerWarnings.push(
      `${duplicateHeaderCount} duplicate column ${duplicateHeaderCount === 1 ? 'header was' : 'headers were'} disambiguated with numeric suffixes.`
    );
  }

  return { columns, headerWarnings };
}

function buildDatasetFromMatrix(
  matrix: unknown[][],
  meta: {
    fileName: string;
    fileSizeBytes: number;
    fileExtension: 'csv' | 'xlsx' | 'xls';
    sheetNames: string[];
    activeSheetName: string;
  }
): ParsedDatasetResult {
  // Trim completely empty leading/trailing rows
  const nonEmptyRows = matrix.filter((row) => Array.isArray(row) && !isMatrixRowEmpty(row));

  if (nonEmptyRows.length === 0) {
    throw new DatasetParseError(
      `The ${meta.fileExtension === 'csv' ? 'file' : `sheet "${meta.activeSheetName}"`} contains no readable rows. Please verify the file has a header row and data.`
    );
  }

  const headerRow = nonEmptyRows[0];
  if (!headerRow || headerRow.length === 0) {
    throw new DatasetParseError('No column headers were found in the first row.');
  }

  // Trim trailing completely empty columns from header if data rows also have nothing there
  let maxColCount = headerRow.length;
  for (let i = 1; i < nonEmptyRows.length; i += 1) {
    if (nonEmptyRows[i].length > maxColCount) {
      maxColCount = nonEmptyRows[i].length;
    }
  }

  // Ensure headerRow spans maxColCount if trailing columns have data
  const paddedHeaderRow: unknown[] = [];
  for (let c = 0; c < maxColCount; c += 1) {
    paddedHeaderRow.push(c < headerRow.length ? headerRow[c] : null);
  }

  // Drop trailing columns that are completely empty in both header and all data rows
  let effectiveColCount = paddedHeaderRow.length;
  while (effectiveColCount > 0) {
    const colIdx = effectiveColCount - 1;
    const allEmpty = nonEmptyRows.every((r) => {
      const val = r[colIdx];
      return val === null || val === undefined || (typeof val === 'string' && val.trim() === '');
    });
    if (allEmpty) {
      effectiveColCount -= 1;
    } else {
      break;
    }
  }

  if (effectiveColCount === 0) {
    throw new DatasetParseError('No populated columns were detected in this dataset.');
  }

  const trimmedHeader = paddedHeaderRow.slice(0, effectiveColCount);
  const dataRowsMatrix = nonEmptyRows.slice(1);

  if (dataRowsMatrix.length === 0) {
    throw new DatasetParseError(
      'The file contains column headers but zero data rows. Upload a dataset with at least one data row.'
    );
  }

  const { columns, headerWarnings } = normalizeHeaders(trimmedHeader);

  let raggedRowCount = 0;
  const rows: DataRow[] = dataRowsMatrix.map((rawRow) => {
    if (rawRow.length !== effectiveColCount && rawRow.length !== headerRow.length) {
      raggedRowCount += 1;
    }
    const rowObj: DataRow = {};
    for (let c = 0; c < columns.length; c += 1) {
      Object.defineProperty(rowObj, columns[c], {
        value: normalizeCellValue(rawRow[c]),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return rowObj;
  });

  if (raggedRowCount > 0) {
    headerWarnings.push(
      `${raggedRowCount} ${raggedRowCount === 1 ? 'row had' : 'rows had'} a mismatched column count and ${raggedRowCount === 1 ? 'was' : 'were'} padded with missing values.`
    );
  }

  return {
    fileName: meta.fileName,
    fileSizeBytes: meta.fileSizeBytes,
    fileExtension: meta.fileExtension,
    sheetNames: meta.sheetNames,
    activeSheetName: meta.activeSheetName,
    columns,
    rows,
    headerWarnings,
    raggedRowCount,
  };
}

function parseCsvText(
  csvText: string,
  fileName: string,
  fileSizeBytes: number
): Promise<ParsedDatasetResult> {
  return new Promise((resolve, reject) => {
    const cleanedText = csvText.replace(/^\uFEFF/, ''); // strip UTF-8 BOM if present
    if (!cleanedText.trim()) {
      reject(new DatasetParseError('The CSV file is empty or contains only whitespace.'));
      return;
    }

    // Quick sanity check against binary files renamed to .csv
    if (cleanedText.slice(0, 1024).includes('\u0000')) {
      reject(
        new DatasetParseError(
          'This file appears to contain binary data rather than plain-text CSV. Please upload a valid UTF-8 CSV or Excel workbook.'
        )
      );
      return;
    }

    Papa.parse<unknown[]>(cleanedText, {
      header: false,
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
      complete: (results) => {
        try {
          if (results.errors && results.errors.length > 0) {
            const fatalError = results.errors.find(
              (err) => err.type === 'Quotes' || err.type === 'FieldMismatch'
            );
            // Only fail outright if we got no usable rows at all
            if (!results.data || results.data.length === 0) {
              reject(
                new DatasetParseError(
                  `Unable to parse CSV: ${fatalError?.message || results.errors[0].message}`
                )
              );
              return;
            }
          }

          const dataset = buildDatasetFromMatrix(results.data, {
            fileName,
            fileSizeBytes,
            fileExtension: 'csv',
            sheetNames: ['CSV'],
            activeSheetName: 'CSV',
          });
          resolve(dataset);
        } catch (err) {
          reject(
            err instanceof DatasetParseError
              ? err
              : new DatasetParseError('Failed to process CSV rows. Please check the file formatting.')
          );
        }
      },
      error: (err: Error) => {
        reject(new DatasetParseError(`CSV parsing failed: ${err.message}`));
      },
    });
  });
}

export async function parseExcelBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
  fileExtension: 'xlsx' | 'xls',
  requestedSheetName?: string
): Promise<{ dataset: ParsedDatasetResult; workbookBuffer: ArrayBuffer }> {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, {
      type: 'array',
      cellDates: true,
      cellNF: false,
      cellText: false,
    });
  } catch {
    throw new DatasetParseError(
      'Unable to read this Excel file. It may be corrupted, password-protected, or saved in an unsupported format.'
    );
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new DatasetParseError('This Excel workbook does not contain any worksheets.');
  }

  let selectedSheetName = requestedSheetName;
  if (!selectedSheetName || !workbook.SheetNames.includes(selectedSheetName)) {
    // Pick the first sheet that has at least 1 cell
    selectedSheetName =
      workbook.SheetNames.find((name) => {
        const ws = workbook.Sheets[name];
        return ws && ws['!ref'];
      }) ?? workbook.SheetNames[0];
  }

  const worksheet = workbook.Sheets[selectedSheetName];
  if (!worksheet || !worksheet['!ref']) {
    throw new DatasetParseError(
      `Worksheet "${selectedSheetName}" is empty. Please select or upload a sheet with tabular data.`
    );
  }

  let matrix: unknown[][];
  try {
    matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: null,
      raw: true,
      blankrows: false,
    });
  } catch {
    throw new DatasetParseError(
      `Failed to extract tabular rows from worksheet "${selectedSheetName}".`
    );
  }

  const dataset = buildDatasetFromMatrix(matrix, {
    fileName,
    fileSizeBytes,
    fileExtension,
    sheetNames: workbook.SheetNames,
    activeSheetName: selectedSheetName,
  });

  return { dataset, workbookBuffer: buffer };
}

export async function parseUploadedFile(
  file: File
): Promise<{ dataset: ParsedDatasetResult; workbookBuffer?: ArrayBuffer }> {
  if (!file) {
    throw new DatasetParseError('No file was provided.');
  }

  const ext = getFileExtension(file.name);
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    throw new DatasetParseError(
      `Unsupported file extension "${ext ? `.${ext}` : 'unknown'}". Please upload a .csv, .xlsx, or .xls file.`
    );
  }

  if (file.size === 0) {
    throw new DatasetParseError(
      `"${file.name}" is empty (0 bytes). Please upload a non-empty dataset.`
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new DatasetParseError(
      `"${file.name}" (${formatBytes(file.size)}) exceeds the 50 MB browser processing limit. Please upload a smaller extract or sample.`
    );
  }

  if (ext === 'csv') {
    let text: string;
    try {
      text = await file.text();
    } catch {
      throw new DatasetParseError(`Could not read "${file.name}". Please check file permissions.`);
    }
    const dataset = await parseCsvText(text, file.name, file.size);
    return { dataset };
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    throw new DatasetParseError(`Could not read "${file.name}". The file may be locked or inaccessible.`);
  }

  return parseExcelBuffer(
    buffer,
    file.name,
    file.size,
    ext as 'xlsx' | 'xls'
  );
}

export async function parseCsvStringDataset(
  csvText: string,
  fileName: string
): Promise<ParsedDatasetResult> {
  const bytes = new Blob([csvText]).size;
  return parseCsvText(csvText, fileName, bytes);
}

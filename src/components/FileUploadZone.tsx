import React, { useRef, useState } from 'react';
import { AlertCircle, FileSpreadsheet, Upload, X } from 'lucide-react';

interface FileUploadZoneProps {
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  isParsing: boolean;
  errorMessage: string | null;
  onDismissError: () => void;
}

export const FileUploadZone: React.FC<FileUploadZoneProps> = ({
  onFileSelected,
  onLoadSample,
  isParsing,
  errorMessage,
  onDismissError,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      onFileSelected(files[0]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onFileSelected(files[0]);
    }
    // Allow re-selecting the same file after resetting or correcting
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-4xl py-8 px-4 sm:px-6">
      <div className="mb-8">
        <p className="text-sm font-medium text-slate-500">Phase 1 · Ingestion &amp; Automated Profiling</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 text-balance sm:text-4xl">
          Upload a dataset to inspect schema, quality, and preprocessing needs
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
          Files are parsed locally in your browser with zero external upload. Automatic profiling infers column types, summarizes distributions, and flags anomalies immediately.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 flex items-start justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-900"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <div>
              <p className="font-semibold text-red-900">Unable to load dataset</p>
              <p className="mt-0.5 text-red-800">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="rounded p-1 text-red-700 transition-colors hover:bg-red-100 hover:text-red-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border transition-colors duration-150 ${
          isDragging
            ? 'border-blue-600 bg-blue-50/40'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center sm:px-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            <Upload className="h-5 w-5" aria-hidden="true" />
          </div>

          <h2 className="mt-5 text-lg font-semibold text-slate-900">
            {isParsing ? 'Parsing and profiling dataset...' : 'Drop your spreadsheet here'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Supports <span className="font-mono text-slate-700">.csv</span>,{' '}
            <span className="font-mono text-slate-700">.xlsx</span>, and{' '}
            <span className="font-mono text-slate-700">.xls</span> files up to 50 MB
          </p>

          <input
            ref={inputRef}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            onChange={handleInputChange}
            disabled={isParsing}
            className="sr-only"
            aria-label="Upload CSV or Excel dataset"
          />

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isParsing}
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              {isParsing ? 'Processing...' : 'Select File'}
            </button>

            <button
              type="button"
              disabled={isParsing}
              onClick={onLoadSample}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap shrink-0"
            >
              Load Sample Dataset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 bg-slate-50/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-6 py-4">
            <p className="text-xs font-semibold text-slate-900">01. Schema Inference</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Detects numeric, categorical, datetime, boolean, and ID/text columns automatically.
            </p>
          </div>
          <div className="px-6 py-4">
            <p className="text-xs font-semibold text-slate-900">02. Quality Diagnostics</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Flags missingness, duplicates, mixed types, outliers, skew, and casing issues.
            </p>
          </div>
          <div className="px-6 py-4">
            <p className="text-xs font-semibold text-slate-900">03. Preprocessing Plan</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Recommends imputation, encoding, scaling, and feature exclusions per column.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

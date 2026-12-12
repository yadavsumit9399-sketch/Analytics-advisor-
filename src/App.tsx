import { useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Cpu,
  Database,
  FileSpreadsheet,
  Menu,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import { DataPreviewTable } from './components/DataPreviewTable';
import { DatasetSummaryView } from './components/DatasetSummaryView';
import { FileUploadZone } from './components/FileUploadZone';
import { Phase2ObjectivesView } from './components/Phase2ObjectivesView';
import { Phase3AdvisoryView } from './components/Phase3AdvisoryView';
import { Phase4ImpactView } from './components/Phase4ImpactView';
import { QualityReportView } from './components/QualityReportView';
import {
  DatasetProfile,
  ParsedDatasetResult,
  Phase1SubTab,
  Phase2AnalysisResult,
  Phase3AdvisoryResult,
  Phase4BusinessImpactResult,
  PhaseId,
} from './types/analytics';
import { buildCompactDatasetPayload } from './utils/compactProfile';
import { profileDataset } from './utils/dataProfiler';
import {
  DatasetParseError,
  formatBytes,
  parseCsvStringDataset,
  parseExcelBuffer,
  parseUploadedFile,
} from './utils/fileParser';
import {
  AdvisorApiError,
  analyzeDatasetObjectives,
  generateBusinessImpact,
  recommendMethodology,
} from './utils/geminiAdvisorClient';
import { SAMPLE_RETAIL_CSV } from './utils/sampleDatasets';

const PHASE_NAV_ITEMS: {
  id: PhaseId;
  step: string;
  label: string;
  isPlanned?: boolean;
  Icon: typeof Database;
}[] = [
  {
    id: 'phase1',
    step: '01',
    label: 'Data Profiling',
    Icon: Database,
  },
  {
    id: 'phase2',
    step: '02',
    label: 'AI Objectives',
    Icon: Sparkles,
  },
  {
    id: 'phase3',
    step: '03',
    label: 'ML & Statistical Plan',
    Icon: Cpu,
  },
  {
    id: 'phase4',
    step: '04',
    label: 'Business Impact & Export',
    Icon: Briefcase,
  },
];

export default function App() {
  const [activePhase, setActivePhase] = useState<PhaseId>('phase1');
  const [activeSubTab, setActiveSubTab] = useState<Phase1SubTab>('overview');
  const [parsedDataset, setParsedDataset] = useState<ParsedDatasetResult | null>(
    null
  );
  const [datasetProfile, setDatasetProfile] = useState<DatasetProfile | null>(
    null
  );
  const [excelBuffer, setExcelBuffer] = useState<{
    buffer: ArrayBuffer;
    fileName: string;
    fileSizeBytes: number;
    ext: 'xlsx' | 'xls';
  } | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Phase 2 State
  const [phase2Analysis, setPhase2Analysis] =
    useState<Phase2AnalysisResult | null>(null);
  const [selectedObjectiveId, setSelectedObjectiveId] = useState<string | null>(
    null
  );
  const [isAnalyzingObjectives, setIsAnalyzingObjectives] = useState(false);
  const [phase2Error, setPhase2Error] = useState<string | null>(null);

  // Phase 3 State
  const [phase3Advisory, setPhase3Advisory] =
    useState<Phase3AdvisoryResult | null>(null);
  const [isRecommendingPhase3, setIsRecommendingPhase3] = useState(false);
  const [phase3Error, setPhase3Error] = useState<string | null>(null);

  // Phase 4 State
  const [phase4Result, setPhase4Result] =
    useState<Phase4BusinessImpactResult | null>(null);
  const [isGeneratingPhase4, setIsGeneratingPhase4] = useState(false);
  const [phase4Error, setPhase4Error] = useState<string | null>(null);

  const resetPhase4State = () => {
    setPhase4Result(null);
    setPhase4Error(null);
    setIsGeneratingPhase4(false);
  };

  const resetPhase3State = () => {
    setPhase3Advisory(null);
    setPhase3Error(null);
    setIsRecommendingPhase3(false);
    resetPhase4State();
  };

  const resetPhase2State = () => {
    setPhase2Analysis(null);
    setSelectedObjectiveId(null);
    setPhase2Error(null);
    setIsAnalyzingObjectives(false);
    resetPhase3State();
  };

  const applyParsedResult = (
    dataset: ParsedDatasetResult,
    workbookBuffer?: ArrayBuffer
  ) => {
    const profile = profileDataset(dataset);
    setParsedDataset(dataset);
    setDatasetProfile(profile);
    if (
      workbookBuffer &&
      (dataset.fileExtension === 'xlsx' || dataset.fileExtension === 'xls')
    ) {
      setExcelBuffer({
        buffer: workbookBuffer,
        fileName: dataset.fileName,
        fileSizeBytes: dataset.fileSizeBytes,
        ext: dataset.fileExtension,
      });
    } else {
      setExcelBuffer(null);
    }
    resetPhase2State();
    setActivePhase('phase1');
    setActiveSubTab('overview');
    setErrorMessage(null);
  };

  const handleFileSelected = async (file: File) => {
    setIsParsing(true);
    setErrorMessage(null);
    try {
      const { dataset, workbookBuffer } = await parseUploadedFile(file);
      applyParsedResult(dataset, workbookBuffer);
    } catch (err) {
      if (err instanceof DatasetParseError) {
        setErrorMessage(err.message);
      } else if (err instanceof Error) {
        setErrorMessage(
          `Unexpected error while processing "${file.name}": ${err.message}`
        );
      } else {
        setErrorMessage(
          'An unexpected error occurred while reading the file. Please verify the file format and try again.'
        );
      }
    } finally {
      setIsParsing(false);
    }
  };

  const handleLoadSample = async () => {
    setIsParsing(true);
    setErrorMessage(null);
    try {
      const dataset = await parseCsvStringDataset(
        SAMPLE_RETAIL_CSV,
        'ecommerce_customer_churn_sample.csv'
      );
      applyParsedResult(dataset);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load sample dataset.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleSwitchSheet = async (sheetName: string) => {
    if (!excelBuffer || sheetName === parsedDataset?.activeSheetName) return;
    setIsParsing(true);
    setErrorMessage(null);
    try {
      const { dataset } = await parseExcelBuffer(
        excelBuffer.buffer,
        excelBuffer.fileName,
        excelBuffer.fileSizeBytes,
        excelBuffer.ext,
        sheetName
      );
      const profile = profileDataset(dataset);
      setParsedDataset(dataset);
      setDatasetProfile(profile);
      resetPhase2State();
    } catch (err) {
      setErrorMessage(
        err instanceof DatasetParseError
          ? err.message
          : `Failed to switch to sheet "${sheetName}".`
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleResetDataset = () => {
    setParsedDataset(null);
    setDatasetProfile(null);
    setExcelBuffer(null);
    setErrorMessage(null);
    resetPhase2State();
    setActivePhase('phase1');
    setActiveSubTab('overview');
  };

  const handleGenerateObjectives = async () => {
    if (!datasetProfile || !parsedDataset) return;
    setIsAnalyzingObjectives(true);
    setPhase2Error(null);
    try {
      const compactPayload = buildCompactDatasetPayload(
        datasetProfile,
        parsedDataset.rows
      );
      const result = await analyzeDatasetObjectives(compactPayload);
      setPhase2Analysis(result);
      setSelectedObjectiveId(result.objectives[0]?.id ?? null);
      resetPhase3State();
    } catch (err) {
      if (err instanceof AdvisorApiError) {
        setPhase2Error(err.message);
      } else if (err instanceof Error) {
        setPhase2Error(err.message);
      } else {
        setPhase2Error(
          'Unexpected error while generating analytical objectives.'
        );
      }
    } finally {
      setIsAnalyzingObjectives(false);
    }
  };

  const handleRecommendMethodology = async () => {
    if (!datasetProfile || !parsedDataset || !phase2Analysis) return;
    setIsRecommendingPhase3(true);
    setPhase3Error(null);
    try {
      const compactPayload = buildCompactDatasetPayload(
        datasetProfile,
        parsedDataset.rows
      );
      const result = await recommendMethodology(
        compactPayload,
        phase2Analysis.objectives
      );
      setPhase3Advisory(result);
      resetPhase4State();
    } catch (err) {
      if (err instanceof AdvisorApiError) {
        setPhase3Error(err.message);
      } else if (err instanceof Error) {
        setPhase3Error(err.message);
      } else {
        setPhase3Error(
          'Unexpected error while generating ML and statistical recommendations.'
        );
      }
    } finally {
      setIsRecommendingPhase3(false);
    }
  };

  const handleGenerateBusinessImpact = async () => {
    if (!datasetProfile || !parsedDataset || !phase2Analysis) return;
    setIsGeneratingPhase4(true);
    setPhase4Error(null);
    try {
      const compactPayload = buildCompactDatasetPayload(
        datasetProfile,
        parsedDataset.rows
      );
      const result = await generateBusinessImpact(
        compactPayload,
        phase2Analysis.objectives,
        phase3Advisory
      );
      setPhase4Result(result);
    } catch (err) {
      if (err instanceof AdvisorApiError) {
        setPhase4Error(err.message);
      } else if (err instanceof Error) {
        setPhase4Error(err.message);
      } else {
        setPhase4Error(
          'Unexpected error while generating business impact and risks.'
        );
      }
    } finally {
      setIsGeneratingPhase4(false);
    }
  };

  const criticalAndWarningCount = datasetProfile
    ? datasetProfile.issues.filter(
        (i) => i.severity === 'critical' || i.severity === 'warning'
      ).length
    : 0;

  // Selected objective ID preserved across Phases 2–4

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Workspace Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Analytics Advisor
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Analysis phases">
          <p className="px-2.5 pb-2 text-xs font-medium text-slate-400">
            Workflow Phases
          </p>
          {PHASE_NAV_ITEMS.map((item) => {
            const Icon = item.Icon;
            const active = activePhase === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActivePhase(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2.5 text-left text-sm transition-colors ${
                  active
                    ? 'bg-slate-900 font-medium text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-white' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate whitespace-nowrap">
                    {item.step}. {item.label}
                  </span>
                </span>
                {item.isPlanned && (
                  <span
                    className={`ml-2 text-[11px] shrink-0 ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    Next
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Dataset Context in Sidebar */}
        <div className="border-t border-slate-200 px-5 py-4">
          {datasetProfile ? (
            <div className="space-y-2.5 text-xs">
              <p className="font-medium text-slate-400">Active Dataset</p>
              <div className="flex items-start gap-2">
                <FileSpreadsheet
                  className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
                  aria-hidden="true"
                />
                <span className="break-all font-medium text-slate-900">
                  {datasetProfile.fileName}
                </span>
              </div>
              <p className="font-mono tabular-nums text-slate-500">
                {datasetProfile.rowCount.toLocaleString()} rows ·{' '}
                {datasetProfile.columnCount} cols ·{' '}
                {formatBytes(datasetProfile.fileSizeBytes)}
              </p>

              {datasetProfile.sheetNames.length > 1 && (
                <div className="pt-1">
                  <label className="block text-[11px] font-medium text-slate-500">
                    Worksheet
                  </label>
                  <select
                    value={datasetProfile.activeSheetName}
                    onChange={(e) => handleSwitchSheet(e.target.value)}
                    disabled={isParsing}
                    className="mt-1 h-8 w-full rounded-md border border-slate-200 bg-slate-50 px-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                  >
                    {datasetProfile.sheetNames.map((sheet) => (
                      <option key={sheet} value={sheet}>
                        {sheet}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              <p className="font-medium text-slate-700">No dataset loaded</p>
              <p className="mt-1 leading-relaxed">
                Upload a CSV or Excel workbook to begin automated profiling.
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header Bar */}
        <header className="flex h-14 items-center justify-between gap-8 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="text-slate-500 whitespace-nowrap shrink-0">
                Workspace
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="truncate font-medium text-slate-900">
                {activePhase === 'phase1'
                  ? datasetProfile
                    ? datasetProfile.fileName
                    : 'Dataset Upload'
                  : PHASE_NAV_ITEMS.find((p) => p.id === activePhase)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {datasetProfile && activePhase === 'phase1' && (
              <button
                type="button"
                onClick={() => setActivePhase('phase2')}
                className="hidden sm:inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                AI Objectives
              </button>
            )}
            {datasetProfile && (
              <button
                type="button"
                onClick={handleResetDataset}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset / Upload New Dataset
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {activePhase === 'phase2' ? (
            <Phase2ObjectivesView
              profile={datasetProfile}
              rows={parsedDataset?.rows ?? []}
              analysis={phase2Analysis}
              selectedObjectiveId={selectedObjectiveId}
              isLoading={isAnalyzingObjectives}
              errorMessage={phase2Error}
              onGenerate={handleGenerateObjectives}
              onSelectObjective={(id) => setSelectedObjectiveId(id)}
              onReturnToUpload={() => setActivePhase('phase1')}
              onGoToPhase3={() => setActivePhase('phase3')}
            />
          ) : activePhase === 'phase3' ? (
            <Phase3AdvisoryView
              profile={datasetProfile}
              phase2Analysis={phase2Analysis}
              selectedObjectiveId={selectedObjectiveId}
              advisory={phase3Advisory}
              isLoading={isRecommendingPhase3}
              errorMessage={phase3Error}
              onGenerate={handleRecommendMethodology}
              onGoToPhase1={() => setActivePhase('phase1')}
              onGoToPhase2={() => setActivePhase('phase2')}
              onGoToPhase4={() => setActivePhase('phase4')}
            />
          ) : activePhase === 'phase4' ? (
            <Phase4ImpactView
              profile={datasetProfile}
              phase2Analysis={phase2Analysis}
              phase3Advisory={phase3Advisory}
              phase4Result={phase4Result}
              isLoading={isGeneratingPhase4}
              errorMessage={phase4Error}
              onGenerate={handleGenerateBusinessImpact}
              onGoToPhase1={() => setActivePhase('phase1')}
              onGoToPhase2={() => setActivePhase('phase2')}
              onGoToPhase3={() => setActivePhase('phase3')}
            />
          ) : !datasetProfile || !parsedDataset ? (
            <FileUploadZone
              onFileSelected={handleFileSelected}
              onLoadSample={handleLoadSample}
              isParsing={isParsing}
              errorMessage={errorMessage}
              onDismissError={() => setErrorMessage(null)}
            />
          ) : (
            <div className="mx-auto max-w-6xl space-y-6">
              {/* Error banner if a sheet switch or subsequent action failed */}
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                    <span>{errorMessage}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setErrorMessage(null)}
                    className="rounded p-1 text-red-700 hover:bg-red-100"
                    aria-label="Dismiss error"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Dataset Title & Sub-Tab Toolbar */}
              <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>Phase 1 · Automated Data Profile</span>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase font-mono">
                      {datasetProfile.fileExtension}
                    </span>
                    {datasetProfile.sheetNames.length > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Sheet: {datasetProfile.activeSheetName}</span>
                      </>
                    )}
                  </div>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                    {datasetProfile.fileName}
                  </h1>
                </div>

                {/* Phase 1 Sub-Navigation Tabs */}
                <div
                  role="tablist"
                  aria-label="Dataset profile views"
                  className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 self-start md:self-auto"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeSubTab === 'overview'}
                    onClick={() => setActiveSubTab('overview')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeSubTab === 'overview'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Database className="h-3.5 w-3.5" aria-hidden="true" />
                    Profile Summary
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeSubTab === 'quality'}
                    onClick={() => setActiveSubTab('quality')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      activeSubTab === 'quality'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Quality &amp; Preprocessing ({criticalAndWarningCount > 0 ? `${criticalAndWarningCount} flagged` : datasetProfile.issues.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeSubTab === 'preview'}
                    onClick={() => setActiveSubTab('preview')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeSubTab === 'preview'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Data Preview
                  </button>
                </div>
              </div>

              {/* Active Phase 1 View */}
              {activeSubTab === 'overview' && (
                <DatasetSummaryView
                  profile={datasetProfile}
                  onGoToQuality={() => setActiveSubTab('quality')}
                />
              )}

              {activeSubTab === 'quality' && (
                <QualityReportView profile={datasetProfile} />
              )}

              {activeSubTab === 'preview' && (
                <DataPreviewTable
                  columns={datasetProfile.columns}
                  rows={parsedDataset.rows}
                />
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

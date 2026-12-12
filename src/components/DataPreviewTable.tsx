import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react';
import {
  ColumnProfile,
  DataRow,
  InferredDataType,
} from '../types/analytics';
import { formatCellForDisplay } from '../utils/dataProfiler';

interface DataPreviewTableProps {
  columns: ColumnProfile[];
  rows: DataRow[];
}

const TYPE_SHORT_LABEL: Record<InferredDataType, string> = {
  numeric: 'num',
  categorical: 'cat',
  datetime: 'date',
  boolean: 'bool',
  text_id: 'text',
};

function getCellSafe(row: DataRow | undefined, colName: string) {
  if (!row || !Object.prototype.hasOwnProperty.call(row, colName)) {
    return null;
  }
  return row[colName];
}

export const DataPreviewTable: React.FC<DataPreviewTableProps> = ({
  columns,
  rows,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [sortConfig, setSortConfig] = useState<{
    column: string;
    direction: 'asc' | 'desc';
  } | null>(null);

  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const colNames = columns.map((c) => c.name);

    const indexed = rows.map((row, idx) => ({ row, originalIndex: idx + 1 }));

    const filtered = q
      ? indexed.filter(({ row }) =>
          colNames.some((col) =>
            formatCellForDisplay(getCellSafe(row, col))
              .toLowerCase()
              .includes(q)
          )
        )
      : indexed;

    if (!sortConfig) return filtered;

    const { column, direction } = sortConfig;
    const colProfile = columns.find((c) => c.name === column);
    const isNumeric = colProfile?.inferredType === 'numeric';

    return [...filtered].sort((a, b) => {
      const rawA = getCellSafe(a.row, column);
      const rawB = getCellSafe(b.row, column);
      const strA = formatCellForDisplay(rawA).trim();
      const strB = formatCellForDisplay(rawB).trim();

      if (!strA && !strB) return 0;
      if (!strA) return 1; // push missing values to bottom
      if (!strB) return -1;

      let cmp = 0;
      if (isNumeric) {
        const numA = Number(strA.replace(/,/g, ''));
        const numB = Number(strB.replace(/,/g, ''));
        if (Number.isFinite(numA) && Number.isFinite(numB)) {
          cmp = numA - numB;
        } else {
          cmp = strA.localeCompare(strB, undefined, { numeric: true });
        }
      } else {
        cmp = strA.localeCompare(strB, undefined, {
          numeric: true,
          sensitivity: 'base',
        });
      }

      return direction === 'asc' ? cmp : -cmp;
    });
  }, [rows, columns, searchQuery, sortConfig]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSortedRows.length / pageSize)
  );
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAndSortedRows.slice(start, start + pageSize);
  }, [filteredAndSortedRows, safePage, pageSize]);

  const handleToggleSort = (colName: string) => {
    setCurrentPage(1);
    setSortConfig((prev) => {
      if (!prev || prev.column !== colName) {
        return { column: colName, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { column: colName, direction: 'desc' };
      }
      return null;
    });
  };

  const startRowNum =
    filteredAndSortedRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endRowNum = Math.min(
    safePage * pageSize,
    filteredAndSortedRows.length
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      {/* Table Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Dataset Rows Preview
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Showing {startRowNum.toLocaleString()}–{endRowNum.toLocaleString()} of{' '}
            {filteredAndSortedRows.length.toLocaleString()} matching row(s)
            {searchQuery.trim() ? ` (filtered from ${rows.length.toLocaleString()} total)` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search any cell..."
              aria-label="Search rows"
              className="h-9 w-52 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600">
            <span className="whitespace-nowrap">Rows per page</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-mono tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
        </div>
      </div>

      {/* Scrollable Data Grid */}
      <div className="max-h-[560px] overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_0_#e2e8f0]">
            <tr>
              <th className="sticky left-0 z-20 w-14 bg-slate-50 py-2.5 pl-4 pr-3 text-right font-mono font-medium text-slate-400 shadow-[inset_-1px_0_0_0_#e2e8f0]">
                #
              </th>
              {columns.map((col) => {
                const isSorted = sortConfig?.column === col.name;
                const isNum = col.inferredType === 'numeric';
                return (
                  <th
                    key={col.name}
                    className={`py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap ${
                      isNum ? 'text-right' : 'text-left'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleSort(col.name)}
                      className={`inline-flex items-center gap-1.5 rounded px-1 py-0.5 hover:bg-slate-200/60 focus-visible:outline-2 focus-visible:outline-slate-900 ${
                        isNum ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span className="font-semibold text-slate-900">
                        {col.name}
                      </span>
                      <span className="font-mono text-[11px] font-normal text-slate-400">
                        {TYPE_SHORT_LABEL[col.inferredType]}
                      </span>
                      {isSorted ? (
                        sortConfig.direction === 'asc' ? (
                          <ArrowUp className="h-3 w-3 text-slate-900" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="h-3 w-3 text-slate-900" aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 text-slate-300" aria-hidden="true" />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80">
            {paginatedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + 1}
                  className="py-12 text-center text-sm text-slate-500"
                >
                  No rows match your search query.
                </td>
              </tr>
            ) : (
              paginatedRows.map(({ row, originalIndex }) => (
                <tr key={originalIndex} className="hover:bg-slate-50/90">
                  <td className="sticky left-0 bg-white py-2 pl-4 pr-3 text-right font-mono tabular-nums text-slate-400 shadow-[inset_-1px_0_0_0_#f1f5f9]">
                    {originalIndex}
                  </td>
                  {columns.map((col) => {
                    const rawVal = getCellSafe(row, col.name);
                    const formatted = formatCellForDisplay(rawVal);
                    const isEmpty = formatted.trim() === '';
                    const isNum = col.inferredType === 'numeric';

                    return (
                      <td
                        key={col.name}
                        title={isEmpty ? 'Missing' : formatted}
                        className={`max-w-[240px] truncate py-2 px-3 ${
                          isNum
                            ? 'text-right font-mono tabular-nums'
                            : 'text-left'
                        } ${
                          isEmpty
                            ? 'font-mono italic text-slate-300'
                            : 'text-slate-800'
                        }`}
                      >
                        {isEmpty ? '—' : formatted}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 text-xs text-slate-600 sm:flex-row">
        <p className="font-mono tabular-nums">
          Page {safePage} of {totalPages}
        </p>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage(1)}
            className="min-h-8 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            First
          </button>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
            className="inline-flex min-h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Prev
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Next page"
            className="inline-flex min-h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setCurrentPage(totalPages)}
            className="min-h-8 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Last
          </button>
        </div>
      </div>
    </section>
  );
};

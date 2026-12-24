import React, { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { downloadCsv, readSpreadsheetFile } from '../lib/spreadsheet';

interface ImportModalProps {
  isOpen: boolean;
  title: string;
  expectedColumns: string[];
  templateFilename: string;
  templateSampleRow: string[];
  onClose: () => void;
  onImportRows: (rows: Record<string, unknown>[], mode: 'append' | 'replace') => {
    importedCount: number;
    error?: string;
  };
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  title,
  expectedColumns,
  templateFilename,
  templateSampleRow,
  onClose,
  onImportRows,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsedRows, setParsedRows] = useState<Record<string, unknown>[]>([]);
  const [fileName, setFileName] = useState('');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [errorMessage, setErrorMessage] = useState('');
  const [isReading, setIsReading] = useState(false);

  if (!isOpen) return null;

  const resetState = () => {
    setParsedRows([]);
    setFileName('');
    setErrorMessage('');
    setImportMode('append');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage('');
    setIsReading(true);
    setFileName(file.name);
    try {
      const rows = await readSpreadsheetFile(file);
      if (rows.length === 0) {
        setErrorMessage('The uploaded file contains no data rows.');
        setParsedRows([]);
      } else {
        setParsedRows(rows);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to parse file. Please upload a valid CSV or Excel (.xlsx/.xls) file.'
      );
      setParsedRows([]);
    } finally {
      setIsReading(false);
    }
  };

  const handleDownloadTemplate = () => {
    downloadCsv(templateFilename, expectedColumns, [templateSampleRow]);
  };

  const handleConfirmImport = () => {
    if (parsedRows.length === 0) {
      setErrorMessage('Please select a CSV or Excel file with at least one data row.');
      return;
    }
    const result = onImportRows(parsedRows, importMode);
    if (result.error) {
      setErrorMessage(result.error);
      return;
    }
    if (result.importedCount === 0) {
      setErrorMessage(
        'No valid rows matched the expected columns. Check the template headers and try again.'
      );
      return;
    }
    handleClose();
  };

  const previewKeys = parsedRows.length > 0 ? Object.keys(parsedRows[0]).slice(0, 5) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="import-modal-title" className="text-base font-semibold text-[#0F294A]">
              Import CSV / Excel — {title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload a .csv, .xlsx, or .xls file. Columns are matched automatically by header name.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            aria-label="Close import dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="text-xs text-slate-600">
              <span className="font-medium text-slate-800">Recognized columns: </span>
              <span>{expectedColumns.join(' · ')}</span>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Download template
            </button>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-6 py-7 text-center hover:border-[#1D5B9B] hover:bg-slate-50 transition-colors"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={handleFileChange}
              className="hidden"
            />
            <FileSpreadsheet className="h-7 w-7 text-[#1D5B9B]" />
            <p className="mt-2.5 text-sm font-medium text-slate-800">
              {fileName ? fileName : 'Choose a CSV or Excel file to upload'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {isReading
                ? 'Reading spreadsheet...'
                : parsedRows.length > 0
                  ? `${parsedRows.length} rows detected and ready to import`
                  : 'Supports Excel (.xlsx, .xls) and CSV files'}
            </p>
          </div>

          {errorMessage && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {errorMessage}
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  Preview (showing first {Math.min(4, parsedRows.length)} of {parsedRows.length} rows)
                </span>
                <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setImportMode('append')}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      importMode === 'append'
                        ? 'bg-white text-[#0F294A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Append rows
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      importMode === 'replace'
                        ? 'bg-white text-[#0F294A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Replace existing
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      {previewKeys.map((key) => (
                        <th key={key} className="px-3 py-2 font-medium whitespace-nowrap">
                          {key}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.slice(0, 4).map((row, idx) => (
                      <tr key={idx} className="text-slate-700">
                        {previewKeys.map((key) => (
                          <td key={key} className="max-w-[180px] truncate px-3 py-2">
                            {String(row[key] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5 rounded-b-lg">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmImport}
            disabled={parsedRows.length === 0 || isReading}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163A66] disabled:cursor-not-allowed disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Import {parsedRows.length > 0 ? `${parsedRows.length} rows` : 'data'}
          </button>
        </div>
      </div>
    </div>
  );
};

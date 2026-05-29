import { useEffect, useRef, useState, useMemo } from 'react';
import { X, Loader2, Download, Table2 } from 'lucide-react';
import type { DrillThroughResult } from '@/types';

interface DrillThroughModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: DrillThroughResult | null;
  isLoading: boolean;
  cellInfo: {
    rowValues: string[];
    columnValues: string[];
    value: number;
    valueField: string;
  } | null;
}

export function DrillThroughModal({
  isOpen,
  onClose,
  result,
  isLoading,
  cellInfo,
}: DrillThroughModalProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [visibleStart, setVisibleStart] = useState(0);
  const [visibleCount] = useState(50);

  const rowHeight = 32;
  const overscan = 10;

  const visibleRows = useMemo(() => {
    if (!result) return [];
    const start = Math.max(0, visibleStart - overscan);
    const end = Math.min(result.rows.length, visibleStart + visibleCount + overscan);
    return result.rows.slice(start, end).map((row, idx) => ({
      index: start + idx,
      data: row,
    }));
  }, [result, visibleStart, visibleCount]);

  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop } = scrollContainerRef.current;
    const start = Math.floor(scrollTop / rowHeight);
    setVisibleStart(start);
  };

  useEffect(() => {
    setVisibleStart(0);
  }, [isOpen]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  const handleExportCSV = () => {
    if (!result) return;
    
    let csv = result.columns.join(',') + '\n';
    for (const row of result.rows) {
      const escaped = row.map(cell => {
        if (cell.includes(',') || cell.includes('"') || cell.includes('\n')) {
          return `"${cell.replace(/"/g, '""')}"`;
        }
        return cell;
      });
      csv += escaped.join(',') + '\n';
    }
    
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drill_through_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-[90vw] max-w-6xl max-h-[85vh] bg-slate-900 rounded-xl border border-slate-700 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Table2 className="w-5 h-5 text-blue-400" />
              数据钻取
            </h2>
            {cellInfo && (
              <p className="text-sm text-slate-400 mt-1">
                {cellInfo.rowValues.join(' / ')}
                {cellInfo.columnValues.length > 0 && ` × ${cellInfo.columnValues.join(' / ')}`}
                <span className="mx-2 text-slate-600">|</span>
                <span className="text-blue-400 font-medium">{cellInfo.valueField}</span>
                <span className="mx-2 text-slate-600">=</span>
                <span className="text-white font-mono font-semibold">
                  {cellInfo.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </span>
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {result && result.rows.length > 0 && (
              <button
                onClick={handleExportCSV}
                className="
                  flex items-center gap-1.5 px-3 py-1.5
                  bg-slate-700 hover:bg-slate-600
                  text-white text-sm font-medium rounded
                  transition-colors
                "
              >
                <Download className="w-4 h-4" />
                导出CSV
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col">
          {isLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-3" />
              <p>正在查询原始数据...</p>
            </div>
          ) : result ? (
            <>
              <div className="px-6 py-2 bg-slate-800/50 border-b border-slate-700">
                <p className="text-sm text-slate-400">
                  共找到 <span className="text-white font-semibold">{result.count.toLocaleString()}</span> 条匹配记录
                </p>
              </div>
              <div
                ref={scrollContainerRef}
                onScroll={handleScroll}
                className="flex-1 overflow-auto"
              >
                <div style={{ height: result.rows.length * rowHeight }} className="relative">
                  <table className="absolute top-0 left-0 w-full border-collapse table-fixed">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th
                          className="
                            bg-slate-800 text-slate-400 text-xs font-semibold
                            px-3 py-2 border-b border-slate-700 text-left
                            w-16
                          "
                        >
                          #
                        </th>
                        {result.columns.map((col) => (
                          <th
                            key={col}
                            className="
                              bg-slate-800 text-slate-400 text-xs font-semibold
                              px-3 py-2 border-b border-slate-700 text-left
                              min-w-[120px]
                            "
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map(({ index, data }) => (
                        <tr
                          key={index}
                          style={{ height: rowHeight }}
                          className={`
                            ${index % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800/50'}
                            hover:bg-blue-900/30 transition-colors
                          `}
                        >
                          <td className="px-3 py-1.5 text-xs text-slate-500 font-mono border-b border-slate-700/50">
                            {index + 1}
                          </td>
                          {data.map((cell, cellIdx) => (
                            <td
                              key={cellIdx}
                              className="
                                px-3 py-1.5 text-sm text-slate-200
                                border-b border-slate-700/50
                                truncate
                              "
                              title={cell}
                            >
                              {cell || <span className="text-slate-600">—</span>}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-500">
              无数据
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

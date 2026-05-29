import { useMemo, useRef } from 'react';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  useVirtualizer,
} from '@tanstack/react-virtual';
import { Download, Loader2, FileCode } from 'lucide-react';
import { usePivotStore } from '@/store/usePivotStore';
import { useWasmEngine } from '@/hooks/useWasmEngine';
import type { PivotResult } from '@/types';

interface PivotTableProps {
  result: PivotResult;
  onCellClick: (info: {
    rowValues: string[];
    columnValues: string[];
    value: number;
    valueField: string;
  }) => void;
  onExportHTML: () => void;
}

export function PivotTable({ result, onCellClick, onExportHTML }: PivotTableProps) {
  const { exportToCSV } = useWasmEngine();
  const { isLoading, rowFields, columnFields, valueFields } = usePivotStore();

  const tableContainerRef = useRef<HTMLDivElement>(null);

  const numColumnFields = columnFields.length;
  const numValueFields = valueFields.length;

  const getValueFieldName = (colIdx: number): string => {
    if (numColumnFields === 0) {
      return result.value_field_names[colIdx] || '';
    }
    const valueIdx = colIdx % numValueFields;
    return result.value_field_names[valueIdx] || '';
  };

  const getColumnFieldValues = (colIdx: number): string[] => {
    const header = result.column_headers[colIdx];
    if (!header) return [];
    if (numColumnFields === 0) return [];
    return header.slice(0, numColumnFields);
  };

  const columns = useMemo(() => {
    const cols: any[] = [];
    
    const numRowFields = result.row_headers[0]?.length || 0;
    for (let i = 0; i < numRowFields; i++) {
      cols.push({
        id: `row-header-${i}`,
        header: result.row_headers[0]?.[i] || `行 ${i + 1}`,
        accessorFn: (_: any, index: number) => result.row_headers[index]?.[i] || '',
        cell: (info: any) => info.getValue(),
        size: 150,
        sticky: 'left' as const,
      });
    }

    result.column_headers.forEach((header, colIdx) => {
      const headerPath = header.join(' / ');
      cols.push({
        id: `col-${colIdx}`,
        header: headerPath,
        accessorFn: (_: any, index: number) => result.values[index]?.[colIdx] ?? 0,
        cell: (info: any) => {
          const value = info.getValue();
          return (
            <span className="block w-full text-right cursor-pointer hover:text-blue-400 transition-colors">
              {formatValue(value)}
            </span>
          );
        },
        size: 120,
        meta: {
          isValue: true,
          colIdx,
        },
      });
    });

    result.value_field_names.forEach((name, idx) => {
      cols.push({
        id: `total-${idx}`,
        header: `总计 - ${name}`,
        accessorFn: (_: any, index: number) => result.row_totals[index]?.[idx] ?? 0,
        cell: (info: any) => {
          const value = info.getValue();
          return (
            <span className="block w-full text-right cursor-pointer hover:text-blue-400 transition-colors">
              {formatValue(value)}
            </span>
          );
        },
        size: 120,
        meta: { 
          isTotal: true,
          isValue: true,
          isRowTotal: true,
          valueFieldIdx: idx,
        },
      });
    });

    return cols;
  }, [result]);

  const data = useMemo(() => {
    return Array.from({ length: result.row_headers.length }, (_, i) => ({
      id: i,
    }));
  }, [result.row_headers.length]);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    enableSorting: false,
  });

  const { rows } = table.getRowModel();

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    estimateSize: () => 36,
    getScrollElement: () => tableContainerRef.current,
    overscan: 20,
  });

  const virtualRows = rowVirtualizer.getVirtualItems();
  const totalSize = rowVirtualizer.getTotalSize();

  const handleExportCSV = async () => {
    try {
      const csv = await exportToCSV(result);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `pivot_result_${Date.now()}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (err) {
      console.error('Export failed:', err);
    }
  };

  const handleCellClick = (rowIdx: number, column: any) => {
    const rowValues = result.row_headers[rowIdx] || [];
    const meta = column.columnDef.meta;
    
    if (meta?.isValue) {
      const value = column.getValue() as number;
      
      if (meta?.isRowTotal) {
        const valueField = result.value_field_names[meta.valueFieldIdx] || '';
        onCellClick({
          rowValues,
          columnValues: [],
          value,
          valueField,
        });
      } else if (typeof meta?.colIdx === 'number') {
        const colIdx = meta.colIdx;
        const columnValues = getColumnFieldValues(colIdx);
        const valueField = getValueFieldName(colIdx);
        onCellClick({
          rowValues,
          columnValues,
          value,
          valueField,
        });
      }
    }
  };

  const formatValue = (value: number) => {
    if (typeof value !== 'number') return '-';
    if (value === 0) return '0';
    if (Math.abs(value) < 0.01) return value.toFixed(4);
    if (Number.isInteger(value)) return value.toLocaleString('zh-CN');
    return value.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  };

  const getCellBackground = (value: number, isTotal: boolean) => {
    if (isTotal) return 'bg-slate-700/50';
    const max = Math.max(...result.values.flat(), 1);
    const normalized = Math.abs(value) / max;
    if (normalized > 0.7) return 'bg-blue-500/20';
    if (normalized > 0.3) return 'bg-blue-500/10';
    return '';
  };

  const headerRows = useMemo(() => {
    const headerGroups: string[][] = [];
    const maxDepth = Math.max(...result.column_headers.map(h => h.length));
    const numRowFields = result.row_headers[0]?.length || 0;

    for (let depth = 0; depth < maxDepth; depth++) {
      const row: string[] = [];
      for (let i = 0; i < numRowFields; i++) {
        row.push('');
      }
      for (const header of result.column_headers) {
        row.push(header[depth] || '');
      }
      for (const name of result.value_field_names) {
        row.push(depth === 0 ? `总计 - ${name}` : '');
      }
      headerGroups.push(row);
    }
    
    return headerGroups;
  }, [result]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  const numRowFields = result.row_headers[0]?.length || 0;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="text-sm text-slate-400">
          {result.row_headers.length} 行 × {result.column_headers.length} 列
          <span className="mx-2 text-slate-600">|</span>
          <span className="text-blue-400">点击数值单元格可钻取原始数据</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onExportHTML}
            className="
              flex items-center gap-2 px-4 py-2
              bg-slate-700 hover:bg-slate-600
              text-white text-sm font-medium rounded-lg
              transition-colors
            "
          >
            <FileCode className="w-4 h-4" />
            导出HTML
          </button>
          <button
            onClick={handleExportCSV}
            className="
              flex items-center gap-2 px-4 py-2
              bg-blue-600 hover:bg-blue-500
              text-white text-sm font-medium rounded-lg
              transition-colors
            "
          >
            <Download className="w-4 h-4" />
            导出CSV
          </button>
        </div>
      </div>

      <div
        ref={tableContainerRef}
        className="flex-1 overflow-auto rounded-xl border border-slate-700"
        style={{ maxHeight: 'calc(100vh - 320px)' }}
      >
        <table className="w-full border-collapse font-mono text-sm">
          <thead className="sticky top-0 z-20 bg-slate-800">
            {headerRows.map((headerRow, rowIdx) => (
              <tr key={rowIdx}>
                {headerRow.map((cell, colIdx) => (
                  <th
                    key={colIdx}
                    className={`
                      px-3 py-2 text-left
                      bg-slate-800 border-b border-slate-700
                      text-slate-300 font-medium text-xs uppercase tracking-wider
                      sticky top-0
                      ${colIdx < numRowFields ? 'bg-slate-800 z-30' : ''}
                    `}
                    style={{
                      left: colIdx < numRowFields
                        ? `${colIdx * 150}px`
                        : 'auto',
                    }}
                  >
                    {cell}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {virtualRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="text-center py-8 text-slate-500"
                >
                  暂无数据
                </td>
              </tr>
            ) : (
              <>
                {virtualRows.map((virtualRow) => {
                  const row = rows[virtualRow.index];
                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-700/30 transition-colors"
                      style={{
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                    >
                      {row.getVisibleCells().map((cell) => {
                        const isRowHeader = cell.column.id.startsWith('row-header');
                        const isTotal = cell.column.id.startsWith('total');
                        const meta = cell.column.columnDef.meta as any;
                        const isValueCell = meta?.isValue;
                        const value = cell.getValue() as number;
                        const colIndex = cell.column.getIndex();
                        const colSize = cell.column.getSize();
                        
                        return (
                          <td
                            key={cell.id}
                            onClick={() => isValueCell && handleCellClick(virtualRow.index, cell)}
                            className={`
                              px-3 py-1.5 border-b border-r border-slate-700
                              ${isRowHeader ? 'bg-slate-800 text-slate-300' : 'text-slate-200'}
                              ${getCellBackground(value, isTotal)}
                              ${isTotal ? 'font-semibold' : ''}
                              ${isValueCell ? 'cursor-pointer hover:bg-blue-500/30' : ''}
                              sticky z-10
                              select-none
                            `}
                            style={{
                              left: isRowHeader
                                ? `${colIndex * 150}px`
                                : 'auto',
                              width: `${colSize}px`,
                              minWidth: `${colSize}px`,
                            }}
                            title={isValueCell ? '点击查看原始数据' : undefined}
                          >
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext()
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                <tr style={{ height: `${Math.max(0, totalSize - rowVirtualizer.getTotalSize())}px` }} />
              </>
            )}
          </tbody>
          <tfoot className="sticky bottom-0 z-20 bg-slate-800">
            <tr>
              {Array.from({ length: numRowFields }).map((_, i) => (
                <th
                  key={`total-label-${i}`}
                  className="
                    px-3 py-2 text-left
                    bg-slate-700 border-t border-slate-600
                    text-slate-200 font-semibold
                    sticky z-30
                  "
                  style={{ left: `${i * 150}px` }}
                >
                  {i === 0 ? '总计' : ''}
                </th>
              ))}
              {result.column_totals.map((totals, colIdx) => (
                totals.map((total, vfIdx) => (
                  <td
                    key={`col-total-${colIdx}-${vfIdx}`}
                    className="
                      px-3 py-2
                      bg-slate-700 border-t border-slate-600
                      text-slate-200 font-semibold text-right
                    "
                  >
                    {formatValue(total)}
                  </td>
                ))
              ))}
              {result.grand_total.map((total, idx) => (
                <td
                  key={`grand-total-${idx}`}
                  className="
                    px-3 py-2
                    bg-blue-600/30 border-t border-slate-600
                    text-white font-bold text-right
                  "
                >
                  {formatValue(total)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

import { useEffect, useState, useCallback } from 'react';
import { FileSpreadsheet, Play, RotateCcw, AlertCircle, Settings, Layers } from 'lucide-react';
import { FileUpload } from '@/components/FileUpload';
import { FieldPanel } from '@/components/FieldPanel';
import { PivotTable } from '@/components/PivotTable';
import { FilterPanel } from '@/components/FilterPanel';
import { ComputedColumnEditor } from '@/components/ComputedColumnEditor';
import { DrillThroughModal } from '@/components/DrillThroughModal';
import { usePivotStore } from '@/store/usePivotStore';
import { useWasmEngine } from '@/hooks/useWasmEngine';
import type { DrillThroughResult } from '@/types';

type RightPanelTab = 'filters' | 'computed';

function App() {
  const {
    dataFrame,
    pivotResult,
    isLoading,
    error,
    rowFields,
    columnFields,
    valueFields,
    pivotConfig,
    buildPivotConfig,
    setPivotResult,
    setError,
    reset,
  } = usePivotStore();

  const { computePivot, isReady, drillThrough, exportToHTML } = useWasmEngine();
  const [rightTab, setRightTab] = useState<RightPanelTab>('filters');
  
  const [drillModalOpen, setDrillModalOpen] = useState(false);
  const [drillResult, setDrillResult] = useState<DrillThroughResult | null>(null);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillCellInfo, setDrillCellInfo] = useState<{
    rowValues: string[];
    columnValues: string[];
    value: number;
    valueField: string;
  } | null>(null);

  const handleCompute = useCallback(async () => {
    if (!dataFrame || rowFields.length === 0 || valueFields.length === 0) {
      setError('请至少配置一个行字段和一个值字段');
      return;
    }

    try {
      const config = buildPivotConfig();
      const result = await computePivot(config);
      setPivotResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : '计算失败');
    }
  }, [dataFrame, rowFields, valueFields, computePivot, buildPivotConfig, setPivotResult, setError]);

  const handleCellClick = useCallback(async (info: {
    rowValues: string[];
    columnValues: string[];
    value: number;
    valueField: string;
  }) => {
    try {
      setDrillCellInfo(info);
      setDrillLoading(true);
      setDrillResult(null);
      setDrillModalOpen(true);
      
      const config = buildPivotConfig();
      const result = await drillThrough(config, {
        row_field_values: info.rowValues,
        column_field_values: info.columnValues,
      });
      
      setDrillResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : '钻取失败');
    } finally {
      setDrillLoading(false);
    }
  }, [buildPivotConfig, drillThrough, setError]);

  const handleExportHTML = useCallback(async () => {
    if (!pivotResult) return;
    
    try {
      const html = await exportToHTML(pivotResult);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `pivot_result_${Date.now()}.html`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'HTML导出失败');
    }
  }, [pivotResult, exportToHTML, setError]);

  const handleCloseDrillModal = useCallback(() => {
    setDrillModalOpen(false);
    setDrillResult(null);
    setDrillCellInfo(null);
  }, []);

  useEffect(() => {
    if (dataFrame && rowFields.length > 0 && valueFields.length > 0) {
      const timer = setTimeout(() => {
        handleCompute();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [dataFrame, rowFields, columnFields, valueFields, pivotConfig]);

  const canCompute = dataFrame && rowFields.length > 0 && valueFields.length > 0 && isReady;

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      <header className="h-16 px-6 border-b border-slate-800 bg-slate-900/80 backdrop-blur-sm flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600">
            <Layers className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
              多维透视表引擎
            </h1>
            <p className="text-xs text-slate-500">
              Rust + WebAssembly · 10万+行数据 · 本地处理
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!isReady && (
            <div className="flex items-center gap-2 text-sm text-amber-400">
              <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span>Wasm引擎初始化中...</span>
            </div>
          )}
          
          {dataFrame && (
            <>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 text-sm text-slate-400">
                <FileSpreadsheet className="w-4 h-4" />
                <span>{dataFrame.row_count.toLocaleString()} 行 × {dataFrame.columns.length} 列</span>
              </div>
              
              <button
                onClick={handleCompute}
                disabled={!canCompute || isLoading}
                className={`
                  flex items-center gap-2 px-4 py-2 rounded-lg
                  text-sm font-medium transition-all
                  ${canCompute && !isLoading
                    ? 'bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white shadow-lg shadow-blue-500/25'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }
                `}
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    计算中...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    执行计算
                  </>
                )}
              </button>

              <button
                onClick={reset}
                className="
                  flex items-center gap-2 px-3 py-2 rounded-lg
                  bg-slate-800 hover:bg-slate-700
                  text-slate-400 hover:text-slate-200
                  text-sm transition-colors
                "
              >
                <RotateCcw className="w-4 h-4" />
                重置
              </button>
            </>
          )}
        </div>
      </header>

      {error && (
        <div className="mx-6 mt-4 p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
          <p className="text-sm text-red-300">{error}</p>
          <button
            onClick={() => setError(null)}
            className="ml-auto text-sm text-red-400 hover:text-red-300"
          >
            关闭
          </button>
        </div>
      )}

      {!dataFrame ? (
        <div className="max-w-3xl mx-auto py-16 px-6">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-bold mb-3">
              强大的本地透视表计算引擎
            </h2>
            <p className="text-slate-400">
              基于 Rust + WebAssembly 构建，所有数据在浏览器本地处理，
              支持 10 万+行数据，无需上传到服务器，确保您的数据安全。
            </p>
          </div>
          <FileUpload />
          
          <div className="mt-12 grid grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-slate-800/50 border border-slate-700">
              <div className="w-12 h-12 rounded-xl bg-blue-500/20 flex items-center justify-center mb-4">
                <Settings className="w-6 h-6 text-blue-400" />
              </div>
              <h3 className="font-semibold mb-2">多维分析</h3>
              <p className="text-sm text-slate-400">
                灵活配置行、列维度，支持 Sum、Count、Avg、Median 四种聚合函数
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-slate-800/50 border border-slate-700">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center mb-4">
                <Layers className="w-6 h-6 text-emerald-400" />
              </div>
              <h3 className="font-semibold mb-2">分组后筛选</h3>
              <p className="text-sm text-slate-400">
                支持对原始数据和聚合结果进行灵活的多条件筛选
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-slate-800/50 border border-slate-700">
              <div className="w-12 h-12 rounded-xl bg-purple-500/20 flex items-center justify-center mb-4">
                <FileSpreadsheet className="w-6 h-6 text-purple-400" />
              </div>
              <h3 className="font-semibold mb-2">计算列</h3>
              <p className="text-sm text-slate-400">
                支持基于现有字段的表达式计算，动态生成临时计算列
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex h-[calc(100vh-4rem)]">
          <aside className="w-80 p-4 border-r border-slate-800 overflow-y-auto">
            <FieldPanel />
          </aside>

          <main className="flex-1 p-6 overflow-hidden">
            {pivotResult ? (
              <PivotTable 
                result={pivotResult} 
                onCellClick={handleCellClick}
                onExportHTML={handleExportHTML}
              />
            ) : (
              <div className="h-full flex items-center justify-center">
                <div className="text-center">
                  <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto mb-4">
                    <Play className="w-8 h-8 text-slate-500" />
                  </div>
                  <h3 className="text-lg font-medium text-slate-300 mb-2">
                    配置完成后点击"执行计算"
                  </h3>
                  <p className="text-sm text-slate-500">
                    请拖拽字段到左侧的行、列、值区域
                  </p>
                </div>
              </div>
            )}
          </main>

          <aside className="w-80 p-4 border-l border-slate-800 flex flex-col">
            <div className="flex gap-1 mb-4 p-1 rounded-lg bg-slate-800">
              <button
                onClick={() => setRightTab('filters')}
                className={`
                  flex-1 py-1.5 px-3 rounded-md text-sm font-medium transition-colors
                  ${rightTab === 'filters'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                  }
                `}
              >
                筛选条件
              </button>
              <button
                onClick={() => setRightTab('computed')}
                className={`
                  flex-1 py-1.5 px-3 rounded-md text-sm font-medium transition-colors
                  ${rightTab === 'computed'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                  }
                `}
              >
                计算列
              </button>
            </div>

            <div className="flex-1 overflow-hidden">
              {rightTab === 'filters' ? (
                <FilterPanel />
              ) : (
                <ComputedColumnEditor />
              )}
            </div>
          </aside>
        </div>
      )}

      <DrillThroughModal
        isOpen={drillModalOpen}
        onClose={handleCloseDrillModal}
        result={drillResult}
        isLoading={drillLoading}
        cellInfo={drillCellInfo}
      />
    </div>
  );
}

export default App;

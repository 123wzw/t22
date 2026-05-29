import { useState } from 'react';
import { Plus, X, Calculator, HelpCircle } from 'lucide-react';
import { usePivotStore } from '@/store/usePivotStore';
import { useWasmEngine } from '@/hooks/useWasmEngine';

export function ComputedColumnEditor() {
  const { dataFrame, computedColumns, addComputedColumn, removeComputedColumn, setDataFrame } = usePivotStore();
  const { addComputedColumn: addToEngine } = useWasmEngine();

  const [name, setName] = useState('');
  const [expression, setExpression] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const functions = ['abs', 'sqrt', 'pow', 'min', 'max', 'round', 'floor', 'ceil', 'if'];
  const operators = ['+', '-', '*', '/', '%', '^'];

  const handleAddComputedColumn = async () => {
    if (!name.trim()) {
      setError('请输入列名');
      return;
    }
    if (!expression.trim()) {
      setError('请输入表达式');
      return;
    }

    try {
      setError(null);
      const newDf = await addToEngine(name.trim(), expression.trim());
      setDataFrame(newDf);
      addComputedColumn(name.trim(), expression.trim());
      setName('');
      setExpression('');
      setIsAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加计算列失败');
    }
  };

  const insertField = (fieldName: string) => {
    setExpression(prev => prev + fieldName);
  };

  const insertFunction = (func: string) => {
    setExpression(prev => prev + `${func}(`);
  };

  const insertOperator = (op: string) => {
    setExpression(prev => prev + ` ${op} `);
  };

  if (!dataFrame) {
    return (
      <div className="text-center text-slate-500 py-8 text-sm">
        请先上传CSV文件
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
          <Calculator className="w-4 h-4 inline mr-2" />
          计算列
        </h3>
        <button
          onClick={() => setIsAdding(!isAdding)}
          className="
            flex items-center gap-1 px-2 py-1
            bg-emerald-600 hover:bg-emerald-500
            text-white text-xs font-medium rounded
            transition-colors
          "
        >
          <Plus className="w-3 h-3" />
          {isAdding ? '取消' : '添加'}
        </button>
      </div>

      {isAdding && (
        <div className="mb-4 p-4 bg-slate-800 rounded-lg border border-slate-700 space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">列名</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="输入新列名"
              className="
                w-full bg-slate-700 text-sm text-slate-200 rounded px-3 py-2
                border border-slate-600 focus:outline-none focus:border-blue-500
              "
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">表达式</label>
            <input
              type="text"
              value={expression}
              onChange={(e) => setExpression(e.target.value)}
              placeholder="例如: 销售额 * 1.1"
              className="
                w-full bg-slate-700 text-sm text-slate-200 rounded px-3 py-2
                border border-slate-600 focus:outline-none focus:border-blue-500
                font-mono
              "
            />
          </div>

          <div className="flex flex-wrap gap-1.5 mb-2">
            <span className="text-xs text-slate-500 w-full">字段:</span>
            {dataFrame.columns.map(col => (
              <button
                key={col.name}
                onClick={() => insertField(col.name)}
                className="
                  px-2 py-0.5 text-xs rounded
                  bg-slate-700 text-slate-300
                  hover:bg-slate-600
                  transition-colors
                "
              >
                {col.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5 mb-2">
            <span className="text-xs text-slate-500 w-full">函数:</span>
            {functions.map(func => (
              <button
                key={func}
                onClick={() => insertFunction(func)}
                className="
                  px-2 py-0.5 text-xs rounded
                  bg-blue-900/50 text-blue-300
                  hover:bg-blue-800/50
                  transition-colors font-mono
                "
              >
                {func}()
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5 mb-3">
            <span className="text-xs text-slate-500 w-full">运算符:</span>
            {operators.map(op => (
              <button
                key={op}
                onClick={() => insertOperator(op)}
                className="
                  w-8 h-6 text-xs rounded
                  bg-slate-700 text-slate-300
                  hover:bg-slate-600
                  transition-colors font-mono font-bold
                "
              >
                {op}
              </button>
            ))}
          </div>

          {error && (
            <div className="text-xs text-red-400 text-sm">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-900/50 p-2 rounded">
            <HelpCircle className="w-3 h-3" />
            <span>
              示例: <code className="bg-slate-700 px-1 rounded">销售额 * 数量</code> 或 <code className="bg-slate-700 px-1 rounded">if(数量 &gt; 100, 1, 0)</code>
            </span>
          </div>

          <button
            onClick={handleAddComputedColumn}
            className="
              w-full py-2
              bg-emerald-600 hover:bg-emerald-500
              text-white text-sm font-medium rounded
              transition-colors
            "
          >
            添加计算列
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-2">
        {computedColumns.length === 0 ? (
          <div className="text-center text-slate-500 py-6 text-sm">
            点击"添加"按钮创建计算列
          </div>
        ) : (
          computedColumns.map((cc, index) => (
            <div
              key={index}
              className="
                flex items-center justify-between
                px-3 py-2 bg-slate-800 rounded-lg border border-slate-700
              "
            >
              <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-slate-200">
                {cc.name}
              </div>
              <div className="text-xs text-slate-400 font-mono truncate">
                {cc.expression}
              </div>
            </div>
              <button
                onClick={() => removeComputedColumn(index)}
                className="p-1 rounded hover:bg-slate-600 text-slate-400 hover:text-red-400 transition-colors ml-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

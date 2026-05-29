import { useState } from 'react';
import { Plus, X, Filter, ToggleLeft, ToggleRight } from 'lucide-react';
import { usePivotStore } from '@/store/usePivotStore';
import type { FilterCondition, FilterOperator, DataType } from '@/types';

export function FilterPanel() {
  const { dataFrame, filters, addFilter, removeFilter, updateFilter } = usePivotStore();

  const operatorOptions: { value: FilterOperator; label: string }[] = [
    { value: 'equals', label: '等于' },
    { value: 'not_equals', label: '不等于' },
    { value: 'greater_than', label: '大于' },
    { value: 'less_than', label: '小于' },
    { value: 'contains', label: '包含' },
    { value: 'in', label: '在列表中' },
  ];

  const parseValue = (str: string, dataType: string): DataType => {
    if (str === '' || str === null || str === undefined) {
      return { type: 'null', value: null };
    }
    if (dataType === 'integer') {
      const num = parseInt(str, 10);
      if (!isNaN(num)) return { type: 'integer', value: num };
    }
    if (dataType === 'float') {
      const num = parseFloat(str);
      if (!isNaN(num)) return { type: 'float', value: num };
    }
    if (dataType === 'boolean') {
      return { type: 'boolean', value: str.toLowerCase() === 'true' };
    }
    return { type: 'text', value: str };
  };

  const handleAddFilter = () => {
    if (!dataFrame || dataFrame.columns.length === 0) return;
    
    const firstColumn = dataFrame.columns[0];
    const newFilter: FilterCondition = {
      field: firstColumn.name,
      operator: 'equals',
      value: { type: 'text', value: '' },
      apply_after_grouping: false,
    };
    
    addFilter(newFilter);
  };

  const handleFieldChange = (index: number, field: string) => {
    const filter = filters[index];
    const column = dataFrame?.columns.find(c => c.name === field);
    const isInteger = column?.data_type === 'integer';
    const value = isInteger 
      ? { type: 'integer' as const, value: 0 }
      : { type: 'text' as const, value: '' };
    updateFilter(index, {
      ...filter,
      field,
      value,
    });
  };

  const handleOperatorChange = (index: number, operator: FilterOperator) => {
    const filter = filters[index];
    updateFilter(index, { ...filter, operator });
  };

  const handleValueChange = (index: number, valueStr: string) => {
    const filter = filters[index];
    const column = dataFrame?.columns.find(c => c.name === filter.field);
    const value = parseValue(valueStr, column?.data_type || 'text');
    updateFilter(index, { ...filter, value });
  };

  const handleToggleApplyAfter = (index: number) => {
    const filter = filters[index];
    updateFilter(index, {
      ...filter,
      apply_after_grouping: !filter.apply_after_grouping,
    });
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
          <Filter className="w-4 h-4 inline mr-2" />
          筛选条件
        </h3>
        <button
          onClick={handleAddFilter}
          className="
            flex items-center gap-1 px-2 py-1
            bg-blue-600 hover:bg-blue-500
            text-white text-xs font-medium rounded
            transition-colors
          "
        >
          <Plus className="w-3 h-3" />
          添加
        </button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3">
        {filters.length === 0 ? (
          <div className="text-center text-slate-500 py-6 text-sm">
            点击"添加"按钮创建筛选条件
          </div>
        ) : (
          filters.map((filter, index) => {
            const column = dataFrame.columns.find(c => c.name === filter.field);
            
            return (
              <div
                key={index}
                className="
                  p-3 bg-slate-800 rounded-lg border border-slate-700
                  space-y-2
                "
              >
                <div className="flex items-center gap-2">
                  <select
                    value={filter.field}
                    onChange={(e) => handleFieldChange(index, e.target.value)}
                    className="
                      flex-1 bg-slate-700 text-sm text-slate-200 rounded px-2 py-1.5
                      border border-slate-600 focus:outline-none focus:border-blue-500
                    "
                  >
                    {dataFrame.columns.map(col => (
                      <option key={col.name} value={col.name}>
                        {col.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filter.operator}
                    onChange={(e) => handleOperatorChange(index, e.target.value as FilterOperator)}
                    className="
                      bg-slate-700 text-sm text-slate-200 rounded px-2 py-1.5
                      border border-slate-600 focus:outline-none focus:border-blue-500
                    "
                  >
                    {operatorOptions.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={() => removeFilter(index)}
                    className="p-1.5 rounded hover:bg-slate-600 text-slate-400 hover:text-red-400 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={filter.value.type === 'text' ? filter.value.value :
                           filter.value.type === 'integer' ? filter.value.value.toString() :
                           filter.value.type === 'float' ? filter.value.value.toString() :
                           filter.value.type === 'boolean' ? filter.value.value.toString() : ''}
                    onChange={(e) => handleValueChange(index, e.target.value)}
                    placeholder={filter.operator === 'in' ? '逗号分隔多个值' : '输入筛选值'}
                    className="
                      flex-1 bg-slate-700 text-sm text-slate-200 rounded px-2 py-1.5
                      border border-slate-600 focus:outline-none focus:border-blue-500
                    "
                  />
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <button
                    onClick={() => handleToggleApplyAfter(index)}
                    className={`
                      flex items-center gap-1.5 px-2 py-1 rounded transition-colors
                      ${filter.apply_after_grouping
                        ? 'text-blue-400 bg-blue-500/10'
                        : 'text-slate-400 hover:text-slate-300'
                      }
                    `}
                  >
                    {filter.apply_after_grouping ? (
                      <ToggleRight className="w-4 h-4" />
                    ) : (
                      <ToggleLeft className="w-4 h-4" />
                    )}
                    {filter.apply_after_grouping ? '分组后筛选' : '分组前筛选'}
                  </button>
                  {filter.apply_after_grouping && (
                    <span className="text-slate-500">对聚合结果生效</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

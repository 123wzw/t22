import { create } from 'zustand';
import type { DataFrame, PivotConfig, PivotResult, FilterCondition, ValueFieldConfig, DrillThroughResult, DrillThroughRequest } from '@/types';

interface PivotState {
  dataFrame: DataFrame | null;
  pivotConfig: PivotConfig;
  pivotResult: PivotResult | null;
  isLoading: boolean;
  error: string | null;
  progress: number;
  rowFields: string[];
  columnFields: string[];
  valueFields: ValueFieldConfig[];
  filters: FilterCondition[];
  computedColumns: { name: string; expression: string }[];
  
  setDataFrame: (df: DataFrame | null) => void;
  setPivotResult: (result: PivotResult | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setProgress: (progress: number) => void;
  setRowFields: (fields: string[]) => void;
  setColumnFields: (fields: string[]) => void;
  setValueFields: (fields: ValueFieldConfig[]) => void;
  setFilters: (filters: FilterCondition[]) => void;
  addFilter: (filter: FilterCondition) => void;
  removeFilter: (index: number) => void;
  updateFilter: (index: number, filter: FilterCondition) => void;
  addComputedColumn: (name: string, expression: string) => void;
  removeComputedColumn: (index: number) => void;
  buildPivotConfig: () => PivotConfig;
  reset: () => void;
}

const initialConfig: PivotConfig = {
  row_fields: [],
  column_fields: [],
  value_fields: [],
  filters: [],
};

export const usePivotStore = create<PivotState>((set, get) => ({
  dataFrame: null,
  pivotConfig: initialConfig,
  pivotResult: null,
  isLoading: false,
  error: null,
  progress: 0,
  rowFields: [],
  columnFields: [],
  valueFields: [],
  filters: [],
  computedColumns: [],

  setDataFrame: (df) => set({ dataFrame: df }),
  setPivotResult: (result) => set({ pivotResult: result }),
  setLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error }),
  setProgress: (progress) => set({ progress }),

  setRowFields: (fields) => set({ rowFields: fields }),
  setColumnFields: (fields) => set({ columnFields: fields }),
  setValueFields: (fields) => set({ valueFields: fields }),
  setFilters: (filters) => set({ filters }),

  addFilter: (filter) => set((state) => ({ filters: [...state.filters, filter] })),
  removeFilter: (index) => set((state) => ({
    filters: state.filters.filter((_, i) => i !== index),
  })),
  updateFilter: (index, filter) => set((state) => ({
    filters: state.filters.map((f, i) => i === index ? filter : f),
  })),

  addComputedColumn: (name, expression) => set((state) => ({
    computedColumns: [...state.computedColumns, { name, expression }],
  })),
  removeComputedColumn: (index) => set((state) => ({
    computedColumns: state.computedColumns.filter((_, i) => i !== index),
  })),

  buildPivotConfig: () => {
    const state = get();
    return {
      row_fields: state.rowFields,
      column_fields: state.columnFields,
      value_fields: state.valueFields,
      filters: state.filters,
    };
  },

  reset: () => set({
    dataFrame: null,
    pivotConfig: initialConfig,
    pivotResult: null,
    isLoading: false,
    error: null,
    progress: 0,
    rowFields: [],
    columnFields: [],
    valueFields: [],
    filters: [],
    computedColumns: [],
  }),
}));

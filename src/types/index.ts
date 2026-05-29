export type DataType = 
  | { type: 'integer'; value: number }
  | { type: 'float'; value: number }
  | { type: 'text'; value: string }
  | { type: 'boolean'; value: boolean }
  | { type: 'null'; value: null };

export interface Column {
  name: string;
  data_type: string;
  values: DataType[];
}

export interface DataFrame {
  columns: Column[];
  row_count: number;
}

export type AggregateFunc = 'sum' | 'count' | 'avg' | 'median';

export interface ValueFieldConfig {
  field: string;
  aggregate_func: AggregateFunc;
  display_name?: string;
}

export type FilterOperator = 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'contains' | 'in';

export interface FilterCondition {
  field: string;
  operator: FilterOperator;
  value: DataType;
  apply_after_grouping: boolean;
}

export interface PivotConfig {
  row_fields: string[];
  column_fields: string[];
  value_fields: ValueFieldConfig[];
  filters: FilterCondition[];
}

export interface PivotResult {
  row_headers: string[][];
  column_headers: string[][];
  values: number[][];
  row_totals: number[][];
  column_totals: number[][];
  grand_total: number[];
  value_field_names: string[];
}

export interface DrillThroughRequest {
  row_field_values: string[];
  column_field_values: string[];
}

export interface DrillThroughResult {
  columns: string[];
  rows: string[][];
  count: number;
}

export interface PivotEngine {
  new(): PivotEngine;
  parse_csv(content: string): DataFrame;
  get_data_frame(): DataFrame;
  add_computed_column(name: string, expression: string): DataFrame;
  compute_pivot(config: PivotConfig): PivotResult;
  export_to_csv(result: PivotResult): string;
  drill_through(config: PivotConfig, request: DrillThroughRequest): DrillThroughResult;
  export_to_html(result: PivotResult): string;
  free(): void;
}

export interface WorkerMessage<T = unknown> {
  type: 'parse' | 'compute' | 'add_computed_column' | 'export' | 'init';
  payload: T;
  requestId: string;
}

export interface WorkerResponse<T = unknown> {
  type: 'success' | 'error' | 'progress';
  payload: T;
  requestId: string;
  progress?: number;
}

export interface ParsePayload {
  content: string;
}

export interface ComputePayload {
  config: PivotConfig;
}

export interface AddComputedColumnPayload {
  name: string;
  expression: string;
}

export interface ExportPayload {
  result: PivotResult;
}

export interface DraggableField {
  id: string;
  name: string;
  dataType: string;
}

export type DropZoneType = 'rows' | 'columns' | 'values';

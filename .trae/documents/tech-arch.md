## 1. 架构设计

本项目采用纯前端架构，所有计算逻辑通过Rust编译为WebAssembly在浏览器内执行，数据零外泄。

```mermaid
graph TD
    subgraph "浏览器环境"
        A["React前端UI"] <--> B["JavaScript桥接层"]
        B <--> C["Rust Wasm计算引擎"]
        D["Web Workers"] --> C
        C --> E["内存中的列式存储"]
    end
    subgraph "用户本地"
        F["CSV文件"] --> A
        A --> G["导出CSV/JSON"]
    end
```

## 2. 技术描述

### 2.1 核心技术栈

- **Rust侧**：
  - `wasm-bindgen` - Rust与JavaScript交互桥接
  - `serde` / `serde-wasm-bindgen` - 数据序列化
  - `csv` - 高性能CSV解析
  - `hashbrown` - 高性能HashMap用于分组聚合
  - `wasm-pack` - Wasm构建工具
  - `web-sys` - Web API绑定

- **前端侧**：
  - `React@18` - UI框架
  - `TypeScript@5` - 类型安全
  - `Vite@5` - 构建工具
  - `tailwindcss@3` - 样式框架
  - `@tanstack/react-table` - 高性能表格渲染
  - `@dnd-kit/core` - 拖拽交互
  - `comlink` - Web Workers通信简化

### 2.2 项目目录结构

```
t22/
├── crates/
│   └── pivot-engine/          # Rust Wasm计算引擎
│       ├── src/
│       │   ├── lib.rs         # 对外暴露API
│       │   ├── csv_parser.rs  # CSV解析模块
│       │   ├── data_frame.rs  # 列式数据存储
│       │   ├── pivot.rs       # 透视表计算
│       │   ├── aggregator.rs  # 聚合函数实现
│       │   ├── filter.rs      # 筛选逻辑
│       │   └── computed_column.rs # 计算列表达式
│       ├── Cargo.toml
│       └── Cargo.lock
├── src/                       # React前端
│   ├── components/
│   │   ├── FileUpload.tsx     # CSV上传组件
│   │   ├── FieldPanel.tsx     # 字段配置面板
│   │   ├── PivotTable.tsx     # 透视表展示
│   │   ├── FilterPanel.tsx    # 筛选面板
│   │   └── ComputedColumnEditor.tsx # 计算列编辑器
│   ├── hooks/
│   │   └── useWasmEngine.ts   # Wasm引擎Hook
│   ├── workers/
│   │   └── pivot.worker.ts    # 计算Worker
│   ├── types/
│   │   └── index.ts           # 类型定义
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
├── index.html
├── vite.config.ts
├── tsconfig.json
├── package.json
└── Cargo.toml                 # 工作空间根配置
```

## 3. 数据模型

### 3.1 核心数据结构

```mermaid
erDiagram
    DATA_FRAME ||--o{ COLUMN : contains
    COLUMN ||--o{ VALUE : contains
    PIVOT_CONFIG ||--|| DATA_FRAME : operates_on
    PIVOT_CONFIG ||--o{ FIELD : row_fields
    PIVOT_CONFIG ||--o{ FIELD : column_fields
    PIVOT_CONFIG ||--o{ AGGREGATION : value_fields
    AGGREGATION }o--|| AGGREGATE_FUNC : uses
    PIVOT_CONFIG ||--o{ FILTER_CONDITION : filters
    PIVOT_CONFIG ||--o{ COMPUTED_COLUMN : computed_columns
```

### 3.2 Rust核心类型定义

```rust
// 数据类型枚举
pub enum DataType {
    Integer(i64),
    Float(f64),
    Text(String),
    Boolean(bool),
    Null,
}

// 列式存储结构
pub struct Column {
    pub name: String,
    pub data_type: DataType,
    pub values: Vec<DataType>,
}

pub struct DataFrame {
    pub columns: Vec<Column>,
    pub row_count: usize,
}

// 聚合函数类型
pub enum AggregateFunc {
    Sum,
    Count,
    Avg,
    Median,
}

// 透视表配置
pub struct PivotConfig {
    pub row_fields: Vec<String>,
    pub column_fields: Vec<String>,
    pub value_fields: Vec<ValueFieldConfig>,
    pub filters: Vec<FilterCondition>,
    pub computed_columns: Vec<ComputedColumn>,
}

// 筛选条件
pub enum FilterOperator {
    Equals,
    NotEquals,
    GreaterThan,
    LessThan,
    Contains,
    In,
}

pub struct FilterCondition {
    pub field: String,
    pub operator: FilterOperator,
    pub value: DataType,
    pub apply_after_grouping: bool, // 分组后筛选标志
}

// 计算列定义
pub struct ComputedColumn {
    pub name: String,
    pub expression: String,
    pub ast: ExpressionNode,
}
```

## 4. 关键算法设计

### 4.1 透视表计算流程

1. **数据加载阶段**：CSV解析 → 类型推断 → 列式存储构建
2. **计算列阶段**：表达式解析 → 抽象语法树构建 → 逐行计算生成新列
3. **分组聚合阶段**：
   - 构建复合键（行维度+列维度）
   - 使用HashMap进行分组，键为维度值组合，值为聚合累加器
   - 支持增量聚合（Sum/Count）和排序聚合（Median）
4. **筛选阶段**：
   - 分组前筛选：在原始数据上过滤
   - 分组后筛选：在聚合结果上过滤
5. **结果构建**：将分组结果转换为二维矩阵格式，生成行列总计

### 4.2 性能优化策略

- **列式存储**：相同类型数据连续存储，提高缓存命中率
- **Web Worker**：计算逻辑在Worker线程执行，避免UI阻塞
- **增量计算**：配置变更时仅重新计算受影响部分
- **虚拟滚动**：透视表渲染采用虚拟滚动，支持10万+行数据
- **内存池**：Rust侧使用内存池减少Wasm内存分配开销

## 5. 前后端接口定义

### 5.1 Wasm暴露API（TypeScript类型）

```typescript
export interface PivotEngine {
  // 解析CSV数据
  parseCSV(content: string, options?: CSVParseOptions): DataFrame;
  
  // 推断字段类型
  inferTypes(dataFrame: DataFrame): DataFrame;
  
  // 添加计算列
  addComputedColumn(
    dataFrame: DataFrame,
    name: string,
    expression: string
  ): DataFrame;
  
  // 执行透视表计算
  computePivot(
    dataFrame: DataFrame,
    config: PivotConfig
  ): PivotResult;
  
  // 导出结果为CSV
  exportToCSV(result: PivotResult): string;
  
  // 释放内存
  free(): void;
}
```

### 5.2 Worker通信协议

```typescript
interface WorkerMessage {
  type: 'parse' | 'compute' | 'addComputedColumn';
  payload: any;
  requestId: string;
}

interface WorkerResponse {
  type: 'success' | 'error' | 'progress';
  payload: any;
  requestId: string;
  progress?: number;
}
```

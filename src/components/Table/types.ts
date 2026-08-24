import type { TablePaginationConfig, TableProps } from "ant-design-vue";
import type { ColumnType } from "ant-design-vue/es/table/interface";

export type DmTableFilterType =
  | "text"
  | "enum"
  | "number"
  | "date"
  | "dateRange";

export interface DmFilterOption {
  label: string;
  value: string | number | boolean;
  disabled?: boolean;
}

export interface DmFilterConfig {
  type: DmTableFilterType;
  strict?: boolean;
  options?: DmFilterOption[];
  multiple?: boolean;
}

/** 控制列的初始显隐以及是否允许字段管理器修改。 */
export interface DmTableColumnVisibility {
  value: boolean;
  configurable: boolean;
}

export type DmTableColumnVisibilityValue = boolean | DmTableColumnVisibility;

/** 在 Ant Design Vue 原生列配置上增加平台级显隐和筛选能力。 */
export interface DmTableColumn<
  RecordType extends object = Record<string, unknown>,
> extends ColumnType<RecordType> {
  visible?: DmTableColumnVisibilityValue;
  dmFilter?: DmFilterConfig;
}

/** 组件内部使用的轻量列结构，避免 Vue 反复展开原生递归泛型。 */
export type DmTableRuntimeColumn = Record<string, unknown> & {
  key?: string | number;
  dataIndex?: string | number | readonly (string | number)[];
  visible?: DmTableColumnVisibilityValue;
  dmFilter?: DmFilterConfig;
  filterDropdown?: unknown;
  children?: DmTableRuntimeColumn[];
};

/** 字段管理器的表格级开关和展示配置。 */
export interface DmTableColumnManagerConfig {
  title?: string;
  enabled?: boolean;
  resettable?: boolean;
}

/** 原生 Table Props 加上平台标题、列显隐和字段管理器配置。 */
export type DmTableProps<RecordType extends object = Record<string, unknown>> =
  Omit<TableProps<RecordType>, "columns" | "pagination"> & {
    columns: DmTableColumn<RecordType>[];
    pagination?: boolean | TablePaginationConfig;
    tableTitle?: string | false;
    columnManager?: boolean | DmTableColumnManagerConfig;
  };

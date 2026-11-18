import type { TablePaginationConfig, TableProps } from "ant-design-vue";
import type { SelectValue } from "ant-design-vue/es/select";
import type { ColumnType } from "ant-design-vue/es/table/interface";
import type { ExcelCellInput } from "@/utils/exportExcel/types";

export type DmTableFilterType =
  | "text"
  | "enum"
  | "number"
  | "date"
  | "dateRange";

export interface DmFilterOption {
  label: string;
  value: SelectValue;
  disabled?: boolean;
}

export interface DmFilterConfig {
  type: DmTableFilterType;
  strict?: boolean;
  options?: DmFilterOption[];
  /** 枚举默认多选，仅 false 启用单选。 */
  multiple?: boolean;
}

export interface FilterForm {
  text?: string;
  enum?: string | number | Array<string | number>;
  date?: string;
  numberMin?: number;
  numberMax?: number;
  dateStart?: string;
  dateEnd?: string;
  strict?: boolean;
}

/** formatter 支持基础值和带样式单元格；类型导入不增加运行时依赖，日期仍提前转换。 */
export interface DmTableExcelColumnConfig<RecordType extends object> {
  title?: string;
  visible?: boolean;
  formatter?: (context: {
    cellValue: unknown;
    record: RecordType;
    column: DmTableColumn<RecordType>;
  }) => ExcelCellInput;
}

/** 在 Ant Design Vue 原生列配置上增加平台级显隐、筛选及导出元数据。 */
export interface DmTableColumn<
  RecordType extends object = Record<string, unknown>,
> extends ColumnType<RecordType> {
  visible?: boolean;
  dmFilter?: DmFilterConfig;
  excel?: DmTableExcelColumnConfig<RecordType> | false;
  children?: DmTableColumn<RecordType>[];
}

/** 组件内部使用的轻量列结构，避免 Vue 反复展开原生递归泛型。 */
export type DmTableRuntimeColumn = Record<string, unknown> & {
  key?: string | number;
  dataIndex?: string | number | readonly (string | number)[];
  visible?: boolean;
  dmFilter?: DmFilterConfig;
  filterDropdown?: unknown;
  children?: DmTableRuntimeColumn[];
};

/** 字段管理器的表格级开关和展示配置。 */
export interface DmTableColumnManagerConfig {
  title?: string;
  resettable?: boolean;
}

export type DmTableMode = "client" | "service";
// export type DmTableFilterAction = "filter" | "sort" | "paginate";
export interface DmTableQuery {
  // action: DmTableFilterAction;
  filters: Record<string, unknown>;
  sorter?: {
    field?: string;
    order?: "ascend" | "descend";
    columnKey?: string | number;
  };
  pagination: { current: number; pageSize: number };
}

/** true 导出当前表格；自定义函数接收当前显隐列、当前页数据和统一查询状态。 */
export type DmTableExportExcel<RecordType extends object> =
  | boolean
  | ((
      currentColumns: DmTableColumn<RecordType>[],
      currentTableData: RecordType[],
      query: DmTableQuery,
    ) => void | Promise<void>);

export interface DmAppTableProps<
  RecordType extends object = Record<string, unknown>,
> {
  columns: DmTableColumn<RecordType>[];
  mode?: DmTableMode;
  pagination?: boolean | TablePaginationConfig;
  tableTitle?: string | false;
  columnManager?: boolean | DmTableColumnManagerConfig;
  /** 固定列保持像素宽度，其余列平分剩余空间。关闭后使用列上的 width。 */
  equalColumnWidth?: boolean;
  /** 平分宽度时每个非固定列的最小像素宽度。 */
  columnMinWidth?: number;
  exportExcel?: DmTableExportExcel<RecordType>;
  /** 刷新入口回调，接收当前查询快照；未提供时隐藏刷新按钮。 */
  onRefresh?: (query: DmTableQuery) => void | Promise<void>;
}

/** 原生 Table Props 加上平台标题、列显隐和字段管理器配置。 */
export type DmTableProps<RecordType extends object = Record<string, unknown>> =
  Omit<TableProps<RecordType>, "columns" | "pagination"> &
    DmAppTableProps<RecordType>;

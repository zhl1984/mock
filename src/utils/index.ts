import { formatUtils } from "@/utils/format";
import type { FormatUtils } from "@/utils/format";
import { lodashUtils } from "@/utils/lodash";
import type { LodashUtils } from "@/utils/lodash";
import { treeUtils } from "@/utils/tree";
import type { TreeUtils } from "@/utils/tree";
import { commonUtils } from "@/utils/common";
import type { CommonUtils } from "@/utils/common";
import { downloadUtils } from "@/utils/download";
import type { DownloadUtils } from "@/utils/download";
import { exportExcel, exportTableExcel } from "@/utils/exportExcel";

export type AppUtils = LodashUtils &
  FormatUtils &
  TreeUtils &
  CommonUtils &
  DownloadUtils &
  ExcelExportUtils;

export type ExcelExportUtils = {
  exportExcel: typeof exportExcel;
  exportTableExcel: typeof exportTableExcel;
};

const utils: AppUtils = {
  ...lodashUtils,
  ...formatUtils,
  ...treeUtils,
  ...commonUtils,
  ...downloadUtils,
  exportExcel,
  exportTableExcel,
};

export default utils;

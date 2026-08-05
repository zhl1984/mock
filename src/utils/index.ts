import { formatUtils } from "@/utils/format";
import type { FormatUtils } from "@/utils/format";
import { lodashUtils } from "@/utils/lodash";
import type { LodashUtils } from "@/utils/lodash";
import { treeUtils } from "@/utils/tree";
import type { TreeUtils } from "@/utils/tree";

export type AppUtils = LodashUtils & FormatUtils & TreeUtils;

const utils: AppUtils = {
  ...lodashUtils,
  ...formatUtils,
  ...treeUtils,
};

export default utils;

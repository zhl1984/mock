import { formatUtils } from "@/utils/format";
import type { FormatUtils } from "@/utils/format";
import { lodashUtils } from "@/utils/lodash";
import type { LodashUtils } from "@/utils/lodash";

export type AppUtils = LodashUtils & FormatUtils;

const utils: AppUtils = {
  ...lodashUtils,
  ...formatUtils,
};

export default utils;

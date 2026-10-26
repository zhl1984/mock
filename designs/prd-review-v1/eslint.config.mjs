import base from "../../eslint.config.js";
import globals from "globals";

// 首版由独立HTML运行，按文件职责声明浏览器和本地Node环境。
export default [
  ...base,
  {
    files: [
      "designs/prd-review-v1/app.mjs",
      "designs/prd-review-v1/comments.mjs",
      "designs/prd-review-v1/figures.mjs",
      "designs/prd-review-v1/state.mjs",
    ],
    languageOptions: { globals: globals.browser },
  },
  {
    files: [
      "designs/prd-review-v1/server*.mjs",
      "designs/prd-review-v1/*.test.mjs",
    ],
    languageOptions: { globals: globals.node },
  },
];

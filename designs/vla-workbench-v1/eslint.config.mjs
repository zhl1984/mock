import base from "../../eslint.config.js";
import globals from "globals";
/** Standalone design files run in the browser; node tests keep their own environment. */
export default [
  ...base,
  {
    files: ["designs/vla-workbench-v1/*.mjs"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: [
      "designs/vla-workbench-v1/*.test.mjs",
      "designs/vla-workbench-v1/*.config.mjs",
    ],
    languageOptions: { globals: globals.node },
  },
];

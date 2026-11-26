import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import vue from "eslint-plugin-vue";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // 生成内容、依赖和静态资源不参与代码质量检查。
    ignores: [
      "**/dist/**",
      "**/coverage/**",
      "**/node_modules/**",
      ".archify/**",
      ".temp/**",
      "backup/**",
      "point-cloud-designer/**",
      ".vscode/**",
      "public/**",
      "src/assets/iconfont/iconfont.js",
      "**/vite-env.d.ts",
      "auto-imports.d.ts",
      "auto-imports-components.d.ts",
      // 技能附带的迁入参考源不作为本项目的第二份应用进行检查。
      "skills/page-prd/assets/integration-source/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs["flat/recommended"],
  {
    // 应用源码只开放浏览器环境，避免误用仅在 Node 中存在的全局变量。
    files: ["src/**/*.{js,mjs,cjs,ts,vue}", "env.d.ts"],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // PRD 文档与 VLA 原型前端脚本在浏览器加载，开放浏览器全局对象。
    files: [
      "designs/prd-review-v1/{app,attachments,comments,figures,state}.mjs",
      "designs/vla-workbench-v1/**/*.mjs",
      "designs/vla-workbench-v2/**/*.mjs",
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // 设计原型目录中的单测与本地服务脚本同时访问浏览器 DOM/URL 与 Node 全局对象。
    files: ["designs/**/*.test.mjs", "designs/prd-review-v1/server*.mjs"],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },
  {
    // 工程配置文件运行于 Node 环境。
    files: [
      "**/*.config.{js,mjs,cjs,ts}",
      "scripts/**/*.{js,mjs,cjs}",
      "skills/page-prd/scripts/**/*.mjs",
      "skills/page-prd/tests/**/*.mjs",
      "eslint.config.js",
      ".prettierrc.cjs",
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    // Vue 单文件组件中的 script 使用 TypeScript 解析器。
    files: ["**/*.vue"],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: [".vue"],
      },
    },
  },
  {
    rules: {
      // 基础规则不理解 TypeScript 类型，统一交给 TypeScript 版本检查。
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
        },
      ],
      // 页面入口统一命名为 index.vue，不强制使用多单词组件名。
      "vue/multi-word-component-names": "off",
    },
  },
  // 必须放在最后，确保所有与 Prettier 重叠的格式规则均被关闭。
  prettier,
);

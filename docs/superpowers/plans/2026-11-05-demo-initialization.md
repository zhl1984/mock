# Demo Initialization Implementation Plan

**Goal:** 初始化独立的 SDK 文档工程，不提前设计 SDK 内容。

**Architecture:** demo 维护独立 Yarn 工程，VitePress 负责文档构建，主题入口注册 Ant Design Vue。文档源码放在 demo/docs，维护文件不发布。

**Tech Stack:** VitePress 1.6.4、Vue 3.5.13、TypeScript 5.8.2、Ant Design Vue 4.2.6、Yarn 4.16.0。

## 约束

用户已批准 demo 命名、独立依赖及技术方案，并要求直接初始化；不增加具体 SDK 设计，不使用 workspace，不拆分业务项目。配置和静态页面通过格式化、ESLint、类型检查和真实构建验证，不为静态内容新增单元测试。

## 执行步骤

- [x] 新增 demo/requirements.md，记录初始化范围及验收标准。
- [x] 新增独立 package.json、Yarn 配置、锁文件、tsconfig 和 gitignore。
- [x] 新增 VitePress 配置、主题注册入口和最小首页。
- [x] 新增 demo/README.md，说明安装、启动、构建及维护边界。
- [x] 安装独立依赖，运行格式、ESLint、类型检查及构建，确认主项目检查不扫描站点缓存。

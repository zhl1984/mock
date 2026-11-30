> 2026-11-17清理结论：用户已明确放弃本独立原型，相关实现代码、路由及专属mock和资源已删除。本文仅保留历史需求／计划／验证记录，不代表当前可用能力。

> 历史验收记录：用户已否定本独立原型的业务流程。本文件测试和浏览器记录仅适用于旧实现，不能用于声称修订后的创建项目、试标质检及现有2D流程已完成；新流程须重新验证。

# 多模态标注设计预研验收记录

日期：2026-11-16。此记录验证独立本地设计分支，不代表生产能力已上线或全部设计已经获得用户验收。

## 隔离与预览

- 分支：`codex/multimodal-annotation-design`，基于原项目已提交HEAD建立独立本地克隆，仅带入本轮需求文档。
- 原工作目录的已有未提交改动保持；不合并回原分支，不配置远端推送。
- 预览：`http://127.0.0.1:4318/project-management/multimodal-design`。原项目3000端口保持运行。
- 入口：项目列表预研按钮；新增项目 → 大模型 → 图像标注；数据集详情及模型管理均有明确预研入口。
- 登录、鉴权和真实接口未被本次替换；新能力仅使用 `multimodal-annotation-design-v1` 局部mock。

## 已验证

1. 配置、试跑语义与只读图形预览、负责人确认后建立任务。
2. 模拟生成进度、单项失败阻断整批、手动失败重试；停止继续的状态及成功项保护通过业务测试。
3. Chrome实际走通：试跑 → 任务 → 整批提交 → 修改语义 → 影响预览 → 保存 → 一级通过 → 二级通过 → 正式结果集。发布版本保留人工修改内容。
4. 继承字段及类别实际映射、素材精确对齐、原始结果保护、严格图形校验、跨片段范围拒绝、发布审核追溯、COCO多边形面积等有业务回归测试。
5. 桌面和390×844窄屏审核页面可渲染；窄屏需收起原有共享侧栏。临时viewport已恢复。
6. 改动文件的Prettier和ESLint检查，新增模块范围类型检查及Vite生产构建完成。构建保留原有大包和混合动态导入警告。

## 验证命令

当前终端无Yarn可执行入口，调用仓库已安装的对应工具执行检查，未安装新依赖。

- `node node_modules/vitest/vitest.mjs run src/api/multimodal-design scripts/mock-file-storage.test.ts`：4文件44项通过。
- API、工作台草稿及相关入口组件组合回归：10文件95项通过，覆盖API、存储、草稿保护及相关已有页面。
- `node node_modules/eslint/bin/eslint.js <本次修改的TS/Vue文件> --max-warnings=0`：通过。
- `node node_modules/prettier/bin/prettier.cjs --check <本次修改的文件>`：通过；SVG使用html parser单独检查。
- `node node_modules/vue-tsc/bin/vue-tsc.js --project .temp-multimodal-tsconfig.json --noEmit`：新增模块范围检查。临时配置只限定本次模块及其依赖，不关闭strict/noUnused等规则；ES2022 lib对应当前运行环境。
- `node node_modules/vite/bin/vite.js build`：通过，约40秒。此命令为管理端Vite产物编译；未将其等同于完整类型检查或部署验收。

## 既有检查问题

- 全量 `vue-tsc -b --noEmit` 被 `ConnectModelModal.vue:428-429`、`EditModelModal.vue:466-467` 的原有模板类型语法及 `vite.config.ts:10-11` Node ESM扩展名问题阻断。
- 原有AttributeEditor、DynamicFormPanel也有类型不兼容，本次未变更这些公共组件。
- 项目列表旧测试“loads statistics once while pagination only refreshes the project list”期望真实统计请求，但当前设计列表使用mock，失败1项；已在原目录复跑同文件确认相同失败（原版8通过/1失败）。本次不修改该历史断言来掩盖基线问题。

## 边界与未验证项

- 真实多模态推理、真实视频抽帧、跨帧追踪服务及生产映射协议尚未接入。视频样例为12秒模拟，参数实际影响派生帧及片段组织。
- 属性当前沿用设计字符串定义；无法可靠转换的属性或工具明确报错，不声称已支持任意生产协议映射。
- 原生导出完整保留结果、原始快照、修改及审核历史和素材引用。COCO/YOLO为设计JSON结果包中的矩形/多边形子集；YOLO不是可直接训练的文本数据集，不含素材本体。
- 浏览器下载权限未获授权，已停止下载尝试。数据转换有测试，实际浏览器文件下载未验证。
- 深色主题使用项目令牌，未完成真实浏览器深色流程验收。
- 配置页固定操作栏已实际复验：1920×958视口，表单高度496.5px，操作栏底部905px，内部滚动成立。工作台未保存保护有组件回归，最终集成回归95项通过。

## 启动设计预览

在隔离分支目录运行 `yarn dev:multimodal-design`。专用启动器固定127.0.0.1:4318及独立Vite优化缓存，避免与原项目3000端口及依赖缓存冲突。运行时仍读取当前仓库env和mock文件。

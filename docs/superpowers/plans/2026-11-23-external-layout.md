# 外部访问布局实现计划

**目标：** 新增品牌头部与 RouterView 组成的 external 布局。

**方案：** 使用单个 Vue SFC，复用 Logo 工具、app.title 国际化文本及主题变量。作为父路由组件接入，不迁移现有页面或更改权限规则。

**技术栈：** Vue 3、TypeScript、Vue Router、vue-i18n。

## 实施步骤

- [x] 确认需求文档 `docs/requirements/layout/external-layout.md`。
- [x] 新建 `src/layouts/external/index.vue`，头部高度 56px，左侧 Logo 和标题，内容使用 RouterView。
- [x] 在 `src/types/router.d.ts` 的 AppLayout 中增加 `external`。
- [ ] 运行定向 Prettier、ESLint 和项目类型检查，检查差异。

## 验证范围

静态布局不新增单元测试；检查模板编译、类型及格式。浅色、深色和窄屏视觉效果需要在接入实际子页面后验收。

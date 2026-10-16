# 在建功能实施计划

**目标：** 开发环境额外注册在建路由，追加独立菜单目录，保留现有登录和权限菜单。

**方案：** 修改现有路由筛选与菜单转换，不新增依赖、不改变路由地址。需求依据 navigation/dynamic-menu.md 与已确认设计。

- [x] 在 `src/router/developing.test.ts` 添加环境隔离、无权限路由注册与重复入口测试，运行并确认失败。
- [x] 修改 `src/router/index.ts`：开发环境追加 developing 路由，去重，保留生产权限逻辑。
- [x] 修改 `src/layouts/main/menu.ts`：追加独立目录，仅包含 menu 与 developing 均为 true 的路由；使用独立 key、国际化名称并排序。
- [x] 在 `src/locales/messages/zh-CN.ts` 添加目录文案。
- [x] 运行相关测试、Prettier、ESLint、类型检查，审查 diff 并记录结果。

验证结果：4 个回归测试、类型检查、修改文件的 ESLint 与 Prettier 检查通过。测试加载语言包时提示已有的 description 重复键警告；未改动该无关问题。未执行浏览器人工验收和生产构建。

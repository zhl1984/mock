# 管理端集成说明

- 来源：`http://git.whdei.com:8929/autolabeling/ohif-chest-ct.git`。
- 来源分支：`main`；版本：`a6ccbf223575fcec488b80cc179013650288e4f4`。
- 此目录包含独立可构建的医疗源码、原许可证及依赖锁文件，不是 Git 子模块，不依赖旁边的医疗工程。
- 未引入来源仓库的历史构建压缩包、截图基线、远端部署脚本及 CI 配置。
- `pnpm-lock.yaml` 补齐胸部 CT 扩展已有的两个 Cornerstone 依赖声明，与来源包清单一致。
- 管理端通过 `scripts/medical-designer.mjs` 安装依赖和构建，资源前缀和路由基址均为 `/ct-designer/`。
- 管理端对构建输出追加路由基址，不更改来源 DICOM 配置。Service Worker 清理范围限定在医疗子目录，避免影响管理端。
- 医疗文件使用自身框架、规范和工具链；管理端的 Vue ESLint、Prettier 和 Vitest 不检查这一独立子工程。
- 来源业务功能与数据依赖说明见 [README.md](README.md)。管理端入口规范见 [CT 设计器需求](../src/views/ct-designer/requirements.md)。

## Cornerstone Worker 依赖补丁

- Cornerstone 5.6.8 的 `computeWorker` 含未使用的 segmentation 聚合导入，`polySegConverters` 通过 tools 聚合入口导入工具函数。这些入口会再次引入 Worker 注册代码，使 `compute`、`polySeg`、`app` 的运行时文件哈希产生循环依赖。
- 使用 pnpm 版本绑定补丁移除未使用的导入，并将转换 Worker 的工具函数改为直接导入原实现；保留算法、Worker 注册、分包和带哈希的缓存文件名。
- 补丁与独立锁文件一并提交，`pnpm install --frozen-lockfile` 必须自动应用；更新 Cornerstone 时需重新核对补丁。
- 验收：生产构建不再出现 `Circular dependency between chunks with runtime`；浏览器能加载两个 Worker，统计与曲面包围盒计算正常。既有资源体积提示不属于本次修复范围。

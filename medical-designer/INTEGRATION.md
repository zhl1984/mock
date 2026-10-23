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

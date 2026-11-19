# 多环境构建

## 功能目标与配置

开发、测试、生产共用同一份 Dockerfile，由 CI 显式传入 BUILD_ENV=dev/test/prod。
公共配置沿用 .env，本地启动沿用 .env.development；部署构建分别加载 .env.dev、.env.test、.env.prod，避免加载本地 development 的 localhost 工作台地址。

本次同步开发、测试与生产分支的构建基础设施，未合入 feature/v0.9 的看板与专家云按钮功能；环境文件为后续该功能合入提供 VITE_EXPERT_CLOUD_URL 配置。开发地址为 http://zjy.dev.whdei.com:8190，测试和生产模式暂为 http://zjy.test.whdei.com:8191。生产正式入口需要确认后修改 .env.prod 并重新构建。

## 构建规则

- yarn dev 保持原本的本地启动方式。
- yarn build:dev、yarn build:test、yarn build:prod 分别执行类型检查、对应模式主站构建及本分支原有 SDK 构建（test 旧版本保留原来的单 SDK 配置）。
- yarn build 默认等同 yarn build:prod。
- Docker 构建必须传入 --build-arg BUILD_ENV=dev|test|prod；缺失或非法值立即失败。
- 环境变量在构建时写入产物，修改环境文件后需要重新构建；多个模式连续构建会覆盖 dist。

## CI 发布映射

| 构建入口                 | BUILD_ENV              |
| ------------------------ | ---------------------- |
| dev 分支、个人预览       | dev                    |
| test 分支、UI/ui/preview | test                   |
| 生产构建入口与正式 tag   | prod                   |
| 候选发布                 | DEPLOY_ENV 的 dev/test |

候选镜像标签为 cand-<环境>-<分支>-<SHA>，构建和部署共用同一镜像引用，防止同一提交的不同环境产物互相覆盖。

## 合并及验收

Dockerfile、CI 参数、package.json 分环境脚本及三个环境文件必须配套保留。同步仅移植本次构建修复，保留各分支已有 MR 校验范围及生产部署规则。后续合并仍须核对目标分支 CI，避免旧版自动回写覆盖修复。

验收包括 CI Lint、构建参数选择检查、实际前端构建和环境变量加载检查。Docker 镜像构建、线上部署和专家云页面跳转须在对应发布与功能合入后验收；构建成功不能当作页面跳转完成。

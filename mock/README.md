# 历史 Mock 目录

源码样例维护在 src/mock/fixtures，模拟操作按业务模块归属 src/mock。本机开发时，业务快照由现有 Vite 进程保存至 `mock/data/`，刷新或重启后优先读取已保存的数据。静态部署以源码样例开始，操作保留在当前会话。统一规范见 docs/requirements/local-mock-persistence.md。

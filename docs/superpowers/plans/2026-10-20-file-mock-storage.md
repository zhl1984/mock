# 项目文件 mock 存储迁移

> 使用 Superpowers 分工实施；保留当前分支已有修改，不提交或推送。

**目标：** 所有可写 mock 使用项目 JSON 文件持久化，浏览器只持有当前界面所需的临时数据；具身智能样例随项目分发。

**约束：** 不新增依赖；真实业务接口、鉴权、主题、菜单偏好、真实上传断点记录不变。不把浏览器内存缓存作为 mock 的保存来源。

**结构与契约：** `scripts/mock-file-storage.ts` 提供 Vite dev/preview 的 `/__mock-data/records/:key` GET/PUT 与 `/__mock-data/import` POST；数据写入 `mock/data/<encodeURIComponent(key)>.json`。同键串行、临时文件原子替换，错误明确反馈，限定既有 mock 键。导入只创建缺失记录，冲突原值备份到 `mock/migrations/`，确认成功后客户端才清理对应旧浏览器键。`readMockStorage<T>(key, validate): Promise<T|null>`、`writeMockStorage<T>(key,value): Promise<void>` 每次访问文件接口，不建立浏览器持久化替代缓存。

## 任务及验收

- [x] 文件服务与 API：先写临时目录读写、空数据、错误、冲突迁移测试；实现原子落盘、旧记录迁移和客户端异步契约；接入 Vite dev/preview，验证重建服务仍读取同一文件、拒绝未知键和跨源写入。
- [x] 项目/任务/具身智能：将项目、详情覆盖、任务、工作台 API 和全部调用方改为异步；具身智能形成源码种子并保留已存在项目编号、任务与样本关联。测试文件保存失败不会报告成功，旧样例和真实调用保持兼容。
- [x] 标签模版：列表、完整编辑器及 API 调用方等待文件读写，保留空集合、编号和表单失败反馈；更新对应需求与测试。
- [x] 场景/工作流/图像标注/上传 mock：全部调用方等待文件读写；真实上传和接口逻辑不变；更新需求与测试。
- [x] 集成：重启服务，迁移实际浏览器数据，核对文件与具身智能入口；跨浏览器上下文及重启后读取，检查 mock 键已迁出浏览器；运行相关测试、格式、ESLint、类型和构建，记录已有障碍。

**测试工具契约：** `src/test/mock-file-storage.ts` 的 `useMockFileStorage()` 在被使用的测试文件中注册隔离的临时目录与文件接口；`readTestMockRecord(key)`、`writeTestMockRecord(key,value)` 用于断言真实文件内容和构造损坏业务记录。测试不依赖浏览器 storage 作为保存断言，旧值迁移测试仍可设置原 browser storage。

## 验证记录

实际浏览器导入 9 份旧快照；具身工作台暂存后仅更新时间，全部动作内容保持。重启 Vite 后逐文件 SHA256 一致，无 Cookie 客户端及另一个预览端口读取结果与磁盘一致。实际项目配置被保留到源码样例，已有文件优先。文件空值和损坏旧 JSON 的隔离在最终审查后补测。构建、Node 类型检查和相关持久化测试执行；全量检查的既有失败单独列于交付说明。

# 重排后临时图文标注实施计划

**目标：** 每张过重排门槛图片实时进入独立标注队列，详情参照1.png展示检测框、图文描述和18项标签，只保留本次页面内存。

**依据：** src/views/semantic-search/requirements.md，用户确认1A/2A及不保存数据集。

- [x] annotation.py与test_annotation.py：固定18键schema，严格校验、原图坐标映射、用户/快照/任务/门槛约束；app.py新增临时接口，不创建数据库表或标注文件。
- [x] API类型和适配：独立annotation.ts；测试业务包装与结果校验，样本ID及模型/schema版本匹配。
- [x] useTemporaryAnnotations.ts：前端单并发队列，过线逐张启动，当前范围外未开始项取消，缓存仅页面内存，失败手动重试，配置和用户变化隔离旧响应及清理。
- [x] 详情子组件ImageAnnotationPanel.vue与DetectionOverlay.vue：复用Ant折叠分组，目标高亮/显隐，SVG与原图共用缩放旋转变换，不改变原图工具和数据集信息插槽。
- [x] 真实演示API备份、部署、真实图标注及原服务回归；前端定向测试、格式、ESLint、类型及构建，按用户要求不做浏览器验收。

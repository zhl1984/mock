# 进阶能力

## 布局与模板

模板通过 props、事件与 layout 协作，专注展示与交互；layout 托管数据、初始化、校验和通信注册。业务 panel 使用 registerMessageHandler、registerCollector，卸载时注销；查看模式不参与写入收集。

## 2D 宿主初始化

面板发送 `LABEL_PANEL_INITIALIZE({ taskId, itemId, userId })`。宿主可用 `userId` 隔离本地偏好，缺失或为 `null` 时使用临时设置。宿主核对 taskId、itemId 后，以 LABEL_PANEL_DATA 返回本轮真实标签配置和全局属性。面板成功后发送 LABEL_PANEL_READY，宿主补发最新标注与选择。切样本丢弃旧数据，不猜测初始化信息。

收到 ANNOTATIONS_SAVE_REQUEST 时，先更新删除后的画布状态，再复用正式序列化生成完整 frames；annotationIds 只用于定位，不是保存载荷。

## 可选业务导出

当前 SDK 还导出 createScenarioBusinessSession、decodeRoadPcObject、encodeRoadPcObject。业务会话需显式创建并注入读取 API，道路转换只处理纯数据，不携带绘制器。这些不是基础通信的必选步骤，业务字段以对应需求与实现为准。本轮 Demo 聚焦场景通信。

业务会话直接注入 `client.api`，普通查询与保存回读沿用 SDK 默认过滤。保存成功后仅 ADD/MODIFY 必须同步身份，DELETE 被过滤不会阻断后续操作。撤销已保存删除时，才按需查询该帧的未过滤人工记录并以正式 ID 恢复 MODIFY；不能用省略 DELETE 代替恢复，因为保存默认保留漏传的删除记录。详见[公共业务会话契约](../../../src/views/scenario-iframe/layouts/common/business/requirements.md)。

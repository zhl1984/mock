# 消息与类型参考

协议外壳包含 channel="scenario-annotation"、protocolVersion="1.0"、source、target、type、payload，需要回执时携带 receiptId、handshakeId。

| 方向        | type                | 载荷                                      |
| ----------- | ------------------- | ----------------------------------------- |
| 场景 → 平台 | ANNOTATIONS_SYNC    | action、annotation?、annotations?         |
| 场景 → 平台 | SCENARIO_CONTEXT    | theme、locale                             |
| 场景 → 平台 | COLLECT_DATA        | purpose                                   |
| 平台 → 场景 | ANNOTATION_ACTIVATE | annotationId，空值清除激活                |
| 平台 → 场景 | ANNOTATION_REMOVE   | annotationIds；单条 API 使用 annotationId |
| 内部        | RECEIPT_HANDSHAKE   | accepted                                  |
| 内部        | RECEIPT_RESULT      | status、message、data?                    |

握手和最终回执由 SDK 消费，不进入普通 onMessage；平台间中继只转发。

## 自定义业务约定

| 消息                                      | 用途                                     |
| ----------------------------------------- | ---------------------------------------- |
| LABEL_PANEL_READY                         | 请求最新标注快照                         |
| PROPERTY_PANEL_READY                      | 请求当前对象                             |
| PROPERTY_OBJECT_SYNC                      | objectId、attributes、values、showErrors |
| PROPERTY_VALUES_CHANGE                    | objectId、values                         |
| OPEN_QUALITY_VIEW                         | qcId、annotationId?                      |
| LABEL_PANEL_INITIALIZE / LABEL_PANEL_DATA | 2D 宿主初始化                            |
| ACTIVE_FRAMEID_SYNC                       | 医疗等多帧工作台通知当前 frameId         |
| ANNOTATIONS_SAVE_REQUEST                  | 请求宿主保存完整快照                     |

以上由双方维护，不是 SDK 自动处理的通用事件。

源码 src/api/scenario-iframe.ts 定义任务、标签、帧、分页、标注快照与质检类型，api.ts 聚合业务请求与类型。不能将 TypeScript 类型当作浏览器运行时变量导入。

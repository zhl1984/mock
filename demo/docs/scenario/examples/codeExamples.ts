export interface CodeExample {
  title: string;
  code: string;
}
export type ImplementationMethods = Record<
  "saveAnnotations" | "submitAnnotations" | "saveQualityIssue" | "reviewSample",
  { toString(): string }
>;
/** 延续原版逐操作讲解，SDK 方法来自实际加载的发布产物。 */
export function createCodeExamples(
  prototype: ImplementationMethods,
): Record<string, CodeExample> {
  const snippets: Record<string, CodeExample> = {
    init: {
      title: "初始化",
      code: `// 引入方式三选一：
// IIFE：先在 HTML 中通过普通 script 加载 /sdk/scenario-client.js
const { ScenarioMessageClient } = window.ScenarioSDK;
// ES：用下面 import 替代上面解构，在 type="module" 脚本中使用：
// import { ScenarioMessageClient } from "/sdk/scenario-client.es.js";
// 本仓库 Vite 源码调试：import { ScenarioMessageClient } from "./messages/scenario.js";

// /sdk 为部署映射，构建产物位于 dist/sdk，不能直接双击 HTML。

// 全部构造选项：renderer、selection、handlePlatformBusinessMessage 由场景实现。
// Vite 项目建议开发时开启；其他构建工具使用对应的开发环境判断。
const enableMessageLog = import.meta.env.DEV;
// TO_LOGIN 由顶层 SDK 内置处理，无需业务回调。
const scenarioMessageClient = new ScenarioMessageClient({
  // 默认从当前 URL 的 ?taskId=...&itemId=...&mode=... 初始化 client.params。
  // 路径参数或业务状态可显式覆盖：params: { taskId, itemId, mode: "quality" },
  context: {
    theme: "light", // light | dark，默认 light
    locale: "zh-CN", // 默认 zh-CN，使用平台支持的语言
  },
  onAnnotationsRemove(annotationIds) {
    // 平台删除：同步删除场景数据和绘制结果，必要时广播新的全量快照
    renderer.removeAnnotations(annotationIds);
  },
  onAnnotationActive(annotationId) {
    // 平台激活：定位并选中；空值由场景清空选择，不再次回发相同激活消息
    if (annotationId == null) {
      selection.clear();
      return;
    }
    renderer.focusAnnotation(annotationId);
  },
  onMessage(message) {
    // 业务就绪事件：LabelPanel 初始化完成后再同步当下最新快照。
    if (message.source === "label" && message.type === "LABEL_PANEL_READY") {
      scenarioMessageClient.syncAnnotations({ action: "sync", annotations });
      return;
    }
    // 完整可信业务消息；内置删除/激活先处理，避免重复执行相同动作
    // 握手/收集回执被 SDK 消费；平台间中继不进入此回调
    if (message.type === "OPEN_QUALITY_VIEW") {
      const qcId = message.payload?.qcId;
      if (!qcId) return; // 缺少质检消息 ID 时不打开历史查看。
      // 样本级消息只清空标注激活，不跳转帧。
      if (!message.payload.annotationId) selection.clear();
      // qcUrl 为宿主提供的质检平台地址，带当前 taskId、itemId 等全局参数。
      const url = new URL(qcUrl, location.href);
      url.searchParams.set("layoutId", "qc");
      url.searchParams.set("mode", "view");
      url.searchParams.set("qcId", qcId);
      // 宿主维护 qualityFrame、qualityDialog 和 dialogContainer，复用同一客户端。
      if (qualityFrame) scenarioMessageClient.removeIframe(qualityFrame);
      qualityFrame = scenarioMessageClient.createIframe(url.href, {
        type: "qc",
        container: dialogContainer,
      });
      if (!qualityDialog.open) qualityDialog.showModal();
      return;
    }
    if (message.type === "PLATFORM_STATE_SYNC") {
      handlePlatformBusinessMessage(message.payload);
    }
  },
  // 与 iframe URL 的 log 参数使用同一个开发环境开关。
  log: enableMessageLog,
});

// 构造即监听，无需 init()；创建 iframe 前完成 context 初始化。
// SDK 提供纯 API 和便捷流程，但 Demo 写入只走 collectData + console，不调用它们。
// 占位 API 当前只打印参数，即使 success=true 也不代表持久化成功。
// 离开场景：scenarioMessageClient.destroy()，清理 iframe、监听及未完成等待。
`,
    },
    theme: {
      title: "切换主题",
      code: `// 场景主题变化时广播给所有已登记的平台 iframe
scenarioMessageClient.setTheme("dark");

// 也可以一次更新主题和国际化上下文
scenarioMessageClient.setContext({
  theme: "dark",
  locale: "zh-CN",
});`,
    },
    draft: {
      title: "暂存标注",
      code: `// 方式一：调用 SDK 方法，由调用方处理异常。
try {
  await scenarioMessageClient.saveAnnotations();
} catch (error) {
  console.error(error);
}

// 方式二：查看 SDK 实际实现，this 指 scenarioMessageClient。
${prototype.saveAnnotations.toString()}
// Demo 按钮仅收集和打印，不执行此处写入代码。`,
    },
    save: {
      title: "提交标注",
      code: `// 方式一：调用 SDK 方法，由调用方处理异常。
try {
  await scenarioMessageClient.submitAnnotations();
} catch (error) {
  console.error(error);
}

// 方式二：查看 SDK 实际实现，this 指 scenarioMessageClient。
${prototype.submitAnnotations.toString()}
// Demo 按钮仅收集和打印，不执行此处写入代码。`,
    },
    qc: {
      title: "打开质检弹窗",
      code: `// scenarioType 为当前业务场景类型，任务和样本来自初始化上下文。
const { taskId, itemId } = scenarioMessageClient.params;
const { theme, locale } = scenarioMessageClient.context;
const qcUrl = \`/scenario-iframe/\${scenarioType}/\${taskId}/\${itemId}?layoutId=qc&mode=quality&theme=\${theme}&locale=\${locale}\`;
// dialogContainer 是场景提供的弹窗内容节点
const iframe = scenarioMessageClient.createIframe(qcUrl, {
  type: "qc",
  container: dialogContainer,
});
qualityDialog.showModal();`,
    },
    "qc-approve": {
      title: "通过质检",
      code: `// 通过／驳回只确认审核结果，不负责提交质检意见。
// 两种方式二选一：方式一直接使用默认任务上下文确认审核。
try {
  const success = await scenarioMessageClient.reviewSample({ reviewResult: "APPROVED" });
  console.log("质检通过", success);
} catch (error) {
  console.error(error);
}

// 方式二：查看 SDK 实际实现，this 指 scenarioMessageClient。
${prototype.reviewSample.toString()}
// 调用方捕获审核异常；Demo 按钮只打印，不执行上述 API。`,
    },
    "qc-reject": {
      title: "驳回质检",
      code: `// 通过／驳回只确认审核结果，不负责提交质检意见。
// 两种方式二选一：方式一直接使用默认任务上下文确认审核。
try {
  const success = await scenarioMessageClient.reviewSample({
    reviewResult: "REJECTED",
    reason: "标注需要修改",
    feedbackType: "MUST_FIX",
  });
  console.log("质检已驳回", success);
} catch (error) {
  console.error(error);
}

// 方式二：查看 SDK 实际实现，this 指 scenarioMessageClient。
${prototype.reviewSample.toString()}
// 调用方捕获审核异常；Demo 按钮只打印，不执行上述 API。`,
    },
    "qc-history": {
      title: "质检历史",
      code: `// scenarioType 为当前业务场景类型，任务和样本来自初始化上下文。
const { taskId, itemId } = scenarioMessageClient.params;
const { theme, locale } = scenarioMessageClient.context;
const historyUrl = \`/scenario-iframe/\${scenarioType}/\${taskId}/\${itemId}?layoutId=qc-history&mode=view&theme=\${theme}&locale=\${locale}\`;
const iframe = scenarioMessageClient.createIframe(historyUrl, {
  type: "qc-history",
  container: dialogContainer,
});
qualityDialog.showModal();
// 弹窗关闭时调用 scenarioMessageClient.removeIframe(iframe);

// 质检历史 iframe 内：复用已有的 PlatformMessageClient 实例。
// platformClient 是该实例，selectedMessage 为当前选择的历史消息。
function selectQualityMessage(selectedMessage) {
  if (selectedMessage.annotationId) {
    // 标注级历史先定位标注；样本级不发送激活消息，不跳帧。
    platformClient.activateAnnotation(selectedMessage.annotationId);
  }
  platformClient.post("OPEN_QUALITY_VIEW", {
    qcId: selectedMessage.qcId,
    annotationId: selectedMessage.annotationId,
  }, { target: "scenario" });
}

// 场景初始化时将处理逻辑放进 onMessage，和已有回调合并，不重复建实例。
const client = new ScenarioMessageClient({
  // 已有的定位／激活回调保持独立，不负责打开质检弹框。
  onAnnotationActive,
  onMessage(message) {
    if (message.type !== "OPEN_QUALITY_VIEW") return;
    const qcId = message.payload?.qcId;
    if (!qcId) return; // 无消息标识时不打开错误的历史记录。
    if (!message.payload.annotationId) selection.clear();
    const url = new URL(qcUrl, location.href);
    url.searchParams.set("layoutId", "qc");
    url.searchParams.set("mode", "view");
    url.searchParams.set("qcId", qcId);
    // 复用提交质检的弹框容器，替换旧 iframe 后显示对应历史消息。
    // qualityFrame、qualityDialog、dialogContainer、qcUrl 由宿主维护。
    if (qualityFrame) client.removeIframe(qualityFrame);
    qualityFrame = client.createIframe(url.href, {
      type: "qc",
      container: dialogContainer,
    });
    if (!qualityDialog.open) qualityDialog.showModal();
  },
});
// OPEN_QUALITY_VIEW 是平台和场景约定的业务消息，SDK 通过 onMessage 透传，
// 不新增内置事件处理；查看组件根据 qcId 加载数据，mode=view 禁止编辑。`,
    },
    create: {
      title: "创建标注",
      code: `// annotation 是场景绘制结果的最小业务模型
const annotation = {
  annotationId,             // 场景内唯一 ID，创建后保持不变
  annotationType,           // Demo 使用的标注类型字段
  annotationName,           // 列表展示名称
  annotation: drawingData,  // 场景定义的绘制数据，例如坐标、帧信息
};

// 先更新场景本地列表，再通知平台建立对象关联
annotations = [...annotations, annotation];
scenarioMessageClient.syncAnnotations({
  action: "add",
  annotation,
  annotations,
});`,
    },
    edit: {
      title: "编辑标注",
      code: `// 编辑时保持 annotationId 不变，避免对象关联丢失
annotations = annotations.map((item) =>
  item.annotationId === annotation.annotationId
    ? annotation
    : item,
);

scenarioMessageClient.syncAnnotations({
  action: "update",
  annotation,
  annotations,
});`,
    },
    remove: {
      title: "删除标注",
      code: `// 删除场景标注后同步删除动作，平台清理对应对象关联
annotations = annotations.filter(
  (item) => item.annotationId !== annotation.annotationId,
);

scenarioMessageClient.syncAnnotations({
  action: "delete",
  annotation,
  annotations,
});`,
    },
    active: {
      title: "激活标注",
      code: `// 激活只改变场景当前选中项，不创建或删除对象
activeAnnotationId = annotation.annotationId;

scenarioMessageClient.syncAnnotations({
  action: "active",
  annotation,
  annotations,
});`,
    },
    sync: {
      title: "全量同步",
      code: `// 全量对账用于初始化或恢复场景数据
// 平台会清理过期关联和无效激活状态，但保留空对象
// annotations 必传且是完整列表；空数组表示清空，annotation 可省略
scenarioMessageClient.syncAnnotations({
  action: "sync",
  annotations,
});`,
    },
    connection: {
      title: "加载平台",
      code: `// url 可带 theme、locale；缺失参数由 createIframe 使用当前 context 补齐
// type 决定平台 iframe 的通信身份，不自动缓存业务状态
// url、container 由场景提供；container 是放置 iframe 的 DOM 容器
// 宿主 SDK 的 log 不会自动设置平台日志，创建 iframe 时需显式传 query。
const platformUrl = new URL(url, location.href);
platformUrl.searchParams.set("log", String(enableMessageLog));
const iframe = scenarioMessageClient.createIframe(platformUrl.href, {
  type: "label",
  container,
});
// Demo：属性容器置于标签容器左侧，两个 iframe 同时保留。
const propertyUrl = new URL(platformUrl.href);
propertyUrl.searchParams.set("layoutId", "property-panel");
const propertyIframe = scenarioMessageClient.createIframe(propertyUrl.href, {
  type: "property",
  container: propertyContainer,
});
// 标签通过 PROPERTY_OBJECT_SYNC -> property 发送字段及当前对象值；
// 属性通过 PROPERTY_VALUES_CHANGE -> label 回传 { objectId, values }。
// 场景 SDK 自动中继，场景不保存这些表单数据。`,
    },
  };
  // 收集按钮展示 Demo 实际流程，同时保留正常接入的两种 API 调用方式。
  snippets["qc-collect"] = {
    title: "收集质检意见",
    code: `// 意见编辑后正常提交的两种方式（二选一），此代码区仅展示：
// 方式一：校验全部回执，再依次保存每项 data，全部成功返回 true。
try {
  const success = await scenarioMessageClient.saveQualityIssue();
  // 默认 params.taskId 为质检任务 ID，可传 { taskId: "other-quality-task" } 覆盖。
  console.log("质检意见保存成功", success);
} catch (error) {
  window.alert(error instanceof Error ? error.message : "提交质检意见失败");
}
// 方式二：查看 SDK 实际实现，this 指 scenarioMessageClient。
${prototype.saveQualityIssue.toString()}
// 提交意见不等于审核通过／驳回。Demo 按钮不执行上述写入调用。

`,
  };
  snippets["qc-close"] = {
    title: "关闭质检／质检历史面板",
    code: `// 关闭弹窗后立即销毁对应 iframe。
qualityDialog.close();
if (qualityFrame) scenarioMessageClient.removeIframe(qualityFrame);
qualityFrame = null;`,
  };
  snippets["quality-view"] = {
    title: "选择质检历史并打开查看弹窗",
    code: snippets["qc-history"].code.slice(
      snippets["qc-history"].code.indexOf("// 质检历史 iframe 内"),
    ),
  };

  return snippets;
}

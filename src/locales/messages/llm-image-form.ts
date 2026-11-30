/** 原创建页的大模型图像配置文案；由根语言包注册，也支持组件局部加载。 */
export default {
  retryInitialization: "重试初始化任务",
  prompt: "提示词",
  promptTemplate: "提示词模板",
  promptTemplateRequired: "请选择提示词模板",
  promptTemplatesUnavailable: "提示词模板加载失败，请重试",
  previewRequired: "请为当前提示词模板生成结构预览后再提交",
  previewConfigChanged:
    "模型解析配置已更新，请重新打开新建项目页面后生成结构预览",
  generatePreview: "生成结构预览",
  previewTitle: "标注信息结构",
  previewOutputType: "输出格式",
  previewExampleValue: "示例值",
  previewRules: "标注规则",
  previewLoading: "正在调用模型生成结构…",
  previewFailed: "结构生成失败，请重试",
  previewModelDisabled: "多模态大模型尚未启用，请在现有模型配置中开启后重试",
  previewModelConfigInvalid:
    "已保存的多模态模型地址或名称无效，请联系管理员检查配置",
  previewPromptTooLong:
    "当前多模态接口输入上限为4000字符，提示词与分析指令总长超限，请精简后重试",
  previewUnavailable: "结构生成服务尚未配置，请联系系统管理员",
  previewIncompleteStructure:
    "模型未提取出字段结构，请重新生成或调整提示词中的输出要求",
  previewInvalidResponse:
    "模型返回的结构信息不完整或格式无效，请重试或联系管理员",
  previewStale: "提示词或配置已修改，预览已失效，请重新生成",
  systemUnavailable:
    "图像标注服务或解析协议尚未配置或暂不可用，请联系系统管理员；配置完成后重试",
  trial: "开启试标",
  trialCount: "试标数量",
  trialRequired: "试标数量必须是大于 0 的整数",
  retry: "重试",
  templateIncompatible: "请选择图像兼容标签模板，或清空模板后继续",
  samplesEmpty: "所选数据集没有可用图像样本，无法创建项目",
  samplesChanged: "数据集成员发生变化或分页不完整，请重试",
  sampleDimensions: "样本 {name} 缺少有效图片尺寸，请补齐元数据后重试",
  videoMetadata: "所选数据集样本缺少抽样帧来源或时间戳，不能作为视频抽帧创建",
  samplesFew: "可用样本不足试标数量，将使用全部 {count} 个样本",
  qualityMissing: "质检方案未返回有效层级和抽检配置，请重新选择",
};

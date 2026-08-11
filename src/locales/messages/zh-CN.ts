export default {
  app: {
    title: "数清标注平台",
  },
  header: {
    theme: {
      switchToLight: "切换为浅色主题",
      switchToDark: "切换为深色主题",
    },
    user: {
      unknownName: "未知用户",
      unknownRole: "未知角色",
      logout: "退出登录",
      uploadTasks: "上传任务（{count}）",
    },
    upload: {
      title: "上传任务",
      empty: "暂无上传任务",
      status: {
        queued: "等待上传",
        uploading: "上传中",
        paused: "已暂停",
        error: "上传失败",
        needsFile: "等待重新选择原文件",
        completed: "已完成",
        cancelled: "已取消",
      },
      actions: {
        pause: "暂停",
        resume: "继续",
        retry: "重试",
        cancel: "取消任务",
        reselect: "重新选择原文件",
      },
      feedback: {
        mismatch: "所选文件与原上传文件不一致，请重新选择",
        retryFailed: "任务重试失败，请稍后再试",
      },
    },
  },
  common: {
    confirm: "确定",
  },
  components: {
    loading: {
      tip: "加载中...",
    },
  },
  datasetManagement: {
    eyebrow: "项目生产",
    title: "数据集",
    recordCount: "{count} 条记录",
    paginationTotal: "第 {start}-{end} 条，共 {total} 条",
    projectReferenceCount: "{count} 个",
    description: "浏览数据资产目录；进入详情查看版本、项目引用和完整处理血缘。",
    actions: {
      create: "创建数据集",
      archived: "查看归档数据集",
      view: "查看",
      retry: "重新加载",
    },
    searchPlaceholder: "搜索名称、说明或文件格式",
    columns: {
      dataset: "数据集",
      version: "当前版本",
      projectReference: "项目引用",
      samples: "样本",
      status: "状态",
      detail: "详情",
    },
    status: {
      enabled: "已就绪",
      unknown: "未知",
    },
    empty: {
      default: "暂无数据集",
      search: "没有找到匹配的数据集",
    },
    error: {
      title: "数据集加载失败",
      description: "暂时无法获取数据集列表，请稍后重试。",
    },
    create: {
      title: "创建数据集",
      description: "填写基本信息并选择文件，其余技术信息由系统解析。",
      fields: {
        name: "数据集名称",
        description: "数据集说明",
        type: "数据类型",
        file: "上传数据文件",
      },
      placeholders: {
        name: "请输入数据集名称",
        description: "请输入数据集说明",
        type: "请选择数据类型",
      },
      types: {
        pointCloud: "3D 点云",
        dicom: "DICOM",
      },
      upload: {
        select: "选择文件",
        hint: "仅选择 1 个文件；系统将在创建后解析文件格式、样本数量、大小和数据结构。",
      },
      validation: {
        name: "请输入数据集名称",
        type: "请选择数据类型",
        file: "请选择数据文件",
      },
      actions: {
        cancel: "取消",
        submit: "上传并创建",
      },
      feedback: {
        success: "数据集创建成功",
        error: "数据集创建失败，请稍后重试",
      },
    },
  },
  labelManagement: {
    eyebrow: "配置中心",
    title: "标签管理",
    description:
      "统一维护本体、标签组、标签和标签属性，保持标签体系与配置中心下的其他模块命名一致。",
    tree: {
      title: "标签体系",
      total: "共 {count} 个标签",
      actions: {
        createGroup: "分组",
        createLabel: "标签",
        deleteNode: "删除{name}",
        editNode: "编辑{name}",
        retry: "重新加载",
      },
      searchPlaceholder: "搜索分组或标签",
      empty: {
        default: "暂无标签",
        search: "没有找到匹配的分组或标签",
      },
      error: {
        description: "标签树加载失败，请稍后重试。",
      },
    },
    delete: {
      deleteGroup: "删除分组",
      deleteLabel: "删除标签",
      confirmGroup: "确认删除 {name} 吗？",
      confirmLabel: "确认删除 {name} 吗？",
      groupContainsLabel: "{name} 分组下面有标签，不能删除！",
      actions: {
        cancel: "取消",
        submit: "删除",
      },
    },
    createGroup: {
      title: "新增标签组",
      description: "在当前标签树中创建分组，用于组织标签树层级。",
      fields: {
        name: "标签组名称",
        description: "标签组描述",
        parent: "父标签组",
      },
      placeholders: {
        name: "请输入标签组名称",
        description: "请输入标签组描述",
        parent: "请选择父标签组",
      },
      actions: {
        cancel: "取消",
        submit: "新增标签组",
      },
      validation: {
        name: "请输入标签组名称",
        parent: "请选择父标签组",
      },
      feedback: {
        success: "标签组创建成功",
        error: "标签组创建失败，请稍后重试",
      },
      noParent: "无父标签组",
    },
    editGroup: {
      title: "编辑分组",
      description: "修改标签组信息或调整其父标签组。",
      actions: {
        submit: "保存分组",
      },
      feedback: {
        success: "标签组更新成功",
        error: "标签组更新失败，请稍后重试",
      },
    },
    createLabel: {
      title: "新增标签",
      description: "在当前标签组中创建标签，并归属到指定分组。",
      fields: {
        name: "标签名称",
        parent: "选择标签组",
        code: "标签编码",
        description: "标签说明",
      },
      placeholders: {
        name: "请输入标签名称",
        parent: "请选择标签组",
        code: "例如：ct_nodule",
        description: "请输入标签说明",
      },
      actions: {
        cancel: "取消",
        submit: "新增标签",
      },
      validation: {
        name: "请输入标签名称",
        parent: "请选择标签组",
        code: "请输入标签编码",
      },
      feedback: {
        success: "标签创建成功",
        error: "标签创建失败，请稍后重试",
      },
      noParent: "无父标签组",
    },
    editLabel: {
      title: "编辑标签",
      description: "修改标签信息或调整其所属标签组。",
      actions: {
        submit: "保存标签",
      },
      feedback: {
        success: "标签更新成功",
        error: "标签更新失败，请稍后重试",
      },
    },
  },
  navigation: {
    groups: {
      workspace: "工作台",
      production: "项目生产",
      configuration: "配置中心",
      members: "成员管理",
    },
    menus: {
      workbench: "工作台",
      projectManagement: "项目管理",
      annotationTask: "标注任务",
      qualityTask: "质检任务",
      datasetManagement: "数据集管理",
      developmentConfig: "开发配置",
      modelConfig: "模型配置",
      labelManagement: "标签管理",
      ruleCenter: "规则中心",
      qualityPlan: "质量方案",
      scenarioConfig: "场景配置",
      memberManagement: "成员管理",
    },
  },
  http: {
    errorTitle: "请求失败",
    errors: {
      400: "请求参数有误，请检查后重试。",
      401: "登录状态已失效，请重新登录。",
      403: "您没有权限执行此操作。",
      404: "请求的资源不存在。",
      408: "请求超时，请稍后重试。",
      429: "请求过于频繁，请稍后重试。",
      500: "服务器内部错误，请稍后重试。",
      502: "网关响应异常，请稍后重试。",
      503: "服务暂时不可用，请稍后重试。",
      504: "网关响应超时，请稍后重试。",
      network: "网络连接异常，请检查网络后重试。",
    },
  },
  notFound: {
    back: "返回上一页",
    description: "抱歉，你访问的页面不存在。",
    home: "返回首页",
  },
};

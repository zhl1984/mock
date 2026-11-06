import { defineConfig } from "vitepress";
import type { DefaultTheme } from "vitepress/theme";
import { createPlatformProxy } from "./platformProxy";

interface StatusSidebarItem extends Omit<DefaultTheme.SidebarItem, "items"> {
  status?: "planned" | "developing" | "released";
  items?: StatusSidebarItem[];
}

/** 保留菜单业务状态类型，同时兼容 VitePress 的标准导航契约。 */
function defineSidebar(items: StatusSidebarItem[]): StatusSidebarItem[] {
  return items;
}

// 文档工程独立构建，不引用业务项目的路由、登录或全局初始化。
export default defineConfig({
  lang: "zh-CN",
  title: "前端技术文档",
  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: "/document.svg" }],
  ],
  description: "前端 SDK、常用全局能力的使用指引与运行示例",
  vite: {
    // 真实面板按限定路径代理至本地平台；隔离演示 SDK 仍使用无效 API 域名。
    server: { port: 5080, proxy: createPlatformProxy() },
    // Antdv 的 ESM 使用无扩展名导入，交给 Vite 打包以兼容 Node SSR。
    ssr: {
      noExternal: [
        "ant-design-vue",
        "@ant-design/icons-vue",
        "@ant-design/icons-svg",
      ],
    },
  },
  themeConfig: {
    logo: { src: "/document.svg", alt: "前端技术文档" },
    nav: [{ text: "文档", link: "/guide/" }],
    sidebar: defineSidebar([
      { text: "文档概览", link: "/guide/" },
      {
        text: "公共组件",
        collapsed: false,
        items: [{ text: "模块概览", link: "/components/" }],
      },
      {
        text: "常用Utils",
        collapsed: false,
        items: [{ text: "模块概览", link: "/utils/" }],
      },
      {
        text: "通用Class",
        collapsed: false,
        items: [{ text: "模块概览", link: "/classes/" }],
      },
      {
        text: "全局规范",
        collapsed: false,
        items: [{ text: "模块概览", link: "/standards/" }],
      },
      {
        text: "SDK接入",
        collapsed: false,
        items: [
          { text: "模块概览", link: "/sdk/" },
          {
            text: "Tracking SDK",
            collapsed: false,
            items: [
              { text: "引言", link: "/tracking/" },
              {
                text: "手动埋点 · Tracking",
                status: "planned",
                link: "/tracking/tracking",
              },
              {
                text: "计时器 · ActivityTimer",
                status: "released",
                link: "/tracking/timer",
              },
              {
                text: "心跳 · Heartbeat",
                status: "released",
                link: "/tracking/heartbeat",
              },
              {
                text: "活动统计 · startActivityTracking",
                status: "released",
                link: "/tracking/activity",
              },
              {
                text: "生命周期 · ActivitySession",
                status: "released",
                link: "/tracking/session",
              },
              {
                text: "服务选择 · preferBeacon",
                status: "released",
                link: "/tracking/service",
              },
              { text: "公共类型", link: "/tracking/types" },
              { text: "完整 Demo", link: "/tracking/demo" },
            ],
          },
          {
            text: "Scenario SDK",
            collapsed: false,
            items: [
              {
                text: "引言",
                link: "/scenario/",
              },
              {
                text: "场景侧",
                collapsed: false,
                items: [
                  {
                    text: "接入 SDK",
                    link: "/scenario/quickstart",
                  },
                  {
                    text: "初始化 · ScenarioMessageClient 等",
                    link: "/scenario/context",
                  },
                  {
                    text: "创建面板 · createIframe 等",
                    link: "/scenario/panels",
                  },
                  {
                    text: "消息通信 · post 等",
                    link: "/scenario/messaging",
                  },
                  {
                    text: "API 接口 · client.api 等",
                    link: "/scenario/api",
                  },
                  {
                    text: "内置业务 API",
                    collapsed: true,
                    items: [
                      {
                        text: "标注同步 · syncAnnotations 等",
                        link: "/scenario/annotations",
                      },
                      {
                        text: "暂存提交 · saveAnnotations 等",
                        link: "/scenario/collection",
                      },
                      {
                        text: "质检审核 · saveQualityIssue 等",
                        link: "/scenario/quality",
                      },
                    ],
                  },
                  {
                    text: "自定义业务 · post 等",
                    link: "/scenario/events",
                  },
                  {
                    text: "场景侧 Demo",
                    link: "/scenario/scene-demo",
                  },
                ],
              },
              {
                text: "平台侧",
                collapsed: true,
                items: [
                  {
                    text: "开发一个面板",
                    link: "/scenario/platform/development",
                  },
                  {
                    text: "发出业务事件 · messageEvents 等",
                    link: "/scenario/platform/ready",
                  },
                  {
                    text: "接收外部事件 · registerMessageHandler",
                    link: "/scenario/platform/receiving",
                  },
                  {
                    text: "数据收集与握手 · registerCollector",
                    link: "/scenario/platform/collection",
                  },
                  {
                    text: "内置事件与上下文 · SCENARIO_CONTEXT 等",
                    link: "/scenario/platform/context",
                  },
                  {
                    text: "已支持的面板",
                    link: "/scenario/platform/panels",
                  },
                  {
                    text: "新开发面板验证",
                    link: "/scenario/platform/validation",
                  },
                  {
                    text: "平台侧 Demo",
                    link: "/scenario/platform/demo",
                  },
                ],
              },
              {
                text: "通信约定与类型参考",
                link: "/scenario/types",
              },
              {
                text: "完整 Demo",
                link: "/scenario/demo",
              },
            ],
          },
        ],
      },
    ]),
    outline: { label: "本页目录" },
    docFooter: { prev: "上一页", next: "下一页" },
    darkModeSwitchLabel: "主题",
    sidebarMenuLabel: "菜单",
    returnToTopLabel: "返回顶部",
  },
});

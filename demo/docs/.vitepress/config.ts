import { defineConfig } from "vitepress";
import type { DefaultTheme } from "vitepress/theme";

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
    // Demo 不连接业务后端，心跳仅用于 Network 展示。
    server: { port: 5080 },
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

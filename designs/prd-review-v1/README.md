# Markdown PRD 与原页面集成

正式使用原业务地址，例如 `http://127.0.0.1:3000/login`，不改测试环境业务路由。现有Vite开发服务已经提供PRD文件保存，运行项目即可使用，不需要额外启动4311服务。正文、图表、目录与评论界面沿用已经确认的版本。

构建后文档资源输出到 `dist/__page-prd/`，只读正文随代码发布，生产不请求本地保存服务。具体路由、消息与验收约定见 `src/components/PagePrd/requirements.md`。

以下4311入口仅保留为历史独立调试工具，不作为业务使用地址。

在项目根目录运行：

```sh
node designs/prd-review-v1/server.mjs
```

预览地址：`http://127.0.0.1:4311/__prd-review/index.html`。需先运行本项目的3000端口开发服务。4311服务只监听本机，将真实页面同源代理到预览内，不修改登录、鉴权或业务接口。

- `manifest.json` 登记登录、项目管理、新建项目与独立Markdown的关系。目录只显示当前实际页面所属功能；目录点击不改变真实页面。可用 `?page=/project-management` 打开已登记的其他业务入口。
- `documents/*.md` 为真实正文；本地文档编辑和源码编辑均自动保存到这些文件，保存冲突时不覆盖。请将正文和页面代码一起提交合并。
- 首版编辑器只覆盖段落、标题、粗体、列表、表格、图片及代码块，尚未采用完整编辑器；复杂嵌套Markdown不属于本版无损承诺范围。
- 已按用户确认引入 Mermaid，图表首次展示时按需加载本地渲染库。光标处插入流程图/架构图，在弹窗中编辑源码并实时预览，语法错误禁止应用；阅读模式可放大查看。图片上传支持PNG、JPEG、WebP、GIF，最大5MB，保存至 `documents/assets/uploads/`，与Markdown一起提交。
- 评论、回复、解决状态与身份均为当前页面内的评审演示，刷新后恢复样例，不会发送团队消息。正式共享存储、认证与跨版本定位尚未接入。
- “更多”菜单中的评审模式为正文只读演示，并非真实权限控制；源码、路径、版本和下载也在此菜单。正式部署不应运行本地文件写入服务。
- 旧版 `prototypes/数清标注平台/index.html` 保留历史内容；原业务页通过 `src/components/PagePrd/index.vue` 挂载当前Markdown文档。

验证：

```sh
node --test designs/prd-review-v1/*.test.mjs
node node_modules/eslint/bin/eslint.js --config designs/prd-review-v1/eslint.config.mjs designs/prd-review-v1/*.mjs
node node_modules/prettier/bin/prettier.cjs --check designs/prd-review-v1
```

## 已确认的界面关系

默认收起PRD，真实页面无额外工具栏、页脚、卡片、边框和间距，四边铺满视口。右侧悬浮入口为透明底色、无阴影、蓝色标识，支持拖动；展开后可调整宽度。业务页面不注入编号或覆盖样式，收起后没有残留效果。

PRD在原正文位置阅读和编辑，仅顶部图标切换，不展示模式页签或独立保存按钮。输入自动写回Markdown，完成编辑等待保存；失败或冲突保留修改并提示。目录、评论各自按需收起，评论默认隐藏；选文可展开批注。

本轮浏览器已验证铺满、编辑换行落盘与刷新回显、目录隔离、Mermaid动态预览与真实插入。图片上传处理器的落盘和读取有测试；Chrome扩展未开放文件访问，浏览器选择文件后的上传步骤未完成验收。评论仍是页面临时演示，不代表共享后端已上线。

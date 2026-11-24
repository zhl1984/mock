# 身份水印技术方案

## 结论

身份水印沿用 `ui/message` 的组织方式，源码位于共享仓库 `fe-ui` 的 `ui/watermark`。

## 要解决的问题

登录后页面需要铺「姓名 + 手机号」，用于截图溯源。共享模块需要支持不同技术栈。

当前和后续需要接入的项目技术栈不同：

| 项目                         | 技术栈                   |
| ---------------------------- | ------------------------ |
| fe-management                | Vue 3 + Ant Design Vue 4 |
| fe-embodied                  | Vue 3 + Ant Design Vue 4 |
| xtreme-frontend / pc-tool    | Vue 3 + Ant Design Vue 2 |
| xtreme-frontend / image-tool | Vue 3，无 Ant Design     |
| fe-health                    | React                    |

## 方案

模块统一管理水印的绘制、样式和清理，对外提供 `mountWatermark(text)`，接收纯文本并返回清理函数。管理端从现有用户 Store 读取服务端下发的姓名和手机号，两个字段齐全时传入水印，退出登录、身份变化或主布局卸载时清理。

其他项目接入时，从自己的已登录会话读取身份资料，并在应用生命周期内调用此模块。

```ts
import { mountWatermark } from "fe-ui/watermark";

const stop = mountWatermark(`${name} ${phone}`);
// 退出登录或宿主卸载时调用。
stop();
```

## 范围

共享包 `fe-ui` 在 [fe-ui GitLab 仓库](http://git.whdei.com:8929/autolabeling/fe-ui) 的 `master` 维护。管理端和 `image-tool` 均使用 `v0.1.1`，各自的 lockfile 锁定对应提交。开发机与 CI 构建环境都需要共享仓库的 Git 读取权限。

## image-tool 迁移顺序

`image-tool` 通过 `fe-ui/watermark` 在构建时导入 `mountWatermark`，使用现有同源 `/api/users/me` 获取身份，并保留页面离开时清理、从往返缓存恢复时重新获取身份的逻辑。先验证并部署已切换的 `image-tool`，再下线旧的 `/sdk/watermark.es.js`。

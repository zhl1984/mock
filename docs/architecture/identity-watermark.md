# 身份水印技术方案

## 结论

身份水印的共享实现位于 `fe-libs` 的 `ui/watermark`，身份接口和缓存位于同仓库的 `api/user`。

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

管理端从用户 Store 监听当前用户 ID，在主布局挂载且用户已登录后调用 `mountWatermark()`。模块通过同源 Cookie 请求 `/api/users/me`，展示姓名和接口返回的手机号，返回清理函数。同一页面内的并发调用复用身份请求。退出登录、账号切换或布局卸载时，清理水印和共享身份缓存；迟到的挂载结果立即清理。

```ts
import {
  clearCurrentUserIdentity,
  mountWatermark,
} from "@autolabeling/fe-libs/watermark";

const stop = await mountWatermark();
// 退出登录或宿主卸载时调用。
stop();
clearCurrentUserIdentity();
```

## 范围

管理端和 `image-tool` 从 GitLab npm Registry 安装 `@autolabeling/fe-libs`，管理端锁定 `1.0.3`。管理端使用 Yarn 4，认证配置位于 `.yarnrc.yml`。`autolabeling` scope 的令牌同时用于组端点查询包元数据和从项目端点下载 tarball。参见 [fe-libs 接入说明](http://git.whdei.com:8929/autolabeling/fe-libs)。

## image-tool 迁移顺序

`image-tool` 也使用 `@autolabeling/fe-libs/watermark`，页面离开时清理水印和缓存，从往返缓存恢复时重新获取身份。
